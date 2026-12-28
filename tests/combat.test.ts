import type { GameViewDto } from "@manabrew/protocol";
import { describe, expect, it } from "vitest";
import { damageDealt, strikers } from "../src/ui/combat";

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

describe("who strikes", () => {
  const attacker = (id: string, ...keywords: string[]) => ({ id, keywords, isAttacking: true });
  const cards = [attacker("plain"), attacker("first", "First Strike"), attacker("double", "Double Strike")];
  const at = (step: string, list: object[] = cards, combatAssignments: object[] = []) =>
    ({ ...board(list, [], 20, step), combatAssignments }) as unknown as GameViewDto;
  const ids = (before: GameViewDto, after: GameViewDto, blocked: string[] = []) => strikers(before, after, new Set(blocked)).map((c) => c.id);

  it("sends first strikers alone, then everyone else", () => {
    expect(ids(at("combatDeclareBlockers"), at("combatFirstStrikeDamage"))).toEqual(["first", "double"]);
    expect(ids(at("combatFirstStrikeDamage"), at("combatDamage"))).toEqual(["plain", "double"]);
    expect(ids(at("combatDeclareBlockers"), at("combatDamage"))).toEqual(["plain", "first", "double"]);
  });

  it("holds back a blocked attacker whose blockers have died, unless it tramples", () => {
    const after = at("combatDamage");
    expect(ids(at("combatDeclareBlockers", [attacker("plain"), attacker("big", "Trample")]), after, ["plain", "big"])).toEqual(["big"]);
    expect(ids(at("combatDeclareBlockers", [attacker("plain")], [{ blockerId: "b", attackerId: "plain" }]), after, ["plain"])).toEqual(["plain"]);
  });
});
