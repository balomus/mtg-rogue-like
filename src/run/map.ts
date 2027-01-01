// The run's map: the steps from the first match to the last, with places to choose between.
// Nothing here may import the game's content: save.ts uses this, and content is built on that.
import type { SetCard } from "./packs";
import type { Opponent, Run } from "./run";

export const KINDS = ["match", "hard", "boss", "treasure", "rest", "mystery", "recruit", "peddler", "mirror", "past", "pass"] as const;
/** The stops that wait for the player, on a screen of their own. */
export const VISITS = ["recruit", "peddler", "mirror"] as const;
export type Visit = (typeof VISITS)[number];
export const OUTCOMES = ["match", "coins", "pack", "life"] as const;

export interface Place {
  /**
   * "past" is one a run went by before it had a map: what was there is not known.
   * "pass" is nothing at all: a route that goes by a column of stops.
   */
  kind: (typeof KINDS)[number];
  /** The places of the next step that can be reached from here. */
  links: number[];
  /** How far down the map it is drawn. A map from before rows spaces each step's places evenly. */
  row?: number;
  /** Whoever is played here. For a mystery, only when it holds a bonus match. */
  opponent?: Opponent;
  /** What a mystery holds. */
  outcome?: (typeof OUTCOMES)[number];
  /** The packs found here, and their set. A recruit has a set too. */
  packs?: SetCard[][];
  set?: string;
  /** The cards on offer to a recruit or at a peddler, and which the peddler has sold. */
  cards?: SetCard[];
  sold?: number[];
}

export interface Step {
  /** Which match of the run this is. A stop between matches has none. */
  match?: number;
  places: Place[];
}

export interface RunMap {
  steps: Step[];
  /** The place chosen at each step so far. */
  path: number[];
  /** How many steps are behind the player. One less than the path while at a place that is not finished. */
  cleared: number;
}

/** The place the player has gone to and not finished with. */
export const placeOf = ({ map }: Run): Place | undefined => map && map.path.length > map.cleared ? map.steps[map.cleared]!.places[map.path[map.cleared]!] : undefined;

/** Which stop with a screen of its own the player is at. */
export const visiting = (run: Run): Visit | undefined => VISITS.find((kind) => kind === placeOf(run)?.kind);

/** The places of the next step that can be reached from the last one. */
const reachable = ({ steps, path }: RunMap) => (path.length ? steps[path.length - 1]!.places[path.at(-1)!]!.links : (steps[0]?.places.map((_, i) => i) ?? []));

/** The places of the next step the player may go to now. */
export const choices = (run: Run): number[] => (!run.map || run.status !== "playing" || placeOf(run) || run.map.cleared >= run.map.steps.length ? [] : reachable(run.map));

/** A place that can be gone to now: at the next step, or beyond the gap a route has there. */
export interface Destination {
  step: number;
  at: number;
  /** The gap that is passed on the way. */
  via?: number;
}

export function destinations(run: Run): Destination[] {
  const found = choices(run).map((at): Destination => {
    const { steps, cleared } = run.map!;
    const place = steps[cleared]!.places[at]!;
    return place.kind === "pass" ? { step: cleared + 1, at: place.links[0]!, via: at } : { step: cleared, at };
  });
  // Two routes past the same column may end at the same place.
  return found.filter((a, i) => found.findIndex((b) => b.step === a.step && b.at === a.at) === i);
}

/** Whether this is a bonus match: one try, and nothing to lose. */
export const isBonus = (run: Run) => placeOf(run)?.kind === "mystery";

/**
 * Brings the map level with the rest of the run. A run from before there was a map, or one
 * played on in a tab with the old version, has got further than its map says.
 */
export function settle(run: Run): Run {
  if (!run.map) return run;
  const steps = [...run.map.steps];
  const path = [...run.map.path];
  let { cleared } = run.map;
  const put = (place: Place) => {
    const at = path[cleared]!;
    steps[cleared] = { ...steps[cleared]!, places: steps[cleared]!.places.map((old, i) => (i === at ? place : old)) };
  };
  const pending = () => path.length > cleared;
  const pass = () => {
    if (!pending()) {
      path.push(reachable({ steps, path, cleared })[0]!);
      put({ kind: "past", links: steps[cleared]!.places[path[cleared]!]!.links });
    }
    cleared++;
  };
  const played = () => steps.slice(0, cleared).filter((step) => step.match).length;
  const target = run.status === "won" ? Infinity : run.match - 1;
  while (cleared < steps.length && played() < target) pass();
  let { opponent } = run;
  // Only the old version finds someone to play while a treasure waits.
  if (opponent && pending() && steps[cleared]!.places[path[cleared]!]!.kind === "treasure") pass();
  if (opponent && !pending()) {
    while (cleared < steps.length && !steps[cleared]!.match) pass();
    if (cleared < steps.length) {
      path.push(reachable({ steps, path, cleared })[0]!);
      const { kind, links } = steps[cleared]!.places[path[cleared]!]!;
      put({ kind: kind === "boss" ? kind : "match", links, opponent });
    }
  }
  const map = { steps, path, cleared };
  // The settings may have fewer matches now than when the run began: then it has won them all.
  if (run.status === "playing" && cleared === steps.length) return { ...run, map, opponent: undefined, status: "won" };
  // Someone is always faced at a match that is not finished.
  if (run.status === "playing") opponent ??= placeOf({ ...run, map })?.opponent;
  return { ...run, map, ...(opponent && { opponent }) };
}
