import { beforeAll, describe, expect, it } from "vitest";
import { loadSet, SETS } from "../src/run/content";
import { fromEntries, cardKey, isBasic } from "../src/run/deck";
import { placeOf, visiting, type Place, type RunMap } from "../src/run/map";
import { makeMap } from "../src/run/mapmaker";
import type { CardSet } from "../src/run/packs";
import { seeded } from "../src/run/random";
import { goTo, RULES, startRun, type Run } from "../src/run/run";
import { parse, serialize } from "../src/run/save";
import { shopSets } from "../src/run/shop";
import { buyCard, copyCard, leaveStop, peddlerPrice, recruits, stockPeddler, takeRecruit } from "../src/run/stops";

let sets: CardSet[];
beforeAll(async () => {
  sets = await Promise.all(SETS.map((set) => loadSet(set.code)));
}, 120_000);

/** A run at a stop of this kind, with one of each of these cards. */
function at(place: Partial<Place> & Pick<Place, "kind">, over: Partial<Run> = {}): Run {
  const past = { kind: "past" as const, links: [0] };
  const map: RunMap = { steps: [{ match: 1, places: [past] }, { places: [{ links: [0], ...place }] }, { match: 2, places: [{ ...past, links: [] }] }], path: [0], cleared: 1 };
  const run = { ...startRun({ seed: 5, character: "captain", set: "TRK", packs: [], pool: [] }), match: 2, map, ...over };
  return goTo(run, 0);
}
const owned = (run: Run) => run.pool.reduce((sum, entry) => sum + entry.count, 0);
const saves = (run: Run) => expect(parse(serialize(run))).toEqual(JSON.parse(serialize(run)));

describe("recruits", () => {
  it("are three rares or mythics of different colours, from every set", () => {
    let mythics = 0;
    let all = 0;
    for (const set of sets) {
      for (let seed = 0; seed < 50; seed++) {
        const cards = recruits(set, seeded(seed));
        expect(cards).toHaveLength(RULES.recruit.offered);
        expect(new Set(cards.map((card) => card.colors)).size).toBe(cards.length);
        for (const card of cards) expect(["rare", "mythic"]).toContain(card.rarity);
        for (const card of cards) expect(card.set).toBe(set.code);
        mythics += cards.filter((card) => card.rarity === "mythic").length;
        all += cards.length;
      }
    }
    expect(mythics / all).toBeGreaterThan(0.08);
    expect(mythics / all).toBeLessThan(0.22);
  });

  it("are on the map from the start", async () => {
    const maps = await Promise.all(Array.from({ length: 10 }, (_, seed) => makeMap(seed)));
    const found = maps.flatMap((map) => map.steps.flatMap((step) => step.places)).filter((place) => place.kind === "recruit");
    expect(found.length).toBeGreaterThan(0);
    for (const place of found) expect(place.cards).toHaveLength(RULES.recruit.offered);
  });

  it("can be taken, one of them, or left", () => {
    const cards = recruits(sets[0]!, seeded(1));
    const run = at({ kind: "recruit", set: sets[0]!.code, cards });
    expect(visiting(run)).toBe("recruit");
    saves(run);
    const taken = takeRecruit(run, 1);
    expect(taken.pool).toEqual([{ card: cards[1], count: 1 }]);
    expect(taken.map!.cleared).toBe(2);
    expect(takeRecruit(taken, 0)).toBe(taken);
    expect(takeRecruit(run, 7)).toBe(run);
    expect(leaveStop(run)).toMatchObject({ pool: [], map: { cleared: 2 } });
  });
});

describe("a peddler", () => {
  const stocked = (over: Partial<Run> = {}) => {
    const run = at({ kind: "peddler" }, over);
    const codes = shopSets(run, SETS.map((set) => set.code));
    return { run: stockPeddler(run, codes.map((code) => sets.find((set) => set.code === code)!)), codes };
  };

  it("has 4 uncommons, 3 rares and a mythic from the sets on sale, the same each time", () => {
    const { run, codes } = stocked();
    const cards = placeOf(run)!.cards!;
    expect(cards.map((card) => card.rarity)).toEqual(["uncommon", "uncommon", "uncommon", "uncommon", "rare", "rare", "rare", "mythic"]);
    for (const card of cards) expect(codes).toContain(card.set);
    expect(new Set(cards.map((card) => card.name)).size).toBe(8);
    expect(placeOf(stocked().run)!.cards).toEqual(cards);
    saves(run);
  });

  it("sells each once, for coins, and the stop lasts until it is left", () => {
    const { run } = stocked({ coins: 130 });
    const [first, , , , rare] = placeOf(run)!.cards!;
    const one = buyCard(run, 4);
    expect(one).toMatchObject({ coins: 130 - peddlerPrice(rare!), pool: [{ card: rare, count: 1 }], map: { cleared: 1 } });
    expect(buyCard(one, 4)).toBe(one);
    const two = buyCard(one, 0);
    expect(two.coins).toBe(0);
    expect(owned(two)).toBe(2);
    expect(two.pool[1]!.card).toEqual(first);
    expect(buyCard(two, 1)).toBe(two);
    saves(two);
    expect(leaveStop(two).map!.cleared).toBe(2);
  });
});

describe("a mirror", () => {
  it("copies one card the player owns, but no basic land or card still sealed", () => {
    const [card, sealed] = recruits(sets[0]!, seeded(2));
    const basic = sets[0]!.basics[0]!;
    expect(isBasic(basic)).toBe(true);
    const run = at({ kind: "mirror" }, { pool: [card!, sealed!, basic].map((card) => ({ card, count: 1 })), packs: [[sealed!]] });
    expect(copyCard(run, basic)).toBe(run);
    expect(copyCard(run, sealed!)).toBe(run);
    const copied = copyCard(run, card!);
    expect(fromEntries(copied.pool).get(cardKey(card!))!.count).toBe(2);
    expect(copied.map!.cleared).toBe(2);
    expect(copyCard(copied, card!)).toBe(copied);
  });
});
