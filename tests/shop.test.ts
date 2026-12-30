import { describe, expect, it } from "vitest";
import { loadSet, SETS } from "../src/run/content";
import { collect, size } from "../src/run/deck";
import type { SetCard } from "../src/run/packs";
import { finishMatch, startRun, type Run } from "../src/run/run";
import { parse, serialize } from "../src/run/save";
import { buyPack, extras, packSet, sell, sellable, sellExtras, shopOpen, shopSets } from "../src/run/shop";

const card = (number: string, rarity = "common", type = "Creature", name = `Card ${number}`): SetCard => ({ set: "TRK", number, name, art: "x", rarity, colors: "W", mv: 1, cost: "{W}", type });
const fresh = () => startRun({ seed: 1, character: "captain", set: "TRK", packs: [], pool: [] });
/** A run after one loss, which opens the shop. */
const shopping = (changes: Partial<Run> = {}): Run => ({ ...finishMatch(fresh(), "lost"), coins: 250, ...changes });
const codes = SETS.map((set) => set.code);

describe("the shop", () => {
  it("opens after a match is won or lost, until the run ends", () => {
    expect(shopOpen(fresh())).toBe(false);
    expect(shopOpen(finishMatch(fresh(), "failed"))).toBe(false);
    expect(shopOpen(finishMatch(fresh(), "won"))).toBe(true);
    expect(shopOpen(finishMatch(fresh(), "lost"))).toBe(true);
    expect(shopOpen({ ...shopping(), status: "lost" })).toBe(false);
  });

  it("sells the character's set and two others, which change only after a win", () => {
    for (let seed = 0; seed < 20; seed++) {
      let run: Run = { ...fresh(), seed };
      for (let win = 0; win < 7; win++) {
        const now = shopSets(run, codes);
        expect(now[0]).toBe("TRK");
        expect(new Set(now).size).toBe(3);
        expect(shopSets(finishMatch(run, "lost"), codes)).toEqual(now);
        const next = finishMatch(run, "won");
        expect(shopSets(next, codes).slice(1).filter((code) => now.includes(code))).toEqual([]);
        run = next;
      }
    }
  });

  it("sells a pack for coins, the same one after a reload", async () => {
    const set = await loadSet("FRA");
    const before = shopping();
    const run = buyPack(before, set);
    expect(run).toMatchObject({ coins: 150, opened: 0, bought: ["FRA"] });
    expect(size(collect(run.packs[0]!))).toBe(run.pool.reduce((sum, entry) => sum + entry.count, 0));
    expect(buyPack(parse(serialize(before))!, set).packs).toEqual(run.packs);
    const two = buyPack(run, set);
    expect(two.packs[1]).not.toEqual(two.packs[0]);
    expect(parse(serialize(two))).toEqual(two);
    expect(buyPack(two, set)).toBe(two);
    expect(buyPack({ ...fresh(), coins: 500 }, set).packs).toEqual([]);
  });

  it("knows the set of every pack", () => {
    const run = shopping({ packs: [[], [], []], bought: ["FRA"] });
    expect([0, 1, 2].map((at) => packSet(run, at))).toEqual(["TRK", "TRK", "FRA"]);
  });

  it("loads a save from before the shop, and refuses a broken list of sets", () => {
    expect(parse(serialize(fresh()))?.bought).toBeUndefined();
    expect(parse(serialize({ ...fresh(), bought: [1] as never }))).toBeUndefined();
  });

  it("pays by rarity, and takes a sold card out of the deck", () => {
    const rare = card("1", "rare");
    const run = shopping({ pool: [{ card: rare, count: 2 }], picks: [{ card: rare, count: 2 }] });
    const after = sell(run, rare);
    expect(after).toMatchObject({ coins: 275, pool: [{ count: 1 }], picks: [{ count: 1 }] });
    const none = sell(after, rare, 5);
    expect(none).toMatchObject({ coins: 300, pool: [], picks: [] });
    expect(sell(none, rare)).toBe(none);
  });

  it("does not sell basic lands or cards in a sealed pack", () => {
    const basic = card("2", "common", "Basic Land — Plains", "Plains");
    const sealed = card("3", "mythic");
    const run = shopping({ pool: [{ card: basic, count: 3 }, { card: sealed, count: 2 }], packs: [[sealed]], opened: 0 });
    expect(sell(run, basic)).toBe(run);
    expect(sellable(run).get("TRK:3")?.count).toBe(1);
    expect(sell(run, sealed, 2)).toMatchObject({ coins: 300, pool: [{ count: 3 }, { count: 1 }] });
  });

  it("sells extras beyond four of a name, but none from the deck", () => {
    const one = card("4", "common", "Creature", "Bear");
    const other = card("5", "uncommon", "Creature", "Bear");
    const run = shopping({ pool: [{ card: one, count: 4 }, { card: other, count: 3 }], picks: [{ card: one, count: 3 }] });
    expect(extras(run)).toEqual([{ card: one, count: 1 }, { card: other, count: 2 }]);
    expect(sellExtras(run)).toMatchObject({ coins: 262, pool: [{ count: 3 }, { count: 1 }], picks: [{ count: 3 }] });
    const decked = shopping({ pool: [{ card: one, count: 6 }], picks: [{ card: one, count: 6 }] });
    expect(sellExtras(decked)).toBe(decked);
  });
});
