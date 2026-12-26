// Runs the one match and keeps what the screen shows. The screen is the adapter's "player".
import type { CardDto, GameViewDto, Prompt, PromptOutput } from "@manabrew/protocol";
import { useSyncExternalStore } from "react";
import cardsUrl from "../../vendor/forge-wasm/cards.txt?url";
import decks from "../../content/decks.json";
import { createBot } from "../../tests/bot";
import { createCardIndex, runMatch, type MatchResult } from "../engine";
import { findImages } from "./images";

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
}

export interface State {
  view?: GameViewDto;
  pending?: Pending;
  result?: MatchResult;
  images: Map<string, string>;
  log: string[];
  /** Something the player should not miss: an automatic or refused answer. */
  notice?: string;
  error?: string;
}

let state: State = { images: new Map(), log: [] };
const listeners = new Set<() => void>();

export function update(change: Partial<State>) {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}
const addLog = (...lines: string[]) => lines.length && update({ log: [...state.log, ...lines].slice(-100) });

export const useMatch = () =>
  useSyncExternalStore(
    (listener) => (listeners.add(listener), () => listeners.delete(listener)),
    () => state,
  );

export const visibleCards = (view: GameViewDto): CardDto[] =>
  view.zones.flatMap((zone) => zone.cards.filter((card) => card.visibility === "visible"));

/** What changed between two boards, so the opponent's moves are not missed. */
function changes(before: GameViewDto | undefined, after: GameViewDto): string[] {
  if (!before) return [];
  const lines: string[] = [];
  const who = (id: string) => (after.players.find((p) => p.id === id)?.isHuman ? "You" : "Opponent");
  if (after.turn !== before.turn) lines.push(`— Turn ${after.turn}: ${who(after.activePlayerId)} —`);
  for (const spell of after.stack) {
    if (before.stack.some((s) => s.id === spell.id)) continue;
    lines.push(`${who(spell.controllerId)}: ${spell.identity?.name || spell.sourceCard?.identity.name || "ability"} goes on the stack`);
  }
  const places = (view: GameViewDto) =>
    new Map(view.zones.flatMap((z) => z.cards.map((c) => [c.id, z.zone] as const)));
  const was = places(before);
  const now = places(after);
  for (const card of visibleCards(after)) {
    const zone = now.get(card.id);
    if (zone === was.get(card.id)) continue;
    if (zone === "battlefield") lines.push(`${who(card.controllerId)}: ${card.identity.name} enters`);
    else if (zone === "graveyard" || zone === "exile") lines.push(`${card.identity.name} goes to ${zone}`);
  }
  for (const player of after.players) {
    const old = before.players.find((p) => p.id === player.id);
    if (old && old.life !== player.life) lines.push(`${who(player.id)}: life ${old.life} → ${player.life}`);
  }
  return lines;
}

export async function startMatch() {
  const bot = createBot();
  let number = 0;
  try {
    const names = [...decks.player.cards, ...decks.opponent.cards].map((card) => card.name);
    // Without images the game still plays, with cards shown as text.
    void findImages(names).then(
      (images) => update({ images }),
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
          const lines = changes(state.view, view);
          update({ view });
          addLog(...lines);
        },
        async decide(prompt, view) {
          if (!HANDLED.has(prompt.input.type)) {
            const output = await bot.decide(prompt, view);
            const text = `Answered automatically: ${prompt.input.type} → ${JSON.stringify(output.type === prompt.input.type ? output.output : output)}`;
            update({ notice: text });
            addLog(text);
            return output;
          }
          return new Promise<PromptOutput>((resolve) => {
            const pending: Pending = {
              number: ++number,
              prompt,
              answer(output) {
                if (state.pending !== pending) return;
                update({ pending: undefined, notice: undefined });
                resolve(output);
              },
            };
            update({ pending });
          });
        },
        onRejected(error) {
          update({ notice: `The engine refused that: ${error.message}` });
        },
      },
    });
    console.log("Match result", result);
    update({ result, pending: undefined });
  } catch (error) {
    update({ error: error instanceof Error ? error.message : String(error) });
  }
}
