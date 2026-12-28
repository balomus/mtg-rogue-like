// What may go in a deck: at least 40 cards, only copies the player owns, and any number of basic lands.
import type { SetCard } from "./packs";

export const MIN_DECK = 40;

/** Cards by printing, with how many of each. */
export type Cards = Map<string, { card: SetCard; count: number }>;

export const cardKey = (card: SetCard) => `${card.set}:${card.number}`;

export const isBasic = (card: SetCard) => card.type.startsWith("Basic ") && card.type.includes("Land");

export const size = (cards: Cards) => [...cards.values()].reduce((sum, { count }) => sum + count, 0);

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
