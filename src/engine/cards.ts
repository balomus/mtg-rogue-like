// Picks the card scripts one match needs: the cards in the decks, plus every card those refer to.
// The engine is built without card scripts (engine/modify.py), so this decides what it knows about.

const NOT_REFERENCES = /^(Name|Oracle|DeckHas|DeckHints|DeckNeeds|Types|Text):/;

export interface CardIndex {
  has(name: string): boolean;
  /** One card's own script. */
  script(name: string): string | undefined;
  /** The scripts for these cards and all they refer to, in the engine's framing. */
  select(names: string[]): string;
}

/** `bundle` is the engine's cards.txt: Forge's card scripts framed as path\0body\0 pairs. */
export function createCardIndex(bundle: string): CardIndex {
  const parts = bundle.split("\0");
  type Script = { path: string; body: string };
  const byName = new Map<string, Script>();
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const script = { path: parts[i]!, body: parts[i + 1]! };
    for (const match of script.body.matchAll(/^Name:(.*)$/gm)) {
      const name = match[1]!.trim();
      // A card's own name (the first) wins over another card's back face of that name.
      if (match.index === 0 || !byName.has(name)) byName.set(name, script);
    }
  }
  const find = (name: string) => byName.get(name) ?? byName.get(name.split(" // ")[0]!);

  // Deliberately generous: any setting whose value is exactly a card's name counts.
  // Some are only words that happen to be names ("Exile"); an extra script is harmless.
  function references(body: string): string[] {
    const found: string[] = [];
    for (const line of body.split(/\r?\n/)) {
      if (NOT_REFERENCES.test(line)) continue;
      for (const value of line.split(/\||\$|:|,| & /)) {
        const word = value.trim();
        // Forge writes a comma inside a name as ";" in some settings.
        for (const name of [word, word.replaceAll(";", ","), ...word.split(";")]) {
          if (byName.has(name)) found.push(name);
        }
        for (const match of word.matchAll(/named([^.+;]+)/g)) {
          const name = match[1]!.trim().replaceAll(";", ",");
          if (byName.has(name)) found.push(name);
        }
      }
    }
    return found;
  }

  return {
    has: (name) => find(name) !== undefined,
    script: (name) => find(name)?.body,
    select(names) {
      const queue = [...names];
      const chosen = new Set<Script>();
      for (let i = 0; i < queue.length; i++) {
        const script = find(queue[i]!);
        if (!script || chosen.has(script)) continue;
        chosen.add(script);
        queue.push(...references(script.body));
      }
      return [...chosen].map((s) => `${s.path}\0${s.body}\0`).join("");
    },
  };
}
