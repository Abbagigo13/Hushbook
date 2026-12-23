import { spawn } from "node:child_process";
import { chromium } from "playwright-core";
import { privateKeyToAccount } from "viem/accounts";
import { keccak256, toBytes, toHex } from "viem";
import { APP_IDENTIFIER } from "@0xbow/privacy-pools-v2-sdk";

const CHROME =
  process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const URL = "http://127.0.0.1:5173/#/app";
const PURPOSE =
  "This signature is used to deterministically derive application-specific secrets from your master seed. It is not a transaction and will not cost any gas.";

const account = privateKeyToAccount(`0x${"59".repeat(32)}`);
const domain = {
  name: "Standardized Secret Derivation",
  version: "1",
  verifyingContract: "0x0000000000000000000000000000000000000000",
  salt: keccak256(toHex(APP_IDENTIFIER)),
};
const message = {
  purpose: PURPOSE,
  addressHash: keccak256(toBytes(account.address)),
};
const signature = await account.signTypedData({
  domain,
  types: {
    SecretDerivation: [
      { name: "purpose", type: "string" },
      { name: "addressHash", type: "bytes32" },
    ],
  },
  primaryType: "SecretDerivation",
  message,
});

function waitForServer(url, timeoutMs = 30000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const res = await fetch(url);
        if (res.ok) return resolve();
      } catch {
        // retry
      }
      if (Date.now() - started > timeoutMs) return reject(new Error("Vite server did not start"));
      setTimeout(tick, 500);
    };
    tick();
  });
}

const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1"], {
  stdio: "ignore",
});

let browser;
try {
  await waitForServer("http://127.0.0.1:5173/");
  browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu", "--disable-extensions"],
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
  });

  await page.addInitScript(
    ({ address, signature }) => {
      const listeners = {};
      window.ethereum = {
        isMetaMask: true,
        request: async ({ method }) => {
          if (method === "eth_requestAccounts" || method === "eth_accounts") return [address];
          if (method === "eth_chainId") return "0x38";
          if (method === "eth_signTypedData_v4") return signature;
          if (method === "wallet_switchEthereumChain") return null;
          if (method === "eth_blockNumber") return "0x1";
          throw new Error(`Mock provider: unsupported method ${method}`);
        },
        on: (event, handler) => {
          listeners[event] = handler;
        },
        removeListener: () => undefined,
      };
    },
    { address: account.address, signature },
  );

  await page.goto(URL, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /connect wallet/i }).first().click();
  await page.getByRole("button", { name: /^sign in$/i }).first().waitFor({ timeout: 20000 });
  await page.getByRole("button", { name: /^sign in$/i }).first().click();
  await page.getByText("Shielded FDUSD").first().waitFor({ timeout: 180000 });
  await page.screenshot({ path: "shot-session.png", fullPage: true });

  const body = (await page.locator("body").innerText()).toLowerCase();
  const ok =
    body.includes("good to see you") &&
    body.includes("private session") &&
    body.includes("shielded fdusd") &&
    body.includes("shielded ppusdt");
  console.log("session UI ready:", ok);

  const landing = await context.newPage();
  landing.on("pageerror", (err) => errors.push(`landing pageerror: ${err.message}`));
  landing.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`landing console: ${msg.text()}`);
  });
  await landing.goto("http://127.0.0.1:5173/", { waitUntil: "domcontentloaded" });
  const canvas = landing.locator("canvas.particle-field");
  await canvas.waitFor({ timeout: 15000 });
  const canvasBox = await canvas.boundingBox();
  const particlesOk = !!canvasBox && canvasBox.width > 0 && canvasBox.height > 0;
  await landing.getByRole("link", { name: "Docs", exact: true }).click();
  await landing.getByRole("heading", { name: /hushbook in one page/i }).waitFor({ timeout: 15000 });
  const docsText = (await landing.locator("body").innerText()).toLowerCase();
  const docsOk =
    landing.url().includes("/docs/overview") &&
    docsText.includes("privacy pools v2 features used") &&
    docsText.includes("what is hushbook");
  console.log("landing particles canvas:", particlesOk);
  console.log("docs overview nav:", docsOk);

  console.log("console/page errors:", errors.length);
  for (const error of errors.slice(0, 20)) console.log("  -", error);
  if (!ok || !particlesOk || !docsOk) process.exitCode = 1;
} catch (error) {
  console.error("browser smoke failed:", error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  server.kill();
}
