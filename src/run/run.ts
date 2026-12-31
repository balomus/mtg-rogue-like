// The rules of a run. Everything in it is plain data, so it can be saved as it is.
import { RULES } from "./content";
import type { Entry } from "./deck";
import type { Layout } from "./group";
import type { SetCard } from "./packs";

export { RULES };

export interface Opponent {
  /** The set its packs came from. */
  set: string;
  deck: Entry[];
  /** A boss has these. */
  name?: string;
  theme?: string;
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
  /** The starting packs and then the bought ones, and how many have been opened. */
  packs: SetCard[][];
  opened: number;
  /** The set of each bought pack. */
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
  /** Whoever is faced in this match. Missing until their deck has been built. */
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

export const isBoss = (match: number) => RULES.bosses.includes(match);

/** How many packs the opponent of a match builds from. */
export const opponentPacks = (match: number) => RULES.opponent.packs[Math.min(match, RULES.opponent.packs.length) - 1]!;

/** The run after a match. A failed one, with no winner, changes nothing and is played again. */
export function finishMatch(run: Run, outcome: "won" | "lost" | "failed"): Run {
  if (run.status !== "playing" || outcome === "failed") return run;
  if (outcome === "lost") {
    // The same opponent waits with the same deck.
    const lives = run.lives - 1;
    return { ...run, lives, coins: run.coins + RULES.coins.loss, status: lives > 0 ? "playing" : "lost" };
  }
  const coins = run.coins + (isBoss(run.match) ? RULES.coins.bossWin : RULES.coins.win);
  if (run.match >= RULES.matches) return { ...run, coins, status: "won" };
  return { ...run, coins, match: run.match + 1, opponent: undefined };
}
