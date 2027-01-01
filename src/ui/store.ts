// Runs one match at a time and keeps what the screen shows. The screen is the adapter's "player".
import type { CardDto, GameViewDto, Prompt, PromptOutput, TargetRef } from "@manabrew/protocol";
import { useSyncExternalStore } from "react";
import cardsUrl from "../../vendor/forge-wasm/cards.txt?url";
import normalDecks from "../../content/decks.json";
import timing from "../../content/pacing.json";
import { createBot } from "../../tests/bot";
import { createCardIndex, runMatch, type CardIndex, type Deck, type MatchResult, type MatchRecord } from "../engine";
import { isHit, strike, zap } from "./combat";
import { events, type GameEvent } from "./events";
import { rankFor, type Rank } from "./likely";
import { trackMarks, unmarked, type Marked } from "./marked";
import { findImages, imageFor, imageKey, type Printing } from "./images";
import { createPacer, type Settings } from "./pacing";
import { paced, setSpeed } from "./speed";
import { pairPrepared, type Prepared } from "./prepared";
import { createTally } from "./tally";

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
  /** Everything looked through, when this asks to take some of it. */
  looked?: CardDto[];
}

export interface State extends Settings {
  view?: GameViewDto;
  pending?: Pending;
  result?: MatchResult;
  /** A saved match is being replayed: how many of its answers have been sent. */
  catching?: { done: number; total: number };
  /** A finished match is being watched. */
  watching?: { paused: boolean; speed: number; over: boolean };
  /** Cards to draw the eye to as this board appears. */
  pulse: string[];
  /** What the board is being held on. */
  banner: GameEvent[];
  /** What the opponent did since the player last answered. */
  /** Attackers blocked in the current combat, which stay blocked once their blockers are gone. */
  blocked: string[];
  recent: string[];
  /** A response has just been asked for, so a press meant for something else is ignored. */
  guarded: boolean;
  images: Map<string, string>;
  /** How much the player's deck is about a word, to order long lists. */
  rank: Rank;
  /** Creatures that may cast their spell. */
  prepared: Prepared;
  /** Saddled and warped permanents. */
  marked: Marked;
  log: string[];
  /** Every card name in either deck. */
  names: string[];
  /** Something the player should not miss: an automatic or refused answer. */
  notice?: string;
  error?: string;
}

const blank = (): State => ({ images: new Map(), rank: () => 0, prepared: new Map(), marked: unmarked(), log: [], names: [], banner: [], pulse: [], recent: [], blocked: [], guarded: false, fullControl: false });
let state: State = blank();
const listeners = new Set<() => void>();

export function update(change: Partial<State>) {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}
const addLog = (...lines: string[]) => lines.length && update({ log: [...state.log, ...lines].slice(-100) });

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, paced(ms)));

/** Lets the boards of a paused replay carry on. */
let unpause = () => {};
let unpaused = Promise.resolve();

export function pauseReplay(paused: boolean) {
  if (!state.watching || state.watching.paused === paused) return;
  if (paused) unpaused = new Promise((resolve) => (unpause = resolve));
  else unpause();
  update({ watching: { ...state.watching, paused } });
}

export function replaySpeed(speed: number) {
  if (!state.watching) return;
  setSpeed(speed);
  update({ watching: { ...state.watching, speed } });
}

/** Closes the replay being watched. */
let closing = new AbortController();

export function closeReplay() {
  closing.abort();
  unpause();
  setSpeed(1);
}

/** For bug reports. */
export const matchLog = () => state.log;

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

let cardIndex: Promise<CardIndex> | undefined;

/** Fetched once for the page. A failure is not kept. */
const loadCards = () =>
  (cardIndex ??= fetch(cardsUrl)
    .then(async (response) => {
      if (!response.ok) throw new Error(`cards.txt: ${response.status}`);
      return createCardIndex(await response.text());
    })
    .catch((error) => {
      cardIndex = undefined;
      throw error;
    }));

export interface Decks {
  player: Deck;
  opponent: Deck;
}

let conceding = new AbortController();

/** Gives up the match being played. */
export const concede = () => conceding.abort();

export interface Saving {
  /** The shuffle. */
  seed: number;
  /** What to catch up with, when resuming. */
  replay?: MatchRecord;
  /** Only show the replay, at a pace to follow. */
  watch?: boolean;
  /** The match being watched failed, so its replay is expected to as well. */
  failed?: boolean;
  onRecord?(record: MatchRecord): void;
}

/** Resolves to how the match ended and what goals count of it, or to nothing if it could not be run. */
export async function startMatch(decks: Decks, saving?: Saving, notice?: string): Promise<(MatchResult & { counts: Record<string, number> }) | undefined> {
  const watch = !!saving?.watch;
  const total = watch ? 0 : (saving?.replay?.answers.length ?? 0);
  // Whatever was being watched is over.
  closeReplay();
  const closed = (closing = new AbortController()).signal;
  /** The record has run out. */
  const ended = new AbortController();
  unpaused = Promise.resolve();
  // Images already found are still good, and "Full control" is the player's choice.
  state = { ...blank(), images: state.images, fullControl: state.fullControl, notice, watching: watch ? { paused: false, speed: 1, over: false } : undefined, catching: total ? { done: 0, total } : undefined };
  listeners.forEach((listener) => listener());
  const given = (conceding = new AbortController());
  const bot = createBot();
  const pacer = createPacer();
  // A resumed match shows every board again, so this comes to the same totals.
  const tally = createTally();
  let number = 0;
  let latest: GameViewDto | undefined;
  /** Attackers blocked in the current combat. The engine forgets a blocker once it dies. */
  const blocked = new Set<string>();
  let announced = false;
  const announce = async (text: string) => {
    await unpaused;
    if (closed.aborted) return;
    update({ banner: [{ text, ms: timing.noBlockersMs }] });
    await sleep(timing.noBlockersMs);
    await unpaused;
    if (!closed.aborted) update({ banner: [] });
  };
  /** Boards are shown one at a time, each held long enough to follow. */
  let shown = Promise.resolve();
  /** While catching up, boards only rebuild what the screen remembers: nothing is animated or held. */
  const show = async (view: GameViewDto, found: GameEvent[], quiet: boolean) => {
    await unpaused;
    if (closed.aborted) return;
    const before = state.view;
    if (!quiet && before && view.step === "combatFirstStrikeDamage" && isHit(before, view)) await announce("First-strike damage");
    // The attackers hit first, then the board shows what that did.
    if (!quiet && before) await strike(before, view, blocked);
    if (!view.step.startsWith("combat")) {
      blocked.clear();
      announced = false;
    }
    for (const pair of view.combatAssignments) blocked.add(pair.attackerId);
    if (!quiet && before) await zap(before, view);
    // Closed while something was playing: this board is no longer wanted.
    if (closed.aborted) return;
    const held = quiet ? [] : found.filter((event) => event.ms);
    const prepared = pairPrepared(state.prepared, before, view);
    // The copy has no picture of its own: it is drawn as the card it comes from.
    for (const [id, spell] of prepared) {
      const creature = visibleCards(view).find((c) => c.id === id)!;
      const image = imageFor(state.images, imageKey(creature.identity));
      if (image && !state.images.has(imageKey(spell.identity))) update({ images: new Map(state.images).set(imageKey(spell.identity), image) });
    }
    update({ view, prepared, marked: trackMarks(state.marked, before, view), pulse: held.flatMap((e) => e.pulse ?? []), banner: held.filter((e) => !e.quiet), recent: [...state.recent, ...held.map((e) => e.text)].slice(-8), blocked: [...blocked] });
    addLog(...found.map((event) => event.text));
    if (quiet) {
      update({ recent: [...state.recent, ...found.filter((e) => e.ms).map((e) => e.text)].slice(-8) });
      return;
    }
    // The player's own attacks and blocks need only long enough to be seen moving.
    const moved =
      view.combatAssignments.length > (before?.combatAssignments.length ?? 0) ||
      (view.step === "combatDeclareAttackers" && before?.step !== view.step);
    // Watching, the player's own moves need a moment too, as nothing waits for them.
    const ms = Math.max(moved ? timing.lungeMs : 0, watch && found.length ? timing.replayChoiceMs : 0, ...held.map((event) => event.ms));
    if (!ms) return;
    await sleep(ms);
    // A paused replay keeps what it is showing.
    await unpaused;
    if (!closed.aborted) update({ banner: [] });
  };
  /**
   * The engine takes one target from each answer and then asks for the next, so the
   * rest of what the player picked waits here and answers those prompts.
   */
  let targets: { source: string; taken: number; rest: TargetRef[] } | undefined;
  /** A search, of a library or a hand, shows its cards before asking. They are held for the question. */
  let held: { prompt: Prompt; cards: CardDto[] } | undefined;
  /** Waits for the player to answer on the screen. */
  const ask = (prompt: Prompt, extra: Pick<Pending, "respondTo" | "looked">) =>
    new Promise<PromptOutput>((resolve) => {
      const { input } = prompt;
      const pending: Pending = {
        number: ++number,
        prompt,
        ...extra,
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
      const { respondTo } = extra;
      update({ pending, guarded: respondTo !== undefined });
      if (respondTo) void sleep(timing.responseGuardMs).then(() => state.pending === pending && update({ guarded: false }));
    });
  try {
    void loadImages([decks.player, decks.opponent].flatMap((deck) => deck.cards.map((card) => ({ name: card.name, set: card.set ?? deck.set, art: card.art }))));
    /** Tokens are only known once something makes them. */
    const tokens = new Set<string>();
    const cards = await loadCards();
    update({ names: [...new Set([decks.player, decks.opponent].flatMap((deck) => deck.cards.map((card) => card.name)))] });
    update({ rank: rankFor(decks.player.cards.flatMap((card) => Array<string>(card.count).fill(cards.script(card.name) ?? ""))) });

    const result = await runMatch({
      deck: decks.player,
      opponent: decks.opponent,
      cards,
      concede: given.signal,
      seed: saving?.seed,
      watch,
      signal: AbortSignal.any([closed, ended.signal]),
      replay: saving?.replay,
      onRecord: saving?.onRecord,
      player: {
        onState(view) {
          pacer.see(view);
          tally.see(view);
          const made = visibleCards(view).filter((card) => card.identity.isToken && !tokens.has(imageKey(card.identity)));
          for (const card of made) tokens.add(imageKey(card.identity));
          if (made.length) void loadImages(made.map(({ identity }) => ({ name: identity.name, set: identity.setCode, isToken: true })));
          const found = events(latest, view);
          latest = view;
          const quiet = !!state.catching;
          shown = shown.then(() => show(view, found, quiet));
        },
        async onReplay(prompt, view, done) {
          await shown;
          const { input } = prompt;
          // What `decide` would have remembered for the prompts that follow.
          held = input.type === "revealCards" && (input.zone === "library" || input.zone === "hand") ? { prompt, cards: input.cards } : undefined;
          if (input.type === "chooseAction" && view.step === "combatDeclareBlockers" && !blocked.size && visibleCards(view).some((card) => card.isAttacking)) {
            if (watch && !announced) await announce("No blockers");
            announced = true;
          }
          // An automatic pass leaves the list of what the opponent did, as it did the first time.
          // Full control is for playing: watching would stop at every chance to act.
          const automatic = input.type === "chooseAction" && !pacer.pace(input, view, watch ? { ...state, fullControl: false } : state).stop;
          if (!watch) return update({ recent: automatic ? state.recent : [], catching: done < total ? { done, total } : undefined });
          if (automatic || input.type === "revealCards") return;
          // A moment on each decision, then on with what was chosen.
          await unpaused;
          await sleep(timing.replayChoiceMs);
          if (!closed.aborted) update({ recent: [] });
        },
        onReplayEnd() {
          void shown.then(() => ended.abort());
        },
        async decide(prompt, view) {
          await shown;
          // Said as soon as blocks are settled, while there is still time to respond.
          if (prompt.input.type === "chooseAction" && view.step === "combatDeclareBlockers" && !announced && !blocked.size && visibleCards(view).some((card) => card.isAttacking)) {
            announced = true;
            await announce("No blockers");
          }
          const { input: coming } = prompt;
          const earlier = held;
          held = undefined;
          let looked: CardDto[] | undefined;
          if (earlier?.prompt.input.type === "revealCards") {
            const ids = new Set(earlier.cards.map((c) => c.id));
            if (coming.type === "chooseCards" && coming.cards.every((c) => ids.has(c.id))) {
              looked = earlier.cards;
            } else {
              // No question about these cards followed, so they are shown by themselves first.
              const me = view.players.find((p) => p.isHuman)?.id;
              const library = view.zones.find((z) => z.zone === "library" && z.ownerId === me)?.count;
              const { input } = earlier.prompt;
              const nothing = input.zone === "library" && input.cards[0]?.ownerId === me && input.cards.length === library;
              // Say whose cards these are, and if something was to be picked from them, that nothing can be.
              const source = earlier.prompt.sourceCard;
              const wanted = source?.text.match(/choose an? ([^.]*?card)/i)?.[1];
              const whose = input.cards[0]?.ownerId === me ? "Your" : "Opponent's";
              const presentation = nothing
                ? { title: "Nothing to take from your library", targets: [] }
                : input.zone === "hand"
                  ? { ...input.presentation, title: `${whose} hand`, description: wanted ? `${source!.identity.name}: there is no ${wanted} to choose.` : input.presentation.description }
                  : input.presentation;
              await ask({ ...earlier.prompt, input: { ...input, presentation } }, {});
            }
          }
          if (coming.type === "revealCards" && (coming.zone === "library" || coming.zone === "hand")) {
            held = { prompt, cards: coming.cards };
            return { type: coming.type, output: { type: "revealCardsAcknowledged" } };
          }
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
          return ask(prompt, { respondTo, looked });
        },
        onRejected(error) {
          targets = undefined;
          update({ notice: `The engine refused that: ${error.message}` });
        },
      },
    });
    await shown;
    if (closed.aborted) return;
    console.log("Match result", result);
    if (watch) {
      // Stopped short of the end of the record: say why, not how the match ended.
      if (result.outcome === "failed" && !ended.signal.aborted && (!saving!.failed || !state.view)) update({ error: result.reason });
      else update({ watching: { ...state.watching!, over: true } });
    } else update({ result, pending: undefined, catching: undefined });
    return { ...result, counts: tally.counts };
  } catch (error) {
    if (!closed.aborted) update({ error: error instanceof Error ? error.message : String(error) });
  }
}
