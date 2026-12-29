// Writes content/rankings/ from Forge's draft rankings (https://github.com/Card-Forge/forge, GPL-3.0):
// each set's card names, best first. Run with `node scripts/build-rankings.mjs`.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const COMMIT = "16a4481";
const out = new URL("../content/rankings/", import.meta.url);
const sets = new URL("../content/sets/", import.meta.url);
const read = (file) => JSON.parse(readFileSync(new URL(file, sets), "utf8"));
mkdirSync(out, { recursive: true });

for (const { code } of read("index.json")) {
  const response = await fetch(`https://raw.githubusercontent.com/Card-Forge/forge/${COMMIT}/forge-gui/res/draft/rankings/${code.toLowerCase()}.rnk`);
  if (!response.ok) throw new Error(`${code}: ${response.status}`);
  // Lines are "#1|Name|M|SET".
  const names = (await response.text()).split(/\r?\n/).flatMap((line) => (line.startsWith("#") && line.includes("|") ? [line.split("|")[1].trim()] : []));
  writeFileSync(new URL(`${code}.json`, out), `[\n${names.map((name) => JSON.stringify(name)).join(",\n")}\n]\n`);
  const ranked = new Set(names);
  const { cards } = read(`${code}.json`);
  const missing = cards.filter((card) => !ranked.has(card.name) && !card.type.includes("Land"));
  console.log(code, `${names.length} ranked, ${missing.length} of ${cards.length} cards not`, missing.slice(0, 4).map((card) => card.name).join("; "));
}
