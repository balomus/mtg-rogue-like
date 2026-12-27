// Identical lands and tokens are drawn as one stack with a count.
import type { CardDto } from "@manabrew/protocol";

/** `alike` says what two cards must share to be interchangeable, or nothing for a card that stands alone. */
export function group(cards: CardDto[], alike: (card: CardDto) => string | undefined): CardDto[][] {
  const groups = new Map<string, CardDto[]>();
  for (const card of cards) {
    const key = alike(card) ?? card.id;
    groups.set(key, [...(groups.get(key) ?? []), card]);
  }
  return [...groups.values()];
}
