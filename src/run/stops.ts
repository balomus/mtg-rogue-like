// The stops that wait for the player: a recruit, a peddler and a mirror. Each has until the player leaves it.
import { RULES } from "./content";
import { cardKey, isBasic } from "./deck";
import { placeOf, type Place } from "./map";
import type { CardSet, SetCard } from "./packs";
import { seeded, type Random } from "./random";
import { addCards, leave, type Run } from "./run";
import { sellable } from "./shop";

export const RARITIES = ["uncommon", "rare", "mythic"] as const;

/** A set's cards of one rarity, its own printings if it has any: a bonus sheet's would crowd them out. */
function cardsOf(set: CardSet, rarity: string): SetCard[] {
  const all = set.cards.filter((card) => card.rarity === rarity && !isBasic(card));
  const own = all.filter((card) => card.set === set.code);
  return own.length ? own : all;
}

const one = <T>(list: T[], random: Random) => list[Math.floor(random() * list.length)]!;

/** Rares and mythics to choose one of, each of a different colour. */
export function recruits(set: CardSet, random: Random, rules = RULES): SetCard[] {
  const found: SetCard[] = [];
  const [rare, mythic] = [cardsOf(set, "rare"), cardsOf(set, "mythic")];
  while (found.length < rules.recruit.offered) {
    const fresh = (card: SetCard) => found.every((other) => other.colors !== card.colors && other.name !== card.name);
    const [wanted, other] = random() * 100 < rules.recruit.mythicChance ? [mythic, rare] : [rare, mythic];
    const from = wanted.filter(fresh).length ? wanted.filter(fresh) : other.filter(fresh);
    if (!from.length) break;
    found.push(one(from, random));
  }
  return found;
}

/** The run with the place it is at changed. */
function here(run: Run, changes: Partial<Place>): Run {
  const { steps, path, cleared } = run.map!;
  const places = steps[cleared]!.places.map((place, at) => (at === path[cleared] ? { ...place, ...changes } : place));
  return { ...run, map: { ...run.map!, steps: steps.map((step, i) => (i === cleared ? { ...step, places } : step)) } };
}

/** The peddler's cards, drawn on arrival from the sets the shop sells then. The same run brings the same ones. */
export function stockPeddler(run: Run, sets: CardSet[]): Run {
  const place = placeOf(run);
  if (place?.kind !== "peddler" || place.cards || !sets.length) return run;
  const random = seeded((run.seed ^ 0x7edd) + (run.map!.cleared + 1) * 0x9e3779b9);
  const cards: SetCard[] = [];
  for (const rarity of RARITIES) {
    for (let n = 0; n < RULES.peddler.stock[rarity]; n++) {
      const from = sets.map((set) => cardsOf(set, rarity).filter((card) => cards.every((other) => other.name !== card.name))).filter((list) => list.length);
      if (from.length) cards.push(one(one(from, random), random));
    }
  }
  return here(run, { cards });
}

export const peddlerPrice = (card: SetCard) => (RULES.peddler.prices as Record<string, number>)[card.rarity] ?? 0;

/** Buys one of the peddler's cards. Unchanged without the coins for it, or once it is sold. */
export function buyCard(run: Run, at: number): Run {
  const place = placeOf(run);
  const card = place?.kind === "peddler" ? place.cards?.[at] : undefined;
  if (!card || place!.sold?.includes(at) || run.coins < peddlerPrice(card)) return run;
  return here({ ...run, coins: run.coins - peddlerPrice(card), pool: addCards(run.pool, [card]) }, { sold: [...(place!.sold ?? []), at] });
}

/** Takes one of the recruits, which ends the stop. */
export function takeRecruit(run: Run, at: number): Run {
  const place = placeOf(run);
  const card = place?.kind === "recruit" ? place.cards?.[at] : undefined;
  return card ? leave({ ...run, pool: addCards(run.pool, [card]) }) : run;
}

/** Copies a card the player owns, basic lands and sealed packs aside, which ends the stop. */
export function copyCard(run: Run, card: SetCard): Run {
  if (placeOf(run)?.kind !== "mirror" || !sellable(run).has(cardKey(card))) return run;
  return leave({ ...run, pool: addCards(run.pool, [card]) });
}

/** Done with the stop, whether or not anything was had from it. */
export const leaveStop = (run: Run): Run => (["recruit", "peddler", "mirror"].includes(placeOf(run)?.kind ?? "") ? leave(run) : run);
