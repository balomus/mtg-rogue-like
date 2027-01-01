// The rules of a run. Everything in it is plain data, so it can be saved as it is.
import { PACK, RULES } from "./content";
import { change, fromEntries, type Entry } from "./deck";
import type { Layout } from "./group";
import { choices, isBonus, placeOf, type Destination, type RunMap } from "./map";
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
  /** What the unlocks gave this run when it began. Missing from a run older than they are. */
  perks?: Perks;
  /** Stops and bosses its map goes without. Missing from a run older than goals. */
  locked?: { stops: string[]; bosses: string[] };
  /** Counted from 1. */
  match: number;
  /** Missing until it has been drawn, and in a save from before there was one. */
  map?: RunMap;
  /** Whoever is faced now. Missing until a match has been chosen on the map. */
  opponent?: Opponent;
  status: "playing" | "won" | "lost";
}

export interface Perks {
  /** The lives it began with. */
  lives: number;
  /** Percent more for a won match, and for a sold card. */
  winPay: number;
  sellPay: number;
  /** It began with a card kept from an earlier run. */
  kept?: boolean;
}

/** Every run had this many lives before there were unlocks, unless its content pack said otherwise. */
const OLD_LIVES = (PACK?.run?.lives as number | undefined) ?? 3;

export const startingLives = (run: Run) => run.perks?.lives ?? OLD_LIVES;

/** A new run. `extra` is what the unlocks add. */
export const startRun = (
  start: Pick<Run, "seed" | "character" | "set" | "sets" | "pack" | "packs" | "pool">,
  extra: { lives?: number; startCoins?: number; winPay?: number; sellPay?: number; kept?: boolean; locked?: Run["locked"] } = {},
): Run => ({
  version: 1,
  ...start,
  ...(extra.locked && { locked: extra.locked }),
  perks: { lives: RULES.lives + (extra.lives ?? 0), winPay: extra.winPay ?? 0, sellPay: extra.sellPay ?? 0, ...(extra.kept && { kept: true }) },
  opened: 0,
  decks: [{ name: "Deck 1", picks: [], lands: start.set }],
  deck: 0,
  layout: "mv",
  coins: RULES.coins.start + (extra.startCoins ?? 0),
  lives: RULES.lives + (extra.lives ?? 0),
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

/** The pool with these cards in it too. */
export const addCards = (pool: Entry[], cards: SetCard[]) => [...cards.reduce((all, card) => change(all, card, 1), fromEntries(pool)).values()];

/** The run with these packs added, their cards the player's at once. */
export const addPacks = (run: Run, set: string, packs: SetCard[][]): Run => ({
  ...run,
  packs: [...run.packs, ...packs],
  bought: [...(run.bought ?? []), ...packs.map(() => set)],
  pool: addCards(run.pool, packs.flat()),
});

/** Done with the place the player is at. */
export const leave = (run: Run): Run => ({ ...run, opponent: undefined, ...(run.map && { map: { ...run.map, cleared: run.map.cleared + 1 } }) });

/** Goes to a place of the next step, for good. A stop gives what it has at once, or waits for the player to choose. */
export function goTo(run: Run, at: number): Run {
  if (!choices(run).includes(at)) return run;
  const next: Run = { ...run, map: { ...run.map!, path: [...run.map!.path, at] } };
  const place = placeOf(next)!;
  if (place.kind === "pass") return leave(next);
  if (place.opponent) return { ...next, opponent: place.opponent };
  if (place.kind === "rest" || place.outcome === "life") return leave({ ...next, lives: next.lives + 1 });
  if (place.outcome === "coins") return leave({ ...next, coins: next.coins + RULES.coins.mystery });
  if (place.outcome === "pack") return leave(addPacks(next, place.set!, place.packs!));
  return next;
}

/** The run gone by the gap before a destination, if there is one, with the destination still to go to. */
export const approach = (run: Run, { via }: Destination): Run => (via === undefined ? run : goTo(run, via));

export const travel = (run: Run, to: Destination): Run => goTo(approach(run, to), to.at);

/** Takes one half of the treasure the player is at. */
export function takeTreasure(run: Run, what: "coins" | "packs"): Run {
  const place = placeOf(run);
  if (place?.kind !== "treasure") return run;
  return leave(what === "coins" ? { ...run, coins: run.coins + RULES.coins.treasure } : addPacks(run, place.set!, place.packs!));
}

/** What winning the match at hand pays. */
export function winCoins(run: Run): number {
  const { win, hardWin, bossWin, bonusWin } = RULES.coins;
  const pay = isBonus(run) ? bonusWin : atBoss(run) ? bossWin : placeOf(run)?.kind === "hard" ? hardWin : win;
  return Math.round((pay * (100 + (run.perks?.winPay ?? 0))) / 100);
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
