import { describe, expect, it } from "vitest";
import { loadRanking, loadSet, SETS } from "../src/run/content";
import { collect, isBasic, size } from "../src/run/deck";
import { buildDeck, buildOpponent } from "../src/run/opponent";
import { openPack, type SetCard } from "../src/run/packs";
import { seeded } from "../src/run/random";
import { finishMatch, opponentPacks, RULES, startRun, type Run } from "../src/run/run";
import { parse, serialize } from "../src/run/save";

const fresh = () => startRun({ seed: 1, character: "captain", set: "TRK", packs: [], pool: [] }, { lives: 2 });
const facing = (run: Run): Run => ({ ...run, opponent: { set: "TRK", deck: [] } });

describe("a run", () => {
  it("pays for a win and moves on to a new opponent", () => {
    const run = finishMatch(facing(fresh()), "won");
    expect(run).toMatchObject({ match: 2, coins: 100, lives: 3, status: "playing" });
    expect(run.opponent).toBeUndefined();
  });

  it("takes a life for a loss and keeps the opponent", () => {
    const before = facing(fresh());
    const run = finishMatch(before, "lost");
    expect(run).toMatchObject({ match: 1, coins: 25, lives: 2 });
    expect(run.opponent).toBe(before.opponent);
  });

  it("ends when the last life is lost", () => {
    let run = fresh();
    for (let i = 0; i < 3; i++) run = finishMatch(run, "lost");
    expect(run).toMatchObject({ lives: 0, status: "lost", coins: 75 });
    expect(finishMatch(run, "won")).toBe(run);
  });

  it("is won after the last match, with bosses paying more", () => {
    let run = fresh();
    for (let i = 0; i < RULES.matches; i++) run = finishMatch(run, "won");
    expect(run).toMatchObject({ status: "won", match: 8, coins: 1000 });
  });

  it("changes nothing when a match fails", () => {
    const run = facing(fresh());
    expect(finishMatch(run, "failed")).toBe(run);
  });
});

describe("the save", () => {
  it("brings a run back as it was", async () => {
    const set = await loadSet("TRK");
    const pack = openPack(set, seeded(1));
    const run: Run = { ...fresh(), packs: [pack], pool: [...collect(pack).values()], opponent: buildOpponent(set, await loadRanking("TRK"), 4, seeded(2)) };
    expect(parse(serialize(run))).toEqual(run);
  });

  it("refuses anything else", () => {
    for (const text of ["", "{", "null", "[]", "{}", serialize({ ...fresh(), version: 2 as 1 }), serialize({ ...fresh(), pool: [{ count: 1 } as never] })]) {
      expect(parse(text), text).toBeUndefined();
    }
  });
});

describe("an opponent's deck", () => {
  const card = (name: string, colors: string, type = "Creature — Bear", mv = 2): SetCard => ({ set: "TST", number: name, name, art: "", rarity: "common", colors, mv, cost: [...colors].map((c) => `{${c}}`).join(""), type });
  const basics = ["Plains", "Island", "Swamp", "Mountain", "Forest"].map((name) => card(name, "", `Basic Land — ${name}`, 0));
  const many = (colors: string, n: number, type?: string) => Array.from({ length: n }, (_, i) => card(`${colors}${type ?? ""}${i}`, colors, type, 1 + (i % 6)));
  const names = (deck: ReturnType<typeof buildDeck>) => [...deck.values()].filter(({ card }) => !isBasic(card)).map(({ card }) => card.name);

  it("takes the colors the ranking favours", () => {
    const pool = [...many("W", 15), ...many("U", 15), ...many("B", 15), ...many("R", 15)];
    const ranking = pool.filter((c) => c.colors === "B" || c.colors === "R").map((c) => c.name);
    const deck = buildDeck(pool, ranking, basics);
    expect(size(deck)).toBe(40);
    expect(names(deck)).toHaveLength(23);
    expect(names(deck).every((name) => /^[BR]/.test(name))).toBe(true);
  });

  it("adds a third color only when two are not enough", () => {
    const deck = buildDeck([...many("W", 10), ...many("U", 10), ...many("B", 10)], [], basics);
    expect(names(deck)).toHaveLength(23);
  });

  it("leaves room for spells that are not creatures", () => {
    const pool = [...many("G", 30), ...many("W", 10, "Instant")];
    const deck = buildDeck(pool, pool.map((c) => c.name), basics);
    expect(names(deck).filter((name) => name.includes("Instant")).length).toBeGreaterThan(0);
  });

  it("is 40 cards for every set and match, and repeats with a seed", async () => {
    for (const { code } of SETS) {
      const [set, ranking] = [await loadSet(code), await loadRanking(code)];
      for (let match = 1; match <= RULES.matches; match++) {
        const { deck } = buildOpponent(set, ranking, opponentPacks(match), seeded(match));
        expect(deck.reduce((sum, e) => sum + e.count, 0), `${code} ${match}`).toBe(40);
        expect(deck.filter((e) => !isBasic(e.card)).reduce((sum, e) => sum + e.count, 0), `${code} ${match}`).toBe(RULES.opponent.spells);
      }
      expect(buildOpponent(set, ranking, 2, seeded(5))).toEqual(buildOpponent(set, ranking, 2, seeded(5)));
    }
    expect(opponentPacks(99)).toBe(RULES.opponent.packs.at(-1));
  });
});
