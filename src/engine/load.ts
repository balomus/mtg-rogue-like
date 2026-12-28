// Makes the browser's engine, each one from its own copy of the WASM.
//
// V8 shares compiled code between workers given the same bytes, and counts how often
// each function runs across all of them. After a few matches it optimised the engine's
// largest functions, at about 1 GB of compiler memory each, and the tab ran out.
// A copy that differs by a few bytes starts the count again.
import type { ForgeEngineOptions } from "@manabrew/forge-wasm";

let download: Promise<Blob> | undefined;

/** Kept for the page, so later matches don't fetch it again. A failure is not kept. */
const engineWasm = () =>
  (download ??= import("@manabrew/forge-wasm/forgeharness.js.wasm?url")
    .then((url) => fetch(url.default))
    .then((response) => {
      if (!response.ok) throw new Error(`the engine's WASM: ${response.status}`);
      return response.blob();
    })
    .catch((error) => {
      download = undefined;
      throw error;
    }));

/** The same module with a random custom section at the end, which WASM ignores. */
export function ownCopy(wasm: Blob): Blob {
  // Section id 0, 16 bytes long: a one-letter name, "m", then 14 random bytes.
  const section = new Uint8Array(18);
  section.set([0, 16, 1, 109]);
  crypto.getRandomValues(section.subarray(4));
  return new Blob([wasm, section], { type: "application/wasm" });
}

export async function loadEngine(options: ForgeEngineOptions) {
  const { createForgeEngine } = await import("@manabrew/forge-wasm");
  // Node, where the tests run, loads the engine from disk and needs no copy.
  if (typeof Worker === "undefined") return createForgeEngine(options);
  const url = URL.createObjectURL(ownCopy(await engineWasm()));
  const engine = await createForgeEngine({ ...options, wasmUrl: url });
  const dispose = engine.dispose.bind(engine);
  engine.dispose = () => {
    dispose();
    URL.revokeObjectURL(url);
  };
  return engine;
}
