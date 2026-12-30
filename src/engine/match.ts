// Runs one match on forge-wasm. This folder is the only code that knows about the engine.
import type { ForgeEngine, ForgeEngineOptions } from "@manabrew/forge-wasm";
import type { GameViewDto, Prompt, PromptOutput, ProtocolError } from "@manabrew/protocol";
import type { CardIndex } from "./cards";

export interface Deck {
  name?: string;
  /** The printing to use, as a set code such as "FDN". A card's own `set` wins. */
  set?: string;
  /** `art` is for the screen: the engine does not read it. */
  cards: { name: string; count: number; set?: string; art?: string }[];
}

/** Whoever plays the "human" seat: a match screen, or a bot in tests. */
export interface MatchPlayer {
  /** The board changed. */
  onState?(view: GameViewDto): void;
  /** Answer a prompt. May take as long as it likes. */
  decide(prompt: Prompt, view: GameViewDto): PromptOutput | Promise<PromptOutput>;
  /** The engine refused the last answer. */
  onRejected?(error: ProtocolError | Error): void;
}

export interface MatchOptions {
  deck: Deck;
  opponent: Deck;
  player: MatchPlayer;
  cards: CardIndex;
  startingLife?: number;
  /** Pins the shuffle. A positive integer. */
  seed?: number;
  /** Abandons the match, for example when the player leaves it. */
  signal?: AbortSignal;
  /** Aborted when the player gives the match up, which counts as a loss. */
  concede?: AbortSignal;
  /** How long the first message may take; a first visit downloads the engine here. */
  startTimeoutMs?: number;
  /** How long the engine may then stay silent while it is its turn to speak. */
  silenceTimeoutMs?: number;
  /** For tests. */
  createEngine?: (options: ForgeEngineOptions) => Promise<ForgeEngine>;
}

export type MatchResult = {
  turns: number;
  /** Cards the engine loaded blank. */
  unsupportedCards: string[];
} & (
  | { outcome: "won" | "lost" }
  /** No winner, so neither a win nor a loss. */
  | { outcome: "failed"; reason: string; log: string[] }
);

const MAX_REJECTIONS = 20;
const LOG_LINES = 60;
/** The last board state can arrive just after the engine says the game ended. */
const FINAL_STATE_GRACE_MS = 2000;

const createBrowserEngine = async (options: ForgeEngineOptions) => (await import("./load")).loadEngine(options);

/**
 * Plays one match on a new engine, which is then thrown away: a reused one runs
 * out of memory. Never rejects; anything that goes wrong is a "failed" result.
 */
export async function runMatch(options: MatchOptions): Promise<MatchResult> {
  const { deck, opponent, player, cards, signal, concede } = options;
  const unsupported = new Set<string>();
  const log: string[] = [];
  let view: GameViewDto | undefined;
  const failed = (reason: string): MatchResult => ({
    outcome: "failed",
    reason,
    log,
    turns: view?.turn ?? 0,
    unsupportedCards: [...unsupported],
  });

  const names = [...deck.cards, ...opponent.cards].map((card) => card.name);
  const unknown = [...new Set(names.filter((name) => !cards.has(name)))];
  if (unknown.length) return failed(`unknown cards: ${unknown.join(", ")}`);
  if (signal?.aborted) return failed("aborted");

  let engine: ForgeEngine | undefined;
  let done = false;
  let resolve!: (result: MatchResult) => void;
  const result = new Promise<MatchResult>((r) => (resolve = r));
  let timer: ReturnType<typeof setTimeout> | undefined;
  let graceTimer: ReturnType<typeof setTimeout> | undefined;
  let started = false;
  let deciding = false;
  let promptNumber = 0;
  let rejections = 0;

  const finish = (value: MatchResult) => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    clearTimeout(graceTimer);
    resolve(value);
  };
  const fail = (reason: string) => finish(failed(reason));

  /** (Re)starts the clock on the engine. It does not run while the player decides. */
  const watch = () => {
    clearTimeout(timer);
    if (done || deciding) return;
    const ms = started ? (options.silenceTimeoutMs ?? 60_000) : (options.startTimeoutMs ?? 300_000);
    timer = setTimeout(() => {
      // A hidden tab pauses the engine's messages (it reads them on animation frames).
      if (globalThis.document?.hidden) watch();
      else fail("the engine stopped responding");
    }, ms);
  };
  const heard = () => {
    started = true;
    watch();
  };

  const judge = () => {
    const human = view?.players.find((p) => p.isHuman);
    if (!view?.winnerId || !human) return fail("the game ended without a winner");
    finish({
      outcome: view.winnerId === human.id ? "won" : "lost",
      turns: view.turn,
      unsupportedCards: [...unsupported],
    });
  };

  async function answer(prompt: Prompt, board: GameViewDto) {
    const number = ++promptNumber;
    deciding = true;
    clearTimeout(timer);
    try {
      const output = await player.decide(prompt, board);
      if (done || number !== promptNumber) return;
      deciding = false;
      // The protocol types this as a string, the engine as a number; hand it back untouched.
      engine!.respond(prompt.promptId as unknown as number, output);
      watch();
    } catch (error) {
      fail(`could not answer "${prompt.input.type}": ${message(error)}`);
    }
  }

  const engineOptions: ForgeEngineOptions = {
    onState(state) {
      if (done) return;
      view = state.gameView;
      heard();
      for (const zone of view.zones) {
        for (const card of zone.cards) {
          if (card.visibility === "visible" && /not supported by Forge/i.test(card.text)) {
            unsupported.add(card.identity.name);
          }
        }
      }
      try {
        player.onState?.(view);
      } catch (error) {
        return fail(`the player could not show the board: ${message(error)}`);
      }
      if (view.gameOver) judge();
    },
    onPrompt(prompt) {
      if (done) return;
      // A "game over" before any board is left over from an earlier game.
      if (prompt.input.type === "gameOver") return view && judge();
      heard();
      if (!view) return fail("the engine asked for a decision before sending the board");
      void answer(prompt, view);
    },
    onError(error) {
      if (done) return;
      log.push(`rejected: ${error.message}`);
      if (++rejections > MAX_REJECTIONS) return fail(`too many errors, the last: ${error.message}`);
      heard();
      player.onRejected?.(error);
    },
    onEvent(event, payload) {
      if (done) return;
      if (event === "forge:log") {
        const { level, text } = payload as { level: string; text: string };
        log.push(`${level}: ${text}`);
        if (log.length > LOG_LINES) log.shift();
      }
      if (event === "game:forced_end") fail(`the engine crashed: ${(payload as { message: string }).message}`);
      if (event === "game:over") {
        clearTimeout(timer);
        graceTimer = setTimeout(judge, FINAL_STATE_GRACE_MS);
      }
    },
  };

  const abort = () => fail("aborted");
  signal?.addEventListener("abort", abort);
  // Decided here, so that it works even with an engine that has stopped answering.
  const give = () => finish({ outcome: "lost", turns: view?.turn ?? 0, unsupportedCards: [...unsupported] });
  concede?.addEventListener("abort", give);
  watch();
  if (concede?.aborted) give();

  // Not awaited: a dead engine never answers, and the timer has to be able to end the match.
  void (async () => {
    const created = await (options.createEngine ?? createBrowserEngine)(engineOptions);
    if (done) return created.dispose();
    engine = created;
    await engine.startGame({
      deck: forForge(deck),
      opponentDecks: [forForge(opponent)],
      startingLife: options.startingLife,
      seed: options.seed,
      // Without this the opponent is a much simpler bot, not Forge's AI.
      forgeAi: true,
      // Read by our build of the engine (engine/modify.py).
      ...{ cards: cards.select(names) },
    });
  })().catch((error) => {
    // Ending a game also rejects commands still pending; the event says what happened.
    if (!/game ended/i.test(message(error))) fail(`the engine failed to start: ${message(error)}`);
  });

  try {
    return await result;
  } finally {
    signal?.removeEventListener("abort", abort);
    concede?.removeEventListener("abort", give);
    engine?.dispose();
  }
}

const forForge = (deck: Deck) => ({
  name: deck.name,
  cards: deck.cards.map(({ name, count, set }) => ({ identity: { name, setCode: set ?? deck.set }, count })),
});

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
