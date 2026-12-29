// The built-in content. A set's file is only fetched once it is needed.
import characters from "../../content/characters.json";
import setList from "../../content/sets/index.json";
import type { CardSet } from "./packs";

export const { characters: CHARACTERS, startingPacks: STARTING_PACKS } = characters;
export const SETS: { code: string; name: string }[] = setList;

const files = import.meta.glob<CardSet>(["../../content/sets/*.json", "!../../content/sets/index.json"], { import: "default" });

const rankings = import.meta.glob<string[]>("../../content/rankings/*.json", { import: "default" });

export function loadRanking(code: string): Promise<string[]> {
  const file = rankings[`../../content/rankings/${code}.json`];
  return file ? file() : Promise.reject(new Error(`no rankings for ${code}`));
}

export function loadSet(code: string): Promise<CardSet> {
  const file = files[`../../content/sets/${code}.json`];
  return file ? file() : Promise.reject(new Error(`no set ${code}`));
}
