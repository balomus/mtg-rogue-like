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
  /** The card on the board to draw the eye to. */
  pulse?: string;
}

export const COUNTERS: Record<string, string> = { P1P1: "+1/+1", M1M1: "-1/-1" };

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
  const add = (text: string, ms: number, card?: string, quiet?: boolean, pulse?: string) => list.push({ text, ms, card, quiet, pulse });
  const isAbility = (sourceId: string) => ["battlefield", "graveyard"].includes(now.get(sourceId)?.at ?? "");
  /** An ability has just resolved, so what it did gets a moment even if it is the player's. */
  const resolved = before.stack.some((s) => !s.isCasting && isAbility(s.sourceId) && !after.stack.some((a) => a.id === s.id));

  if (after.turn !== before.turn) add(`— Turn ${after.turn}: ${who(after.activePlayerId)} —`, timing.otherMs);

  for (const spell of after.stack) {
    // A spell still being paid for has a stand-in entry, replaced once it is cast.
    if (spell.isCasting || before.stack.some((s) => s.id === spell.id)) continue;
    const name = spell.identity?.name || spell.sourceCard?.identity.name || "a card";
    // A spell's card is on the stack itself; an ability's card is elsewhere.
    const ability = isAbility(spell.sourceId);
    const targets = spell.targets.map((t) => (t.kind === "player" ? who(t.id) : nameOf(t.id))).filter(Boolean);
    const what = ability ? `${name}'s ability` : name;
    const verb = ability ? "uses" : "casts";
    const text = `${who(spell.controllerId)} ${spell.controllerId === me ? verb.slice(0, -1) : verb} ${what}${targets.length ? ` → ${targets.join(", ")}` : ""}`;
    if (spell.controllerId !== me) add(text, timing.spellMs, name, false, ability ? spell.sourceId : undefined);
    else if (ability) add(text, timing.triggerMs, name, true, spell.sourceId);
    else add(text, 0, name);
  }

  const attackers: CardDto[] = [];
  for (const [id, card] of now) {
    const old = was.get(id);
    if (card.isAttacking && !old?.isAttacking) attackers.push(card);
    if (card.at === "battlefield" && old?.at === "battlefield") {
      const counters = [...new Set([...Object.keys(card.counters ?? {}), ...Object.keys(old.counters ?? {})])].flatMap((kind) => {
        const change = (card.counters?.[kind] ?? 0) - (old.counters?.[kind] ?? 0);
        return change ? [`${change > 0 ? "+" : ""}${change} ${COUNTERS[kind] ?? kind} counter`] : [];
      });
      // Effects wearing off at the end of a turn need no stop.
      const resized = (card.power !== old.power || card.toughness !== old.toughness) && after.turn === before.turn && after.step !== "cleanup";
      if (counters.length) add(`${card.identity.name}: ${counters.join(", ")}`, timing.triggerMs, keyOf(card), true, id);
      else if (resized) add(`${card.identity.name} is now ${card.power}/${card.toughness}`, timing.triggerMs, keyOf(card), true, id);
    }
    if (card.at === old?.at) continue;
    if (card.at === "battlefield") {
      add(`${who(card.controllerId)}: ${card.identity.name} enters`, card.controllerId !== me ? timing.otherMs : resolved ? timing.triggerMs : 0, keyOf(card), true);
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
