// The boss matches' ready-made decks, from content/bosses.json.
import content from "../../content/bosses.json";
import type { Entry } from "./deck";
import type { CardSet } from "./packs";
import type { Random } from "./random";
import type { Opponent } from "./run";

export interface Boss {
  match: number;
  name: string;
  theme: string;
  set: string;
  /** Card names with how many of each. */
  cards: Record<string, number>;
}

export const BOSSES: Boss[] = content.bosses as unknown as Boss[];

/** One of the bosses of a match, if it has any. */
export function chooseBoss(match: number, random: Random, bosses = BOSSES): Boss | undefined {
  const here = bosses.filter((boss) => boss.match === match);
  return here[Math.floor(random() * here.length)];
}

/** The boss as an opponent. `set` is the content of the boss's set. */
export function bossOpponent(boss: Boss, set: CardSet): Opponent {
  const entries: Entry[] = Object.entries(boss.cards).map(([name, count]) => {
    // The set's own printing before one from a bonus sheet.
    const card = set.basics.find((c) => c.name === name) ?? set.cards.find((c) => c.name === name && c.set === set.code) ?? set.cards.find((c) => c.name === name);
    if (!card) throw new Error(`${boss.name}'s deck names ${name}, which ${set.name} does not have`);
    return { card, count };
  });
  return { set: set.code, name: boss.name, theme: boss.theme, deck: entries };
}
