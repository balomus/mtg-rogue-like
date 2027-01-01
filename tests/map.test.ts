import { beforeAll, describe, expect, it } from "vitest";
import { BUILT_IN, SETS } from "../src/run/content";
import { size, fromEntries } from "../src/run/deck";
import { choices, destinations, isBonus, placeOf, settle, type Place, type RunMap } from "../src/run/map";
import { drawRoutes, makeMap } from "../src/run/mapmaker";
import { checkPack } from "../src/run/pack";
import { leaveStop } from "../src/run/stops";
import { seeded } from "../src/run/random";
import { parseMatch } from "../src/run/resume";
import { finishMatch, goTo, RULES, startRun, takeTreasure, travel, type Run } from "../src/run/run";
import { importSave, parse, serialize } from "../src/run/save";
import { shopOpen } from "../src/run/shop";

const fresh = (map?: RunMap): Run => ({ ...startRun({ seed: 1, character: "captain", set: "TRK", packs: [], pool: [] }, { lives: 2 }), ...(map && { map }) });
const codes = SETS.map((set) => set.code);

/** Every way from the first step to the last. */
function paths({ steps }: RunMap): number[][] {
  const from = (step: number, at: number): number[][] => (step === steps.length - 1 ? [[at]] : steps[step]!.places[at]!.links.flatMap((to) => from(step + 1, to).map((rest) => [at, ...rest])));
  return steps[0]!.places.flatMap((_, at) => from(0, at));
}

/** Plays a run to its end, always winning, taking each step's place by `choose`. */
function play(run: Run, choose: (options: number[], run: Run) => number): Run {
  while (run.status === "playing") {
    run = goTo(run, choose(choices(run), run));
    if (placeOf(run)?.kind === "treasure") run = takeTreasure(run, "packs");
    run = leaveStop(run);
    if (run.opponent) run = finishMatch(run, "won");
    expect(parse(serialize(run))).toEqual(JSON.parse(serialize(run)));
  }
  return run;
}

let maps: RunMap[];
beforeAll(async () => {
  maps = await Promise.all(Array.from({ length: 60 }, (_, seed) => makeMap(seed)));
}, 120_000);

describe("a map", () => {
  it("has eight matches on every route, with 1 to 3 stops and at most one rest in each act", () => {
    const counts = new Set<number>();
    for (const map of maps) {
      expect(map.steps.map((step) => step.match)).toEqual([1, undefined, 2, undefined, 3, undefined, 4, 5, undefined, 6, undefined, 7, undefined, 8]);
      for (const path of paths(map)) {
        const kinds = path.map((at, step) => map.steps[step]!.places[at]!.kind);
        expect(kinds.filter((kind) => ["match", "hard", "boss"].includes(kind))).toHaveLength(8);
        expect([kinds[6], kinds[13]]).toEqual(["boss", "boss"]);
        for (const act of [kinds.slice(0, 6), kinds.slice(7, 13)]) {
          const stops = act.filter((kind, i) => i % 2 === 1 && kind !== "pass");
          counts.add(stops.length);
          expect(stops.filter((kind) => kind === "rest").length).toBeLessThanOrEqual(1);
          expect(stops.filter((kind) => kind === "mirror").length).toBeLessThanOrEqual(1);
        }
      }
    }
    expect([...counts].sort()).toEqual([1, 2, 3]);
  });

  it("draws routes that cross nowhere, fork two ways at most and leave no place out of reach", () => {
    let widest = 0;
    for (const [lanes, fewest] of [[6, 2], [4, 4], [3, 1], [1, 1]] as const) {
      for (let seed = 0; seed < 100; seed++) {
        const { rows, links } = drawRoutes(6, lanes, fewest, seeded(seed));
        for (const column of rows) {
          expect(column.length).toBeGreaterThanOrEqual(fewest);
          expect(column.length).toBeLessThanOrEqual(lanes);
          widest = Math.max(widest, column.length);
        }
        links.forEach((column, c) => {
          expect(column.every((list) => list.length === 1 || list.length === 2)).toBe(true);
          expect(new Set(column.flat()).size).toBe(rows[c + 1]!.length);
          column.slice(1).forEach((list, i) => expect(Math.min(...list)).toBeGreaterThanOrEqual(Math.max(...column[i]!)));
        });
      }
    }
    expect(widest).toBe(6);
  });

  it("has different sets in a step, and some hard matches, none of them the first", () => {
    let hard = 0;
    let matches = 0;
    for (const { steps } of maps) {
      for (const { match, places } of steps) {
        if (!match) continue;
        expect(new Set(places.map((place) => place.opponent!.set)).size).toBe(places.length);
        for (const { opponent } of places) {
          expect(size(fromEntries(opponent!.deck))).toBeGreaterThanOrEqual(40);
          expect(opponent!.deck.some(({ card }) => card.art === opponent!.art)).toBe(true);
        }
        const found = places.filter((place) => place.kind === "hard").length;
        if (match === 1) expect(found).toBe(0);
        else if (places[0]!.kind !== "boss") (hard += found), (matches += places.length);
      }
    }
    expect(hard / matches).toBeGreaterThan(0.15);
    expect(hard / matches).toBeLessThan(0.25);
  });

  it("holds every kind of stop and every outcome, and is the same for the same seed", async () => {
    const places = maps.flatMap((map) => map.steps.flatMap((step) => step.places));
    expect(new Set(places.map((place) => place.kind)).size).toBe(10);
    expect(new Set(places.map((place) => place.outcome)).size).toBe(5);
    for (const place of places.filter((p) => p.kind === "treasure")) expect(place.packs).toHaveLength(RULES.map.treasurePacks);
    expect(await makeMap(7)).toEqual(maps[7]);
  });

  it("follows a content pack's settings", async () => {
    const rules = { ...RULES, matches: 3, bosses: [], map: { ...RULES.map, stops: [1, 3, 9], fewest: 4, most: 2, hardChance: 0 } };
    const map = await makeMap(1, rules);
    expect(map.steps.map((step) => step.match)).toEqual([1, undefined, 2, 3]);
    expect(map.steps.every((step) => step.places.length === 4)).toBe(true);
    const problems = async (run: unknown) => (await checkPack(JSON.stringify({ name: "p", run }), BUILT_IN, () => Promise.reject(new Error("none")))).problems;
    expect(await problems({ map: { stops: [], mystery: { match: 0 } }, coins: { hardWin: 1 } })).toEqual([]);
    expect(await problems({ map: { fewest: 0 } })).toHaveLength(1);
  });
});

describe("a run on the map", () => {
  it("can be won along any side, and saved at every step", { timeout: 60_000 }, () => {
    for (const map of maps.slice(0, 20)) {
      for (const choose of [(o: number[]) => o[0]!, (o: number[]) => o.at(-1)!]) {
        const run = play(fresh(map), choose);
        expect(run).toMatchObject({ status: "won", match: 8 });
        expect(run.map!.cleared).toBe(14);
        expect(run.lives).toBeLessThanOrEqual(9);
      }
    }
  });

  it("only goes to places that can be reached, and for good", () => {
    const run = fresh(maps[0]);
    expect(goTo(run, 9)).toBe(run);
    const there = goTo(run, 0);
    expect(there.opponent).toBe(maps[0]!.steps[0]!.places[0]!.opponent);
    expect(choices(there)).toEqual([]);
    expect(goTo(there, 1)).toBe(there);
    const lost = finishMatch(there, "lost");
    expect(lost).toMatchObject({ lives: 2, coins: 25, match: 1, opponent: there.opponent });
    expect(choices(finishMatch(lost, "won"))).toEqual(maps[0]!.steps[0]!.places[0]!.links);
  });

  it("goes past a column of stops to the match beyond it", () => {
    const map = structuredClone(maps[0]!);
    const gap: Place = { kind: "pass", links: [0] };
    map.steps[0]!.places[0]!.links = [0];
    map.steps[1]!.places[0] = gap;
    const run = finishMatch(goTo(fresh(map), 0), "won");
    expect(destinations(run)).toEqual([{ step: 2, at: 0, via: 0 }]);
    const there = travel(run, destinations(run)[0]!);
    expect(there).toMatchObject({ match: 2, lives: run.lives, coins: run.coins, map: { path: [0, 0, 0], cleared: 2 } });
    expect(there.opponent).toBe(map.steps[2]!.places[0]!.opponent);
  });

  /** A run about to choose the first stop, where the place reached is this one. */
  const before = (place: Partial<Place>): Run => {
    const map = structuredClone(maps[0]!);
    map.steps[1]!.places = [{ ...map.steps[1]!.places[0]!, opponent: undefined, outcome: undefined, packs: undefined, set: undefined, ...place }];
    map.steps[0]!.places.forEach((p) => (p.links = [0]));
    const run = finishMatch(goTo(fresh(map), 0), "won");
    return { ...run, coins: 0 };
  };
  const pack = () => maps.flatMap((m) => m.steps.flatMap((s) => s.places)).find((p) => p.kind === "treasure")!;

  it("gives what a stop has", () => {
    expect(goTo(before({ kind: "rest" }), 0)).toMatchObject({ lives: 4, match: 2, map: { cleared: 2 } });
    expect(goTo(before({ kind: "mystery", outcome: "life" }), 0)).toMatchObject({ lives: 4 });
    expect(goTo(before({ kind: "mystery", outcome: "coins" }), 0)).toMatchObject({ coins: 100, map: { cleared: 2 } });
    const { packs, set } = pack();
    const found = goTo(before({ kind: "mystery", outcome: "pack", packs: [packs![0]!], set }), 0);
    expect(found).toMatchObject({ packs: [packs![0]], bought: [set], opened: 0, map: { cleared: 2 } });

    const at = goTo(before({ kind: "treasure", packs, set }), 0);
    expect(at).toMatchObject({ coins: 0, map: { cleared: 1 } });
    expect(choices(at)).toEqual([]);
    expect(takeTreasure(at, "coins")).toMatchObject({ coins: 150, packs: [], map: { cleared: 2 } });
    const taken = takeTreasure(at, "packs");
    expect(taken).toMatchObject({ coins: 0, packs, bought: [set, set] });
    expect(taken.pool.reduce((sum, entry) => sum + entry.count, 0)).toBe(packs!.flat().length);
    expect(takeTreasure(taken, "coins")).toBe(taken);
  });

  it("plays a bonus match once, for coins and no life", () => {
    const { opponent } = maps[0]!.steps[0]!.places[0]!;
    const at = goTo(before({ kind: "mystery", outcome: "match", opponent }), 0);
    expect(isBonus(at)).toBe(true);
    expect(at.opponent).toEqual(opponent);
    expect(shopOpen(at)).toBe(true);
    expect(finishMatch(at, "won")).toMatchObject({ coins: 150, lives: 3, match: 2, map: { cleared: 2 } });
    const lost = finishMatch({ ...at, lives: 1 }, "lost");
    expect(lost).toMatchObject({ coins: 0, lives: 1, match: 2, status: "playing", map: { cleared: 2 } });
    expect(lost.opponent).toBeUndefined();
    expect(finishMatch(at, "failed")).toBe(at);
  });

  it("pays more for a hard match", () => {
    const map = structuredClone(maps[0]!);
    map.steps[0]!.places[0]!.kind = "hard";
    expect(finishMatch(goTo(fresh(map), 0), "won").coins).toBe(175);
  });

  it("tells a bonus match in progress from the match after it", () => {
    const { opponent } = maps[0]!.steps[0]!.places[0]!;
    const at = goTo(before({ kind: "mystery", outcome: "match", opponent }), 0);
    const saved = (step?: number) => JSON.stringify({ version: 1, engine: "x", run: { seed: 1, match: 2, lives: 3, step }, decks: { player: { cards: [] }, opponent: { cards: [] } }, seed: 2, answers: [], checks: [] });
    expect(parseMatch(saved(1), at)).toBeDefined();
    const after = finishMatch(at, "won");
    expect(parseMatch(saved(1), goTo(after, choices(after)[0]!))).toBeUndefined();
    // One saved before there was a map.
    expect(parseMatch(saved(), at)).toBeDefined();
  });
});

describe("a run from before the map", () => {
  const opponent = { set: "TRK", deck: [] };

  it("keeps its match and opponent, and goes on from there to the end", { timeout: 60_000 }, () => {
    for (const map of maps.slice(0, 5)) {
      for (let match = 1; match <= 8; match++) {
        for (const facing of [undefined, opponent]) {
          const old = parse(serialize({ ...fresh(), match, opponent: facing }))!;
          expect(old.map).toBeUndefined();
          const run = settle({ ...old, map });
          expect(run).toMatchObject({ match, lives: 3 });
          expect(run.opponent).toEqual(facing);
          if (facing) expect(run.map!.steps[run.map!.cleared]!.match).toBe(match);
          else expect(choices(run).length).toBeGreaterThan(0);
          expect(settle(run)).toEqual(run);
          expect(parse(serialize(run))).toEqual(JSON.parse(serialize(run)));
          const now = facing ? finishMatch(run, "won") : run;
          expect(play(now, (options) => options[0]!).status).toBe("won");
        }
      }
    }
  });

  it("catches up after the old version played on", () => {
    // The old version keeps the map as it was, and moves only the match and the opponent.
    for (const map of maps.slice(0, 20)) {
      const there = goTo(fresh(map), 0);
      for (const match of [2, 3, 5]) {
        const run = parse(serialize({ ...there, match, opponent }))!;
        expect(run.map!.steps[run.map!.cleared]!.match).toBe(match);
        expect(placeOf(run)!.opponent).toEqual(opponent);
      }
    }
  });

  it("goes by its own map when the settings have changed", async () => {
    const short = await makeMap(1, { ...RULES, matches: 5, bosses: [2] });
    const run = play(fresh(short), (options) => options[0]!);
    expect(run).toMatchObject({ status: "won", match: 5 });
    expect(finishMatch(goTo({ ...fresh(short), match: 1 }, 0), "won").coins).toBe(100);
    // Further on than the map goes: every match there is has been won.
    expect(settle({ ...fresh(), match: 7, opponent, map: short }).status).toBe("won");
  });

  it("refuses a damaged map, and one with a set the game lacks", () => {
    const run = goTo(fresh(maps[0]), 0);
    const broken = (change: (map: any) => void) => {
      const copy = structuredClone(run);
      change(copy.map);
      return serialize(copy);
    };
    for (const change of [
      (m: any) => (m.steps = []),
      (m: any) => (m.steps[0].places[0].links = [7]),
      (m: any) => (m.steps[0].places[0].links = []),
      (m: any) => delete m.steps[2].places[0].opponent,
      (m: any) => (m.steps[0].places[0].kind = "shop"),
      (m: any) => (m.path = [9]),
      (m: any) => (m.cleared = 5),
    ]) expect(parse(broken(change)), String(change)).toBeUndefined();
    expect(importSave(serialize(run), undefined, codes)).toHaveProperty("run");
    expect(importSave(broken((m) => (m.steps[2].places[0].opponent.set = "XYZ")), undefined, codes)).toHaveProperty("problem");
  });
});
