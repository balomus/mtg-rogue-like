import type { CardDto } from "@manabrew/protocol";
import { describe, expect, it } from "vitest";
import { through } from "../src/ui/forecast";

const creature = (power: number, toughness: number, keywords: string[] = [], damage = 0) => ({ power: String(power), toughness: String(toughness), keywords, damage }) as unknown as CardDto;

describe("damage getting through", () => {
  it("is all of it when unblocked, twice over with double strike", () => {
    expect(through(creature(3, 3), [])).toBe(3);
    expect(through(creature(3, 3, ["Double Strike"]), [])).toBe(6);
  });

  it("is nothing past a blocker without trample", () => {
    expect(through(creature(6, 6), [creature(1, 1)])).toBe(0);
  });

  it("is nothing once a blocked attacker has lost its blockers, unless it tramples", () => {
    expect(through(creature(3, 3), [], true)).toBe(0);
    expect(through(creature(3, 3, ["Trample"]), [], true)).toBe(3);
  });

  it("is nothing from an attacker a first striker destroys before it can hit", () => {
    const blocker = creature(2, 2, ["First Strike"]);
    expect(through(creature(4, 2, ["Trample"]), [blocker])).toBe(0);
    expect(through(creature(4, 3, ["Trample"]), [blocker])).toBe(2);
    expect(through(creature(4, 2, ["Trample", "First Strike"]), [blocker])).toBe(2);
  });

  it("is what trample has left after destroying each blocker", () => {
    const dreadmaw = creature(6, 6, ["Trample"]);
    expect(through(dreadmaw, [creature(0, 3), creature(2, 2, [], 1)])).toBe(2);
    expect(through(creature(6, 6, ["Trample", "Deathtouch"]), [creature(0, 3), creature(2, 2)])).toBe(4);
  });
});
