// content/two-sided.json has to match the engine's card scripts. Needs `npm run engine`.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import twoSided from "../content/two-sided.json";
import { loadSet, SETS } from "../src/run/content";
import { imageFor, otherSide } from "../src/ui/images";

it("lists every card of our sets that is printed on both sides", async () => {
  const names = new Set((await Promise.all(SETS.map((set) => loadSet(set.code)))).flatMap((set) => set.cards.map((card) => card.name)));
  const found = readFileSync(new URL("../vendor/forge-wasm/cards.txt", import.meta.url), "utf8")
    .split("\0")
    .filter((script) => /^AlternateMode:\s*(DoubleFaced|Modal)\b/m.test(script))
    .map((script) => [...script.matchAll(/^Name:(.+)$/gm)].map((match) => match[1]!.trim()))
    .filter(([front]) => names.has(front!));
  expect(twoSided).toEqual(Object.fromEntries(found));
});

describe("a card printed on both sides", () => {
  const front = "https://cards.scryfall.io/normal/front/4/e/4ec.jpg?1";
  const back = "https://cards.scryfall.io/normal/back/4/e/4ec.jpg?1";
  const images = new Map([["FIN:Jecht, Reluctant Guardian", front]]);

  it("has a picture once transformed, and each side knows the other's", () => {
    expect(imageFor(images, "FIN:Braska's Final Aeon")).toBe(back);
    expect(otherSide("Jecht, Reluctant Guardian", front)).toBe(back);
    expect(otherSide("Braska's Final Aeon", back)).toBe(front);
  });

  it("is the only kind with another side", () => {
    expect(otherSide("Bear Cub", front)).toBeUndefined();
  });
});
