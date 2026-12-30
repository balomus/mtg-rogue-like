import type { ForgeEngine, ForgeEngineOptions } from "@manabrew/forge-wasm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createCardIndex, runMatch, type MatchOptions, type MatchPlayer } from "../src/engine";

const script = (name: string, extra = "") => `res/cardsfolder/${name}.txt\0Name:${name}\n${extra}\0`;
const cards = createCardIndex(
  script("Bear") + script("Caller", "A:AB$ MakeCard | Name$ Friend\n") + script("Friend") + script("Unused"),
);
const deck = { cards: [{ name: "Bear", count: 40 }] };

const board = (extra: object = {}) =>
  ({
    gameView: {
      turn: 3,
      gameOver: false,
      winnerId: null,
      players: [
        { id: "me", isHuman: true },
        { id: "ai", isHuman: false },
      ],
      zones: [],
      ...extra,
    },
  }) as any;
const over = (winnerId: string | null) => board({ gameOver: true, winnerId });
const ask = (type = "mulligan") => ({ promptId: 1, input: { type } }) as any;
const keep = { type: "mulligan", output: {} } as any;

/** Plays `script` against the callbacks the adapter registered. */
function setup(script: (engine: ForgeEngineOptions) => void, options: Partial<MatchOptions> = {}) {
  let callbacks!: ForgeEngineOptions;
  const engine = {
    startGame: vi.fn(async (_args: unknown) => {
      queueMicrotask(() => script(callbacks));
      return "game-started" as const;
    }),
    respond: vi.fn(),
    dispose: vi.fn(),
  };
  const player: MatchPlayer = { decide: vi.fn(() => keep) };
  const result = runMatch({
    deck,
    opponent: deck,
    player,
    cards,
    createEngine: async (o) => {
      callbacks = o;
      return engine as unknown as ForgeEngine;
    },
    ...options,
  });
  return { engine, player, result, callbacks: () => callbacks };
}

afterEach(() => void vi.useRealTimers());

describe("card selection", () => {
  it("takes the named cards and the ones they refer to", () => {
    const chosen = cards.select(["Caller"]);
    expect(chosen).toContain("Name:Friend");
    expect(chosen).not.toContain("Name:Unused");
  });
});

describe("runMatch", () => {
  it.each([
    ["me", "won"],
    ["ai", "lost"],
  ])("reports who won (%s)", async (winner, outcome) => {
    const { result, engine } = setup((e) => e.onState!(over(winner)));
    expect(await result).toMatchObject({ outcome, turns: 3 });
    expect(engine.dispose).toHaveBeenCalled();
    expect(engine.startGame.mock.calls[0]![0]).toMatchObject({ forgeAi: true, cards: cards.select(["Bear"]) });
  });

  it("passes prompts to the player and sends the answer back", async () => {
    const { result, engine, player, callbacks } = setup((e) => {
      e.onState!(board());
      e.onPrompt!(ask());
    });
    await vi.waitFor(() => expect(engine.respond).toHaveBeenCalledWith(1, keep));
    expect(player.decide).toHaveBeenCalledOnce();
    callbacks().onState!(over("me"));
    await result;
  });

  it("counts a conceded match as lost, even if the engine never answers", async () => {
    const concede = new AbortController();
    const { result, engine } = setup((e) => e.onState!(board()), { concede: concede.signal });
    await vi.waitFor(() => expect(engine.startGame).toHaveBeenCalled());
    concede.abort();
    expect(await result).toMatchObject({ outcome: "lost" });
    expect(engine.dispose).toHaveBeenCalled();
  });

  it("ignores a stale game over", async () => {
    const { result } = setup((e) => {
      e.onPrompt!(ask("gameOver"));
      e.onState!(over("ai"));
    });
    expect(await result).toMatchObject({ outcome: "lost" });
  });

  it("fails a game with no winner", async () => {
    const { result } = setup((e) => e.onState!(over(null)));
    expect(await result).toMatchObject({ outcome: "failed", reason: "the game ended without a winner" });
  });

  it("fails when the engine crashes", async () => {
    const { result } = setup((e) => e.onEvent!("game:forced_end", { message: "out of memory" }));
    expect(await result).toMatchObject({ outcome: "failed", reason: "the engine crashed: out of memory" });
  });

  it("fails when the engine goes silent, but not while the player is thinking", async () => {
    vi.useFakeTimers();
    let answer!: (value: any) => void;
    const player = { decide: () => new Promise<any>((r) => (answer = r)) };
    const { result, engine } = setup(
      (e) => {
        e.onState!(board());
        e.onPrompt!(ask());
      },
      { player, silenceTimeoutMs: 1000 },
    );
    let settled = false;
    void result.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(settled).toBe(false);
    answer(keep);
    await vi.advanceTimersByTimeAsync(1000);
    expect(engine.respond).toHaveBeenCalled();
    expect(await result).toMatchObject({ outcome: "failed", reason: "the engine stopped responding" });
  });

  it("fails when the engine never starts", async () => {
    vi.useFakeTimers();
    const { result } = setup(() => {}, { startTimeoutMs: 1000, createEngine: () => new Promise(() => {}) });
    await vi.advanceTimersByTimeAsync(1000);
    expect(await result).toMatchObject({ outcome: "failed" });
  });

  it("can be abandoned", async () => {
    const controller = new AbortController();
    const { result } = setup(() => controller.abort(), { signal: controller.signal });
    expect(await result).toMatchObject({ outcome: "failed", reason: "aborted" });
  });

  it("refuses cards the engine does not have", async () => {
    const { result, engine } = setup(() => {}, { deck: { cards: [{ name: "Nobody", count: 1 }] } });
    expect(await result).toMatchObject({ outcome: "failed", reason: "unknown cards: Nobody" });
    expect(engine.startGame).not.toHaveBeenCalled();
  });

  it("reports blank cards", async () => {
    const blank = { visibility: "visible", text: "This card is not supported by Forge", identity: { name: "Bear" } };
    const { result } = setup((e) => e.onState!(board({ gameOver: true, winnerId: "me", zones: [{ cards: [blank] }] })));
    expect(await result).toMatchObject({ outcome: "won", unsupportedCards: ["Bear"] });
  });
});
