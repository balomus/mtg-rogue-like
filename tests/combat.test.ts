import type { GameViewDto } from "@manabrew/protocol";
import { describe, expect, it } from "vitest";
import { damageDealt } from "../src/ui/combat";

const bear = { id: "bear", damage: 0 };
const burst = { id: "s1", sourceId: "burst", isCasting: false, text: "Burst Lightning deals 2 damage to Bear Cub.", targets: [{ kind: "card", id: "bear" }] };

const board = (cards: object[], stack: object[] = [], life = 20, step = "main1") =>
  ({ step, stack, players: [{ id: "me", life }], zones: [{ zone: "battlefield", ownerId: "me", cards }] }) as unknown as GameViewDto;

describe("damage outside combat", () => {
  it("finds a creature the spell destroyed", () => {
    expect(damageDealt(board([bear], [burst]), board([]))).toEqual([{ id: "bear", amount: 2, source: "burst", spell: "s1" }]);
  });

  it("finds damage to a creature that survives, and to a player", () => {
    const hits = damageDealt(board([bear], [burst]), board([{ ...bear, damage: 2 }], [], 18));
    expect(hits.map((h) => [h.id, h.amount])).toEqual([["bear", 2], ["me", 2]]);
  });

  it("ignores life lost without damage", () => {
    expect(damageDealt(board([], []), board([], [], 18))).toEqual([]);
  });

  it("leaves combat damage to the attack animation", () => {
    expect(damageDealt(board([bear], [], 20, "combatDeclareBlockers"), board([{ ...bear, damage: 2 }], [], 18, "combatDamage"))).toEqual([]);
  });
});
