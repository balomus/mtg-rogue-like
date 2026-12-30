import { describe, expect, it } from "vitest";
import { answers, brief, castLabel, declineLabel, letters, optionalCost, plain, stackText } from "../src/ui/words";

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

  it("leaves reminder text off buttons and repeats off the stack", () => {
    expect(brief("Saddle 1 (Tap any number of creatures. Saddle only as a sorcery.)")).toBe("Saddle 1");
    expect(stackText("Twinblade Blessing", "Twinblade Blessing")).toBe("");
    expect(stackText("Bear Cub (4) - Creature 2 / 2", "Bear Cub")).toBe("");
  });

  it("says which card, and what is turned down or agreed to", () => {
    expect(castLabel("Cast Roost Seek", "Sagu Wildling")).toBe("Sagu Wildling: cast Roost Seek");
    expect(castLabel("Cast Bear Cub", "Bear Cub")).toBe("Cast Bear Cub");
    expect(declineLabel("When this enters, you may sacrifice a land or Lander.")).toBe("Don't sacrifice");
    expect(answers("Accept", "Decline", "You may shuffle your library.")).toEqual(["Shuffle", "Keep this order"]);
  });

  it("names an optional cost", () => {
    expect(optionalCost("Kicker {4}")).toEqual({ use: "Use kicker {4}", detail: "" });
    expect(optionalCost("Teamwork – Tap creatures")).toEqual({ use: "Use teamwork", detail: "Tap creatures" });
    expect(optionalCost("Draw a card")).toBeUndefined();
  });
});
