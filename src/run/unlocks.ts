// What lasts between runs: sparks, what they have bought, totals that goals count, and the
// cards kept for the next run. All plain data. The list of unlocks is content/unlocks.json.
import file from "../../content/unlocks.json";
import { placeOf } from "./map";
import type { SetCard } from "./packs";
import { atBoss, matchesOf, type Run } from "./run";
import { isCard, isObject } from "./save";

export const PROGRESS_KEY = "mtg-roguelike-progress";

export interface Effect {
  lives?: number;
  startCoins?: number;
  startingPacks?: number;
  /** Percent more for a won match, and for a sold card. */
  winPay?: number;
  sellPay?: number;
  /** Cards that can be kept for the next run. */
  carry?: number;
}

export interface Unlock {
  id: string;
  group: string;
  name: string;
  price: number;
  /** Another unlock that has to be owned first. */
  after?: string;
  effect?: Effect;
  /** A new character, with the sets of its starting packs. */
  sets?: string[];
  /** It cannot be bought until a total has reached this. */
  goal?: { stat: string; count: number; text: string };
}

export const UNLOCKS: Unlock[] = file.unlocks;
export const SPARKS = file.sparks;

export interface Progress {
  version: 1;
  sparks: number;
  owned: string[];
  /** Owned, but switched off. */
  off: string[];
  stats: Record<string, number>;
  /** What has been counted already, so that no match or stop counts twice. */
  counted: string[];
  /** Cards waiting for the next run. */
  kept: SetCard[];
  /** The content pack they came from. */
  keptPack?: string;
}

export const newProgress = (): Progress => ({ version: 1, sparks: 0, owned: [], off: [], stats: {}, counted: [], kept: [] });

export const reached = (progress: Progress, { goal }: Unlock) => !goal || (progress.stats[goal.stat] ?? 0) >= goal.count;

export const canBuy = (progress: Progress, unlock: Unlock) =>
  !progress.owned.includes(unlock.id) && progress.sparks >= unlock.price && reached(progress, unlock) && (!unlock.after || progress.owned.includes(unlock.after));

export const buy = (progress: Progress, unlock: Unlock): Progress =>
  canBuy(progress, unlock) ? { ...progress, sparks: progress.sparks - unlock.price, owned: [...progress.owned, unlock.id] } : progress;

export const toggle = (progress: Progress, id: string): Progress => ({ ...progress, off: progress.off.includes(id) ? progress.off.filter((other) => other !== id) : [...progress.off, id] });

/** What the unlocks that are owned and on add up to. */
export function perks(progress: Progress): Required<Effect> {
  const sum = { lives: 0, startCoins: 0, startingPacks: 0, winPay: 0, sellPay: 0, carry: 0 };
  for (const { id, effect } of UNLOCKS) {
    if (!effect || !progress.owned.includes(id) || progress.off.includes(id)) continue;
    for (const [key, amount] of Object.entries(effect)) sum[key as keyof Effect] += amount;
  }
  return sum;
}

export const unlockedCharacters = (progress: Progress) =>
  UNLOCKS.flatMap(({ id, name, sets }) => (sets && progress.owned.includes(id) ? [{ id: `unlock:${id}`, name, sets }] : []));

/** Adds to totals, unless what brought them has been counted before. */
function count(progress: Progress, key: string, stats: string[], sparks = 0): Progress {
  if (progress.counted.includes(key)) return progress;
  const totals = { ...progress.stats };
  for (const stat of stats) totals[stat] = (totals[stat] ?? 0) + 1;
  return { ...progress, sparks: progress.sparks + sparks, stats: totals, counted: [...progress.counted, key] };
}

/** Names a place of a run, so that an imported save cannot be counted again. */
const at = (run: Run) => `${run.seed}:${run.map?.cleared ?? `match${run.match}`}`;

/** A finished match, from the run as it was when it began. Only a win counts. */
export function countMatch(progress: Progress, run: Run, outcome: "won" | "lost" | "failed"): Progress {
  if (outcome !== "won" || run.status !== "playing") return progress;
  const kind = placeOf(run)?.kind;
  if (kind === "mystery") return count(progress, at(run), ["won", "bonusWon"], SPARKS.bonus);
  const boss = atBoss(run);
  const last = run.match >= matchesOf(run);
  const stats = ["won"];
  if (kind === "hard") stats.push("hardWon");
  if (boss && !last) stats.push("firstBosses");
  if (last) stats.push("runsWon", `wins.${run.character}`, ...(run.perks?.kept ? ["carriedWins"] : []));
  return count(progress, at(run), stats, boss ? SPARKS.boss : kind === "hard" ? SPARKS.hard : SPARKS.match);
}

const STOPS: Partial<Record<string, string>> = { treasure: "treasures", rest: "rests", mystery: "mysteries" };

/** Going to a place of the next step, from the run as it was before. */
export function countStop(progress: Progress, run: Run, to: number): Progress {
  const stat = STOPS[run.map?.steps[run.map.cleared]?.places[to]?.kind ?? ""];
  return stat ? count(progress, `${at(run)}:stop`, [stat]) : progress;
}

/** A pack about to be bought. */
export const countPack = (progress: Progress, run: Run) => count(progress, `${run.seed}:pack${run.bought?.length ?? 0}`, ["packsBought"]);

export const holdCoins = (progress: Progress, coins: number): Progress =>
  coins > (progress.stats.coinsHeld ?? 0) ? { ...progress, stats: { ...progress.stats, coinsHeld: coins } } : progress;

/** How many cards may be kept from a run that is ending. It must have a match won. */
export const keepSlots = (progress: Progress, run: Run) => (run.match > 1 || run.status === "won" ? perks(progress).carry : 0);

export function parseProgress(text: string): Progress | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return;
  }
  if (!isObject(value) || value.version !== 1 || typeof value.sparks !== "number" || !isObject(value.stats)) return;
  const texts = (list: unknown) => Array.isArray(list) && list.every((entry) => typeof entry === "string");
  if (!texts(value.owned) || !texts(value.off) || !texts(value.counted)) return;
  if (!Object.values(value.stats).every((total) => typeof total === "number")) return;
  if (!Array.isArray(value.kept) || !value.kept.every(isCard)) return;
  return value as unknown as Progress;
}
