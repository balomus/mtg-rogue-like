import { describe, expect, it } from "vitest";
import weak from "../content/ai-weak.json";
import { BOSSES } from "../src/run/boss";
import { isPile, readPile } from "../src/ui/pileLabels";

const names = ["Witness Protection", "Bigfin Bouncer", "Quick-Draw Katana", "Island", "Island Sanctuary"];

describe("piles", () => {
  it("reads the names out of a face up pile, and none from a face down one", () => {
    expect(readPile("-- Pile 2 (3 cards) -- Witness Protection Bigfin Bouncer Quick-Draw Katana", names)).toEqual({ count: 3, cards: names.slice(0, 3) });
    expect(readPile("-- Pile 2 (2 cards) -- Island Sanctuary Island", names)!.cards).toEqual(["Island Sanctuary", "Island"]);
    expect(readPile("-- Pile 1 (2 cards) --", names)).toEqual({ count: 2, cards: [] });
  });

  it("leaves alone what it cannot read", () => {
    expect(readPile("-- Pile 1 (1 cards) -- Bear Cub", names)).toBeUndefined();
    expect(isPile("Draw a card")).toBe(false);
  });
});

describe("cards the computer plays badly", () => {
  it("are in no boss deck", () => {
    expect(BOSSES.flatMap((boss) => Object.keys(boss.cards)).filter((name) => weak.includes(name))).toEqual([]);
  });
});
