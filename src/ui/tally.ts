// What the player does in a match that goals count, added up from one board to the next.
import type { CardDto, GameViewDto } from "@manabrew/protocol";

export function createTally() {
  /** spells.W and the other colours, creatureSpells, kills and damage. */
  const counts: Record<string, number> = {};
  /** The zone each card was last seen in: an ability of something sacrificed is not a spell. */
  const seen = new Map<string, string>();
  const spells = new Set<string>();
  let before: GameViewDto | undefined;
  const add = (name: string, amount = 1) => (counts[name] = (counts[name] ?? 0) + amount);
  const cardsOf = (view: GameViewDto) =>
    new Map(view.zones.flatMap((z) => z.cards.flatMap((c) => (c.visibility === "visible" ? [[c.id, { card: c as CardDto, zone: z.zone }] as const] : []))));

  function see(view: GameViewDto) {
    const me = view.players.find((p) => p.isHuman)?.id;
    const now = cardsOf(view);
    for (const spell of view.stack) {
      // A spell still being paid for has a stand-in entry, replaced once it is cast.
      if (spell.isCasting || spell.controllerId !== me || spells.has(spell.id)) continue;
      spells.add(spell.id);
      // A spell's card is on the stack itself; an ability's card is, or last was, somewhere.
      const card = spell.sourceCard;
      if (!card || now.has(spell.sourceId) || seen.get(spell.sourceId) === "battlefield") continue;
      for (const colour of new Set(card.color.match(/[WUBRG]/g) ?? [])) add(`spells.${colour}`);
      if (card.types.includes("Creature")) add("creatureSpells");
    }
    if (before) {
      for (const [id, { card, zone }] of cardsOf(before)) {
        if (zone !== "battlefield" || card.controllerId === me || !card.types.includes("Creature")) continue;
        const after = now.get(id)?.zone;
        // A token is gone for good, rather than lying in the graveyard.
        if (after === "graveyard" || (!after && card.identity.isToken)) add("kills");
      }
      for (const player of view.players) {
        const old = before.players.find((p) => p.id === player.id);
        if (player.id !== me && old && old.life > player.life) add("damage", old.life - player.life);
      }
    }
    for (const [id, { zone }] of now) seen.set(id, zone);
    before = view;
  }
  return { see, counts };
}
