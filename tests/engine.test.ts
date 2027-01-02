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
import { readPile } from "../src/ui/pileLabels";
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
    expect(Object.keys(tally.counts).filter((name) => /^spells\.[WUBRG]$/.test(name))).toEqual(["spells.G"]);
    if (result.outcome === "won") expect(tally.counts.damage).toBeGreaterThanOrEqual(20);
  });

  it("offers two piles as text that can be read back into cards", { timeout: 180_000 }, async () => {
    const stop = new AbortController();
    const bot = createBot();
    let labels: string[] = [];
    await runMatch({
      deck: deck("Grizzly Bears", "Wastes"),
      opponent: { cards: [{ name: "Curator of Destinies", count: 16 }, { name: "Island", count: 24 }] },
      cards,
      seed: 1,
      concede: stop.signal,
      player: {
        decide(prompt, view) {
          if (prompt.input.type === "chooseFromSelection") {
            labels = prompt.input.options.map((option) => option.label);
            stop.abort();
          }
          return bot.decide(prompt, view);
        },
      },
    });
    const piles = labels.map((label) => readPile(label, ["Island", "Curator of Destinies"]));
    expect(piles.map((pile) => !!pile), JSON.stringify(labels)).toEqual([true, true]);
    // One is face down.
    expect(piles.some((pile) => pile!.count > 0 && !pile!.cards.length)).toBe(true);
    expect(piles.every((pile) => !pile!.cards.length || pile!.cards.length === pile!.count)).toBe(true);
  });

  // A trampler blocked by two or more, so that there is a choice to make.
  it("asks how to split an attacker's damage among its blockers, and does as told", { timeout: 180_000 }, async () => {
    const stop = new AbortController();
    const bot = createBot();
    let chosen: string | undefined;
    let spared: string | undefined;
    let died: string[] = [];
    await runMatch({
      deck: { cards: [{ name: "Colossal Dreadmaw", count: 14 }, { name: "Forest", count: 26 }] },
      opponent: { cards: [{ name: "Wall of Wood", count: 20 }, { name: "Forest", count: 20 }] },
      cards,
      seed: 2,
      concede: stop.signal,
      player: {
        decide(prompt, view) {
          const { input } = prompt;
          if (input.type !== "chooseCombatDamageAssignment" || input.blockerIds.length < 2 || chosen) return bot.decide(prompt, view);
          [spared, chosen] = input.blockerIds as [string, string];
          const assignments = input.blockerIds.map((assigneeId) => ({ assigneeId, damage: assigneeId === chosen ? input.totalDamage : 0 }));
          return { type: input.type, output: { type: "combatDamageAssignmentDecision", assignments } };
        },
        onState(view) {
          const grave = view.zones.filter((zone) => zone.zone === "graveyard").flatMap((zone) => zone.cards.map((card) => card.id));
          if (chosen && grave.includes(chosen)) {
            died = grave;
            stop.abort();
          }
        },
      },
    });
    expect(died).toContain(chosen);
    expect(died).not.toContain(spared);
  });

  // Hakoda lets its owner see the top card of the library, and cast Allies from there.
  it("shows the top of the library, and offers to cast it, when a card allows", { timeout: 180_000 }, async () => {
    const stop = new AbortController();
    const bot = createBot();
    let offered = false;
    await runMatch({
      deck: { cards: [{ name: "Hakoda, Selfless Commander", count: 20 }, { name: "Plains", count: 20 }] },
      opponent: deck("Wastes", "Forest"),
      cards,
      seed: 1,
      concede: stop.signal,
      player: {
        decide(prompt, view) {
          if (prompt.input.type === "chooseAction") {
            const me = view.players.find((p) => p.isHuman)!.id;
            const seen = view.zones.find((zone) => zone.zone === "library" && zone.ownerId === me)!.cards.filter((card) => card.visibility === "visible");
            if (seen.length === 1 && prompt.input.actions.some((action) => action.type === "cast" && action.cardId === seen[0]!.id)) {
              offered = true;
              stop.abort();
            }
          }
          return bot.decide(prompt, view);
        },
      },
    });
    expect(offered).toBe(true);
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
