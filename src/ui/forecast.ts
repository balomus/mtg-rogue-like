// What combat is about to do, for the combat pop-up. A guess from the cards as they stand: a spell or an
// ability can still change it.
import type { CardDto } from "@manabrew/protocol";

const has = (card: CardDto, keyword: string) => card.keywords.includes(keyword);

const powerOf = (card: CardDto) => Math.max(0, Number(card.power) || 0);
const strikesFirst = (card: CardDto) => has(card, "First Strike") || has(card, "Double Strike");

/** Whether first strikers among the blockers destroy the attacker before it can hit back. */
function cutDown(attacker: CardDto, blockers: CardDto[]) {
  if (strikesFirst(attacker) || has(attacker, "Indestructible")) return false;
  const first = blockers.filter(strikesFirst);
  if (first.some((b) => has(b, "Deathtouch") && powerOf(b) > 0)) return true;
  const dealt = first.reduce((sum, b) => sum + powerOf(b), 0);
  return dealt > 0 && dealt >= Number(attacker.toughness) - attacker.damage;
}

/**
 * The combat damage an attacker gets through to what it attacks. `blocked` stays true once it has been
 * blocked, even with its blockers gone.
 */
export function through(attacker: CardDto, blockers: CardDto[], blocked = blockers.length > 0): number {
  const power = powerOf(attacker);
  const hits = has(attacker, "Double Strike") ? 2 : 1;
  if (!blocked) return power * hits;
  if (cutDown(attacker, blockers)) return 0;
  if (!has(attacker, "Trample")) return 0;
  // Trample: each blocker must first be dealt enough to destroy it.
  const lethal = blockers.reduce((sum, b) => {
    const left = Math.max(0, Number(b.toughness) - b.damage);
    return sum + (has(attacker, "Deathtouch") ? Math.min(1, left) : left);
  }, 0);
  return Math.max(0, power * hits - lethal);
}
