import { describe, expect, it } from "vitest";
import { CHARACTERS, SETS } from "../src/run/content";
import type { SetCard } from "../src/run/packs";
import { finishMatch, startRun, winCoins, type Run } from "../src/run/run";
import { parse, serialize } from "../src/run/save";
import { sell, sellPrice, shopOpen } from "../src/run/shop";
import { buy, canBuy, countMatch, countPack, countStop, keepSlots, newProgress, parseProgress, perks, toggle, unlockedCharacters, UNLOCKS, type Progress } from "../src/run/unlocks";

const start = { seed: 1, character: "captain", set: "TRK", packs: [], pool: [] };
const fresh = () => startRun(start);
const unlock = (id: string) => UNLOCKS.find((u) => u.id === id)!;
const rich = (changes: Partial<Progress> = {}): Progress => ({ ...newProgress(), sparks: 1000, ...changes });

/** Counts and plays a run of wins to the end. */
function winRun(run: Run, progress = newProgress()) {
  while (run.status === "playing") {
    progress = countMatch(progress, run, "won");
    run = finishMatch(run, "won");
  }
  return { run, progress };
}

describe("the list of unlocks", () => {
  it("is in order", () => {
    const ids = UNLOCKS.map((u) => u.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const u of UNLOCKS) {
      expect(u.price, u.id).toBeGreaterThan(0);
      expect(!!u.effect !== !!u.sets, u.id).toBe(true);
      if (u.after) expect(ids.indexOf(u.after), u.id).toBeGreaterThanOrEqual(0);
    }
    const goals = UNLOCKS.flatMap((u) => (u.goal ? [u.goal.stat] : []));
    expect(new Set(goals).size).toBe(goals.length);
  });

  it("has a character for every set without one", () => {
    const taken = [...CHARACTERS.flatMap((c) => c.sets), ...UNLOCKS.flatMap((u) => u.sets ?? [])];
    expect(taken.sort()).toEqual(SETS.map((s) => s.code).sort());
  });
});

describe("sparks", () => {
  it("come from wins, more for a boss, and buy the second life after one", () => {
    let progress = countMatch(newProgress(), fresh(), "lost");
    expect(progress.sparks).toBe(0);
    progress = countMatch(progress, fresh(), "won");
    expect(progress.sparks).toBe(1);
    expect(buy(progress, unlock("life-2"))).toMatchObject({ sparks: 0, owned: ["life-2"] });
    // Matches 4 and 8 are the bosses.
    expect(winRun(fresh()).progress.sparks).toBe(6 + 2 * 2);
  });

  it("are paid once for each match of a run", () => {
    const once = countMatch(newProgress(), fresh(), "won");
    expect(countMatch(once, fresh(), "won")).toBe(once);
    expect(countMatch(once, { ...fresh(), seed: 2 }, "won").sparks).toBe(2);
  });

  it("count the totals that goals need", () => {
    const { progress } = winRun(fresh());
    expect(progress.stats).toEqual({ won: 8, firstBosses: 1, runsWon: 1, "wins.captain": 1 });
    expect(winRun(startRun(start, { kept: true })).progress.stats.carriedWins).toBe(1);
    const map = { steps: [{ places: [{ kind: "rest" as const, links: [] }] }], path: [], cleared: 0 };
    const rested = countStop(newProgress(), { ...fresh(), map }, 0);
    expect(rested.stats.rests).toBe(1);
    expect(countStop(rested, { ...fresh(), map }, 0)).toBe(rested);
    const bought = countPack(newProgress(), fresh());
    expect(countPack(bought, fresh())).toBe(bought);
  });
});

describe("unlocking", () => {
  it("needs the price, the one before and the goal", () => {
    expect(canBuy(newProgress(), unlock("life-2"))).toBe(false);
    expect(canBuy(rich(), unlock("life-3"))).toBe(false);
    expect(canBuy(rich({ owned: ["life-2", "life-3"] }), unlock("life-4"))).toBe(false);
    expect(canBuy(rich({ owned: ["life-2", "life-3"], stats: { runsWon: 1 } }), unlock("life-4"))).toBe(true);
    expect(buy(rich({ owned: ["life-2"] }), unlock("life-2")).sparks).toBe(1000);
  });

  it("adds up what is owned and on", () => {
    const progress = rich({ owned: ["life-2", "life-3", "coins-1", "coins-2"] });
    expect(perks(progress)).toMatchObject({ lives: 2, startCoins: 100 });
    expect(perks(toggle(progress, "life-3")).lives).toBe(1);
  });

  it("gives a new character", () => {
    expect(unlockedCharacters(rich({ owned: ["char-fdn"] }))).toEqual([{ id: "unlock:char-fdn", name: "Academy Graduate", sets: ["FDN"] }]);
  });
});

describe("a run with unlocks", () => {
  const card: SetCard = { set: "TRK", number: "1", name: "Card", art: "x", rarity: "rare", colors: "W", mv: 1, cost: "{W}", type: "Creature" };

  it("starts with one life, plus what was bought", () => {
    expect(fresh().lives).toBe(1);
    expect(startRun(start, { lives: 2, startCoins: 100 })).toMatchObject({ lives: 3, coins: 100 });
  });

  it("opens the shop after a loss, not before", () => {
    const run = startRun(start, { lives: 1 });
    expect(shopOpen(run)).toBe(false);
    expect(shopOpen(finishMatch(run, "lost"))).toBe(true);
  });

  it("pays more for wins and sales, and keeps that in its save", () => {
    const run: Run = { ...startRun({ ...start, pool: [{ card, count: 2 }] }, { winPay: 30, sellPay: 50 }), match: 2 };
    expect(winCoins(run)).toBe(130);
    expect(sellPrice(run, card)).toBe(38);
    expect(sell(run, card).coins).toBe(38);
    expect(parse(serialize(run))).toEqual(run);
  });

  it("lets a card be kept only after a win", () => {
    const owner = rich({ owned: ["carry-1"] });
    expect(keepSlots(owner, fresh())).toBe(0);
    expect(keepSlots(owner, finishMatch(fresh(), "won"))).toBe(1);
    expect(keepSlots(newProgress(), finishMatch(fresh(), "won"))).toBe(0);
  });
});

describe("saved progress", () => {
  it("comes back as it was, and nothing else is taken", () => {
    const progress = winRun(fresh()).progress;
    expect(parseProgress(JSON.stringify(progress))).toEqual(progress);
    for (const text of ["", "{}", "[]", serialize(fresh()), JSON.stringify({ ...progress, kept: [{}] })]) expect(parseProgress(text), text).toBeUndefined();
  });
});
