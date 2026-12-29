// What may go in a deck: at least 40 cards, only copies the player owns, and any number of basic lands.
import type { SetCard } from "./packs";

export const MIN_DECK = 40;

export interface Entry {
  card: SetCard;
  count: number;
}

/** Cards by printing, with how many of each. */
export type Cards = Map<string, Entry>;

export const cardKey = (card: SetCard) => `${card.set}:${card.number}`;

export const isBasic = (card: SetCard) => card.type.startsWith("Basic ") && card.type.includes("Land");

export const size = (cards: Cards) => [...cards.values()].reduce((sum, { count }) => sum + count, 0);

/** A saved list as a collection again. `[...cards.values()]` is the other way. */
export const fromEntries = (entries: Entry[]): Cards => new Map(entries.map((entry) => [cardKey(entry.card), entry]));

/** A new collection with `by` more (or fewer) of a card. */
export function change(cards: Cards, card: SetCard, by: number): Cards {
  const next = new Map(cards);
  const count = (cards.get(cardKey(card))?.count ?? 0) + by;
  if (count > 0) next.set(cardKey(card), { card, count });
  else next.delete(cardKey(card));
  return next;
}

export const collect = (list: SetCard[]): Cards => list.reduce((cards, card) => change(cards, card, 1), new Map() as Cards);

/** Why the deck may not be played. Empty when it may. */
export function deckProblems(deck: Cards, pool: Cards): string[] {
  const problems: string[] = [];
  if (size(deck) < MIN_DECK) problems.push(`A deck needs at least ${MIN_DECK} cards`);
  for (const [key, { card, count }] of deck) {
    if (!isBasic(card) && count > (pool.get(key)?.count ?? 0)) problems.push(`You do not own ${count} of ${card.name}`);
  }
  return problems;
}

/** As the engine takes it. */
export const toDeck = (cards: Cards, name: string) => ({
  name,
  cards: [...cards.values()].map(({ card, count }) => ({ name: card.name, set: card.set, art: card.art, count })),
});

export const isLand = (card: SetCard) => card.type.includes("Land");

export const BASICS = ["Plains", "Island", "Swamp", "Mountain", "Forest"] as const;
/** How many of each basic land. */
export type Basics = Partial<Record<(typeof BASICS)[number], number>>;

const LAND_AIM = 17;
const COLORS = "WUBRG";

/**
 * Basic lands for the cards picked: enough to reach 40, but no more than 17 lands
 * in all, shared out by how often each color appears in the mana costs.
 */
export function autoBasics(picks: Cards): Basics {
  const entries = [...picks.values()];
  const lands = entries.reduce((sum, { card, count }) => sum + (isLand(card) ? count : 0), 0);
  const wanted = Math.max(0, Math.min(MIN_DECK - size(picks), LAND_AIM - lands));
  const pips = [0, 0, 0, 0, 0];
  for (const { card, count } of entries) {
    if (isLand(card)) continue;
    for (const [, symbol] of card.cost.matchAll(/\{([^}]*)\}/g)) {
      // A hybrid symbol counts in part for each of its colors.
      const colors = [...symbol!].filter((letter) => COLORS.includes(letter));
      for (const color of colors) pips[COLORS.indexOf(color)]! += count / colors.length;
    }
  }
  const total = pips.reduce((sum, n) => sum + n, 0);
  if (!total || !wanted) return {};
  const exact = pips.map((n) => (wanted * n) / total);
  const shares = exact.map(Math.floor);
  // What rounding down left over goes to the largest remainders.
  const byRemainder = exact.map((n, i) => [n - shares[i]!, i] as const).filter(([, i]) => pips[i]).sort((a, b) => b[0] - a[0]);
  const over = wanted - shares.reduce((sum, n) => sum + n, 0);
  for (let i = 0; i < over; i++) shares[byRemainder[i % byRemainder.length]![1]]!++;
  // A color in the deck gets at least one land, taken from the best supplied.
  for (let i = 0; i < 5; i++) {
    const most = shares.indexOf(Math.max(...shares));
    if (pips[i] && !shares[i] && shares[most]! > 1) {
      shares[most]!--;
      shares[i]!++;
    }
  }
  return Object.fromEntries(BASICS.flatMap((name, i) => (shares[i] ? [[name, shares[i]]] : [])));
}

/** The picks with these basic lands, in the printings of one set. */
export const withBasics = (picks: Cards, basics: Basics, printings: SetCard[]): Cards =>
  printings.reduce((deck, card) => change(deck, card, basics[card.name as keyof Basics] ?? 0), picks);
