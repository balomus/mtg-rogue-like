// The engine offers a choice between piles as text alone: "-- Pile 2 (3 cards) -- Island Bear Cub".
// A face-down pile has no names. The cards are read back out of it, to be shown.
export interface OfferedPile {
  count: number;
  /** Empty for a face-down pile. */
  cards: string[];
}

export const isPile = (label: string) => /^-- Pile \d+ \(\d+ cards?\) --/.test(label);

/** The names in a list run together with spaces, given every name there could be. */
function split(text: string, names: string[]): string[] | undefined {
  if (!text) return [];
  for (const name of names) {
    if (text !== name && !text.startsWith(`${name} `)) continue;
    const rest = split(text.slice(name.length + 1), names);
    if (rest) return [name, ...rest];
  }
}

/** Nothing if the label is not a pile, or names a card that is not among these. */
export function readPile(label: string, names: string[]): OfferedPile | undefined {
  const found = label.match(/^-- Pile \d+ \((\d+) cards?\) --\s*(.*)$/s);
  if (!found) return;
  // The longest first, as one name can begin another.
  const cards = split(found[2]!.trim(), [...names].sort((a, b) => b.length - a.length));
  return cards && { count: Number(found[1]), cards };
}
