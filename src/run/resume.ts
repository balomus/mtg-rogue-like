// The match in progress, as saved: what is needed to play it again up to where it was.
import type { Deck, MatchRecord } from "../engine";
import type { Run } from "./run";
import { isObject } from "./save";

export const MATCH_KEY = "mtg-roguelike-match";

export interface SavedMatch extends MatchRecord {
  version: 1;
  /** The engine build. A record is only good on the one that made it. */
  engine: string;
  /** Which match of which run this is. */
  run: Pick<Run, "seed" | "match" | "lives"> & {
    /** The step of the map. Missing in one saved before there was a map. */
    step?: number;
  };
  decks: { player: Deck; opponent: Deck };
  /** The shuffle. */
  seed: number;
}

/** The saved match, if it can be read and is the one this run is at. */
export function parseMatch(text: string | null, run: Run): SavedMatch | undefined {
  let saved: unknown;
  try {
    saved = JSON.parse(text ?? "");
  } catch {
    return;
  }
  if (!isObject(saved) || saved.version !== 1 || run.status !== "playing") return;
  const { engine, decks, seed, answers, checks } = saved;
  const deck = (value: unknown) => isObject(value) && Array.isArray(value.cards);
  if (typeof engine !== "string" || typeof seed !== "number" || !Array.isArray(answers) || !Array.isArray(checks)) return;
  if (!isObject(decks) || !deck(decks.player) || !deck(decks.opponent)) return;
  const of = saved.run;
  if (!isObject(of) || of.seed !== run.seed || of.match !== run.match || of.lives !== run.lives) return;
  if (of.step !== undefined && of.step !== run.map?.cleared) return;
  return saved as unknown as SavedMatch;
}
