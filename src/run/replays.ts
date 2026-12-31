// Finished matches, kept to be watched again: those of the latest run and of the one before.
import type { SavedMatch } from "./resume";
import { isObject } from "./save";

export const REPLAYS_KEY = "mtg-roguelike-replays";

/** How many runs have their matches kept. */
const RUNS = 2;

/** The most of the browser's storage the list may take, in characters: the run and the rest must still fit. */
const MAX_CHARS = 2_000_000;

export interface Replay extends SavedMatch {
  info: {
    /** When it ended, as an ISO date. */
    at: string;
    opponent: string;
    outcome: "won" | "lost" | "conceded" | "failed";
    turns: number;
    bonus?: boolean;
    /** Which place of its step of the map. */
    place?: number;
  };
}

/** The list with this one added, oldest first, without the matches of any run before the last two. */
export function addReplay(list: Replay[], replay: Replay): Replay[] {
  const all = [...list, replay];
  const runs = runsOf(all).slice(0, RUNS);
  return all.filter((r) => runs.includes(r.run.seed));
}

/** The seeds of the runs in the list, the one last played first. */
export const runsOf = (list: Replay[]) => [...new Set(list.map((r) => r.run.seed).reverse())];

export function parseReplays(text: string | null): Replay[] {
  try {
    const list: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(list) ? list.filter(isReplay) : [];
  } catch {
    return [];
  }
}

function isReplay(value: unknown): value is Replay {
  if (!isObject(value)) return false;
  const { engine, seed, answers, checks, decks, run, info } = value;
  const deck = (d: unknown) => isObject(d) && Array.isArray(d.cards);
  return (
    typeof engine === "string" && typeof seed === "number" && Array.isArray(answers) && Array.isArray(checks) &&
    isObject(decks) && deck(decks.player) && deck(decks.opponent) && isObject(run) && typeof run.seed === "number" && isObject(info)
  );
}

/** Writes the list, giving up the oldest matches until it fits in the browser's storage. */
export function storeReplays(storage: Pick<Storage, "setItem" | "removeItem">, list: Replay[]): Replay[] {
  for (let kept = list; kept.length; kept = kept.slice(1)) {
    try {
      const text = JSON.stringify(kept);
      if (text.length > MAX_CHARS) continue;
      storage.setItem(REPLAYS_KEY, text);
      return kept;
    } catch {
      // Full: try again without the oldest.
    }
  }
  try {
    storage.removeItem(REPLAYS_KEY);
  } catch {
    // Without storage there is nothing to remove.
  }
  return [];
}
