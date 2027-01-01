// Builds an opponent's deck from simulated packs: a simpler version of Forge's LimitedDeckBuilder
// (https://github.com/Card-Forge/forge, GPL-3.0), ranking cards by Forge's draft rankings.
import weak from "../../content/ai-weak.json";
import { autoBasics, collect, isLand, withBasics } from "./deck";
import { openPack, type CardSet, type SetCard } from "./packs";
import type { Random } from "./random";
import { RULES, type Opponent } from "./run";

const COLORS = "WUBRG";
const PAIRS = [...COLORS].flatMap((a, i) => [...COLORS.slice(i + 1)].map((b) => a + b));

/** Cards Forge marks its computer player as unable to play well (`AI:RemoveDeck:All` in their scripts). */
const WEAK = new Set(weak);

/** An opponent whose deck comes from this many packs. */
export function buildOpponent(set: CardSet, ranking: string[], packs: number, random: Random): Opponent {
  const pool = Array.from({ length: packs }, () => openPack(set, random)).flat().filter((card) => !WEAK.has(card.name));
  return { set: set.code, deck: [...buildDeck(pool, ranking, set.basics).values()] };
}

/** A 40-card deck, mostly of two colors, from these cards. */
export function buildDeck(pool: SetCard[], ranking: string[], basics: SetCard[]) {
  const picks = chooseSpells(pool, ranking);
  return withBasics(picks, autoBasics(picks), basics);
}

/** The cards of that deck other than its lands. */
export function chooseSpells(pool: SetCard[], ranking: string[]) {
  const { spells, creatureCurve } = RULES.opponent;
  const places = new Map(ranking.map((name, i) => [name, i]));
  /** From 1 for the best card down to 0 for one that is not ranked. */
  const worth = (card: SetCard) => 1 - (places.get(card.name) ?? ranking.length) / (ranking.length || 1);
  const ranked = pool.filter((card) => !isLand(card)).sort((a, b) => worth(b) - worth(a));
  const playable = (colors: string) => ranked.filter((card) => [...card.colors].every((color) => colors.includes(color)));
  /** How good the best deck of these colors would be. */
  const strength = (colors: string) => playable(colors).slice(0, spells).reduce((sum, card) => sum + worth(card), 0);
  const best = (choices: string[]) => choices.reduce((found, next) => (strength(next) > strength(found) ? next : found));

  let colors = best(PAIRS);
  // Too few cards for two colors: take in another, as few times as will do.
  while (playable(colors).length < spells && colors.length < COLORS.length) {
    colors = best([...COLORS].filter((color) => !colors.includes(color)).map((color) => colors + color));
  }

  const cards = playable(colors);
  const chosen = new Set<number>();
  // The best creatures first, only so many at each cost.
  const room = [...creatureCurve];
  cards.forEach((card, i) => {
    const cost = Math.max(1, Math.min(card.mv, room.length - 1));
    if (card.type.includes("Creature") && room[cost]! > 0 && chosen.size < spells) {
      room[cost]!--;
      chosen.add(i);
    }
  });
  // Then other spells, then whatever is left.
  cards.forEach((card, i) => !card.type.includes("Creature") && chosen.size < spells && chosen.add(i));
  cards.forEach((_, i) => chosen.size < spells && chosen.add(i));
  return collect([...chosen].map((i) => cards[i]!));
}
