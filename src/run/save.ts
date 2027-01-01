// The saved run as text. Anything that does not look like one is refused whole.
import { KINDS, OUTCOMES, settle } from "./map";
import type { Run } from "./run";

export const SAVE_KEY = "mtg-roguelike-run";

export const serialize = (run: Run) => JSON.stringify(run);

export const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
export const isCard = (value: unknown) => isObject(value) && ["set", "number", "name", "art", "rarity", "colors", "cost", "type"].every((key) => typeof value[key] === "string") && typeof value.mv === "number";
const isCards = (value: unknown) => Array.isArray(value) && value.every(isCard);
const isEntries = (value: unknown) => Array.isArray(value) && value.every((entry) => isObject(entry) && typeof entry.count === "number" && isCard(entry.card));

const isDeck = (value: unknown) =>
  isObject(value) && typeof value.name === "string" && typeof value.lands === "string" && isEntries(value.picks) && (value.manual === undefined || isObject(value.manual));

const isOpponent = (value: unknown) => isObject(value) && typeof value.set === "string" && isEntries(value.deck);

const isPlace = (value: unknown, next: number) =>
  isObject(value) &&
  (KINDS as readonly unknown[]).includes(value.kind) &&
  Array.isArray(value.links) &&
  (next === 0 || value.links.length > 0) &&
  (value.row === undefined || (Number.isInteger(value.row) && (value.row as number) >= 0)) &&
  value.links.every((at) => Number.isInteger(at) && at >= 0 && at < next) &&
  (value.opponent === undefined ? !["match", "hard", "boss"].includes(value.kind as string) && value.outcome !== "match" : isOpponent(value.opponent)) &&
  (value.outcome === undefined ? value.kind !== "mystery" : (OUTCOMES as readonly unknown[]).includes(value.outcome)) &&
  (value.packs === undefined ? value.kind !== "treasure" && value.outcome !== "pack" : Array.isArray(value.packs) && value.packs.every(isCards) && typeof value.set === "string") &&
  (value.cards === undefined ? value.kind !== "recruit" : isCards(value.cards)) &&
  (value.kind !== "recruit" || typeof value.set === "string") &&
  (value.sold === undefined || (Array.isArray(value.sold) && value.sold.every((at) => Number.isInteger(at))));

function isMap(value: unknown) {
  if (!isObject(value) || !Array.isArray(value.steps) || !Array.isArray(value.path)) return false;
  const { steps, path, cleared } = value;
  if (!steps.length || !steps.every((step) => isObject(step) && Array.isArray(step.places) && step.places.length > 0 && (step.match === undefined || typeof step.match === "number"))) return false;
  if (!steps.every((step, i) => step.places.every((place: unknown) => isPlace(place, steps[i + 1]?.places.length ?? 0)))) return false;
  if (path.length > steps.length || !path.every((at, i) => steps[i].places[at] !== undefined)) return false;
  return cleared === path.length || cleared === path.length - 1;
}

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
  const opponent = run.opponent === undefined || isOpponent(run.opponent);
  const map = run.map === undefined || isMap(run.map);
  const bought = run.bought === undefined || (Array.isArray(run.bought) && run.bought.every((code) => typeof code === "string"));
  const own = run.sets === undefined || (Array.isArray(run.sets) && run.sets.length > 0 && run.sets.every((code) => typeof code === "string"));
  const pack = run.pack === undefined || typeof run.pack === "string";
  const extra = run.perks;
  const perks = extra === undefined || (isObject(extra) && ["lives", "winPay", "sellPay"].every((key) => typeof extra[key] === "number"));
  if (numbers && words && cards && perks && decks && opponent && bought && own && pack && map && ["playing", "won", "lost"].includes(run.status as string)) return settle(run as unknown as Run);
}

/** A saved run from a file, if it can be played with the content in use now. */
export function importSave(text: string, pack: string | undefined, codes: string[]): { run: Run } | { problem: string } {
  const run = parse(text);
  if (!run) return { problem: "This file is not a saved run, or it is damaged." };
  if (run.pack !== pack) {
    return { problem: run.pack ? `This save needs the content pack "${run.pack}". Load that pack first, then import the save.` : `This save was made without a content pack. Remove "${pack}" first, then import the save.` };
  }
  const places = run.map?.steps.flatMap((step) => step.places) ?? [];
  const used = [run.set, ...run.decks.map((deck) => deck.lands), ...(run.sets ?? []), ...(run.bought ?? []), ...(run.opponent ? [run.opponent.set] : []), ...places.flatMap(({ set, opponent }) => [set, opponent?.set].filter((code) => code !== undefined))];
  const missing = used.find((code) => !codes.includes(code));
  return missing ? { problem: `This save uses a set the game does not have (${missing}).` } : { run };
}
