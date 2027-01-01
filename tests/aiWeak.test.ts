// content/ai-weak.json has to match the engine's card scripts. Needs `npm run engine`.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import weak from "../content/ai-weak.json";
import { loadSet, SETS } from "../src/run/content";

it("lists every card of our sets that Forge's AI cannot play well", async () => {
  const scripts = readFileSync(new URL("../vendor/forge-wasm/cards.txt", import.meta.url), "utf8").split("\0");
  const marked = new Set(scripts.filter((script) => /^AI:RemoveDeck:All/m.test(script)).flatMap((script) => [...script.matchAll(/^Name:(.+)$/gm)].map((found) => found[1]!.trim())));
  const names = (await Promise.all(SETS.map((set) => loadSet(set.code)))).flatMap((set) => set.cards.map((card) => card.name));
  expect([...new Set(names)].filter((name) => marked.has(name) || marked.has(name.split(" // ")[0]!)).sort()).toEqual([...weak].sort());
});
