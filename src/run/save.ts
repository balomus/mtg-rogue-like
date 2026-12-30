// The saved run as text. Anything that does not look like one is refused whole.
import type { Run } from "./run";

export const SAVE_KEY = "mtg-roguelike-run";

export const serialize = (run: Run) => JSON.stringify(run);

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isCard = (value: unknown) => isObject(value) && ["set", "number", "name", "art", "rarity", "colors", "cost", "type"].every((key) => typeof value[key] === "string") && typeof value.mv === "number";
const isCards = (value: unknown) => Array.isArray(value) && value.every(isCard);
const isEntries = (value: unknown) => Array.isArray(value) && value.every((entry) => isObject(entry) && typeof entry.count === "number" && isCard(entry.card));

export function parse(text: string): Run | undefined {
  let run: unknown;
  try {
    run = JSON.parse(text);
  } catch {
    return;
  }
  if (!isObject(run) || run.version !== 1) return;
  const numbers = ["seed", "opened", "coins", "lives", "match"].every((key) => typeof run[key] === "number");
  const words = ["character", "set", "lands", "layout"].every((key) => typeof run[key] === "string");
  const cards = Array.isArray(run.packs) && run.packs.every(isCards) && isEntries(run.pool) && isEntries(run.picks);
  const opponent = run.opponent === undefined || (isObject(run.opponent) && typeof run.opponent.set === "string" && isEntries(run.opponent.deck));
  const bought = run.bought === undefined || (Array.isArray(run.bought) && run.bought.every((code) => typeof code === "string"));
  if (numbers && words && cards && opponent && bought && ["playing", "won", "lost"].includes(run.status as string)) return run as unknown as Run;
}
