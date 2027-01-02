// Combat movement. The engine applies damage in one step, so the hit is played on the board from before it.
import type { CardDto, GameViewDto, StepKind } from "@manabrew/protocol";
import timing from "../../content/pacing.json";
import { paced } from "./speed";

const BEFORE_DAMAGE: StepKind[] = ["combatBegin", "combatDeclareAttackers", "combatDeclareBlockers"];

const onBoard = (id: string) => document.querySelector<HTMLElement>(`.side [data-card="${id}"]`);

/** Where an element sits in the window, ignoring any movement it is in the middle of. */
function centre(element: HTMLElement) {
  let x = element.offsetWidth / 2;
  let y = element.offsetHeight / 2;
  for (let e: HTMLElement | null = element; e; e = e.offsetParent as HTMLElement | null) {
    x += e.offsetLeft;
    y += e.offsetTop;
  }
  // A crowded row on a phone can be swiped sideways.
  for (let e = element.parentElement; e; e = e.parentElement) x -= e.scrollLeft;
  return { x, y };
}

function towards(from: HTMLElement, to: HTMLElement) {
  const a = centre(from);
  const b = centre(to);
  return { x: b.x - a.x, y: b.y - a.y };
}

/** A card and whatever is attached to it, which move as one. */
const withAttached = (element: HTMLElement): HTMLElement[] =>
  element.parentElement?.classList.contains("attached") ? [...element.parentElement.querySelectorAll<HTMLElement>("[data-card]")] : [element];

/** Room between the blockers of one attacker, in card widths. */
const SPACING = 1.05;

/**
 * * How far apart, in card heights, a blocker stops from its attacker: a card, what is written under it, and
 * room for the line between them.
 */
const CLEAR = 1.36;

/** Moves each blocker in front of what it blocks, and puts every other card back. */
export function placeBlockers(pairs: { blockerId: string; attackerId: string }[]) {
  const moved = new Map<HTMLElement, string>();
  const taken = new Map<string, number>();
  for (const element of document.querySelectorAll<HTMLElement>(".side .row > *")) element.style.marginInline = "";
  // An attacker with several blockers is given their width, so no one else's stand in front of it.
  for (const attackerId of new Set(pairs.map((p) => p.attackerId))) {
    const attacker = onBoard(attackerId);
    const count = pairs.filter((p) => p.attackerId === attackerId).length;
    if (!attacker || count < 2) continue;
    const slot = attacker.closest<HTMLElement>(".attached") ?? attacker;
    slot.style.marginInline = `${((count - 1) * SPACING * attacker.offsetWidth) / 2}px`;
  }
  for (const { blockerId, attackerId } of pairs) {
    const blocker = onBoard(blockerId);
    const attacker = onBoard(attackerId);
    if (!blocker || !attacker) continue;
    // Several blockers stand side by side, centred on their attacker.
    const count = pairs.filter((p) => p.attackerId === attackerId).length;
    const place = taken.get(attackerId) ?? 0;
    taken.set(attackerId, place + 1);
    const way = towards(blocker, attacker);
    const move = `${way.x + (place - (count - 1) / 2) * blocker.offsetWidth * SPACING}px ${Math.sign(way.y) * Math.max(0, Math.abs(way.y) - CLEAR * blocker.offsetHeight)}px`;
    for (const element of withAttached(blocker)) moved.set(element, move);
  }
  // A blocked attacker stays in its row, leaving room for the lines. Only those getting through step forward.
  for (const { attackerId } of pairs) {
    const attacker = onBoard(attackerId);
    if (attacker) for (const element of withAttached(attacker)) moved.set(element, "0px 0px");
  }
  // What is attached to a fighting creature is in the fight with it.
  const fighting = new Set(pairs.flatMap((p) => [p.blockerId, p.attackerId]).flatMap((id) => { const card = onBoard(id); return card ? withAttached(card) : []; }));
  for (const card of document.querySelectorAll<HTMLElement>(".side [data-card]")) {
    card.style.translate = moved.get(card) ?? "";
    card.style.zIndex = moved.has(card) ? "2" : "";
    // Once there are blocks, the creatures out of the fight are dimmed.
    const out = pairs.length > 0 && !card.closest(".row.lands") && !fighting.has(card) && !card.classList.contains("attacking");
    card.classList.toggle("bystander", out);
  }
  drawLines(pairs, moved);
}

/** A line from each blocker to its attacker. Drawn for where the cards will come to rest. */
function drawLines(pairs: { blockerId: string; attackerId: string }[], moved: Map<HTMLElement, string>) {
  const svg = document.querySelector<SVGSVGElement>(".combat-lines");
  const board = svg?.parentElement;
  if (!svg || !board) return;
  const middle = centre(board);
  const corner = { x: middle.x - board.offsetWidth / 2, y: middle.y - board.offsetHeight / 2 };
  svg.innerHTML = pairs
    .flatMap(({ blockerId, attackerId }) => {
      const blocker = onBoard(blockerId);
      const attacker = onBoard(attackerId);
      if (!blocker || !attacker) return [];
      const from = centre(blocker);
      const [x = 0, y = 0] = (moved.get(blocker) ?? "").split(" ").map((part) => parseFloat(part) || 0);
      from.x += x;
      from.y += y;
      const to = centre(attacker);
      const way = Math.sign(from.y - to.y);
      const start = from.y - (way * blocker.offsetHeight) / 2;
      const end = to.y + (way * attacker.offsetHeight) / 2;
      // Down to a bar halfway, which several blockers of one attacker share.
      return `<path d="M ${from.x - corner.x} ${start - corner.y} V ${(start + end) / 2 - corner.y} H ${to.x - corner.x} V ${end - corner.y}" />`;
    })
    .join("");
}

/** Sets newly arrived cards down on the table. */
export function dropIn(ids: string[]) {
  for (const id of ids) {
    onBoard(id)?.animate(
      [
        { scale: 1.35, translate: "0 -25%", opacity: 0 },
        { scale: 0.96, translate: "0 2%", opacity: 1, offset: 0.75 },
        { scale: 1, translate: "0 0", opacity: 1 },
      ],
      { duration: paced(timing.arriveMs), easing: "ease-in" },
    );
  }
}

/** A small swell and glow on cards that something has just happened to. */
export function pulse(ids: string[]) {
  for (const id of ids) {
    onBoard(id)?.animate(
      [{ scale: 1 }, { scale: 1.12, boxShadow: "0 0 0 3px #fff, 0 0 22px 10px #ffd34f", offset: 0.35 }, { scale: 1 }],
      { duration: paced(timing.pulseMs), easing: "ease-out" },
    );
  }
}

/** Whether this change of board is the moment combat damage is dealt. */
export const isHit = (before: GameViewDto, after: GameViewDto) =>
  ["combatDeclareAttackers", "combatDeclareBlockers", "combatFirstStrikeDamage"].includes(before.step) &&
  !BEFORE_DAMAGE.includes(after.step) &&
  after.step !== before.step;

/**
 * The attackers that deal damage as the board goes from `before` to `after`.
 * `blocked` holds every attacker blocked in this combat, even if its blockers have since died.
 */
export function strikers(before: GameViewDto, after: GameViewDto, blocked: ReadonlySet<string>): CardDto[] {
  const has = (card: CardDto, keyword: string) => card.keywords.includes(keyword);
  return before.zones
    .flatMap((z) => (z.zone === "battlefield" ? (z.cards as CardDto[]) : []))
    .filter((card) => {
      if (!card.isAttacking) return false;
      // First strikers hit in a step of their own, and only double strikers hit in both.
      if (after.step === "combatFirstStrikeDamage" && !has(card, "First Strike") && !has(card, "Double Strike")) return false;
      if (before.step === "combatFirstStrikeDamage" && has(card, "First Strike") && !has(card, "Double Strike")) return false;
      // Blocked stays blocked: with its blockers gone, only trample gets through.
      const blockers = before.combatAssignments.some((p) => p.attackerId === card.id);
      return blockers || !blocked.has(card.id) || has(card, "Trample");
    });
}

/** Sends each attacker into its blocker or target. Resolves once the last has hit. */
export async function strike(before: GameViewDto, after: GameViewDto, blocked: ReadonlySet<string>): Promise<void> {
  if (!isHit(before, after)) return;
  const attackers = strikers(before, after, blocked);
  let hits = 0;
  for (const attacker of attackers) {
    const element = onBoard(attacker.id);
    const blocker = before.combatAssignments.find((p) => p.attackerId === attacker.id)?.blockerId;
    const targetId = attacker.attackTargetId ?? attacker.attackingPlayerId;
    const target = blocker ? onBoard(blocker) : (onBoard(targetId!) ?? document.querySelector<HTMLElement>(`[data-player="${targetId}"]`));
    if (!element || !target) continue;
    const way = towards(element, target);
    const delay = hits++ * paced(timing.strikeGapMs);
    for (const part of withAttached(element)) {
      const rest = getComputedStyle(part).translate;
      part.animate(
        [
          { translate: rest, zIndex: 3 },
          { translate: `${way.x * 0.85}px ${way.y * 0.85}px`, zIndex: 3, offset: 0.5, easing: "ease-out" },
          { translate: rest, zIndex: 3 },
        ],
        { duration: paced(timing.strikeMs), delay, easing: "ease-in" },
      );
    }
  }
  // Timed rather than waited for: a hidden tab never finishes an animation.
  if (hits) await new Promise((resolve) => setTimeout(resolve, paced(timing.strikeMs / 2 + (hits - 1) * timing.strikeGapMs)));
}

export interface Damage {
  /** The card or player hit. */
  id: string;
  /** Unknown when the card is already gone and the text gives no number. */
  amount?: number;
  /** The card, or failing that the stack entry, it came from. */
  source?: string;
  spell?: string;
}

/** Damage done outside combat between these two boards, found from what it changed. */
export function damageDealt(before: GameViewDto, after: GameViewDto): Damage[] {
  if (isHit(before, after)) return [];
  const cards = (view: GameViewDto) =>
    new Map(view.zones.flatMap((z) => (z.zone === "battlefield" ? (z.cards as CardDto[]).map((c) => [c.id, c] as const) : [])));
  const now = cards(after);
  const spell = before.stack.find((s) => !s.isCasting && /damage/i.test(s.text));
  // In a bite, the creature named first does the damage, not the spell.
  const biter = spell && /you control deals damage/i.test(spell.text) ? spell.targets[0]?.id : undefined;
  const from = { source: biter ?? spell?.sourceId, spell: spell?.id };
  const gone = spell && !after.stack.some((s) => s.id === spell.id);
  const hits: Damage[] = [];
  for (const [id, was] of cards(before)) {
    const card = now.get(id);
    if (card && card.damage > was.damage) hits.push({ id, amount: card.damage - was.damage, ...from });
    // Destroyed by it, so there is no damage left to read off the card.
    else if (!card && gone && id !== biter && spell.targets.some((t) => t.id === id)) {
      const amount = Number(/(\d+) damage/.exec(spell.text)?.[1]);
      hits.push({ id, amount: amount || undefined, ...from });
    }
  }
  for (const player of after.players) {
    const was = before.players.find((p) => p.id === player.id);
    // Life can be lost without damage, so this needs something that says damage.
    if (spell && was && player.life < was.life) hits.push({ id: player.id, amount: was.life - player.life, ...from });
  }
  return hits;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, paced(ms)));

const middle = (element: Element) => {
  const at = element.getBoundingClientRect();
  return { x: at.left + at.width / 2, y: at.top + at.height / 2 };
};

/** Puts a passing effect over the page, and removes it when it has played. */
function effect(kind: string, at: { x: number; y: number }, frames: Keyframe[], ms: number, text = "") {
  const element = document.body.appendChild(Object.assign(document.createElement("div"), { className: kind, textContent: text }));
  Object.assign(element.style, { left: `${at.x}px`, top: `${at.y}px` });
  element.animate(frames, { duration: paced(ms), easing: "ease-in", fill: "forwards" });
  setTimeout(() => element.remove(), paced(ms));
}

/** Throws a bolt at everything hit and shows the impact. Resolves when the board may change. */
export async function zap(before: GameViewDto, after: GameViewDto): Promise<void> {
  const hits = damageDealt(before, after).flatMap((hit) => {
    const target = onBoard(hit.id) ?? document.querySelector<HTMLElement>(`[data-player="${hit.id}"]`);
    const source = (hit.source && onBoard(hit.source)) || document.querySelector(`[data-spell="${hit.spell}"] .card`);
    return target ? [{ ...hit, target, from: source }] : [];
  });
  if (!hits.length) return;
  const flying = hits.filter((hit) => hit.from);
  for (const { from, target } of flying) {
    const a = middle(from!);
    const b = middle(target);
    effect("bolt", a, [{ scale: 0.3 }, { scale: 1.2, offset: 0.3 }, { translate: `${b.x - a.x}px ${b.y - a.y}px`, scale: 1 }], timing.boltMs);
  }
  if (flying.length) await wait(timing.boltMs);
  for (const { target, amount } of hits) {
    const frames = [{ scale: 0.3, opacity: 1 }, { scale: 1.2, opacity: 1, offset: 0.25 }, { scale: 1, opacity: 1, offset: 0.8 }, { scale: 1.1, opacity: 0 }];
    effect("impact", middle(target), frames, timing.impactMs, amount ? `-${amount}` : "");
    target.animate(["0", "-6px", "6px", "-4px", "4px", "0"].map((x) => ({ translate: x })), { duration: paced(timing.impactMs / 2), composite: "add" });
  }
  await wait(timing.impactMs);
}
