import { describe, expect, it } from "vitest";
import { createPacer, type Settings } from "../src/ui/pacing";

const view = (step: string, active = "me", stack: [string, string][] = []) =>
  ({
    turn: 3,
    combatAssignments: [] as object[],
    step,
    activePlayerId: active,
    players: [{ id: "me", isHuman: true }, { id: "ai", isHuman: false }],
    stack: stack.map(([id, controllerId]) => ({ id, controllerId })),
  }) as any;
const instant = { actions: [{ id: "1", type: "cast", cardId: "c" }] } as any;
const manaOnly = { actions: [{ id: "1", type: "activateAbility", isManaAbility: true }, { id: "2", type: "undoMana" }] } as any;
const auto: Settings = { fullControl: false };
const stops = (step: string, active: string, settings = auto) => createPacer().pace(instant, view(step, active), settings).stop;

describe("pacing", () => {
  it("passes when there is nothing to do, unless in full control", () => {
    expect(createPacer().pace(manaOnly, view("main1"), auto)).toEqual({ stop: false });
    expect(createPacer().pace(manaOnly, view("main1"), { fullControl: true })).toEqual({ stop: true });
  });

  it("stops with a real action only at the key moments", () => {
    for (const step of ["main1", "main2", "combatDeclareAttackers", "combatDeclareBlockers", "combatFirstStrikeDamage"]) expect(stops(step, "me")).toBe(true);
    for (const step of ["upkeep", "draw", "combatBegin", "endOfTurn"]) expect(stops(step, "me")).toBe(false);
    for (const step of ["combatDeclareAttackers", "combatDeclareBlockers", "endOfTurn"]) expect(stops(step, "ai")).toBe(true);
    for (const step of ["upkeep", "main1", "main2"]) expect(stops(step, "ai")).toBe(false);
  });

  it("stops for the opponent's spells but not the player's own", () => {
    const pacer = createPacer();
    expect(pacer.pace(instant, view("upkeep", "ai", [["a", "ai"]]), auto).stop).toBe(true);
    // The player's answer is newer, whichever way round the engine lists the stack.
    expect(pacer.pace(instant, view("upkeep", "ai", [["mine", "me"], ["a", "ai"]]), auto).stop).toBe(false);
    expect(pacer.pace(instant, view("upkeep", "ai", [["a", "ai"]]), auto).stop).toBe(true);
    expect(createPacer().pace(instant, view("main1", "me", [["mine", "me"]]), auto).stop).toBe(false);
  });

  it("stops to show the opponent's blocks, even with nothing to respond with", () => {
    const blocked = { ...view("combatDeclareBlockers"), combatAssignments: [{ attackerId: "a", blockerId: "b" }] };
    expect(createPacer().pace(manaOnly, blocked, auto).stop).toBe(true);
    expect(createPacer().pace(manaOnly, { ...blocked, combatAssignments: [] }, auto).stop).toBe(false);
    // The player's own blocks have just been seen.
    expect(createPacer().pace(manaOnly, { ...blocked, activePlayerId: "ai" }, auto).stop).toBe(false);
  });

  it("skips to the next turn after End turn, but not past an opponent's spell", () => {
    const ending = { fullControl: false, endTurn: 3 };
    expect(stops("main2", "me", ending)).toBe(false);
    expect(stops("main2", "me", { fullControl: false, endTurn: 2 })).toBe(true);
    expect(createPacer().pace(instant, view("main2", "me", [["a", "ai"]]), ending)).toEqual({ stop: true, respondTo: "a" });
  });
});
