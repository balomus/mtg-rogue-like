import { describe, expect, it } from "vitest";
import type { SetCard } from "../src/run/packs";
import { summarize } from "../src/run/summary";

const card = (type: string, colors: string, mv: number): SetCard => ({ set: "TST", number: type + mv, name: type, art: "", rarity: "common", colors, mv, cost: "", type });

describe("an opponent's deck", () => {
  it("counts colours, creatures, other spells and the curve, without the lands", () => {
    const deck = [
      { card: card("Creature — Bear", "G", 2), count: 3 },
      { card: card("Instant", "WG", 8), count: 1 },
      { card: card("Basic Land — Island", "U", 0), count: 17 },
    ];
    expect(summarize(deck)).toEqual({ colors: ["White", "Green"], creatures: 3, others: 1, curve: [0, 0, 3, 0, 0, 0, 1] });
  });
});
