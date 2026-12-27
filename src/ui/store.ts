// Runs the one match and keeps what the screen shows. The screen is the adapter's "player".
import type { CardDto, GameViewDto, Prompt, PromptOutput, TargetRef } from "@manabrew/protocol";
import { useSyncExternalStore } from "react";
import cardsUrl from "../../vendor/forge-wasm/cards.txt?url";
import normalDecks from "../../content/decks.json";
import testDecks from "../../content/test-decks.json";
import timing from "../../content/pacing.json";
import { createBot } from "../../tests/bot";
import { createCardIndex, runMatch, type Deck, type MatchResult } from "../engine";
import { alikeTriggers } from "./choices";
import { isHit, strike, zap } from "./combat";
import { events, type GameEvent } from "./events";
import { findImages, imageKey, type Printing } from "./images";
import { createPacer, type Settings } from "./pacing";

/** Prompts with controls of their own. The bot answers the rest. */
const HANDLED = new Set<Prompt["input"]["type"]>([
  "chooseStartingPlayer",
  "mulligan",
  "mulliganPutBack",
  "chooseAction",
  "payManaCost",
  "chooseAttackers",
  "chooseBlockers",
  "chooseBoardTargets",
  "chooseBoolean",
  "chooseCards",
  "chooseCombatDamageAssignment",
  "revealCards",
  "diceRolled",
  "chooseFromSelection",
  "chooseColor",
  "chooseNumber",
  "scry",
  "reorder",
  "chooseDamageAssignmentOrder",
]);

export interface Pending {
  number: number;
  prompt: Prompt;
  answer(output: PromptOutput): void;
  /** The opponent's spell or ability this asks about. */
  respondTo?: string;
}

export interface State extends Settings {
  view?: GameViewDto;
  pending?: Pending;
  result?: MatchResult;
  /** What the board is being held on. */
  banner: GameEvent[];
  /** What the opponent did since the player last answered. */
  recent: string[];
  /** A response has just been asked for, so a press meant for something else is ignored. */
  guarded: boolean;
  images: Map<string, string>;
  log: string[];
  /** Something the player should not miss: an automatic or refused answer. */
  notice?: string;
  error?: string;
}

let state: State = { images: new Map(), log: [], banner: [], recent: [], guarded: false, fullControl: false };
const listeners = new Set<() => void>();

export function update(change: Partial<State>) {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}
const addLog = (...lines: string[]) => lines.length && update({ log: [...state.log, ...lines].slice(-100) });

/** `?test=name` in the address plays decks built to show one thing, from content/test-decks.json. */
const test = new URLSearchParams(globalThis.location?.search).get("test");
const decks = (test && (testDecks as Record<string, { player: Deck; opponent: Deck }>)[test]) || normalDecks;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const useMatch = () =>
  useSyncExternalStore(
    (listener) => (listeners.add(listener), () => listeners.delete(listener)),
    () => state,
  );

export const visibleCards = (view: GameViewDto): CardDto[] =>
  view.zones.flatMap((zone) => zone.cards.filter((card) => card.visibility === "visible"));

export function noAttack(input: Extract<Prompt["input"], { type: "chooseAttackers" }>): PromptOutput {
  const assignments = input.attackers
    .filter((a) => a.mustAttack)
    .map((a) => ({ attackerId: a.attackerId, targetId: a.suggestedTargetId ?? a.validTargetIds[0]! }));
  return { type: input.type, output: { type: "declareAttackers", assignments } };
}

/** Fetched at once, so a card is there the moment it is announced. */
async function loadImages(printings: Printing[]) {
  // Without images the game still plays, with cards shown as text.
  try {
    const found = await findImages(printings);
    for (const url of found.values()) Object.assign(new Image(), { crossOrigin: "anonymous", src: url });
    update({ images: new Map([...state.images, ...found]) });
  } catch (error) {
    update({ notice: `No card images: ${(error as Error).message}` });
  }
}

export async function startMatch() {
  const bot = createBot();
  const pacer = createPacer();
  let number = 0;
  let latest: GameViewDto | undefined;
  /** Boards are shown one at a time, each held long enough to follow. */
  let shown = Promise.resolve();
  const show = async (view: GameViewDto, found: GameEvent[]) => {
    const before = state.view;
    if (before && isHit(before, view) && !before.combatAssignments.length && visibleCards(before).some((card) => card.isAttacking)) {
      update({ banner: [{ text: "No blockers", ms: timing.noBlockersMs }] });
      await sleep(timing.noBlockersMs);
      update({ banner: [] });
    }
    // The attackers hit first, then the board shows what that did.
    if (before) await strike(before, view);
    if (before) await zap(before, view);
    const held = found.filter((event) => event.ms);
    update({ view, banner: held.filter((e) => !e.quiet), recent: [...state.recent, ...held.map((e) => e.text)].slice(-8) });
    addLog(...found.map((event) => event.text));
    // The player's own attacks and blocks need only long enough to be seen moving.
    const moved =
      view.combatAssignments.length > (before?.combatAssignments.length ?? 0) ||
      (view.step === "combatDeclareAttackers" && before?.step !== view.step);
    const ms = Math.max(moved ? timing.lungeMs : 0, ...held.map((event) => event.ms));
    if (!ms) return;
    await sleep(ms);
    update({ banner: [] });
  };
  /**
   * The engine takes one target from each answer and then asks for the next, so the
   * rest of what the player picked waits here and answers those prompts.
   */
  let targets: { source: string; taken: number; rest: TargetRef[] } | undefined;
  try {
    void loadImages([decks.player, decks.opponent].flatMap((deck) => deck.cards.map((card) => ({ name: card.name, set: deck.set }))));
    /** Tokens are only known once something makes them. */
    const tokens = new Set<string>();
    const response = await fetch(cardsUrl);
    if (!response.ok) throw new Error(`cards.txt: ${response.status}`);
    const cards = createCardIndex(await response.text());

    const result = await runMatch({
      deck: decks.player,
      opponent: decks.opponent,
      cards,
      player: {
        onState(view) {
          pacer.see(view);
          const made = visibleCards(view).filter((card) => card.identity.isToken && !tokens.has(imageKey(card.identity)));
          for (const card of made) tokens.add(imageKey(card.identity));
          if (made.length) void loadImages(made.map(({ identity }) => ({ name: identity.name, set: identity.setCode, isToken: true })));
          const found = events(latest, view);
          latest = view;
          shown = shown.then(() => show(view, found));
        },
        async decide(prompt, view) {
          await shown;
          let respondTo: string | undefined;
          const queued = targets;
          targets = undefined;
          const { input: asked } = prompt;
          if (queued && asked.type === "chooseBoardTargets" && prompt.sourceCard?.id === queued.source && asked.chosenTargets === queued.taken) {
            const next = queued.rest[0];
            const offered = next && asked.candidates.find((c) => c.kind === next.kind && c.id === next.id);
            // Nothing left of the player's picks means they wanted no more.
            if (offered || (!next && asked.chosenTargets >= asked.minTargets)) {
              targets = { source: queued.source, taken: queued.taken + 1, rest: queued.rest.slice(1) };
              return { type: asked.type, output: { type: "boardTargets", chosen: offered ? [offered] : [] } };
            }
          }
          // A choice with one possible answer is no choice.
          if (asked.type === "chooseFromSelection" && asked.options.length === 1 && asked.minTotal === 1 && asked.maxTotal === 1) {
            return { type: asked.type, output: { type: "selectionDecision", chosenIndices: [0] } };
          }
          if (asked.type === "reorder" && alikeTriggers(asked)) {
            return { type: asked.type, output: { type: "reorderDecision", orderedIds: asked.items.map((item) => item.id) } };
          }
          if (!HANDLED.has(prompt.input.type)) {
            const output = await bot.decide(prompt, view);
            const text = `Answered automatically: ${prompt.input.type} → ${JSON.stringify(output.type === prompt.input.type ? output.output : output)}`;
            update({ notice: text });
            addLog(text);
            return output;
          }
          const { input } = prompt;
          if (input.type === "chooseAction") {
            const pace = pacer.pace(input, view, state);
            if (!pace.stop) return { type: input.type, output: { type: "pass", exhaustStack: false } };
            respondTo = pace.respondTo;
            // The opponent did something, so "End turn" no longer holds.
            if (respondTo) update({ endTurn: undefined });
          }
          // Ending the turn also means not attacking.
          if (input.type === "chooseAttackers" && state.endTurn === view.turn && !state.fullControl && !input.error) {
            return noAttack(input);
          }
          return new Promise<PromptOutput>((resolve) => {
            const pending: Pending = {
              number: ++number,
              prompt,
              respondTo,
              answer(output) {
                if (state.pending !== pending) return;
                update({ pending: undefined, notice: undefined, recent: [], guarded: false });
                const source = prompt.sourceCard?.id;
                if (source && input.type === "chooseBoardTargets" && input.maxTargets > 1 && output.type === input.type && output.output.type === "boardTargets" && output.output.chosen.length) {
                  targets = { source, taken: input.chosenTargets + 1, rest: output.output.chosen.slice(1) };
                }
                resolve(output);
              },
            };
            update({ pending, guarded: respondTo !== undefined });
            if (respondTo) void sleep(timing.responseGuardMs).then(() => state.pending === pending && update({ guarded: false }));
          });
        },
        onRejected(error) {
          targets = undefined;
          update({ notice: `The engine refused that: ${error.message}` });
        },
      },
    });
    await shown;
    console.log("Match result", result);
    update({ result, pending: undefined });
  } catch (error) {
    update({ error: error instanceof Error ? error.message : String(error) });
  }
}
