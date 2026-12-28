// Sorts cards into the deck builder's columns.
import { isLand } from "./deck";
import type { SetCard } from "./packs";

export const LAYOUTS = { mv: "Mana value", color: "Color", rarity: "Rarity", type: "Type" } as const;
export type Layout = keyof typeof LAYOUTS;

export const TYPES = ["Creature", "Planeswalker", "Instant", "Sorcery", "Artifact", "Enchantment", "Battle", "Land"] as const;

/** A card with several types goes by the first of these it has. */
export const typeOf = (card: SetCard) =>
  (["Creature", "Land", "Planeswalker", "Instant", "Sorcery", "Artifact", "Enchantment", "Battle"] as const).find((type) => card.type.split(" — ")[0]!.includes(type));

const COLORS = ["White", "Blue", "Black", "Red", "Green", "Multicolor", "Colorless", "Lands"];
const colorOf = (card: SetCard) => (isLand(card) ? 7 : card.colors.length > 1 ? 5 : card.colors ? "WUBRG".indexOf(card.colors) : 6);

const RARITIES = ["common", "uncommon", "rare", "mythic"];
/** Where a rarity stands; anything unusual comes after mythic. */
export const rarityRank = (card: SetCard) => (RARITIES.includes(card.rarity) ? RARITIES.indexOf(card.rarity) : RARITIES.length);

const columns: Record<Layout, { names: string[]; of(card: SetCard): number }> = {
  // Lands cost nothing, so they stand in the first column.
  mv: { names: ["0", "1", "2", "3", "4", "5", "6+"], of: (card) => Math.min(card.mv, 6) },
  color: { names: COLORS, of: colorOf },
  rarity: { names: ["Common", "Uncommon", "Rare", "Mythic", "Special"], of: rarityRank },
  type: { names: [...TYPES, "Other"], of: (card) => (typeOf(card) ? TYPES.indexOf(typeOf(card)!) : TYPES.length) },
};

/** The columns that have cards, each sorted by cost, color and name. */
export function group(cards: SetCard[], layout: Layout): { name: string; cards: SetCard[] }[] {
  const { names, of } = columns[layout];
  const sorted = [...cards].sort((a, b) => a.mv - b.mv || colorOf(a) - colorOf(b) || a.name.localeCompare(b.name));
  return names.map((name, i) => ({ name, cards: sorted.filter((card) => of(card) === i) })).filter((column) => column.cards.length);
}
