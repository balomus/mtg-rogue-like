// Writes content/sets/ from MTGJSON (https://mtgjson.com, MIT): each set's cards and play booster odds.
// Run with `node scripts/build-sets.mjs [folder]`. Downloads are kept in the folder and reused.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SETS = ["FDN", "DFT", "TDM", "EOE", "ECL", "SOS", "FRA", "FIN", "SPM", "TLA", "TMT", "MSH", "HOB", "TRK"];
/** Where MTGJSON's name is not the one the engine knows. */
const RENAMED = { "All Good Things...": "All Good Things . . ." };
const BASICS = ["Plains", "Island", "Swamp", "Mountain", "Forest"];

const cache = process.argv[2] ?? join(tmpdir(), "mtgjson");
const out = new URL("../content/sets/", import.meta.url);
mkdirSync(cache, { recursive: true });
mkdirSync(out, { recursive: true });

async function download(code) {
  const file = join(cache, `${code}.json`);
  if (!existsSync(file)) {
    const response = await fetch(`https://mtgjson.com/api/v5/${code}.json`);
    if (!response.ok) throw new Error(`${code}: ${response.status}`);
    writeFileSync(file, await response.text());
  }
  return JSON.parse(readFileSync(file, "utf8")).data;
}

const sets = [];
for (const code of SETS) sets.push(await download(code));

const byUuid = new Map();
const bonus = new Set(sets.flatMap((set) => set.booster.play.sourceSetCodes).filter((code) => !SETS.includes(code)));
for (const set of [...sets, ...(await Promise.all([...bonus].map(download)))]) {
  for (const card of set.cards) byUuid.set(card.uuid, card);
}

function trim(card) {
  // Forge knows a two-faced card by its front, and only a split card by both halves.
  const name = ["split", "aftermath"].includes(card.layout) ? card.name : (card.faceName ?? card.name);
  return {
    set: card.setCode,
    number: card.number,
    name: RENAMED[name] ?? name,
    art: card.identifiers.scryfallId,
    // Shown where only the art is, as on the map: Scryfall asks for the name there.
    artist: card.artist,
    rarity: card.rarity,
    colors: card.colors.join(""),
    mv: card.manaValue,
    cost: card.manaCost ?? "",
    type: card.type,
  };
}

/** A list with one item to a line, so changes to it can be read. */
const lines = (items) => `[\n${items.map((item) => JSON.stringify(item)).join(",\n")}\n]`;

for (const set of sets) {
  const cards = [];
  const places = new Map();
  const place = (uuid) => {
    if (!places.has(uuid)) {
      const card = byUuid.get(uuid);
      if (!card) throw new Error(`${set.code}: no card ${uuid}`);
      places.set(uuid, cards.push(trim(card)) - 1);
    }
    return places.get(uuid);
  };
  const { boosters, sheets } = set.booster.play;
  const trimmed = Object.entries(sheets).map(([name, sheet]) => {
    if (sheet.balanceColors) throw new Error(`${set.code}: sheet ${name} balances colours, which is not supported`);
    const entry = {
      fixed: sheet.fixed || undefined,
      allowDuplicates: sheet.allowDuplicates || undefined,
      cards: Object.entries(sheet.cards).map(([uuid, weight]) => [place(uuid), weight]),
    };
    return `${JSON.stringify(name)}: ${JSON.stringify(entry)}`;
  });
  const basics = BASICS.map((name) => {
    const printings = set.cards.filter((card) => card.name === name && card.supertypes.includes("Basic"));
    printings.sort((a, b) => parseInt(a.number, 10) - parseInt(b.number, 10));
    if (!printings[0]) throw new Error(`${set.code}: no ${name}`);
    return trim(printings[0]);
  });
  // TCGplayer's number for the sealed play booster, for its picture.
  const sealed = set.sealedProduct.find((product) => product.category === "booster_pack" && product.subtype === "play");
  writeFileSync(
    new URL(`${set.code}.json`, out),
    `{
"code": ${JSON.stringify(set.code)},
"name": ${JSON.stringify(set.name)},
"pack": ${JSON.stringify(sealed?.identifiers.tcgplayerProductId)},
"basics": ${lines(basics)},
"cards": ${lines(cards)},
"boosters": ${lines(boosters.map(({ contents, weight }) => ({ weight, contents })))},
"sheets": {
${trimmed.join(",\n")}
}
}
`,
  );
  console.log(set.code, cards.length, "cards");
}
writeFileSync(new URL("index.json", out), `${lines(sets.map(({ code, name }) => ({ code, name })))}\n`);
