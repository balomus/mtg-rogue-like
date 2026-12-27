// What changed between two boards, and how long each change should stay up to be followed.
import type { CardDto, GameViewDto } from "@manabrew/protocol";
import { imageKey } from "./images";
import timing from "../../content/pacing.json";

export interface GameEvent {
  text: string;
  /** How long to hold the board. 0 for what the player did themselves. */
  ms: number;
  /** The card to show with it. */
  card?: string;
  /** The board itself shows it, so no banner covers it. */
  quiet?: boolean;
}

export function events(before: GameViewDto | undefined, after: GameViewDto): GameEvent[] {
  if (!before) return [];
  const list: GameEvent[] = [];
  const me = after.players.find((p) => p.isHuman)!.id;
  const who = (id: string) => (id === me ? "You" : "Opponent");
  const cards = (view: GameViewDto) =>
    new Map(view.zones.flatMap((z) => z.cards.flatMap((c) => (c.visibility === "visible" ? [[c.id, { ...c, at: z.zone }] as const] : []))));
  const was = cards(before);
  const now = cards(after);
  const keyOf = (card: CardDto) => imageKey(card.identity);
  const nameOf = (id: string) => now.get(id)?.identity.name ?? was.get(id)?.identity.name;
  const add = (text: string, ms: number, card?: string, quiet?: boolean) => list.push({ text, ms, card, quiet });

  if (after.turn !== before.turn) add(`— Turn ${after.turn}: ${who(after.activePlayerId)} —`, timing.otherMs);

  for (const spell of after.stack) {
    // A spell still being paid for has a stand-in entry, replaced once it is cast.
    if (spell.isCasting || before.stack.some((s) => s.id === spell.id)) continue;
    const name = spell.identity?.name || spell.sourceCard?.identity.name || "a card";
    // A spell's card is on the stack itself; an ability's card is elsewhere.
    const ability = now.get(spell.sourceId)?.at === "battlefield";
    const targets = spell.targets.map((t) => (t.kind === "player" ? who(t.id) : nameOf(t.id))).filter(Boolean);
    const what = ability ? `${name}'s ability` : name;
    const verb = ability ? "uses" : "casts";
    const text = `${who(spell.controllerId)} ${spell.controllerId === me ? verb.slice(0, -1) : verb} ${what}${targets.length ? ` → ${targets.join(", ")}` : ""}`;
    add(text, spell.controllerId === me ? 0 : timing.spellMs, name);
  }

  const attackers: CardDto[] = [];
  for (const [id, card] of now) {
    const old = was.get(id);
    if (card.isAttacking && !old?.isAttacking) attackers.push(card);
    if (card.at === old?.at) continue;
    if (card.at === "battlefield") {
      add(`${who(card.controllerId)}: ${card.identity.name} enters`, card.controllerId === me ? 0 : timing.otherMs, keyOf(card), true);
    } else if (card.at === "graveyard" || card.at === "exile") {
      // Leaving the battlefield matters; a spent spell going away does not need a stop.
      add(`${card.identity.name} goes to ${card.at}`, old?.at === "battlefield" ? timing.otherMs : 0, keyOf(card));
    }
  }
  for (const attacker of attackers) {
    const theirs = attacker.controllerId !== me;
    add(`${who(attacker.controllerId)}: ${attacker.identity.name} attacks`, theirs ? timing.attackMs : 0, keyOf(attacker), true);
  }
  for (const pair of after.combatAssignments) {
    if (before.combatAssignments.some((p) => p.blockerId === pair.blockerId && p.attackerId === pair.attackerId)) continue;
    const theirs = now.get(pair.blockerId)?.controllerId !== me;
    add(`${nameOf(pair.blockerId)} blocks ${nameOf(pair.attackerId)}`, theirs ? timing.attackMs : 0, nameOf(pair.blockerId), true);
  }
  for (const player of after.players) {
    const old = before.players.find((p) => p.id === player.id);
    if (old && old.life !== player.life) add(`${who(player.id)}: life ${old.life} → ${player.life}`, timing.otherMs, undefined, true);
  }
  return list;
}
