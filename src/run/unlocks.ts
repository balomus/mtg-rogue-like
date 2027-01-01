// What lasts between runs: the totals that goals count, what meeting them has unlocked, and the
// cards kept for the next run. All plain data. The goals and rewards are content/unlocks.json.
import file from "../../content/unlocks.json";
import { PACK } from "./content";
import { placeOf, type Place } from "./map";
import type { SetCard } from "./packs";
import { atBoss, matchesOf, RULES, type Run } from "./run";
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
  /** What is unlocked. */
  name: string;
  /** Met once the total named `stat` has reached `count`. */
  goal: { stat: string; count: number; text: string };
  /** The goal is not shown, or met, until this one has been. */
  after?: string;
  /** The reward is one of these. */
  effect?: Effect;
  /** A new character, with the sets of its starting packs. */
  sets?: string[];
  /** A kind of stop, or a boss by name, which the map may then hold. */
  stop?: string;
  boss?: string;
}

/** A content pack can leave built-in bosses or characters out, and then what needs them is not listed. */
export const UNLOCKS: Unlock[] = (file.unlocks as Unlock[]).filter(
  ({ boss, sets, goal }) => !(PACK?.onlyOwn?.includes("bosses") && (boss || goal.stat.startsWith("boss."))) && !(PACK?.onlyOwn?.includes("characters") && (sets || goal.stat.startsWith("wins."))),
);

/** How many of those listed are unlocked. */
export const unlocked = (progress: Progress) => UNLOCKS.filter(({ id }) => progress.owned.includes(id)).length;

export interface Progress {
  version: 2;
  owned: string[];
  /** Owned, but switched off. */
  off: string[];
  /** Met, and not yet told to the player. */
  news: string[];
  stats: Record<string, number>;
  /** What has been counted already, so that no match or stop counts twice. */
  counted: string[];
  /** Cards waiting for the next run. */
  kept: SetCard[];
  /** The content pack they came from. */
  keptPack?: string;
}

export const newProgress = (): Progress => ({ version: 2, owned: [], off: [], news: [], stats: {}, counted: [], kept: [] });

/** Whether a goal is one the player can work on: whatever it needs has been unlocked. */
const open = (progress: Progress, { id, after }: Unlock) => !progress.owned.includes(id) && (!after || progress.owned.includes(after));

export const towards = (progress: Progress, { goal }: Unlock) => Math.min(progress.stats[goal.stat] ?? 0, goal.count);

/** The goals to work on, those closest to done first. */
export const goals = (progress: Progress, unlocks = UNLOCKS) =>
  unlocks.filter((unlock) => open(progress, unlock)).sort((a, b) => towards(progress, b) / b.goal.count - towards(progress, a) / a.goal.count);

/** Gives whatever is now met. One reward can open a goal that was met already. */
function grant(progress: Progress): Progress {
  let next = progress;
  for (;;) {
    const met = UNLOCKS.filter((unlock) => open(next, unlock) && towards(next, unlock) >= unlock.goal.count).map((unlock) => unlock.id);
    if (!met.length) return next;
    next = { ...next, owned: [...next.owned, ...met], news: [...next.news, ...met] };
  }
}

/** Adds to totals. With a key, only if what it names has not been counted before. */
export function add(progress: Progress, amounts: Record<string, number>, key?: string): Progress {
  if (key !== undefined && progress.counted.includes(key)) return progress;
  const found = Object.entries(amounts).filter(([, amount]) => amount > 0);
  if (!found.length && key === undefined) return progress;
  const stats = { ...progress.stats };
  for (const [stat, amount] of found) stats[stat] = (stats[stat] ?? 0) + amount;
  return grant({ ...progress, stats, counted: key === undefined ? progress.counted : [...progress.counted, key] });
}

/** The player has read the first of the news. */
export const dismiss = (progress: Progress): Progress => ({ ...progress, news: progress.news.slice(1) });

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

/** The stops and bosses a run begun now would go without. */
export function locked(progress: Progress): { stops: string[]; bosses: string[] } {
  const shut = UNLOCKS.filter(({ id }) => !progress.owned.includes(id));
  return { stops: shut.flatMap(({ stop }) => stop ?? []), bosses: shut.flatMap(({ boss }) => boss ?? []) };
}

export const unlockedCharacters = (progress: Progress) =>
  UNLOCKS.flatMap(({ id, name, sets }) => (sets && progress.owned.includes(id) ? [{ id: `unlock:${id}`, name, sets }] : []));

/** Names a place of a run, so that an imported save cannot be counted again. */
const at = (run: Run) => `${run.seed}:${run.map?.cleared ?? `match${run.match}`}`;

/** Which act a match is in. Each act ends at a boss. */
const actOf = (run: Run) => {
  // A run from before maps does not know where its passed bosses were.
  const bosses = run.map && !run.map.steps.some((step) => step.places.some((place) => place.kind === "past")) ? run.map.steps.flatMap((step) => (step.match && step.places.some((place) => place.kind === "boss") ? step.match : [])) : RULES.bosses;
  return 1 + bosses.filter((match) => match < run.match).length;
};

/**
 * A finished match, from the run as it was when it began, with what was counted while it was played.
 * That counts however the match ended. A failed match is played again, so nothing of it does.
 */
export function countMatch(progress: Progress, run: Run, outcome: "won" | "lost" | "failed", played: Record<string, number> = {}): Progress {
  if (outcome === "failed" || run.status !== "playing") return progress;
  const stats = { ...played };
  const one = (...names: string[]) => names.forEach((name) => (stats[name] = (stats[name] ?? 0) + 1));
  if (outcome === "won") {
    one("won");
    const kind = placeOf(run)?.kind;
    if (kind === "mystery") one("bonusWon");
    if (kind === "hard") one("hardWon");
    if (atBoss(run)) one(`actBosses.${actOf(run)}`, ...(run.opponent?.name ? [`boss.${run.opponent.name}`] : []));
    if (kind !== "mystery" && run.match >= matchesOf(run)) one("runsWon", `wins.${run.character}`, ...(run.perks?.kept ? ["carriedWins"] : []));
  }
  // A lost match is tried again at the same place, with a life fewer.
  return add(progress, stats, `${at(run)}:${run.lives}`);
}

const STOPS: Partial<Record<Place["kind"], string>> = { treasure: "treasures", rest: "rests", mystery: "mysteries" };

/** Going to a place of the next step, from the run as it was before. */
export function countStop(progress: Progress, run: Run, to: number): Progress {
  const kind = run.map?.steps[run.map.cleared]?.places[to]?.kind;
  const stat = kind === "boss" ? `reached.${actOf(run)}` : kind && STOPS[kind];
  return stat ? add(progress, { [stat]: 1 }, `${at(run)}:stop`) : progress;
}

/** A pack about to be bought. */
export const countPack = (progress: Progress, run: Run) => add(progress, { packsBought: 1 }, `${run.seed}:pack${run.bought?.length ?? 0}`);

export const holdCoins = (progress: Progress, coins: number): Progress =>
  coins > (progress.stats.coinsHeld ?? 0) ? grant({ ...progress, stats: { ...progress.stats, coinsHeld: coins } }) : progress;

export function parseProgress(text: string): Progress | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return;
  }
  if (!isObject(value) || value.version !== 2 || !isObject(value.stats)) return;
  const texts = (list: unknown) => Array.isArray(list) && list.every((entry) => typeof entry === "string");
  if (!texts(value.owned) || !texts(value.off) || !texts(value.news) || !texts(value.counted)) return;
  if (!Object.values(value.stats).every((total) => typeof total === "number")) return;
  if (!Array.isArray(value.kept) || !value.kept.every(isCard)) return;
  // A goal added since may be met already.
  return grant(value as unknown as Progress);
}
