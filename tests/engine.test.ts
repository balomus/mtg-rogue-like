// A whole game on the real engine against Forge's AI. Needs `npm run engine`.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createCardIndex, runMatch, type MatchPlayer } from "../src/engine";
import { bossOpponent, BOSSES } from "../src/run/boss";
import { loadSet } from "../src/run/content";
import { change, collect, fromEntries, toDeck } from "../src/run/deck";
import { openPack } from "../src/run/packs";
import { seeded } from "../src/run/random";
import decks from "../content/decks.json";
import { createTally } from "../src/ui/tally";
import { createBot } from "./bot";

const cards = createCardIndex(readFileSync(new URL("../vendor/forge-wasm/cards.txt", import.meta.url), "utf8"));
const deck = (spell: string, land: string) => ({
  cards: [
    { name: spell, count: 23 },
    { name: land, count: 17 },
  ],
});

describe("the real engine", () => {
  it("plays a deck opened from packs, basic lands from the same set", { timeout: 180_000 }, async () => {
    const set = await loadSet("TRK");
    const random = seeded(5);
    const spells = Array.from({ length: 6 }, () => openPack(set, random)).flat().filter((card) => !card.type.includes("Land"));
    let mine = collect(spells.filter((card) => card.colors === "R" || card.colors === "G").slice(0, 23));
    for (const name of ["Mountain", "Forest"]) mine = change(mine, set.basics.find((card) => card.name === name)!, 9);
    const result = await runMatch({ deck: toDeck(mine, "Mine"), opponent: decks.opponent, player: createBot(), cards, seed: 2 });
    expect(result, JSON.stringify(result)).toMatchObject({ outcome: expect.stringMatching(/won|lost/), unsupportedCards: [] });
  });

  // In pairs, so that every boss deck is played once.
  it.each(Array.from({ length: Math.ceil(BOSSES.length / 2) }, (_, i) => i * 2))("plays the boss decks from %i with no blank cards", { timeout: 180_000 }, async (at) => {
    const [mine, theirs] = await Promise.all(BOSSES.slice(at, at + 2).map(async (boss) => toDeck(fromEntries(bossOpponent(boss, await loadSet(boss.set)).deck), boss.name)));
    const result = await runMatch({ deck: mine!, opponent: theirs!, player: createBot(), cards, seed: 3 });
    expect(result, JSON.stringify(result)).toMatchObject({ outcome: expect.stringMatching(/won|lost/), unsupportedCards: [] });
  });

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

  it("adds up what goals count from a game's boards", { timeout: 180_000 }, async () => {
    const tally = createTally();
    const result = await runMatch({
      deck: deck("Grizzly Bears", "Forest"),
      opponent: deck("Raging Goblin", "Mountain"),
      player: { ...createBot(), onState: tally.see },
      cards,
      seed: 1,
    });
    expect(tally.counts["spells.G"], JSON.stringify([result.outcome, tally.counts])).toBeGreaterThan(0);
    expect(tally.counts.creatureSpells).toBe(tally.counts["spells.G"]);
    expect(Object.keys(tally.counts).filter((name) => name.startsWith("spells."))).toEqual(["spells.G"]);
    if (result.outcome === "won") expect(tally.counts.damage).toBeGreaterThanOrEqual(20);
  });

  // Our engine change (engine/README.md): upstream does not send this choice.
  it("sends odd or even with the card it was chosen for", { timeout: 180_000 }, async () => {
    const bot = createBot();
    const stop = new AbortController();
    const prompts: string[] = [];
    let choices: unknown;
    await runMatch({
      deck: deck("Gollum, Riddle Master", "Swamp"),
      opponent: deck("Grizzly Bears", "Forest"),
      cards,
      seed: 1,
      concede: stop.signal,
      player: {
        decide(prompt, view) {
          prompts.push(prompt.input.type);
          return bot.decide(prompt, view);
        },
        onState(view) {
          for (const zone of view.zones) {
            for (const card of zone.cards) {
              if (card.visibility !== "visible" || zone.zone !== "battlefield" || !card.choices?.length) continue;
              choices = card.choices;
              stop.abort();
            }
          }
        },
      },
    });
    expect(JSON.stringify(choices), prompts.join()).toMatch(/odd|even/i);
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
