import type { Prompt } from "@manabrew/protocol";
import { describe, expect, it, vi } from "vitest";
import { choiceControls, confirmButton, type ChoiceControls, type ChoicePicks } from "../src/ui/choices";

// The card picture reaches the whole match, which a test cannot load.
vi.mock("../src/ui/Card", () => ({ Card: () => null }));
vi.mock("../src/ui/PileChoice", () => ({ PileChoice: () => null }));

/** Runs the controls with the given picks, then presses the main button. */
function confirm(input: object, picks: Partial<ChoicePicks> = {}) {
  let sent: object | undefined;
  const controls: ChoiceControls = { title: "" };
  const all = { ids: [], assigned: {}, ...picks };
  choiceControls(controls, input as Prompt["input"], all, () => {}, (output) => (sent = output), (_, onClick, disabled) => (disabled ? null : (onClick as never)));
  (controls.main as unknown as (() => void) | null)?.();
  return sent;
}

const items = (names: string[]) => names.map((name, i) => ({ id: `sa-${i}`, card: { identity: { name } }, oracle: `Gain life. [Zone Changer: Bear (${i})]` }));
const triggers = (names: string[]) => ({ type: "reorder", presentation: { title: "Order triggered abilities" }, items: items(names) });

describe("choices", () => {
  it("leaves the engine's order alone when nothing is moved, and sends the top one last", () => {
    expect(confirm(triggers(["A", "B"]))).toMatchObject({ orderedIds: ["sa-0", "sa-1"] });
    // Shown top first, so this puts sa-0 on top.
    expect(confirm(triggers(["A", "B"]), { ids: ["sa-0", "sa-1"] })).toMatchObject({ orderedIds: ["sa-1", "sa-0"] });
  });

  it("splits scried cards between the zones, keeping the order", () => {
    const input = { type: "scry", presentation: { title: "Scry" }, cards: [{ id: "a" }, { id: "b" }, { id: "c" }], zones: ["libraryTop", "libraryBottom"] };
    expect(confirm(input, { ids: ["c", "a", "b"], assigned: { a: "1" } })).toMatchObject({ zoneCardIds: [["c", "b"], ["a"]] });
  });

  it("counts repeated picks of colours and options", () => {
    const color = { type: "chooseColor", presentation: { title: "" }, validColors: ["Red", "Green"], amount: 3, repeatAllowed: true };
    expect(confirm(color, { assigned: { 0: "2", 1: "1" } })).toMatchObject({ chosenColors: { Red: 2, Green: 1 } });
    expect(confirm(color, { assigned: { 0: "1" } })).toBeUndefined();
    const option = { label: "Draw", weight: 1, canRepeat: true };
    const modes = { type: "chooseFromSelection", presentation: { title: "" }, options: [option, option], minTotal: 2, maxTotal: 2 };
    expect(confirm(modes, { assigned: { 1: "2" } })).toMatchObject({ chosenIndices: [1, 1] });
  });
});

describe("an empty choice", () => {
  it("is asked about before it is sent, and no other is", () => {
    const press = (empty: boolean, assigned: Record<string, string> = {}) => {
      const send = vi.fn();
      const shown: Record<string, () => void> = {};
      const pick = vi.fn();
      confirmButton((label, onClick) => void (shown[label] = onClick), { ids: [], assigned }, pick, { empty, send });
      return { send, pick, shown };
    };
    const first = press(true);
    first.shown.Confirm!();
    expect(first.send).not.toHaveBeenCalled();
    expect(first.pick).toHaveBeenCalledWith({ assigned: { asking: "yes" } });
    const asked = press(true, { asking: "yes" });
    asked.shown["Choose none"]!();
    expect(asked.send).toHaveBeenCalledOnce();
    const chosen = press(false);
    chosen.shown.Confirm!();
    expect(chosen.send).toHaveBeenCalledOnce();
  });
});
