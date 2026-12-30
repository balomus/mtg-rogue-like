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
    .replace(/\bof Your\b/g, "of your")
    .replace(/\bYou may have that player shuffle their library/g, "You may shuffle your library")
    .replace(new RegExp(`\\bYou (${Object.keys(VERBS).join("|")})\\b`, "g"), (_, verb: string) => `You ${VERBS[verb]}`)
    .replaceAll("CARDNAME", self);

/** A button's text, without the bracketed reminder of what a keyword means. The large view has it. */
export const brief = (text: string) => text.replace(/\s*\([^()]*\.\)/g, "");

/** What a spell on the stack says, unless that only repeats its name, or its name, type and size. */
export const stackText = (text: string, name = "") => {
  const said = plain(text, name);
  return said === name || /^(.* - )?Creature [\d*]+ \/ [\d*]+$/.test(said) ? "" : said;
};

/** Such as "Sagu Wildling: cast Roost Seek", where the button would not say which card it is. */
export const castLabel = (label: string, name: string) =>
  label.startsWith("Cast ") && !label.includes(name) ? `${name}: cast ${label.slice(5)}` : label;

/** The button that turns down an optional cost, such as "Don't sacrifice". */
export function declineLabel(text: string): string | undefined {
  const verb = text.match(/\byou may (sacrifice|discard|return|exile|tap)\b/i)?.[1];
  return verb && `Don't ${verb.toLowerCase()}`;
}

/** The two answers to a yes or no question, in words that fit what is asked. */
export function answers(yes: string | undefined, no: string | undefined, asked: string): [string, string] {
  const vague = (label: string | undefined) => !label || /^(accept|decline|yes|no|ok|cancel)$/i.test(label);
  const [usual, other] = /\bshuffle\b/i.test(asked) ? ["Shuffle", "Keep this order"] : ["Yes", "No"];
  return [vague(yes) ? usual! : yes!, vague(no) ? other! : no!];
}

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
