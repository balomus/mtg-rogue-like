import { describe, expect, it } from "vitest";
import { bossOpponent, BOSSES, chooseBoss } from "../src/run/boss";
import { loadSet } from "../src/run/content";
import { deckProblems, fromEntries, isBasic, size } from "../src/run/deck";
import { seeded } from "../src/run/random";
import { RULES, startRun } from "../src/run/run";
import { parse, serialize } from "../src/run/save";

describe("bosses", () => {
  it("has one for every boss match, and only for those", () => {
    for (const match of RULES.bosses) expect(chooseBoss(match, seeded(1))).toBeDefined();
    for (const boss of BOSSES) expect(RULES.bosses).toContain(boss.match);
    expect(chooseBoss(1, seeded(1))).toBeUndefined();
  });

  it("picks by the seed, and each one can come up", () => {
    for (const match of RULES.bosses) {
      const picked = new Set(Array.from({ length: 50 }, (_, seed) => chooseBoss(match, seeded(seed))!.name));
      expect(picked.size).toBe(BOSSES.filter((boss) => boss.match === match).length);
      expect(chooseBoss(match, seeded(7))).toBe(chooseBoss(match, seeded(7)));
    }
  });

  it.each(BOSSES)("$name has a deck that may be played, and is saved whole", async (boss) => {
    const opponent = bossOpponent(boss, await loadSet(boss.set));
    const deck = fromEntries(opponent.deck);
    expect(size(deck)).toBeGreaterThanOrEqual(40);
    expect(deckProblems(deck, deck)).toEqual([]);
    expect(opponent.deck.filter(({ card, count }) => !isBasic(card) && count > 4)).toEqual([]);
    const run = { ...startRun({ seed: 1, character: "captain", set: "TRK", packs: [], pool: [] }), opponent };
    expect(parse(serialize(run))).toEqual(run);
  });
});
