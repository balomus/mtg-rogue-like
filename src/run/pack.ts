// Content packs: one JSON file a player loads to add to or change the built-in content.
// The format is described in docs/content-packs.md. A pack is checked whole before it is used.
import type { Boss } from "./boss";
import { BASICS, MIN_DECK } from "./deck";
import type { CardSet } from "./packs";
import { isCard, isObject } from "./save";

export const PACK_KEY = "mtg-roguelike-pack";

export interface Character {
  id: string;
  name: string;
  /** The sets its starting packs come from. */
  sets: string[];
}

export type Rules = typeof import("../../content/run.json");

export interface Content {
  characters: Character[];
  sets: { code: string; name: string }[];
  bosses: Boss[];
  rules: Rules;
}

export interface ContentPack {
  name: string;
  /** Which lists hold only the pack's entries, without the built-in ones. */
  onlyOwn?: ("characters" | "bosses")[];
  characters?: { name: string; sets: string[] }[];
  sets?: (CardSet & { ranking?: string[] })[];
  bosses?: Boss[];
  run?: Record<string, unknown>;
}

/** Entries of the second list replace those of the first with the same key, or join them. */
function merge<T>(built: T[], own: T[], key: (entry: T) => string): T[] {
  const left = new Map(own.map((entry) => [key(entry), entry]));
  const kept = built.map((entry) => {
    const next = left.get(key(entry));
    left.delete(key(entry));
    return next ?? entry;
  });
  return [...kept, ...left.values()];
}

/** The fields given, over the built-in ones. */
function overlay<T>(built: T, own: unknown): T {
  if (own === undefined) return built;
  if (!isObject(built) || !isObject(own)) return own as T;
  return Object.fromEntries(Object.entries(built).map(([key, value]) => [key, overlay(value, own[key])])) as T;
}

export function applyPack(built: Content, pack: ContentPack | undefined): Content {
  if (!pack) return built;
  const only = (list: "characters" | "bosses") => pack.onlyOwn?.includes(list);
  // One that replaces a built-in character keeps its id, which unlock goals go by.
  const characters = (pack.characters ?? []).map((c) => ({ id: built.characters.find((own) => own.name === c.name)?.id ?? `pack:${c.name}`, name: c.name, sets: c.sets }));
  return {
    characters: merge(only("characters") ? [] : built.characters, characters, (c) => c.name),
    sets: merge(built.sets, (pack.sets ?? []).map(({ code, name }) => ({ code, name })), (s) => s.code),
    bosses: merge(only("bosses") ? [] : built.bosses, pack.bosses ?? [], (b) => b.name),
    rules: overlay(built.rules, pack.run),
  };
}

const BY_RARITY: Record<string, number> = { mythic: 0.8, rare: 0.65, uncommon: 0.45 };

/**
 * A ranking for a set that has none. A card on a built-in list keeps its place there,
 * as a share of the list; any other goes by its rarity.
 */
export function rankSet(set: Pick<CardSet, "cards">, own: string[][], others: string[][]): string[] {
  const scores = (lists: string[][]) => {
    const found = new Map<string, number[]>();
    for (const list of lists) list.forEach((name, i) => found.set(name, [...(found.get(name) ?? []), 1 - i / list.length]));
    return new Map([...found].map(([name, all]) => [name, all.reduce((sum, n) => sum + n, 0) / all.length]));
  };
  const first = scores(own);
  const rest = scores(others);
  const worth = new Map(set.cards.map((card) => [card.name, first.get(card.name) ?? rest.get(card.name) ?? BY_RARITY[card.rarity] ?? 0.25]));
  return [...worth].sort(([, a], [, b]) => b - a).map(([name]) => name);
}

// Checking. Each problem is a sentence that says where it is.

type Report = (problem: string) => void;

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";
const isWhole = (value: unknown, least = 0): value is number => Number.isInteger(value) && (value as number) >= least;

/** A list of entries, each with a name of its own. */
function entries(value: unknown, what: string, key: string, report: Report): Record<string, unknown>[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    report(`"${what}" must be a list`);
    return [];
  }
  const seen = new Set<unknown>();
  return value.filter((entry, i): entry is Record<string, unknown> => {
    if (!isObject(entry) || !isText(entry[key])) report(`Entry ${i + 1} of "${what}" needs a "${key}"`);
    else if (seen.has(entry[key])) report(`"${what}" has "${entry[key]}" twice`);
    else return (seen.add(entry[key]), true);
    return false;
  });
}

function checkSet(set: Record<string, unknown>, report: Report) {
  const at = `Set ${set.code}`;
  const before = { bad: false };
  const fail = (problem: string) => ((before.bad = true), report(`${at}: ${problem}`));
  if (!isText(set.name)) fail(`needs a "name"`);
  for (const list of ["basics", "cards"]) {
    const cards = set[list];
    if (!Array.isArray(cards) || !cards.length) fail(`"${list}" must be a list of cards`);
    else {
      const wrong = cards.findIndex((card) => !isCard(card));
      if (wrong >= 0) fail(`card ${wrong + 1} of "${list}" is missing a field (set, number, name, art, rarity, colors, mv, cost or type)`);
    }
  }
  if (set.ranking !== undefined && !(Array.isArray(set.ranking) && set.ranking.every(isText))) fail(`"ranking" must be a list of card names`);
  if (!isObject(set.sheets)) fail(`needs "sheets"`);
  if (!Array.isArray(set.boosters) || !set.boosters.length) fail(`needs at least one booster in "boosters"`);
  if (before.bad) return;
  const names = new Set((set.basics as { name: string }[]).map((card) => card.name));
  const missing = BASICS.filter((name) => !names.has(name));
  if (missing.length) fail(`"basics" has no ${missing.join(", ")}`);
  const cards = (set.cards as unknown[]).length;
  const sheets = set.sheets as Record<string, unknown>;
  const places = (name: string) => {
    const sheet = sheets[name];
    if (!isObject(sheet) || !Array.isArray(sheet.cards) || !sheet.cards.length) return;
    const fine = sheet.cards.every((place) => Array.isArray(place) && isWhole(place[0]) && place[0] < cards && typeof place[1] === "number" && place[1] > 0 && (!sheet.fixed || isWhole(place[1], 1)));
    return fine ? { sheet, length: sheet.cards.length } : undefined;
  };
  for (const booster of set.boosters as unknown[]) {
    if (!isObject(booster) || !(typeof booster.weight === "number" && booster.weight > 0) || !isObject(booster.contents) || !Object.keys(booster.contents).length) {
      return fail(`each booster needs a "weight" above 0 and "contents"`);
    }
    for (const [name, count] of Object.entries(booster.contents)) {
      const found = places(name);
      if (!found) return fail(`sheet "${name}" is missing, or its cards are not [place in "cards", weight] pairs`);
      if (!isWhole(count, 1)) return fail(`a booster must take 1 or more cards from sheet "${name}"`);
      if (!found.sheet.fixed && !found.sheet.allowDuplicates && count > found.length) return fail(`a booster takes ${count} cards from sheet "${name}", which has only ${found.length}`);
    }
  }
}

/** The smallest values the game can run with, where that is not 0. */
const LEAST: Record<string, number> = { matches: 1, lives: 1, startingPacks: 1, spells: 1, "opponent.packs": 1, "map.fewest": 1, "map.most": 1, "opponent.bonusPacks": 1, "recruit.offered": 1 };

/** Run settings must be fields the game has, with values of the same kind. */
function checkRules(own: unknown, built: unknown, path: string, report: Report) {
  const at = `"run${path && `.${path}`}"`;
  const key = path.split(".").pop()!;
  if (isObject(built) && !Array.isArray(built)) {
    if (!isObject(own) || Array.isArray(own)) return report(`${at} must be a group of settings`);
    for (const [name, value] of Object.entries(own)) {
      const next = path ? `${path}.${name}` : name;
      if (!(name in built)) report(`"run.${next}" is not a setting`);
      else checkRules(value, (built as Record<string, unknown>)[name], next, report);
    }
    return;
  }
  const least = LEAST[path] ?? LEAST[key] ?? 0;
  if (Array.isArray(built)) {
    // No bosses or stops at all is allowed; the opponent's numbers are needed.
    const short = path === "bosses" || path === "map.stops" ? 0 : path === "opponent.creatureCurve" ? 2 : 1;
    if (!Array.isArray(own) || own.length < short || !own.every((n) => isWhole(n, least))) report(`${at} must be a list of ${short > 1 ? `at least ${short} ` : ""}whole numbers, ${least} or more`);
  } else if (!isWhole(own, least)) report(`${at} must be a whole number, ${least} or more`);
  else if (path === "opponent.spells" && own > MIN_DECK) report(`${at} can be at most ${MIN_DECK}`);
}

/** The pack in a file, or what is wrong with it. `loadSet` reads a built-in set, for the bosses' cards. */
export async function checkPack(text: string, built: Content, loadSet: (code: string) => Promise<CardSet>): Promise<{ pack?: ContentPack; problems: string[] }> {
  let pack: unknown;
  try {
    pack = JSON.parse(text);
  } catch (cause) {
    return { problems: [`The file is not valid JSON: ${(cause as Error).message}`] };
  }
  const problems: string[] = [];
  const report: Report = (problem) => void problems.push(problem);
  if (!isObject(pack) || Array.isArray(pack)) return { problems: ["The file is not a content pack"] };
  const known = ["name", "onlyOwn", "characters", "sets", "bosses", "run"];
  for (const key of Object.keys(pack)) if (!known.includes(key)) report(`"${key}" is not part of a content pack`);
  if (!isText(pack.name)) report(`The pack needs a "name"`);
  if (!["characters", "sets", "bosses", "run"].some((key) => key in pack)) report("The pack has no characters, sets, bosses or run settings");
  const only = pack.onlyOwn ?? [];
  if (!Array.isArray(only) || !only.every((list) => list === "characters" || list === "bosses")) report(`"onlyOwn" may list "characters" and "bosses"`);

  const sets = entries(pack.sets, "sets", "code", report);
  for (const set of sets) checkSet(set, report);
  const codes = new Set([...built.sets.map((set) => set.code), ...sets.map((set) => set.code as string)]);

  const characters = entries(pack.characters, "characters", "name", report);
  for (const { name, sets: own } of characters) {
    if (!Array.isArray(own) || !own.length) report(`Character ${name}: "sets" must list at least one set code`);
    else for (const code of own) if (!codes.has(code as string)) report(`Character ${name}: there is no set "${code}"`);
  }
  if (Array.isArray(only) && only.includes("characters") && !characters.length) report(`"onlyOwn" leaves out the built-in characters, but the pack has none`);

  if (pack.run !== undefined) checkRules(pack.run, built.rules, "", report);
  // The rest builds on what has been checked so far.
  if (problems.length) return { problems };

  const { bosses: bossMatches } = applyPack(built, pack as unknown as ContentPack).rules;
  for (const boss of entries(pack.bosses, "bosses", "name", report)) {
    const at = `Boss ${boss.name}`;
    if (!isText(boss.theme)) report(`${at}: needs a "theme"`);
    if (!bossMatches.includes(boss.match as number)) report(`${at}: "match" must be one of the boss matches, ${bossMatches.join(" or ") || "of which there are none"}`);
    const cards = boss.cards;
    if (!isObject(cards) || !Object.values(cards).every((count) => isWhole(count, 1))) {
      report(`${at}: "cards" must give a number for each card name`);
    } else if (Object.values(cards).reduce<number>((sum, count) => sum + (count as number), 0) < MIN_DECK) {
      report(`${at}: the deck needs at least ${MIN_DECK} cards`);
    }
    if (!codes.has(boss.set as string)) report(`${at}: there is no set "${boss.set}"`);
    else if (isObject(cards)) {
      const set = (sets.find((s) => s.code === boss.set) as unknown as CardSet | undefined) ?? (await loadSet(boss.set as string));
      const names = new Set([...set.basics, ...set.cards].map((card) => card.name));
      const missing = Object.keys(cards).filter((name) => !names.has(name));
      if (missing.length) report(`${at}: ${set.name} does not have ${missing.join(", ")}`);
    }
  }
  return problems.length ? { problems } : { pack: pack as unknown as ContentPack, problems };
}
