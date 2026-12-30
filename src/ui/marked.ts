// The engine does not say which creatures are saddled or warped, or which tokens are only here for now,
// so all of it is remembered from the stack.
import type { GameViewDto } from "@manabrew/protocol";

export interface Marked {
  /** Permanents that will be exiled at the next end step, then castable from there. */
  warped: Set<string>;
  /** Mounts, to the turn they were saddled in. */
  saddled: Map<string, number>;
  /** Tokens that will be sacrificed or exiled, to what says when. */
  temporary: Map<string, string>;
}

export const unmarked = (): Marked => ({ warped: new Set(), saddled: new Map(), temporary: new Map() });

/** When the tokens something makes will go away, if its words say they will. */
function leaving(text: string): string | undefined {
  if (/^Mobilize \b/i.test(text)) return "Leaves at end step";
  const goes = /\b(sacrifice|exile) (it|them|this token|that token|those tokens)\b/i.test(text) || /\btokens?\b.*\b(sacrificed|exiled)\b/i.test(text);
  if (!goes || !/\btoken/i.test(text)) return;
  return /end of combat/i.test(text) ? "Leaves after combat" : /\bend step\b|\bend of (the )?turn\b/i.test(text) ? "Leaves at end step" : undefined;
}

export function trackMarks(before: Marked, last: GameViewDto | undefined, view: GameViewDto): Marked {
  const onBoard = new Set(view.zones.flatMap((z) => (z.zone === "battlefield" ? z.cards.map((c) => c.id) : [])));
  const onStack = new Set(view.stack.map((s) => s.sourceId));
  const warped = new Set(before.warped);
  for (const s of view.stack) if (s.isPermanentSpell && s.text.endsWith("(Warped)")) warped.add(s.sourceId);
  for (const id of warped) if (!onBoard.has(id) && !onStack.has(id)) warped.delete(id);
  const saddled = new Map(before.saddled);
  // An ability that has left the stack has resolved, unless it was countered, which saddle all but never is.
  const waiting = new Set(view.stack.map((s) => s.id));
  const had = new Set(last?.zones.flatMap((z) => (z.zone === "battlefield" ? z.cards.map((c) => c.id) : [])));
  const newTokens = view.zones.flatMap((z) => (z.zone === "battlefield" ? z.cards : [])).filter((c) => !had.has(c.id) && c.visibility === "visible" && c.identity.isToken);
  const temporary = new Map(before.temporary);
  for (const s of last?.stack ?? []) {
    if (waiting.has(s.id)) continue;
    const when = leaving(s.sourceAbilityText || s.text);
    if (when) for (const token of newTokens) temporary.set(token.id, when);
    if (!/becomes saddled/i.test(s.sourceAbilityText ?? "")) continue;
    // The keyword saddles its own card; other abilities aim at the mount.
    if (/^Saddle \d/.test(s.sourceAbilityText!)) saddled.set(s.sourceId, view.turn);
    else for (const t of s.targets) if (t.kind !== "player") saddled.set(t.id, view.turn);
  }
  for (const [id, turn] of saddled) if (turn !== view.turn || !onBoard.has(id)) saddled.delete(id);
  for (const id of temporary.keys()) if (!onBoard.has(id)) temporary.delete(id);
  return { warped, saddled, temporary };
}
