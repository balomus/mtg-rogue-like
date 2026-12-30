// Identical lands and tokens are drawn as one stack with a count.
import type { CardDto } from "@manabrew/protocol";

/** `alike` says what two cards must share to be interchangeable, or nothing for a card that stands alone. */
export function group<T extends { id: string } = CardDto>(cards: T[], alike: (card: T) => string | undefined): T[][] {
  const groups = new Map<string, T[]>();
  for (const card of cards) {
    const key = alike(card) ?? card.id;
    groups.set(key, [...(groups.get(key) ?? []), card]);
  }
  return [...groups.values()];
}
