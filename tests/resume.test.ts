// A match replayed from its record on a new engine. Needs `npm run engine`.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createCardIndex, runMatch, type MatchPlayer, type MatchRecord } from "../src/engine";
import { bossOpponent, BOSSES } from "../src/run/boss";
import { loadSet } from "../src/run/content";
import { fromEntries, toDeck } from "../src/run/deck";
import { parseMatch } from "../src/run/resume";
import { startRun } from "../src/run/run";
import { createBot } from "./bot";

const cards = createCardIndex(readFileSync(new URL("../vendor/forge-wasm/cards.txt", import.meta.url), "utf8"));
const bossDeck = async (i: number) => toDeck(fromEntries(bossOpponent(BOSSES[i]!, await loadSet(BOSSES[i]!.set)).deck), BOSSES[i]!.name);

/** The bot, which also does what a person might: undo mana, back out of a payment. */
function fidgety(done: Record<string, number>): MatchPlayer {
  const bot = createBot();
  let payments = 0;
  let tapped = false;
  const count = (what: string) => (done[what] = (done[what] ?? 0) + 1);
  return {
    decide(prompt, view) {
      const { input } = prompt;
      if (input.type === "payManaCost") {
        const tap = input.actions.find((a) => a.type === "activateManaAbility");
        // Now and then: tap a source by hand and then back out, or back out at once.
        if (tapped) {
          tapped = false;
          count("cancelled");
          return { type: input.type, output: { type: "cancel" } };
        }
        if (!input.canConfirmFromPool && ++payments % 3 === 0 && tap) {
          tapped = true;
          count("tapped");
          return { type: input.type, output: { type: "act", actionId: tap.id } };
        }
      }
      if (input.type === "chooseAction") {
        const undo = input.actions.find((a) => a.type === "undoMana");
        if (undo && (done.undone ?? 0) < 5) {
          count("undone");
          return { type: input.type, output: { type: "act", actionId: undo.id } };
        }
      }
      count(input.type);
      return bot.decide(prompt, view);
    },
  };
}

describe("resuming a match", () => {
  it("arrives at the same place, to the end or from halfway", { timeout: 600_000 }, async () => {
    for (const [a, b, seed] of [[0, 1, 4], [2, 3, 5]] as const) {
      const match = { deck: await bossDeck(a), opponent: await bossDeck(b), cards, seed };
      let record: MatchRecord = { answers: [], checks: [] };
      const boards: string[] = [];
      const done: Record<string, number> = {};
      const player = fidgety(done);
      const first = await runMatch({
        ...match,
        player: { decide: (prompt, view) => (boards.push(JSON.stringify(view)), player.decide(prompt, view)) },
        onRecord: (now) => (record = structuredClone(now)),
      });
      console.log(first.outcome, first.turns, done, "answers", record.answers.length, "checks", record.checks.length, "bytes", JSON.stringify(record).length);
      expect(first.outcome, JSON.stringify(first)).toMatch(/won|lost/);
      expect(record.checks.length).toBeGreaterThanOrEqual(record.answers.length - 1);

      const again: string[] = [];
      const whole = await runMatch({
        ...match,
        replay: record,
        player: {
          onReplay: (_prompt, view) => void again.push(JSON.stringify(view)),
          decide: () => {
            throw new Error("asked, though the record covers the whole match");
          },
        },
      });
      expect(whole).toEqual(first);
      expect(again).toEqual(boards);

      // Watched: the same game, with the opponent's hand in sight, and nobody asked at the end.
      let hands = 0;
      const watched = await runMatch({
        ...match,
        replay: record,
        watch: true,
        player: {
          onState: (view) => {
            const theirs = view.zones.find((z) => z.zone === "hand" && z.ownerId === view.players.find((p) => !p.isHuman)!.id)!;
            expect(theirs.cards.filter((c) => c.visibility === "visible" && c.identity.name).length).toBe(theirs.count);
            hands += theirs.count;
          },
          decide: () => {
            throw new Error("asked, though only watching");
          },
        },
      });
      expect(watched).toEqual(first);
      expect(hands).toBeGreaterThan(0);

      // A record that stops short ends there, without a winner.
      const over = new AbortController();
      let ran = false;
      const half = Math.floor(record.answers.length / 2);
      const cut = await runMatch({
        ...match,
        replay: { answers: record.answers.slice(0, half), checks: record.checks.slice(0, half) },
        watch: true,
        signal: over.signal,
        player: { onReplayEnd: () => ((ran = true), over.abort()), decide: () => { throw new Error("asked"); } },
      });
      expect([ran, cut.outcome]).toEqual([true, "failed"]);

      const resumed = await runMatch({ ...match, replay: { answers: record.answers.slice(0, half), checks: record.checks.slice(0, half) }, player: createBot() });
      expect(resumed.outcome, JSON.stringify(resumed)).toMatch(/won|lost/);
    }
  });

  it("gives up on a record the engine disagrees with", { timeout: 180_000 }, async () => {
    const match = { deck: await bossDeck(0), opponent: await bossDeck(1), cards, seed: 4 };
    let record: MatchRecord = { answers: [], checks: [] };
    const stop = new AbortController();
    await runMatch({ ...match, player: createBot(), concede: stop.signal, onRecord: (now) => ((record = structuredClone(now)), now.answers.length >= 30 && stop.abort()) });
    record.checks[10] = "something else";
    const result = await runMatch({ ...match, replay: record, player: createBot() });
    expect(result).toMatchObject({ outcome: "failed", saved: "restart" });
  });

  it("only offers a saved match to the run it belongs to", () => {
    const run = startRun({ seed: 1, character: "captain", set: "TRK", packs: [], pool: [] });
    const saved = { version: 1, engine: "x", run: { seed: 1, match: 1, lives: run.lives }, decks: { player: { cards: [] }, opponent: { cards: [] } }, seed: 2, answers: [], checks: [] };
    expect(parseMatch(JSON.stringify(saved), run)).toEqual(saved);
    expect(parseMatch(JSON.stringify(saved), { ...run, match: 2 })).toBeUndefined();
    expect(parseMatch("junk", run)).toBeUndefined();
    expect(parseMatch(null, run)).toBeUndefined();
  });
});
