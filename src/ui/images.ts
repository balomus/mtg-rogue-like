// Card image addresses, asked for once per game in a single batch: Scryfall limits its API calls.
// The images themselves come from cards.scryfall.io, which has no limit.

interface ScryfallCard {
  name: string;
  image_uris?: { normal: string };
  card_faces?: { name: string; image_uris?: { normal: string } }[];
}

const BATCH = 75;

export async function findImages(names: string[]): Promise<Map<string, string>> {
  const images = new Map<string, string>();
  const unique = [...new Set(names)];
  for (let i = 0; i < unique.length; i += BATCH) {
    const response = await fetch("https://api.scryfall.com/cards/collection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifiers: unique.slice(i, i + BATCH).map((name) => ({ name })) }),
    });
    if (!response.ok) throw new Error(`Scryfall answered ${response.status}`);
    for (const card of ((await response.json()) as { data: ScryfallCard[] }).data) {
      const front = card.image_uris?.normal ?? card.card_faces?.[0]?.image_uris?.normal;
      if (front) images.set(card.name, front);
      for (const face of card.card_faces ?? []) {
        const url = face.image_uris?.normal ?? front;
        if (url) images.set(face.name, url);
      }
    }
  }
  return images;
}
