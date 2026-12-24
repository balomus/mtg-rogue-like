import { forgeWasm } from "@manabrew/forge-wasm/vite";

const headers = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default {
  base: "./",
  plugins: [forgeWasm()],
  server: { headers },
  preview: { headers },
  build: { target: "es2022" },
};
