import { describe, expect, it } from "vitest";
import { events } from "../src/ui/events";

const card = (id: string, name: string, controllerId: string, extra: object = {}) =>
  ({ id, visibility: "visible", controllerId, identity: { name }, ...extra }) as any;
const view = (battlefield: object[], extra: object = {}) =>
  ({
    turn: 3,
    players: [{ id: "me", isHuman: true, life: 20 }, { id: "ai", isHuman: false, life: 20 }],
    zones: [{ zone: "battlefield", cards: battlefield }],
    stack: [],
    combatAssignments: [],
    ...extra,
  }) as any;

describe("events", () => {
  it("holds for the opponent's moves and not for the player's", () => {
    const after = view([card("a", "Goblin", "ai"), card("b", "Bear", "me")]);
    const found = events(view([]), after);
    expect(found.map((e) => [e.text, e.ms > 0])).toEqual([
      ["Opponent: Goblin enters", true],
      ["You: Bear enters", false],
    ]);
  });

  it("names what a spell targets, and waits until it is cast", () => {
    const spell = { id: "s", sourceId: "x", controllerId: "ai", identity: { name: "Burst Lightning" }, targets: [{ kind: "card", id: "b" }] };
    const board = [card("b", "Bear", "me")];
    expect(events(view(board), view(board, { stack: [{ ...spell, isCasting: true }] }))).toEqual([]);
    expect(events(view(board), view(board, { stack: [spell] }))[0]!.text).toBe("Opponent casts Burst Lightning → Bear");
  });

  it("reports an attack once", () => {
    const attacking = view([card("a", "Goblin", "ai", { isAttacking: true })]);
    expect(events(view([card("a", "Goblin", "ai")]), attacking).map((e) => e.text)).toEqual(["Opponent: Goblin attacks"]);
    expect(events(attacking, attacking)).toEqual([]);
  });

  it("holds and points at a counter gained, even on the player's own card", () => {
    const bear = (counters: object) => view([card("b", "Bear", "me", { counters })]);
    expect(events(bear({}), bear({ P1P1: 1 }))).toMatchObject([{ text: "Bear: +1 +1/+1 counter", pulse: "b" }]);
    expect(events(bear({}), bear({ P1P1: 1 }))[0]!.ms).toBeGreaterThan(0);
  });
});
