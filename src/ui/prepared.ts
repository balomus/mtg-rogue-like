// The engine has no "prepared" flag. A prepared creature has a copy of its spell waiting in exile, of the
// same printing, so the two are paired up here and the copy is shown as part of the creature.
import type { CardDto, GameViewDto } from "@manabrew/protocol";

/** Creature to the spell it may cast. */
export type Prepared = Map<string, CardDto>;

const printing = (card: CardDto) => `${card.controllerId} ${card.identity.setCode} ${card.identity.cardNumber}`;

const inZone = (view: GameViewDto | undefined, zone: string) =>
  view?.zones.flatMap((z) => (z.zone === zone ? z.cards.flatMap((c) => (c.visibility === "visible" ? [c as CardDto] : [])) : [])) ?? [];

/** Pairs stay as they were. A new copy goes to a creature that has just arrived, if there is one. */
export function pairPrepared(before: Prepared, last: GameViewDto | undefined, view: GameViewDto): Prepared {
  const copies = inZone(view, "exile").filter((c) => c.identity.isToken && (c.types.includes("Instant") || c.types.includes("Sorcery")));
  const creatures = inZone(view, "battlefield").filter((c) => c.types.includes("Creature"));
  const pairs: Prepared = new Map();
  for (const creature of creatures) {
    const copy = copies.find((c) => c.id === before.get(creature.id)?.id && printing(c) === printing(creature));
    if (copy) pairs.set(creature.id, copy);
  }
  const taken = new Set([...pairs.values()].map((c) => c.id));
  const old = new Set(inZone(last, "battlefield").map((c) => c.id));
  const waiting = [...creatures].sort((a, b) => Number(old.has(a.id)) - Number(old.has(b.id)));
  for (const copy of copies) {
    if (taken.has(copy.id)) continue;
    const creature = waiting.find((c) => !pairs.has(c.id) && printing(c) === printing(copy));
    if (creature) pairs.set(creature.id, copy);
  }
  return pairs;
}
