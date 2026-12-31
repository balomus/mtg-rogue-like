// The shop between matches: packs for coins, and coins for cards. A bought pack's cards
// are the player's at once, but cannot be sold until the pack has been opened.
import { cardKey, change, collect, fromEntries, isBasic, type Cards } from "./deck";
import { openPack, type CardSet, type SetCard } from "./packs";
import { seeded } from "./random";
import { addPacks, RULES, startingLives, type Run } from "./run";

/** How many copies of a card "sell extras" keeps. */
export const KEEP = 4;

/** Open once a match has been won or lost, and until the run is over. */
export const shopOpen = (run: Run) => run.status === "playing" && (run.match > 1 || run.lives < startingLives(run));

/** The character's own sets. */
const ownSets = (run: Run) => run.sets ?? [run.set];

/** The character's sets, then other sets that change with each win. */
export function shopSets(run: Run, codes: string[]): string[] {
  const own = ownSets(run);
  const others = codes.filter((code) => !own.includes(code));
  const random = seeded(run.seed ^ 0x5409);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [others[i], others[j]] = [others[j]!, others[i]!];
  }
  const count = Math.min(RULES.shop.otherSets, others.length);
  // Taken in turn, so that a win brings different ones.
  return [...own, ...Array.from({ length: count }, (_, i) => others[((run.match - 1) * count + i) % others.length]!)];
}

/** The set a pack of the run came from: the starting packs, dealt across the character's sets in turn, then those bought or found. */
export const packSet = (run: Run, at: number) => run.bought?.[at - (run.packs.length - run.bought.length)] ?? ownSets(run)[at % ownSets(run).length]!;

/** The run with one more pack. Unchanged without the coins for it. */
export function buyPack(run: Run, set: CardSet): Run {
  if (!shopOpen(run) || run.coins < RULES.shop.packPrice) return run;
  const bought = run.bought ?? [];
  // Seeded by how many came before, so reloading brings the same cards.
  const pack = openPack(set, seeded((run.seed ^ 0x9ac4) + (bought.length + 1) * 0x85ebca6b));
  return addPacks({ ...run, coins: run.coins - RULES.shop.packPrice }, set.code, [pack]);
}

export function sellPrice(run: Run, card: SetCard): number {
  const price = isBasic(card) ? 0 : ((RULES.shop.sell as Record<string, number>)[card.rarity] ?? 0);
  return Math.round((price * (100 + (run.perks?.sellPay ?? 0))) / 100);
}

/** The cards that may be sold: all but the basic lands and those still in a sealed pack. */
export function sellable(run: Run): Cards {
  const sealed = collect(run.packs.slice(run.opened).flat());
  let cards: Cards = new Map();
  for (const [key, { card, count }] of fromEntries(run.pool)) {
    if (!isBasic(card)) cards = change(cards, card, count - (sealed.get(key)?.count ?? 0));
  }
  return cards;
}

/** How many of each card the deck with the most of it uses. */
export function inDecks(run: Run): Map<string, number> {
  const used = new Map<string, number>();
  for (const { picks } of run.decks) {
    for (const { card, count } of picks) used.set(cardKey(card), Math.max(used.get(cardKey(card)) ?? 0, count));
  }
  return used;
}

/** The decks that would lose a copy if only `left` of the card were owned. */
export const decksOver = (run: Run, card: SetCard, left: number) => run.decks.filter(({ picks }) => (fromEntries(picks).get(cardKey(card))?.count ?? 0) > left);

/** The copies that may be sold without taking any from a deck. */
export function unused(run: Run): Cards {
  const used = inDecks(run);
  const owned = fromEntries(run.pool);
  let cards: Cards = new Map();
  for (const [key, { card, count }] of sellable(run)) cards = change(cards, card, Math.min(count, owned.get(key)!.count - (used.get(key) ?? 0)));
  return cards;
}

export const sellUnused = (run: Run) => [...unused(run).values()].reduce((now, { card, count }) => sell(now, card, count), run);

/** Sells up to `count` of a card. Copies that were in a deck leave it too. */
export function sell(run: Run, card: SetCard, count = 1): Run {
  const sold = Math.min(count, sellable(run).get(cardKey(card))?.count ?? 0);
  if (!shopOpen(run) || sold <= 0) return run;
  const pool = change(fromEntries(run.pool), card, -sold);
  const left = pool.get(cardKey(card))?.count ?? 0;
  const decks = run.decks.map((deck) => {
    const picks = fromEntries(deck.picks);
    const over = (picks.get(cardKey(card))?.count ?? 0) - left;
    return over > 0 ? { ...deck, picks: [...change(picks, card, -over).values()] } : deck;
  });
  return { ...run, coins: run.coins + sold * sellPrice(run, card), pool: [...pool.values()], decks };
}

/** Copies beyond the fourth of a name, cheapest first. No deck's copies are among them. */
export function extras(run: Run): { card: SetCard; count: number }[] {
  const free = unused(run);
  const excess = new Map<string, number>();
  for (const { card, count } of run.pool) excess.set(card.name, (excess.get(card.name) ?? -KEEP) + count);
  return [...free]
    .sort(([, a], [, b]) => sellPrice(run, a.card) - sellPrice(run, b.card))
    .flatMap(([, { card, count }]) => {
      const spare = Math.min(count, excess.get(card.name)!);
      if (spare <= 0) return [];
      excess.set(card.name, excess.get(card.name)! - spare);
      return [{ card, count: spare }];
    });
}

export const sellExtras = (run: Run) => extras(run).reduce((now, { card, count }) => sell(now, card, count), run);
