import { defineConfig } from "vitest/config";

const RELAY = "http://127.0.0.1:7333";

export default defineConfig({
  root: "src/web",
  build: { outDir: "../../dist/web", emptyOutDir: true, target: "es2022", chunkSizeWarningLimit: 1000 },
  // `npm run dev` serves the page with hot reload and forwards the socket to the relay.
  server: { port: 5173, proxy: { "/ws": { target: RELAY, ws: true } } },
  test: { root: ".", include: ["tests/**/*.test.ts"], environment: "node" },
});
