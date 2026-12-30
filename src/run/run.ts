// The rules of a run. Everything in it is plain data, so it can be saved as it is.
import rules from "../../content/run.json";
import type { Entry } from "./deck";
import type { Layout } from "./group";
import type { SetCard } from "./packs";

export const RULES = rules;

export interface Opponent {
  /** The set its packs came from. */
  set: string;
  deck: Entry[];
  /** A boss has these. */
  name?: string;
  theme?: string;
}

export interface Run {
  version: 1;
  seed: number;
  /** A character's id, and the set it starts with. */
  character: string;
  set: string;
  /** The starting packs and then the bought ones, and how many have been opened. */
  packs: SetCard[][];
  opened: number;
  /** The set of each bought pack. */
  bought?: string[];
  pool: Entry[];
  /** The cards taken from the pool into the deck. */
  picks: Entry[];
  /** Basic lands set by hand. Without them they follow the picks. */
  manual?: Record<string, number>;
  /** The set the basic lands come from. */
  lands: string;
  layout: Layout;
  coins: number;
  lives: number;
  /** Counted from 1. */
  match: number;
  /** Whoever is faced in this match. Missing until their deck has been built. */
  opponent?: Opponent;
  status: "playing" | "won" | "lost";
}

export const startRun = (start: Pick<Run, "seed" | "character" | "set" | "packs" | "pool">): Run => ({
  version: 1,
  ...start,
  opened: 0,
  picks: [],
  lands: start.set,
  layout: "mv",
  coins: rules.coins.start,
  lives: rules.lives,
  match: 1,
  status: "playing",
});

export const isBoss = (match: number) => rules.bosses.includes(match);

/** How many packs the opponent of a match builds from. */
export const opponentPacks = (match: number) => rules.opponent.packs[Math.min(match, rules.opponent.packs.length) - 1]!;

/** The run after a match. A failed one, with no winner, changes nothing and is played again. */
export function finishMatch(run: Run, outcome: "won" | "lost" | "failed"): Run {
  if (run.status !== "playing" || outcome === "failed") return run;
  if (outcome === "lost") {
    // The same opponent waits with the same deck.
    const lives = run.lives - 1;
    return { ...run, lives, coins: run.coins + rules.coins.loss, status: lives > 0 ? "playing" : "lost" };
  }
  const coins = run.coins + (isBoss(run.match) ? rules.coins.bossWin : rules.coins.win);
  if (run.match >= rules.matches) return { ...run, coins, status: "won" };
  return { ...run, coins, match: run.match + 1, opponent: undefined };
}
