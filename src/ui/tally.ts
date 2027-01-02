// What the player does in a match that goals count, added up from one board to the next.
import type { CardDto, GameViewDto } from "@manabrew/protocol";

const plusOnes = (card: CardDto | undefined) =>
  Object.entries(card?.counters ?? {}).reduce((sum, [kind, count]) => sum + (kind.toUpperCase().replace(/[^A-Z0-9]/g, "") === "P1P1" ? count : 0), 0);

export function createTally() {
  /**
   * Totals: spells by colour, type and subtype, creatureSpells, kills, damage, lifeGained, draws and counters.
   * "best." is the most reached at once, "feat." whether something happened, and "end." the last board.
   */
  const counts: Record<string, number> = {};
  /** The zone each card was last seen in: an ability of something sacrificed is not a spell. */
  const seen = new Map<string, string>();
  const spells = new Set<string>();
  let before: GameViewDto | undefined;
  const add = (name: string, amount = 1) => (counts[name] = (counts[name] ?? 0) + amount);
  const best = (name: string, amount: number) => amount > (counts[name] ?? 0) && (counts[name] = amount);
  /** Spells cast in the turn being played. */
  let turn = { number: -1, spells: 0 };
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
      for (const type of card.types) add(`spells.type.${type}`);
      for (const subtype of card.subtypes ?? []) add(`spells.sub.${subtype}`);
      if (turn.number !== view.turn) turn = { number: view.turn, spells: 0 };
      best("best.spellsTurn", ++turn.spells);
    }
    const mine = view.players.find((p) => p.id === me);
    const zoneSize = (v: GameViewDto, zone: string, owner: string | undefined) => v.zones.find((z) => z.zone === zone && z.ownerId === owner)?.count ?? 0;
    const attackers = [...now.values()].filter(({ card, zone }) => zone === "battlefield" && card.controllerId === me && card.isAttacking);
    best("best.attackers", attackers.length);
    for (const { card } of attackers) {
      best("best.power", Number(card.power) || 0);
      if (["Flying", "Vigilance", "Trample", "Lifelink", "Haste"].every((keyword) => card.keywords.includes(keyword))) counts["feat.keywords"] = 1;
    }
    if (mine) {
      best("best.life", mine.life);
      const them = view.players.find((p) => p.id !== me);
      Object.assign(counts, { "end.life": mine.life, "end.hand": zoneSize(view, "hand", me), "end.theirLife": them?.life ?? 0, "end.poison": them?.counters?.poison ?? 0, "end.library": zoneSize(view, "library", them?.id) });
    }
    if (before) {
      const old = cardsOf(before);
      // A card gone from the library and one more in hand is a card drawn, or as good as.
      const drawn = Math.min(zoneSize(before, "library", me) - zoneSize(view, "library", me), zoneSize(view, "hand", me) - zoneSize(before, "hand", me));
      // Turn 0 is the opening hand and its mulligans.
      if (drawn > 0 && view.turn > 0) add("draws", drawn);
      const was = before.players.find((p) => p.id === me);
      if (mine && was && mine.life > was.life) add("lifeGained", mine.life - was.life);
      for (const [id, { card, zone }] of now) {
        if (zone !== "battlefield" || card.controllerId !== me || !card.types.includes("Creature")) continue;
        const more = plusOnes(card) - plusOnes(old.get(id)?.zone === "battlefield" ? old.get(id)!.card : undefined);
        if (more > 0) add("counters", more);
      }
      for (const [id, { card, zone }] of old) {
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
