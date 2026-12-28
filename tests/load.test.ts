import { describe, expect, it } from "vitest";
import { ownCopy } from "../src/engine/load";

/** A module with no sections: the magic number and version. */
const empty = new Blob([new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])]);

describe("each engine's copy of the WASM", () => {
  it("is still valid WASM, and unlike any other copy", async () => {
    const [one, two] = await Promise.all([ownCopy(empty), ownCopy(empty)].map((copy) => copy.arrayBuffer()));
    expect(WebAssembly.validate(one!)).toBe(true);
    expect(new Uint8Array(one!)).not.toEqual(new Uint8Array(two!));
  });
});
