// Card image addresses, asked for in batches: Scryfall limits its API calls.
// The images themselves come from cards.scryfall.io, which has no limit.

export interface Printing {
  name: string;
  /** Set code of the printing wanted. For a token, that of the card that made it. */
  set?: string;
  isToken?: boolean;
  /** Scryfall's id of the exact printing. */
  art?: string;
}

/** Where a printing's image is, known from its id without asking the API. */
export const artUrl = (art: string) => `https://cards.scryfall.io/normal/front/${art[0]}/${art[1]}/${art}.jpg`;

/** What an image is filed under. Cards of one name differ from set to set, as two players' basic lands do. */
export const imageKey = (card: { name: string; setCode?: string; isToken?: boolean }) =>
  card.isToken ? `token:${card.setCode}:${card.name}` : card.setCode ? `${card.setCode}:${card.name}` : card.name;

/** The image under a key, or failing that any printing's of a card of that name. */
export const imageFor = (images: Map<string, string>, key: string) =>
  images.get(key) ?? (key.startsWith("token:") ? undefined : images.get(key.slice(key.indexOf(":") + 1)));

interface ScryfallCard {
  id: string;
  name: string;
  set: string;
  image_uris?: { normal: string };
  card_faces?: { name: string; image_uris?: { normal: string } }[];
}

const BATCH = 75;

export async function findImages(printings: Printing[]): Promise<Map<string, string>> {
  const images = new Map<string, string>();
  const wanted = new Map(printings.map((p) => [imageKey({ name: p.name, setCode: p.set, isToken: p.isToken }), p]));
  const missed: Printing[] = [];

  async function look(list: Printing[], inSet: boolean) {
    for (let i = 0; i < list.length; i += BATCH) {
      const batch = list.slice(i, i + BATCH);
      // Scryfall files a set's tokens under its code with a "t" in front, without the word "Token".
      const identifiers = batch.map((p) => {
        const name = p.isToken ? p.name.replace(/ Token$/, "") : p.name;
        if (inSet && p.art) return { id: p.art };
        return { name, set: inSet && p.set ? `${p.isToken ? "t" : ""}${p.set.toLowerCase()}` : undefined };
      });
      const response = await fetch("https://api.scryfall.com/cards/collection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifiers }),
      });
      if (!response.ok) throw new Error(`Scryfall answered ${response.status}`);
      const found = new Map<string, string>();
      for (const card of ((await response.json()) as { data: ScryfallCard[] }).data) {
        const front = card.image_uris?.normal ?? card.card_faces?.[0]?.image_uris?.normal;
        // Also by set, as two sets' cards of one name may be asked for together.
        if (front) found.set(card.name, front).set(card.id, front).set(`${card.set}:${card.name}`, front);
        for (const face of card.card_faces ?? []) {
          const url = face.image_uris?.normal ?? front;
          if (url) found.set(face.name, url).set(`${card.set}:${face.name}`, url);
        }
      }
      batch.forEach((p, n) => {
        const asked = identifiers[n]!;
        const url = "id" in asked ? found.get(asked.id!) : found.get(asked.set ? `${asked.set}:${asked.name}` : asked.name!);
        if (url) {
          images.set(imageKey({ name: p.name, setCode: p.set, isToken: p.isToken }), url);
          if (!p.isToken) images.set(p.name, url);
        } else missed.push(p);
      });
    }
  }

  await look([...wanted.values()], true);
  // A card its set does not have gets any printing. A token does not: it could be a different one.
  await look(missed.splice(0).filter((p) => !p.isToken && p.set), false);
  return images;
}
