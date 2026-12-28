// A whole game on the real engine against Forge's AI. Needs `npm run engine`.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createCardIndex, runMatch, type MatchPlayer } from "../src/engine";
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

  it("carries on when a kicked spell's payment is cancelled", { timeout: 180_000 }, async () => {
    // One Mountain cannot pay the kicker. Cancel after Auto-pay, after tapping by hand, and at once.
    const ways = ["auto", "tap", "none"];
    const cancelled: string[] = [];
    let way: string | undefined;
    let paid = false;
    let undone = 0;
    const bot = createBot();
    const stop = new AbortController();
    const player: MatchPlayer = {
      decide(prompt, view) {
        const { input } = prompt;
        if (input.type === "chooseFromSelection") return { type: input.type, output: { type: "selectionDecision", chosenIndices: [0] } };
        if (input.type === "payManaCost") {
          expect(input.manaCost).toBe("{4}{R}");
          const tap = input.actions.find((a) => a.type === "activateManaAbility");
          if (!paid && way !== "none") {
            paid = true;
            if (way === "auto") return { type: input.type, output: { type: "pay", auto: true } };
            expect(tap).toBeDefined();
            return { type: input.type, output: { type: "act", actionId: tap!.id } };
          }
          cancelled.push(way!);
          way = undefined;
          return { type: input.type, output: { type: "cancel" } };
        }
        if (input.type !== "chooseAction") return bot.decide(prompt, view);
        const undo = input.actions.find((a) => a.type === "undoMana");
        if (undo) {
          undone++;
          return { type: input.type, output: { type: "act", actionId: undo.id } };
        }
        const cards = view.zones.flatMap((zone) => zone.cards);
        const find = (name: string) =>
          input.actions.find((a) => a.type === "cast" && cards.some((c) => c.id === a.cardId && c.visibility === "visible" && c.identity.name === name));
        const land = find("Mountain");
        if (land) return { type: input.type, output: { type: "act", actionId: land.id } };
        const spell = find("Burst Lightning");
        if (spell && cancelled.length < ways.length) {
          way = ways[cancelled.length];
          paid = false;
          return { type: input.type, output: { type: "act", actionId: spell.id } };
        }
        if (cancelled.length === ways.length) stop.abort();
        return { type: input.type, output: { type: "pass", exhaustStack: false } };
      },
    };
    const burn = deck("Burst Lightning", "Mountain");
    const result = await runMatch({ deck: burn, opponent: deck("Raging Goblin", "Mountain"), player, cards, seed: 1, signal: stop.signal });
    // Stopped by the test, not by the engine.
    expect(result, JSON.stringify(result)).toMatchObject({ outcome: "failed", reason: "aborted" });
    expect(cancelled).toEqual(ways);
    expect(undone).toBeGreaterThan(0);
  });
});
