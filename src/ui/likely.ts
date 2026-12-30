// Ranks the options of a long list, such as creature types, by how much the player's deck is about each.

export type Rank = (label: string) => number;

const plural = (word: string) => (word.endsWith("f") ? `${word.slice(0, -1)}ves` : `${word}s`);
const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `scripts` holds Forge's card script for every card in the deck, once per copy. */
export function rankFor(scripts: string[]): Rank {
  const lines = (key: string) => scripts.map((script) => [...script.matchAll(new RegExp(`^${key}:(.*)$`, "gm"))].map((m) => m[1]).join(" "));
  const types = lines("Types");
  const texts = lines("Oracle");
  const known = new Map<string, number>();
  return (label) => {
    let score = known.get(label);
    if (score === undefined) {
      const word = new RegExp(`\\b(${escape(label)}|${escape(plural(label))})\\b`);
      // Being a type counts for far more than being mentioned.
      score = types.filter((t) => word.test(t)).length * 100 + texts.filter((t) => word.test(t)).length;
      known.set(label, score);
    }
    return score;
  };
}
