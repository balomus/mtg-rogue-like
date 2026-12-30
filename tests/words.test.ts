import { describe, expect, it } from "vitest";
import { letters, optionalCost, plain } from "../src/ui/words";

describe("the engine's words", () => {
  it("drops card numbers and mends the grammar", () => {
    expect(plain("Goblin Negotiation (20) - Goblin Negotiation (20) deals 2 damage to Bear Cub (42). You creates X tokens. (X=2)")).toBe(
      "Goblin Negotiation deals 2 damage to Bear Cub. You create X tokens. (X=2)",
    );
    expect(plain("Creatures other than CARDNAME", "HULK SMASH!")).toBe("Creatures other than HULK SMASH!");
  });

  it("letters only what shares a name", () => {
    const names: Record<string, string> = { a: "Bear", b: "Elf", c: "Bear" };
    expect([...letters(Object.keys(names), (id) => names[id]!)]).toEqual([["a", "A"], ["c", "B"]]);
  });

  it("names an optional cost", () => {
    expect(optionalCost("Kicker {4}")).toEqual({ use: "Use kicker {4}", detail: "" });
    expect(optionalCost("Teamwork – Tap creatures")).toEqual({ use: "Use teamwork", detail: "Tap creatures" });
    expect(optionalCost("Draw a card")).toBeUndefined();
  });
});
