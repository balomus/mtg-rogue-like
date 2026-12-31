// The rules of a run. Everything in it is plain data, so it can be saved as it is.
import { RULES } from "./content";
import { change, fromEntries, type Entry } from "./deck";
import type { Layout } from "./group";
import { choices, isBonus, placeOf, type RunMap } from "./map";
import type { SetCard } from "./packs";

export { RULES };

export interface Opponent {
  /** The set its packs came from. */
  set: string;
  deck: Entry[];
  /** A boss has these. */
  name?: string;
  theme?: string;
  /** Scryfall's id of its best card, whose art stands for it on the map. */
  art?: string;
}

export interface SavedDeck {
  name: string;
  /** The cards taken from the pool into the deck. */
  picks: Entry[];
  /** Basic lands set by hand. Without them they follow the picks. */
  manual?: Record<string, number>;
  /** The set the basic lands come from. */
  lands: string;
}

export interface Run {
  version: 1;
  seed: number;
  /** A character's id, and the set it starts with. */
  character: string;
  set: string;
  /** All its sets, when it has more than one. `set` is the first. */
  sets?: string[];
  /** The content pack it was started with. */
  pack?: string;
  /** The starting packs and then those bought or found, and how many have been opened. */
  packs: SetCard[][];
  opened: number;
  /** The set of each pack bought or found. */
  bought?: string[];
  pool: Entry[];
  /** Never empty. A card can be in any number of them. */
  decks: SavedDeck[];
  /** Which deck is showing, and is played. */
  deck: number;
  layout: Layout;
  coins: number;
  lives: number;
  /** Counted from 1. */
  match: number;
  /** Missing until it has been drawn, and in a save from before there was one. */
  map?: RunMap;
  /** Whoever is faced now. Missing until a match has been chosen on the map. */
  opponent?: Opponent;
  status: "playing" | "won" | "lost";
}

export const startRun = (start: Pick<Run, "seed" | "character" | "set" | "sets" | "pack" | "packs" | "pool">): Run => ({
  version: 1,
  ...start,
  opened: 0,
  decks: [{ name: "Deck 1", picks: [], lands: start.set }],
  deck: 0,
  layout: "mv",
  coins: RULES.coins.start,
  lives: RULES.lives,
  match: 1,
  status: "playing",
});

export const activeDeck = (run: Run) => run.decks[run.deck]!;

/** The run with the showing deck changed. */
export const editDeck = (run: Run, changes: Partial<SavedDeck>): Run => ({ ...run, decks: run.decks.map((deck, i) => (i === run.deck ? { ...deck, ...changes } : deck)) });

/** A new deck after the others, shown at once: empty, or a copy of the one showing. */
export function addDeck(run: Run, copy = false): Run {
  const taken = new Set(run.decks.map((deck) => deck.name));
  let n = 1;
  while (taken.has(`Deck ${n}`)) n++;
  const deck = copy ? { ...activeDeck(run), name: `${activeDeck(run).name} copy` } : { name: `Deck ${n}`, picks: [], lands: activeDeck(run).lands };
  return { ...run, decks: [...run.decks, deck], deck: run.decks.length };
}

/** Without the showing deck. The last one stays. */
export function deleteDeck(run: Run): Run {
  if (run.decks.length < 2) return run;
  const decks = run.decks.filter((_, i) => i !== run.deck);
  return { ...run, decks, deck: Math.min(run.deck, decks.length - 1) };
}

/** How many matches the run has. Its own map says, as the settings may have changed since it began. */
export const matchesOf = ({ map }: Run) => map?.steps.filter((step) => step.match).length ?? RULES.matches;

/** Whether the run's next match is against a boss. */
export const atBoss = ({ map, match }: Run) => (map ? map.steps.some((step) => step.match === match && step.places.some((place) => place.kind === "boss")) : RULES.bosses.includes(match));

/** How many packs the opponent of a match builds from. */
export const opponentPacks = (match: number) => RULES.opponent.packs[Math.min(match, RULES.opponent.packs.length) - 1]!;

/** The run with these packs added, their cards the player's at once. */
export const addPacks = (run: Run, set: string, packs: SetCard[][]): Run => ({
  ...run,
  packs: [...run.packs, ...packs],
  bought: [...(run.bought ?? []), ...packs.map(() => set)],
  pool: [...packs.flat().reduce((cards, card) => change(cards, card, 1), fromEntries(run.pool)).values()],
});

/** Done with the place the player is at. */
const leave = (run: Run): Run => ({ ...run, opponent: undefined, ...(run.map && { map: { ...run.map, cleared: run.map.cleared + 1 } }) });

/** Goes to a place of the next step, for good. A stop gives what it has at once, except a treasure, which is chosen. */
export function goTo(run: Run, at: number): Run {
  if (!choices(run).includes(at)) return run;
  const next: Run = { ...run, map: { ...run.map!, path: [...run.map!.path, at] } };
  const place = placeOf(next)!;
  if (place.opponent) return { ...next, opponent: place.opponent };
  if (place.kind === "rest" || place.outcome === "life") return leave({ ...next, lives: next.lives + 1 });
  if (place.outcome === "coins") return leave({ ...next, coins: next.coins + RULES.coins.mystery });
  if (place.outcome === "pack") return leave(addPacks(next, place.set!, place.packs!));
  return next;
}

/** Takes one half of the treasure the player is at. */
export function takeTreasure(run: Run, what: "coins" | "packs"): Run {
  const place = placeOf(run);
  if (place?.kind !== "treasure") return run;
  return leave(what === "coins" ? { ...run, coins: run.coins + RULES.coins.treasure } : addPacks(run, place.set!, place.packs!));
}

/** What winning the match at hand pays. */
export function winCoins(run: Run): number {
  const { win, hardWin, bossWin, bonusWin } = RULES.coins;
  if (isBonus(run)) return bonusWin;
  return atBoss(run) ? bossWin : placeOf(run)?.kind === "hard" ? hardWin : win;
}

/** The run after a match. A failed one, with no winner, changes nothing and is played again. */
export function finishMatch(run: Run, outcome: "won" | "lost" | "failed"): Run {
  if (run.status !== "playing" || outcome === "failed") return run;
  const coins = run.coins + (outcome === "won" ? winCoins(run) : isBonus(run) ? 0 : RULES.coins.loss);
  // One try, and on to the next step either way.
  if (isBonus(run)) return leave({ ...run, coins });
  if (outcome === "lost") {
    // The same opponent waits with the same deck.
    const lives = run.lives - 1;
    return { ...run, lives, coins, status: lives > 0 ? "playing" : "lost" };
  }
  const next = leave({ ...run, coins });
  return run.match >= matchesOf(run) ? { ...next, status: "won" } : { ...next, match: run.match + 1 };
}
