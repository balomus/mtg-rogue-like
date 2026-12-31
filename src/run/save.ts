// The saved run as text. Anything that does not look like one is refused whole.
import type { Run } from "./run";

export const SAVE_KEY = "mtg-roguelike-run";

export const serialize = (run: Run) => JSON.stringify(run);

export const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
export const isCard = (value: unknown) => isObject(value) && ["set", "number", "name", "art", "rarity", "colors", "cost", "type"].every((key) => typeof value[key] === "string") && typeof value.mv === "number";
const isCards = (value: unknown) => Array.isArray(value) && value.every(isCard);
const isEntries = (value: unknown) => Array.isArray(value) && value.every((entry) => isObject(entry) && typeof entry.count === "number" && isCard(entry.card));

const isDeck = (value: unknown) =>
  isObject(value) && typeof value.name === "string" && typeof value.lands === "string" && isEntries(value.picks) && (value.manual === undefined || isObject(value.manual));

/** A save from before there were several decks has its one deck loose in the run. */
function oneDeck(run: Record<string, unknown>) {
  if (run.decks !== undefined) return run;
  const { picks, manual, lands, ...rest } = run;
  return { ...rest, decks: [{ name: "Deck 1", picks, manual, lands }], deck: 0 };
}

export function parse(text: string): Run | undefined {
  let run: unknown;
  try {
    run = JSON.parse(text);
  } catch {
    return;
  }
  if (!isObject(run) || run.version !== 1) return;
  run = oneDeck(run);
  if (!isObject(run)) return;
  const numbers = ["seed", "opened", "coins", "lives", "match"].every((key) => typeof run[key] === "number");
  const words = ["character", "set", "layout"].every((key) => typeof run[key] === "string");
  const cards = Array.isArray(run.packs) && run.packs.every(isCards) && isEntries(run.pool);
  const decks = Array.isArray(run.decks) && run.decks.every(isDeck) && Number.isInteger(run.deck) && run.decks[run.deck as number] !== undefined;
  const opponent = run.opponent === undefined || (isObject(run.opponent) && typeof run.opponent.set === "string" && isEntries(run.opponent.deck));
  const bought = run.bought === undefined || (Array.isArray(run.bought) && run.bought.every((code) => typeof code === "string"));
  const own = run.sets === undefined || (Array.isArray(run.sets) && run.sets.length > 0 && run.sets.every((code) => typeof code === "string"));
  const pack = run.pack === undefined || typeof run.pack === "string";
  if (numbers && words && cards && decks && opponent && bought && own && pack && ["playing", "won", "lost"].includes(run.status as string)) return run as unknown as Run;
}

/** A saved run from a file, if it can be played with the content in use now. */
export function importSave(text: string, pack: string | undefined, codes: string[]): { run: Run } | { problem: string } {
  const run = parse(text);
  if (!run) return { problem: "This file is not a saved run, or it is damaged." };
  if (run.pack !== pack) {
    return { problem: run.pack ? `This save needs the content pack "${run.pack}". Load that pack first, then import the save.` : `This save was made without a content pack. Remove "${pack}" first, then import the save.` };
  }
  const used = [run.set, ...run.decks.map((deck) => deck.lands), ...(run.sets ?? []), ...(run.bought ?? []), ...(run.opponent ? [run.opponent.set] : [])];
  const missing = used.find((code) => !codes.includes(code));
  return missing ? { problem: `This save uses a set the game does not have (${missing}).` } : { run };
}
