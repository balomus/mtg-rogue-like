import { forgeWasm } from "@manabrew/forge-wasm/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// The engine needs a cross-origin isolated page.
const headers = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default defineConfig({
  plugins: [react(), forgeWasm()],
  server: { headers },
  preview: { headers },
  build: { target: "es2022" },
  // The engine starts its own worker from its files, so tests must load it untransformed.
  test: { server: { deps: { external: [/vendor[\\/]forge-wasm/] } } },
});
