// What lasts between runs: the totals that goals count, what meeting them has unlocked, and the
// cards kept for the next run. All plain data. The goals and rewards are content/unlocks.json.
import file from "../../content/unlocks.json";
import sizes from "../../content/set-sizes.json";
import { CHARACTERS, PACK, SETS } from "./content";
import { BASICS, isBasic, type Entry } from "./deck";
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
  coins?: number;
  effect?: Effect;
  /** A new character, with the sets of its starting packs. */
  sets?: string[];
  /** A kind of stop, or a boss by name, which the map may then hold. */
  stop?: string;
  boss?: string;
  /** Of a goal about one set: it is shown once a character can open that set. */
  set?: string;
}

interface PerSet extends Omit<Unlock, "goal"> {
  /** "{code}" and "{set}" stand for the set. `each` asks for that many of every card in it, in place of a count. */
  goal: { stat: string; count?: number; each?: number; deckCards?: number; text: string };
}

/** The cards of a set a deck needs for its wins to count for that set. */
const SET_DECK = (file.perSet as PerSet[]).find(({ goal }) => goal.deckCards)?.goal.deckCards ?? Infinity;

/** The goals written once and repeated for every built-in set. */
const ofSets: Unlock[] = SETS.flatMap(({ code, name }) => {
  const size = (sizes as Record<string, number>)[code];
  if (!size || PACK?.sets?.some((set) => set.code === code)) return [];
  const named = (text: string) => text.replaceAll("{code}", code).replaceAll("{set}", name).replaceAll("{deckCards}", String(SET_DECK));
  return (file.perSet as PerSet[]).map(({ id, name, goal, after, ...rest }) => ({
    ...rest,
    id: `${id}-${code}`,
    name: named(name),
    goal: { stat: named(goal.stat), count: goal.count ?? size * goal.each!, text: named(goal.text) },
    ...(after && { after: `${after}-${code}` }),
    set: code,
  }));
});

/** A content pack can leave built-in bosses or characters out, and then what needs them is not listed. */
export const UNLOCKS: Unlock[] = [...(file.unlocks as Unlock[]), ...ofSets].filter(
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
  /** Coins earned from goals and not yet paid into a run. */
  coins?: number;
  /** How many of each card have ever been collected, up to four, by set and name. */
  cards?: Record<string, number>;
  /** What each of the last few runs has held of them, so that only new copies are counted. */
  held?: { seed: number; cards: Record<string, number> }[];
}

export const newProgress = (): Progress => ({ version: 2, owned: [], off: [], news: [], stats: {}, counted: [], kept: [] });

/** Whether any character the player may pick starts with this set. */
const reachable = (progress: Progress, code: string) =>
  CHARACTERS.some((c) => c.sets.includes(code)) || UNLOCKS.some(({ id, sets }) => sets?.includes(code) && progress.owned.includes(id));

/** Whether a goal is one the player can work on: whatever it needs has been unlocked. */
const open = (progress: Progress, { id, after, set }: Unlock) =>
  !progress.owned.includes(id) && (!after || progress.owned.includes(after)) && (!set || reachable(progress, set));

export const towards = (progress: Progress, { goal }: Unlock) => Math.min(progress.stats[goal.stat] ?? 0, goal.count);

/** The goals to work on, those closest to done first. */
export const goals = (progress: Progress, unlocks = UNLOCKS) =>
  unlocks.filter((unlock) => open(progress, unlock)).sort((a, b) => towards(progress, b) / b.goal.count - towards(progress, a) / a.goal.count);

/** Gives whatever is now met. One reward can open a goal that was met already. */
function grant(progress: Progress): Progress {
  let next = progress;
  for (;;) {
    const done = UNLOCKS.filter((unlock) => open(next, unlock) && towards(next, unlock) >= unlock.goal.count);
    if (!done.length) return next;
    const met = done.map((unlock) => unlock.id);
    const coins = (next.coins ?? 0) + done.reduce((sum, unlock) => sum + (unlock.coins ?? 0), 0);
    next = { ...next, owned: [...next.owned, ...met], news: [...next.news, ...met], coins };
  }
}

/** Adds to totals. With a key, only if what it names has not been counted before. */
export function add(progress: Progress, amounts: Record<string, number>, key?: string): Progress {
  if (key !== undefined && progress.counted.includes(key)) return progress;
  const found = Object.entries(amounts).filter(([, amount]) => amount > 0);
  if (!found.length && key === undefined) return progress;
  const stats = { ...progress.stats };
  // A "best" is the most reached in one match, not a total.
  for (const [stat, amount] of found) stats[stat] = stat.startsWith("best.") ? Math.max(stats[stat] ?? 0, amount) : (stats[stat] ?? 0) + amount;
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
export function countMatch(
  progress: Progress,
  run: Run,
  outcome: "won" | "lost" | "failed",
  played: Record<string, number> = {},
  /** The cards the match was played with, which a resumed match may not share with the deck now showing. */
  deck: { name: string; set?: string; count: number }[] = (run.decks[run.deck]?.picks ?? []).map(({ card, count }) => ({ name: card.name, set: card.set, count })),
): Progress {
  if (outcome === "failed" || run.status !== "playing") return progress;
  // What the board showed at the end is only looked at, not added up.
  const stats = Object.fromEntries(Object.entries(played).filter(([stat]) => !stat.startsWith("end.")));
  const one = (...names: string[]) => names.forEach((name) => (stats[name] = (stats[name] ?? 0) + 1));
  one("played");
  if (outcome === "won") {
    one("won");
    const ended = (name: string) => played[`end.${name}`];
    if ((ended("life") ?? Infinity) <= 1) one("win.lastLife");
    if (ended("hand") === 0) one("win.emptyHand");
    if ((ended("poison") ?? 0) >= 10) one("win.poison");
    else if (ended("library") === 0 && (ended("theirLife") ?? 0) > 0) one("win.deckOut");
    if (ended("life") !== undefined && !played.creatureSpells) one("win.noCreatures");
    const of = new Map<string, number>();
    for (const { name, set, count } of deck) if (set && !(BASICS as readonly string[]).includes(name)) of.set(set, (of.get(set) ?? 0) + count);
    for (const [code, count] of of) if (count >= SET_DECK) one(`setWins.${code}`);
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

/** Runs whose cards are remembered, so that loading an earlier save does not count them again. */
const RUNS_REMEMBERED = 5;

/** How many of each card, by set and name. */
function byName(entries: Entry[]) {
  const counts: Record<string, number> = {};
  for (const { card, count } of entries) if (!isBasic(card)) counts[`${card.set}:${card.name}`] = (counts[`${card.set}:${card.name}`] ?? 0) + count;
  return counts;
}

const remember = (progress: Progress, seed: number, cards: Record<string, number>) => [...(progress.held ?? []).filter((run) => run.seed !== seed), { seed, cards }].slice(-RUNS_REMEMBERED);

/** Cards carried into a new run are not new copies. */
export const carry = (progress: Progress, seed: number, kept: SetCard[]): Progress => ({ ...progress, held: remember(progress, seed, byName(kept.map((card) => ({ card, count: 1 })))) });

/** Counts the cards a run holds that it has not held before. */
export function countCards(progress: Progress, seed: number, pool: Entry[]): Progress {
  const held = { ...progress.held?.find((run) => run.seed === seed)?.cards };
  const now = byName(pool);
  const cards = { ...progress.cards };
  const stats = { ...progress.stats };
  let changed = false;
  for (const [key, count] of Object.entries(now)) {
    const more = count - (held[key] ?? 0);
    if (more <= 0) continue;
    held[key] = count;
    changed = true;
    const owned = cards[key] ?? 0;
    const next = Math.min(4, owned + more);
    if (next === owned) continue;
    cards[key] = next;
    const code = key.slice(0, key.indexOf(":"));
    if (!owned) stats[`collected.${code}`] = (stats[`collected.${code}`] ?? 0) + 1;
    stats[`playsets.${code}`] = (stats[`playsets.${code}`] ?? 0) + next - owned;
  }
  return changed ? grant({ ...progress, cards, stats, held: remember(progress, seed, held) }) : progress;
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
