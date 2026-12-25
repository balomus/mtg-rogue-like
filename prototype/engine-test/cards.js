// Picks the card scripts one match needs: the cards in the decks, plus every card those refer to.

const NOT_REFERENCES = /^(Name|Oracle|DeckHas|DeckHints|DeckNeeds|Types|Text):/;

/** `bundle` is Forge's card scripts framed as path\0body\0 pairs. */
export function createCardIndex(bundle) {
  const parts = bundle.split("\0");
  const byName = new Map();
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const script = { path: parts[i], body: parts[i + 1] };
    for (const match of script.body.matchAll(/^Name:(.*)$/gm)) {
      const name = match[1].trim();
      // A card's own name (the first) wins over another card's back face of that name.
      if (match.index === 0 || !byName.has(name)) byName.set(name, script);
    }
  }

  // Deliberately generous: any setting whose value is exactly a card's name counts.
  // Some are only words that happen to be names ("Exile"); an extra script is harmless.
  function references(body) {
    const found = [];
    for (const line of body.split(/\r?\n/)) {
      if (NOT_REFERENCES.test(line)) continue;
      for (const value of line.split(/\||\$|:|,| & /)) {
        const word = value.trim();
        // Forge writes a comma inside a name as ";" in some settings.
        for (const name of [word, word.replaceAll(";", ","), ...word.split(";")]) {
          if (byName.has(name)) found.push(name);
        }
        for (const match of word.matchAll(/named([^.+;]+)/g)) {
          const name = match[1].trim().replaceAll(";", ",");
          if (byName.has(name)) found.push(name);
        }
      }
    }
    return found;
  }

  return {
    size: byName.size,
    has: (name) => byName.has(name),
    select(decks) {
      const queue = decks.flatMap((d) => [...d.cards, ...(d.sideboard ?? [])]).map((c) => (c.identity ?? c).name);
      const chosen = new Set();
      for (let i = 0; i < queue.length; i++) {
        const script = byName.get(queue[i]) ?? byName.get(queue[i].split(" // ")[0]);
        if (!script || chosen.has(script)) continue;
        chosen.add(script);
        queue.push(...references(script.body));
      }
      return [...chosen].map((s) => `${s.path}\0${s.body}\0`).join("");
    },
  };
}
