// The engine does not say which creatures are saddled or warped, so both are remembered from the stack.
import type { GameViewDto } from "@manabrew/protocol";

export interface Marked {
  /** Permanents that will be exiled at the next end step, then castable from there. */
  warped: Set<string>;
  /** Mounts, to the turn they were saddled in. */
  saddled: Map<string, number>;
}

export const unmarked = (): Marked => ({ warped: new Set(), saddled: new Map() });

export function trackMarks(before: Marked, last: GameViewDto | undefined, view: GameViewDto): Marked {
  const onBoard = new Set(view.zones.flatMap((z) => (z.zone === "battlefield" ? z.cards.map((c) => c.id) : [])));
  const onStack = new Set(view.stack.map((s) => s.sourceId));
  const warped = new Set(before.warped);
  for (const s of view.stack) if (s.isPermanentSpell && s.text.endsWith("(Warped)")) warped.add(s.sourceId);
  for (const id of warped) if (!onBoard.has(id) && !onStack.has(id)) warped.delete(id);
  const saddled = new Map(before.saddled);
  // An ability that has left the stack has resolved, unless it was countered, which saddle all but never is.
  const waiting = new Set(view.stack.map((s) => s.id));
  for (const s of last?.stack ?? []) {
    if (waiting.has(s.id) || !/becomes saddled/i.test(s.sourceAbilityText ?? "")) continue;
    // The keyword saddles its own card; other abilities aim at the mount.
    if (/^Saddle \d/.test(s.sourceAbilityText!)) saddled.set(s.sourceId, view.turn);
    else for (const t of s.targets) if (t.kind !== "player") saddled.set(t.id, view.turn);
  }
  for (const [id, turn] of saddled) if (turn !== view.turn || !onBoard.has(id)) saddled.delete(id);
  return { warped, saddled };
}
