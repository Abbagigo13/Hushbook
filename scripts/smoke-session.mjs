import { keccak256, toBytes } from "viem";
import {
  CryptoService,
  DEFAULT_CIRCUIT_MANIFEST,
  PoolSessionBuilder,
  relayerInfoFromDetails,
} from "@0xbow/privacy-pools-v2-sdk";

const BSC_CHAIN_ID = 56;
const ADDRESS = "0x1111111111111111111111111111111111111111";
const RELAYER_URL = "https://v2.fastrelay.xyz";
const ASP_URL = "https://api-v2.0xbow.io";
const RPC_URL = process.env.VITE_BSC_RPC_URL || "https://bsc-dataseed.binance.org";

const DEPLOYMENT = {
  poolAddress: "0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed",
  entrypointAddress: "0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3",
  keystoreAddress: "0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71",
  aspRegistryAddress: "0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0",
  relaySwapsAddress: "0xd0395c08DD8eA7671A7A65bDca8E473e8E8260a8",
};

const detailsResponse = await fetch(`${RELAYER_URL}/v1/details`);
if (!detailsResponse.ok) throw new Error(`details failed: ${detailsResponse.status}`);
const detailsBody = await detailsResponse.json();
const details = detailsBody.chains.find((chain) => chain.id === BSC_CHAIN_ID);
if (!details) throw new Error("no BSC chain details");

const relayerInfo = relayerInfoFromDetails({ url: RELAYER_URL, name: "0xBow Relayer" }, details);
console.log("relayer:", relayerInfo.address, "processor:", relayerInfo.processorAddress);

const signature = `0x${"11".repeat(64)}1b`;
const with0x = (v) => (v.startsWith("0x") ? v : `0x${v}`);
const circuitManifest = Object.fromEntries(
  Object.entries(DEFAULT_CIRCUIT_MANIFEST).map(([name, entry]) => [
    name,
    {
      ...entry,
      wasmSha256: with0x(entry.wasmSha256),
      provingKeySha256: with0x(entry.provingKeySha256),
      verificationKeySha256: with0x(entry.verificationKeySha256),
    },
  ]),
);
const cryptoService = new CryptoService();
const keys = cryptoService.deriveKeysFromSignature({
  signature,
  signerAddress: ADDRESS,
  addressHash: keccak256(toBytes(ADDRESS)),
  revocableKeyIndex: "0x0",
});

const session = await PoolSessionBuilder.fromConfig({
  chainId: BSC_CHAIN_ID,
  rpcUrl: RPC_URL,
  ownerAddress: ADDRESS,
  protocolKeys: { ...keys, revocableKeyIndex: "0x0" },
  aspUrl: ASP_URL,
  relayers: [relayerInfo],
  deployment: DEPLOYMENT,
  deploymentBlock: "0x71DEBE0",
  persistentStorage: { type: "memory" },
  circuitGatewayUrls: ["https://ipfs.io/ipfs"],
  circuitManifest,
})
  .withRelayerDetails(details)
  .create();

console.log("session chainId:", session.chainId);
console.log("yields:", session.yields.map((entry) => ({ chainId: entry.chainId, underlying: entry.deployment.underlyingSymbol })));
console.log("yieldFor ppUSDT:", Boolean(session.yieldFor("0x6C17bE9c864254CA4b2d36223f31AdE94B4d64c2")));

