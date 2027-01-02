import { describe, expect, it } from "vitest";
import { BOSSES, CHARACTERS, RULES, SETS } from "../src/run/content";
import { makeMap, without } from "../src/run/mapmaker";
import type { SetCard } from "../src/run/packs";
import { finishMatch, startRun, winCoins, type Run } from "../src/run/run";
import { parse, serialize } from "../src/run/save";
import { sell, sellPrice, shopOpen } from "../src/run/shop";
import { add, carry, countCards, countMatch, countPack, countStop, dismiss, goals, holdCoins, locked, newProgress, parseProgress, perks, toggle, unlockedCharacters, UNLOCKS, type Progress } from "../src/run/unlocks";

const start = { seed: 1, character: "captain", set: "TRK", packs: [], pool: [] };
const fresh = () => startRun(start);
const owning = (...owned: string[]): Progress => ({ ...newProgress(), owned });

/** Counts and plays a run of wins to the end. */
function winRun(run: Run, progress = newProgress()) {
  while (run.status === "playing") {
    progress = countMatch(progress, run, "won");
    run = finishMatch(run, "won");
  }
  return { run, progress };
}

describe("the list of goals", () => {
  it("is in order", () => {
    const ids = UNLOCKS.map((u) => u.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const u of UNLOCKS) {
      expect(u.goal.count, u.id).toBeGreaterThan(0);
      expect([u.coins, u.effect, u.sets, u.stop, u.boss].filter(Boolean), u.id).toHaveLength(1);
      if (u.after) expect(ids.indexOf(u.after), u.id).toBeGreaterThanOrEqual(0);
      if (u.boss) expect(BOSSES.map((b) => b.name)).toContain(u.boss);
      if (u.stop) expect(Object.keys(RULES.map.stopWeights)).toContain(u.stop);
      if (u.goal.stat.startsWith("boss.")) expect(BOSSES.map((b) => b.name)).toContain(u.goal.stat.slice(5));
    }
    const wanted = UNLOCKS.map((u) => `${u.goal.stat} ${u.goal.count}`);
    expect(new Set(wanted).size).toBe(wanted.length);
  });

  it("needs nothing that is still locked", () => {
    const needs = (id: string): string[] => {
      const u = UNLOCKS.find((other) => other.id === id)!;
      return [id, ...(u.after ? needs(u.after) : [])];
    };
    for (const u of UNLOCKS) {
      // A goal about a boss that starts locked comes after whatever unlocks it.
      const source = UNLOCKS.find((other) => other.boss && u.goal.stat === `boss.${other.boss}`);
      if (source) expect(needs(u.id)).toContain(source.id);
      for (const [stat, stop] of [["bonusWon", "mystery"], ["recruits", "recruit"], ["peddled", "peddler"], ["copies", "mirror"]]) {
        if (u.goal.stat === stat) expect(needs(u.id), u.id).toContain(`stop-${stop}`);
      }
    }
  });

  it("has a character for every set without one", () => {
    const taken = [...CHARACTERS.flatMap((c) => c.sets), ...UNLOCKS.flatMap((u) => (u.sets?.length === 1 ? u.sets : []))];
    expect(taken.sort()).toEqual(SETS.map((s) => s.code).sort());
  });

  it("shows what can be worked on, the closest first", () => {
    const ids = goals(add(newProgress(), { damage: 60 })).map((u) => u.id);
    // A later step of a chain is not listed until the one before it is done.
    expect(ids[0]).toBe("pay-1");
    expect(ids).not.toContain("life-3");
  });
});

describe("meeting a goal", () => {
  it("gives the reward at once, and tells of it once", () => {
    const progress = countMatch(newProgress(), fresh(), "won");
    expect(progress.owned).toEqual(["stop-recruit"]);
    expect(progress.news).toEqual(["stop-recruit"]);
    expect(dismiss(progress).news).toEqual([]);
    expect(add(progress, { won: 1 }).news).toEqual(["stop-recruit"]);
  });

  it("gives at once what was met before it could be seen", () => {
    expect(add(newProgress(), { won: 10 }).owned).toEqual(["stop-recruit", "life-2", "life-3"]);
    expect(holdCoins(owning("stop-peddler"), 1500).owned).toContain("char-fin");
    expect(holdCoins(newProgress(), 1500).owned).toEqual([]);
  });

  it("is given on loading, for a goal met before it was listed", () => {
    const saved = JSON.stringify({ ...newProgress(), stats: { won: 1 } });
    expect(parseProgress(saved)!.news).toEqual(["stop-recruit"]);
  });

  it("counts a match once, and what was done in it however it ended", () => {
    const lost = countMatch(newProgress(), fresh(), "lost", { "spells.U": 3, kills: 2 });
    expect(lost.stats).toEqual({ "spells.U": 3, kills: 2, played: 1 });
    expect(countMatch(lost, fresh(), "lost", { kills: 2 })).toBe(lost);
    // Tried again at the same place, with a life fewer.
    expect(countMatch(lost, { ...fresh(), lives: 0 }, "lost", { kills: 2 }).stats.kills).toBe(4);
    expect(countMatch(lost, fresh(), "failed", { kills: 9 })).toBe(lost);
  });

  it("counts the totals a won run brings", () => {
    const { progress } = winRun(fresh());
    expect(progress.stats).toEqual({ played: 8, won: 8, "actBosses.1": 1, "actBosses.2": 1, runsWon: 1, "wins.captain": 1 });
    expect(winRun(startRun(start, { kept: true })).progress.stats.carriedWins).toBe(1);
  });

  it("counts stops, packs, and reaching a boss by its act", () => {
    const map = (kind: "rest" | "boss") => ({ steps: [{ places: [{ kind, links: [] }] }], path: [], cleared: 0 });
    const rested = countStop(newProgress(), { ...fresh(), map: map("rest") }, 0);
    expect(rested.stats.rests).toBe(1);
    expect(countStop(rested, { ...fresh(), map: map("rest") }, 0)).toBe(rested);
    expect(countStop(newProgress(), { ...fresh(), map: map("boss") }, 0).stats["reached.1"]).toBe(1);
    const bought = countPack(newProgress(), fresh());
    expect(countPack(bought, fresh())).toBe(bought);
  });
});

describe("what is locked", () => {
  it("is left off a new run's map until unlocked", async () => {
    const shut = locked(newProgress());
    expect(shut.stops.sort()).toEqual(["mirror", "mystery", "peddler", "recruit"]);
    expect(shut.bosses).toHaveLength(4);
    expect(locked(owning("stop-recruit")).stops).not.toContain("recruit");
    const { rules, bosses } = without(shut);
    expect(bosses).toHaveLength(BOSSES.length - 4);
    for (let seed = 1; seed <= 15; seed++) {
      const places = (await makeMap(seed, rules, bosses)).steps.flatMap((step) => step.places);
      expect(places.filter((p) => shut.stops.includes(p.kind))).toEqual([]);
      expect(places.filter((p) => shut.bosses.includes(p.opponent?.name ?? ""))).toEqual([]);
    }
  }, 30_000);

  it("adds up the upgrades that are owned and on", () => {
    const progress = owning("life-2", "life-3", "coins-1", "coins-2");
    expect(perks(progress)).toMatchObject({ lives: 2, startCoins: 100 });
    expect(perks(toggle(progress, "life-3")).lives).toBe(1);
  });

  it("gives a new character", () => {
    expect(unlockedCharacters(owning("mix-dojo"))).toEqual([{ id: "unlock:mix-dojo", name: "Dojo Master", sets: ["TLA", "TMT"] }]);
  });
});

describe("a run with unlocks", () => {
  const card: SetCard = { set: "TRK", number: "1", name: "Card", art: "x", rarity: "rare", colors: "W", mv: 1, cost: "{W}", type: "Creature" };

  it("starts with one life, plus what was unlocked", () => {
    expect(fresh().lives).toBe(1);
    expect(startRun(start, { lives: 2, startCoins: 100 })).toMatchObject({ lives: 3, coins: 100 });
  });

  it("opens the shop after a loss, not before", () => {
    const run = startRun(start, { lives: 1 });
    expect(shopOpen(run)).toBe(false);
    expect(shopOpen(finishMatch(run, "lost"))).toBe(true);
  });

  it("pays more for wins and sales, and keeps that in its save", () => {
    const run: Run = { ...startRun({ ...start, pool: [{ card, count: 2 }] }, { winPay: 30, sellPay: 50, locked: locked(newProgress()) }), match: 2 };
    expect(winCoins(run)).toBe(130);
    expect(sellPrice(run, card)).toBe(38);
    expect(sell(run, card).coins).toBe(38);
    expect(parse(serialize(run))).toEqual(run);
  });
});

describe("saved progress", () => {
  it("comes back as it was, and nothing else is taken", () => {
    const progress = winRun(fresh()).progress;
    expect(parseProgress(JSON.stringify(progress))).toEqual(progress);
    const old = JSON.stringify({ version: 1, sparks: 5, owned: ["life-2"], off: [], stats: {}, counted: [], kept: [] });
    for (const text of ["", "{}", "[]", old, serialize(fresh()), JSON.stringify({ ...progress, kept: [{}] })]) expect(parseProgress(text), text).toBeUndefined();
  });
});

describe("goals that pay coins", () => {
  it("owes the coins of each one met", () => {
    const progress = add(newProgress(), { played: 100 });
    expect(progress.owned).toEqual(["matches-1", "matches-2"]);
    expect(progress.coins).toBe(150);
  });

  it("keeps the best of a match, not the sum", () => {
    const progress = add(add(newProgress(), { "best.attackers": 9 }), { "best.attackers": 8 });
    expect(progress.stats["best.attackers"]).toBe(9);
    expect(progress.owned).not.toContain("wide");
  });

  it("shows a set's goals once a character opens that set", () => {
    const ids = (progress: Progress) => goals(progress).map((unlock) => unlock.id);
    expect(ids(newProgress())).toContain("conquer-TRK");
    expect(ids(newProgress())).not.toContain("conquer-FIN");
    expect(ids(owning("char-fin"))).toContain("conquer-FIN");
    expect(ids(newProgress())).not.toContain("playset-TRK");
    expect(ids(owning("collect-TRK"))).toContain("playset-TRK");
  });

  it("collects each card once however often the run is looked at, up to four", () => {
    const card = { set: "TRK", number: "1", name: "A", art: "a", rarity: "common", colors: "W", mv: 1, cost: "{W}", type: "Creature" };
    let progress = countCards(newProgress(), 1, [{ card, count: 2 }]);
    progress = countCards(progress, 1, [{ card, count: 2 }]);
    // Sold and found again is not another copy.
    progress = countCards(countCards(progress, 1, []), 1, [{ card, count: 1 }]);
    expect(progress.stats).toMatchObject({ "collected.TRK": 1, "playsets.TRK": 2 });
    progress = countCards(progress, 2, [{ card, count: 3 }]);
    expect(progress.stats).toMatchObject({ "collected.TRK": 1, "playsets.TRK": 4 });
  });

  it("does not count a kept card again, nor an earlier save loaded later", () => {
    const card = { set: "TRK", number: "1", name: "A", art: "a", rarity: "common", colors: "W", mv: 1, cost: "{W}", type: "Creature" };
    let progress = countCards(newProgress(), 1, [{ card, count: 1 }]);
    progress = countCards(carry(progress, 2, [card]), 2, [{ card, count: 1 }]);
    progress = countCards(progress, 1, [{ card, count: 1 }]);
    expect(progress.stats["playsets.TRK"]).toBe(1);
  });

  it("counts a set's win by the cards played, basic lands aside", () => {
    const deck = [{ name: "A", set: "TRK", count: 19 }, { name: "Forest", set: "TRK", count: 17 }];
    expect(countMatch(newProgress(), fresh(), "won", {}, deck).stats["setWins.TRK"]).toBeUndefined();
    expect(countMatch(newProgress(), fresh(), "won", {}, [{ name: "A", set: "TRK", count: 20 }]).stats["setWins.TRK"]).toBe(1);
  });
});

