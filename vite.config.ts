import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { nodePolyfills } from "vite-plugin-node-polyfills";

export default defineConfig({
  plugins: [
    react(),
    nodePolyfills({
      include: [
        "buffer",
        "process",
        "util",
        "stream",
        "events",
        "crypto",
        "path",
        "os",
        "http",
        "https",
        "url",
        "zlib",
        "assert",
      ],
      globals: { Buffer: true, process: true, global: true },
      protocolImports: true,
    }),
  ],
  define: { global: "globalThis" },
  optimizeDeps: {
    esbuildOptions: { define: { global: "globalThis" } },
    include: ["@0xbow/privacy-pools-v2-sdk", "viem"],
  },
  server: { port: 5173 },
  build: { target: "es2022", sourcemap: false },
});
