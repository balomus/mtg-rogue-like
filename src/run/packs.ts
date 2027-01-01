// Opens play boosters as the set's content file describes them.
import type { Random } from "./random";

export interface SetCard {
  /** Code of the printing, which for a bonus card is not the pack's set. */
  set: string;
  number: string;
  name: string;
  /** Scryfall's id of this printing, for its image. */
  art: string;
  /** Who painted it. A content pack's set may leave it out. */
  artist?: string;
  rarity: string;
  /** Some of "WUBRG". */
  colors: string;
  mv: number;
  /** Such as "{2}{W}". */
  cost: string;
  type: string;
}

export interface Sheet {
  /** Every card on the sheet is taken, as many times as its weight. */
  fixed?: boolean;
  allowDuplicates?: boolean;
  /** Places in the set's card list, each with its weight. */
  cards: number[][];
}

export interface CardSet {
  code: string;
  name: string;
  /** TCGplayer's number for the sealed pack, for its picture. */
  pack?: string;
  basics: SetCard[];
  cards: SetCard[];
  /** The kinds of pack and how often each comes up. `contents` is cards per sheet. */
  boosters: { weight: number; contents: Record<string, number> }[];
  sheets: Record<string, Sheet>;
}

export function openPack(set: CardSet, random: Random): SetCard[] {
  const booster = set.boosters[pick(set.boosters.map((b) => b.weight), random)]!;
  return Object.entries(booster.contents).flatMap(([name, count]) => {
    const sheet = set.sheets[name]!;
    const card = (place: number[]) => set.cards[place[0]!]!;
    if (sheet.fixed) return sheet.cards.flatMap((place) => Array.from({ length: place[1]! }, () => card(place)));
    const left = [...sheet.cards];
    return Array.from({ length: count }, () => {
      const at = pick(left.map((place) => place[1]!), random);
      return card(sheet.allowDuplicates ? left[at]! : left.splice(at, 1)[0]!);
    });
  });
}

/** A place in the list, each as likely as its weight. */
export function pick(weights: number[], random: Random): number {
  let at = random() * weights.reduce((sum, weight) => sum + weight, 0);
  const found = weights.findIndex((weight) => (at -= weight) < 0);
  return found < 0 ? weights.length - 1 : found;
}
