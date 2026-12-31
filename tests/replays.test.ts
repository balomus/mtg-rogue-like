import { describe, expect, it } from "vitest";
import { addReplay, parseReplays, REPLAYS_KEY, runsOf, storeReplays, type Replay } from "../src/run/replays";

const replay = (seed: number, match = 1): Replay => ({
  version: 1,
  engine: "engine",
  run: { seed, match, lives: 1 },
  decks: { player: { cards: [] }, opponent: { cards: [] } },
  seed: 1,
  answers: [],
  checks: [],
  info: { at: `${seed}-${match}`, opponent: "Opponent", outcome: "won", turns: 9 },
});

const at = (list: Replay[]) => list.map((r) => r.info.at);

describe("kept replays", () => {
  it("keeps every match of the last two runs", () => {
    const list = [replay(1, 1), replay(1, 2), replay(2, 1), replay(2, 2)].reduce(addReplay, []);
    expect(at(list)).toEqual(["1-1", "1-2", "2-1", "2-2"]);
    expect(at(addReplay(list, replay(3)))).toEqual(["2-1", "2-2", "3-1"]);
  });

  it("counts a run that is played again as the latest", () => {
    const list = [replay(1), replay(2), replay(1, 2)].reduce(addReplay, []);
    expect(runsOf(list)).toEqual([1, 2]);
    expect(at(addReplay(list, replay(3)))).toEqual(["1-1", "1-2", "3-1"]);
  });

  it("reads back what it wrote, leaving out what is damaged", () => {
    expect(parseReplays(JSON.stringify([replay(1), { seed: 3 }, null]))).toEqual([replay(1)]);
    expect(parseReplays("{")).toEqual([]);
    expect(parseReplays(null)).toEqual([]);
  });

  it("gives up the oldest when storage is full", () => {
    let stored: string | undefined;
    const storage = {
      setItem: (key: string, value: string) => {
        if (key !== REPLAYS_KEY || parseReplays(value).length > 2) throw new Error("full");
        stored = value;
      },
      removeItem: () => void (stored = undefined),
    };
    expect(at(storeReplays(storage, [replay(1, 1), replay(1, 2), replay(1, 3)]))).toEqual(["1-2", "1-3"]);
    expect(at(parseReplays(stored!))).toEqual(["1-2", "1-3"]);
  });

  it("stays within its share of the storage", () => {
    const large = (match: number): Replay => ({ ...replay(1, match), checks: ["x".repeat(900_000)] });
    const storage = { setItem: () => {}, removeItem: () => {} };
    expect(at(storeReplays(storage, [large(1), large(2), large(3)]))).toEqual(["1-2", "1-3"]);
  });
});
