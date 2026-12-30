// The game's content: what is built in, with the player's content pack applied. Everything
// else takes content from here. A built-in set's file is only fetched once it is needed.
import bossFile from "../../content/bosses.json";
import characterFile from "../../content/characters.json";
import rules from "../../content/run.json";
import setList from "../../content/sets/index.json";
import { applyPack, PACK_KEY, rankSet, type Content, type ContentPack } from "./pack";
import type { CardSet, SetCard } from "./packs";

export const BUILT_IN: Content = {
  characters: characterFile.characters,
  sets: setList,
  bosses: bossFile.bosses as unknown as Content["bosses"],
  rules,
};

/** The pack the player loaded. It was checked then, so it is taken as it is. */
function stored(): ContentPack | undefined {
  try {
    // No window outside a browser, as in the tests.
    const text = typeof window === "undefined" ? undefined : localStorage.getItem(PACK_KEY);
    return text ? (JSON.parse(text) as ContentPack) : undefined;
  } catch {
    return;
  }
}

/** Changing the pack reloads the page, so this holds until then. */
export const PACK = stored();

export const { characters: CHARACTERS, sets: SETS, bosses: BOSSES, rules: RULES } = applyPack(BUILT_IN, PACK);

const files = import.meta.glob<CardSet>(["../../content/sets/*.json", "!../../content/sets/index.json"], { import: "default" });

const rankings = import.meta.glob<string[]>("../../content/rankings/*.json", { import: "default" });

export function loadBuiltInSet(code: string): Promise<CardSet> {
  const file = files[`../../content/sets/${code}.json`];
  return file ? file() : Promise.reject(new Error(`no set ${code}`));
}

export function loadSet(code: string): Promise<CardSet> {
  const own = PACK?.sets?.find((set) => set.code === code);
  return own ? Promise.resolve(own) : loadBuiltInSet(code);
}

/** A set's card names, best first. A pack's set without a list of its own is given one. */
export async function loadRanking(code: string): Promise<string[]> {
  const own = PACK?.sets?.find((set) => set.code === code);
  if (own?.ranking) return own.ranking;
  const file = rankings[`../../content/rankings/${code}.json`];
  if (!own) return file ? file() : Promise.reject(new Error(`no rankings for ${code}`));
  // The replaced set's list comes first, so that it wins where the lists differ.
  const others = await Promise.all(Object.values(rankings).map((load) => load()));
  return rankSet(own, file ? [await file()] : [], others);
}

/** These cards' names, best first, judged by the lists of every set. */
export async function rankCards(cards: SetCard[]): Promise<string[]> {
  return rankSet({ cards }, [], await Promise.all(SETS.map(({ code }) => loadRanking(code))));
}
