// The engine's prompts and descriptions put into words a player would use.

const VERBS: Record<string, string> = {
  creates: "create", scries: "scry", draws: "draw", gains: "gain", loses: "lose",
  mills: "mill", discards: "discard", surveils: "surveil", sacrifices: "sacrifice", puts: "put",
};

/** Engine text without its internal notes and card numbers. `self` is the card the text is about. */
export const plain = (text: string, self = "this card") =>
  text
    .replace(/\s*(\[(Zone Changer|Attacker|Blocker)[^\]]*\]|\(Targeting: [^)]*\))/g, "")
    .replace(/^[^\n]*? \(\d+\) - /, "")
    .replace(/(?<=[\w!?'.,]) \(\d+\)/g, "")
    .replace(new RegExp(`\\bYou (${Object.keys(VERBS).join("|")})\\b`, "g"), (_, verb: string) => `You ${VERBS[verb]}`)
    .replaceAll("CARDNAME", self);

/** Letters for the things that share a name, so that each can be told from the others. */
export function letters<T>(items: T[], name: (item: T) => string): Map<T, string> {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(name(item), [...(groups.get(name(item)) ?? []), item]);
  return new Map([...groups.values()].flatMap((same) => (same.length > 1 ? same.map((item, i) => [item, String.fromCharCode(65 + i)] as [T, string]) : [])));
}

/** The button for a cost the player may pay or not, such as kicker, and the rest of what it says. */
export function optionalCost(label: string): { use: string; detail: string } | undefined {
  const found = label.match(/^(Teamwork|Multikicker|Kicker|Buyback|Gift|Bargain|Offspring|Casualty|Conspire|Entwine|Squad|Replicate)\b\s*(.*)$/s);
  if (!found) return;
  const [, word, rest = ""] = found;
  const cost = rest.replace(/^[–—:-]\s*/, "");
  // A mana cost fits on the button. Anything longer goes above it.
  const short = /^(\{[^}]+\})+$/.test(cost);
  return { use: `Use ${word!.toLowerCase()}${short ? ` ${cost}` : ""}`, detail: short ? "" : cost };
}
