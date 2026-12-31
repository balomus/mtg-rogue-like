// What can be told about an opponent's deck before the match.
import { isLand, type Entry } from "./deck";
import { typeOf } from "./group";

const COLORS = { W: "White", U: "Blue", B: "Black", R: "Red", G: "Green" };

/** The last bar of the curve counts this mana value and up. */
export const CURVE_TOP = 6;

export function summarize(deck: Entry[]) {
  const spells = deck.filter(({ card }) => !isLand(card));
  const count = (entries: Entry[]) => entries.reduce((sum, entry) => sum + entry.count, 0);
  const creatures = count(spells.filter(({ card }) => typeOf(card) === "Creature"));
  return {
    colors: Object.entries(COLORS).filter(([letter]) => spells.some(({ card }) => card.colors.includes(letter))).map(([, name]) => name),
    creatures,
    others: count(spells) - creatures,
    /** How many spells of each mana value, from 0. */
    curve: Array.from({ length: CURVE_TOP + 1 }, (_, mv) => count(spells.filter(({ card }) => Math.min(Math.floor(card.mv), CURVE_TOP) === mv))),
  };
}
