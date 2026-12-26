// A whole game on the real engine against Forge's AI. Needs `npm run engine`.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createCardIndex, runMatch } from "../src/engine";
import { createBot } from "./bot";

const cards = createCardIndex(readFileSync(new URL("../vendor/forge-wasm/cards.txt", import.meta.url), "utf8"));
const deck = (spell: string, land: string) => ({
  cards: [
    { name: spell, count: 23 },
    { name: land, count: 17 },
  ],
});

describe("the real engine", () => {
  it("plays a match to a winner", { timeout: 180_000 }, async () => {
    const result = await runMatch({
      deck: deck("Grizzly Bears", "Forest"),
      opponent: deck("Raging Goblin", "Mountain"),
      player: createBot(),
      cards,
      seed: 1,
    });
    expect(result, JSON.stringify(result)).toMatchObject({ outcome: expect.stringMatching(/won|lost/), unsupportedCards: [] });
    expect(result.turns).toBeGreaterThan(2);
  });
});
