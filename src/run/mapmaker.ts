// Draws a run's map from its seed: the steps, the paths between them, and who or what is at each place.
import { bossOpponent, chooseBoss } from "./boss";
import { BOSSES, loadRanking, loadSet, RULES, SETS } from "./content";
import { isLand, type Entry } from "./deck";
import { OUTCOMES, type Place, type RunMap, type Step } from "./map";
import { recruits } from "./stops";
import { buildOpponent } from "./opponent";
import { openPack, pick } from "./packs";
import { seeded, type Random } from "./random";
import { opponentPacks } from "./run";

const STOPS = ["treasure", "mystery", "rest", "recruit", "peddler", "mirror"] as const;
type Stop = (typeof STOPS)[number];

function shuffled<T>(list: readonly T[], random: Random): T[] {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [next[i], next[j]] = [next[j]!, next[i]!];
  }
  return next;
}

/**
 * Routes across some columns, in rows: each goes straight on or a row up or down, none cross,
 * and a place leads to 1 or 2 others. Every column has at least `fewest` places.
 */
export function drawRoutes(columns: number, lanes: number, fewest: number, random: Random) {
  // One start is shared, so that two routes can set out from it and part.
  const starts = Math.max(fewest, lanes - 1);
  for (let tries = 0; ; tries++) {
    // Settings that leave no room to turn end up with straight routes.
    const straight = tries >= 100;
    const rows = Array.from({ length: columns }, () => new Set<number>());
    const on = Array.from({ length: columns - 1 }, () => new Map<number, Set<number>>());
    const own = shuffled([...Array(lanes).keys()], random).slice(0, starts);
    if (starts < lanes) own.push(own[Math.floor(random() * own.length)]!);
    for (const start of own) {
      let row = start;
      rows[0]!.add(row);
      on.forEach((links, column) => {
        const turn = random();
        let to = straight ? row : Math.max(0, Math.min(lanes - 1, row + (turn < 0.25 ? -1 : turn < 0.75 ? 0 : 1)));
        for (const [a, ends] of links) for (const b of ends) if ((a < row && b > to) || (a > row && b < to)) to = b;
        const out = links.get(row) ?? new Set<number>();
        if (out.size === 2 && !out.has(to)) to = [...out].reduce((x, y) => (Math.abs(y - to) < Math.abs(x - to) ? y : x));
        links.set(row, out.add(to));
        rows[column + 1]!.add(to);
        row = to;
      });
    }
    if (!straight && rows.some((column) => column.size < fewest)) continue;
    const sorted = rows.map((column) => [...column].sort((a, b) => a - b));
    const links = on.map((ways, column) => sorted[column]!.map((row) => [...ways.get(row)!].sort((a, b) => a - b).map((to) => sorted[column + 1]!.indexOf(to))));
    return { rows: sorted, links };
  }
}

/** The most of something found on any route up to each place, or on from it, itself left out. */
function most(columns: Place[][], count: (place: Place) => number, onwards = false) {
  const found = new Map<Place, number>();
  const order = columns.map((_, i) => i);
  if (onwards) order.reverse();
  for (const i of order) {
    for (const [at, place] of columns[i]!.entries()) {
      // An act's last places lead to its boss, which is not among these columns.
      const near = onwards ? (i + 1 < columns.length ? place.links.map((to) => columns[i + 1]![to]!) : []) : (columns[i - 1]?.filter((from) => from.links.includes(at)) ?? []);
      found.set(place, Math.max(0, ...near.map((other) => found.get(other)! + count(other))));
    }
  }
  return found;
}

/** A route across these columns that meets no stop, if there is one. */
function stopless(columns: Place[][], isStop: boolean[]): Place[] | undefined {
  const best = new Map<Place, { stops: number; way: Place[] }>();
  for (let i = columns.length - 1; i >= 0; i--) {
    for (const place of columns[i]!) {
      const on = i + 1 < columns.length ? place.links.map((to) => best.get(columns[i + 1]![to]!)!) : [];
      const next = on.sort((a, b) => a.stops - b.stops)[0] ?? { stops: 0, way: [] };
      best.set(place, { stops: next.stops + (isStop[i] && place.kind !== "pass" ? 1 : 0), way: [place, ...next.way] });
    }
  }
  return columns[0]!.map((place) => best.get(place)!).find((route) => route.stops === 0)?.way;
}

/** The highest ranked spell of a deck, whose art stands for it. */
const bestArt = (deck: Entry[], ranking: string[]) => {
  const place = ({ card }: Entry) => (ranking.indexOf(card.name) + ranking.length + 1) % (ranking.length + 1);
  return deck.filter(({ card }) => !isLand(card)).sort((a, b) => place(a) - place(b))[0]?.card.art;
};

/** The settings and bosses for a run that goes without some stops and bosses. */
export function without(locked: { stops: string[]; bosses: string[] } = { stops: [], bosses: [] }, rules = RULES, bosses = BOSSES) {
  const weights = Object.fromEntries(Object.entries(rules.map.stopWeights).map(([kind, weight]) => [kind, locked.stops.includes(kind) ? 0 : weight]));
  return { rules: { ...rules, map: { ...rules.map, stopWeights: weights as typeof rules.map.stopWeights } }, bosses: bosses.filter((boss) => !locked.bosses.includes(boss.name)) };
}

/** The same seed always brings the same map. */
export async function makeMap(seed: number, rules = RULES, bosses = BOSSES): Promise<RunMap> {
  const random = seeded(seed ^ 0x3a9);
  const { fewest, most: widest, stops, skipChance, rests, hardFrom, hardChance, treasurePacks, mystery, stopWeights, mirrors } = rules.map;
  /** The most of a kind of stop that a route offers before a boss. */
  const limits: Partial<Record<Stop, number>> = { rest: rests, mirror: mirrors };
  const lanes = Math.max(1, fewest, widest);
  // Everything is drawn in order here. The decks and packs are made after, each from a seed of its own.
  const making: Promise<void>[] = [];
  const fork = () => seeded(Math.floor(random() * 2 ** 32));

  const face = (place: Place, set: string, packs: number) => {
    const random = fork();
    making.push(
      Promise.all([loadSet(set), loadRanking(set)]).then(([content, ranking]) => {
        const opponent = buildOpponent(content, ranking, packs, random);
        place.opponent = { ...opponent, art: bestArt(opponent.deck, ranking) };
      }),
    );
  };
  const fill = (place: Place, set: string, count: number) => {
    const random = fork();
    place.set = set;
    making.push(loadSet(set).then((content) => void (place.packs = Array.from({ length: count }, () => openPack(content, random)))));
  };

  const columns: { match: number; stop: boolean; boss: boolean }[] = [];
  for (let match = 1; match <= rules.matches; match++) {
    columns.push({ match, stop: false, boss: rules.bosses.includes(match) });
    if (match < rules.matches && stops.includes(match)) columns.push({ match, stop: true, boss: false });
  }

  const boss = (match: number): Place => {
    const place: Place = { kind: "boss", links: [] };
    const met = chooseBoss(match, random, bosses);
    if (met) {
      making.push(
        Promise.all([loadSet(met.set), loadRanking(met.set)]).then(([set, ranking]) => {
          const opponent = bossOpponent(met, set);
          place.opponent = { ...opponent, art: bestArt(opponent.deck, ranking) };
        }),
      );
    } else face(place, shuffled(SETS, random)[0]!.code, opponentPacks(match));
    return place;
  };

  /** The columns of an act, which ends before its boss. */
  const act = (own: typeof columns): Place[][] => {
    const { rows, links } = drawRoutes(own.length, lanes, Math.max(1, Math.min(fewest, lanes)), random);
    const places = rows.map((column, i) => column.map((row, at): Place => ({ kind: "match", links: links[i]?.[at] ?? [0], row })));
    const isStop = own.map((column) => column.stop);

    // Some routes go by a column of stops, but none by all of them.
    places.forEach((column, i) => {
      if (isStop[i]) for (const place of column) if (place.links.length === 1 && random() * 100 < skipChance) place.kind = "pass";
    });
    if (isStop.includes(true)) {
      for (let way = stopless(places, isStop); way; way = stopless(places, isStop)) {
        const gaps = way.filter((place) => place.kind === "pass");
        // A column of stops that leads two ways has no gap to fill.
        if (!gaps.length) break;
        gaps[Math.floor(random() * gaps.length)]!.kind = "match";
      }
    }

    places.forEach((column, i) => {
      const { match } = own[i]!;
      const sets = shuffled(SETS, random);
      if (!isStop[i]) {
        column.forEach((place, at) => {
          const hard = match >= hardFrom && random() * 100 < hardChance;
          if (hard) place.kind = "hard";
          face(place, sets[at % sets.length]!.code, opponentPacks(match) + (hard ? rules.opponent.hardPacks : 0));
        });
        return;
      }
      let above: Stop | undefined;
      column.forEach((place, at) => {
        if (place.kind === "pass") return;
        const open = STOPS.filter((kind) => {
          const same = (other: Place) => (other.kind === kind ? 1 : 0);
          const limit = limits[kind];
          return stopWeights[kind] > 0 && (limit === undefined || most(places, same).get(place)! + most(places, same, true).get(place)! < limit);
        });
        // Not what the neighbour holds, where there is anything else, so that a fork is a choice.
        const other = open.filter((kind) => kind !== above);
        // With every kind left at its limit, a limit gives way before a weight of 0 does.
        const from = other.length ? other : open.length ? open : STOPS.filter((kind) => stopWeights[kind] > 0);
        const kind = from.length ? from[pick(from.map((kind) => stopWeights[kind]), random)]! : "treasure";
        place.kind = above = kind;
        const set = sets[at % sets.length]!.code;
        if (kind === "recruit") {
          const random = fork();
          place.set = set;
          making.push(loadSet(set).then((content) => void (place.cards = recruits(content, random, rules))));
        }
        if (kind === "treasure") fill(place, set, treasurePacks);
        if (kind === "mystery") {
          place.outcome = OUTCOMES[pick(OUTCOMES.map((outcome) => mystery[outcome]), random)]!;
          if (place.outcome === "pack") fill(place, set, 1);
          if (place.outcome === "match") face(place, set, rules.opponent.bonusPacks);
        }
      });
    });
    return places;
  };

  const all: Place[][] = [];
  while (all.length < columns.length) {
    const from = all.length;
    if (columns[from]!.boss) all.push([boss(columns[from]!.match)]);
    else {
      const to = columns.findIndex((column, i) => i > from && column.boss);
      all.push(...act(columns.slice(from, to < 0 ? undefined : to)));
    }
  }
  // A boss leads to every start of the next act, and an act's last places to its boss.
  all.slice(0, -1).forEach((places, i) => {
    if (columns[i]!.boss) places[0]!.links = all[i + 1]!.map((_, at) => at);
    else if (columns[i + 1]!.boss) for (const place of places) place.links = [0];
  });
  for (const place of all.at(-1)!) place.links = [];
  const steps = all.map((places, i): Step => ({ ...(!columns[i]!.stop && { match: columns[i]!.match }), places }));
  await Promise.all(making);
  return { steps, path: [], cleared: 0 };
}
