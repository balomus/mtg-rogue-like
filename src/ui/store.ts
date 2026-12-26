// Runs the one match and keeps what the screen shows. The screen is the adapter's "player".
import type { CardDto, GameViewDto, Prompt, PromptOutput } from "@manabrew/protocol";
import { useSyncExternalStore } from "react";
import cardsUrl from "../../vendor/forge-wasm/cards.txt?url";
import decks from "../../content/decks.json";
import timing from "../../content/pacing.json";
import { createBot } from "../../tests/bot";
import { createCardIndex, runMatch, type MatchResult } from "../engine";
import { events, type GameEvent } from "./events";
import { findImages } from "./images";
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
  "revealCards",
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

export async function startMatch() {
  const bot = createBot();
  const pacer = createPacer();
  let number = 0;
  let latest: GameViewDto | undefined;
  /** Boards are shown one at a time, each held long enough to follow. */
  let shown = Promise.resolve();
  const show = async (view: GameViewDto, found: GameEvent[]) => {
    const held = found.filter((event) => event.ms);
    update({ view, banner: held, recent: [...state.recent, ...held.map((e) => e.text)].slice(-8) });
    addLog(...found.map((event) => event.text));
    if (!held.length) return;
    await sleep(Math.max(...held.map((event) => event.ms)));
    update({ banner: [] });
  };
  try {
    const names = [...decks.player.cards, ...decks.opponent.cards].map((card) => card.name);
    // Without images the game still plays, with cards shown as text.
    void findImages(names).then(
      (images) => {
        // Fetched now, so a card is there the moment it is announced.
        for (const url of images.values()) Object.assign(new Image(), { crossOrigin: "anonymous", src: url });
        update({ images });
      },
      (error) => update({ notice: `No card images: ${error.message}` }),
    );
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
          const found = events(latest, view);
          latest = view;
          shown = shown.then(() => show(view, found));
        },
        async decide(prompt, view) {
          await shown;
          let respondTo: string | undefined;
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
                resolve(output);
              },
            };
            update({ pending, guarded: respondTo !== undefined });
            if (respondTo) void sleep(timing.responseGuardMs).then(() => state.pending === pending && update({ guarded: false }));
          });
        },
        onRejected(error) {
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
