import { describe, expect, it } from "vitest";
import { createTally } from "../src/ui/tally";

const card = (id: string, controllerId: string, extra: object = {}) =>
  ({ id, visibility: "visible", controllerId, color: "", types: ["Creature"], identity: { name: id }, ...extra }) as any;
const view = ({ field = [] as object[], hand = [] as object[], grave = [] as object[], stack = [] as object[], life = 20 } = {}) =>
  ({
    players: [{ id: "me", isHuman: true, life: 20 }, { id: "ai", isHuman: false, life }],
    zones: [{ zone: "battlefield", cards: field }, { zone: "hand", cards: hand }, { zone: "graveyard", cards: grave }],
    stack,
  }) as any;
const spell = (id: string, extra: object = {}) => ({ id, sourceId: `c${id}`, controllerId: "me", isCasting: false, sourceCard: card(`c${id}`, "me", { color: "WU" }), ...extra });

describe("tally", () => {
  it("counts the player's spells by colour, once each", () => {
    const tally = createTally();
    tally.see(view({ stack: [spell("1", { isCasting: true })] }));
    tally.see(view({ stack: [spell("1")] }));
    tally.see(view({ stack: [spell("1"), spell("2", { controllerId: "ai" })] }));
    expect(tally.counts).toMatchObject({ "spells.W": 1, "spells.U": 1, creatureSpells: 1, "spells.type.Creature": 1, "best.spellsTurn": 1 });
  });

  it("does not take an ability for a spell", () => {
    const tally = createTally();
    tally.see(view({ field: [card("c1", "me"), card("c2", "me")] }));
    tally.see(view({ field: [card("c1", "me")], stack: [spell("1"), spell("2")] }));
    expect(Object.keys(tally.counts).filter((name) => name.startsWith("spells"))).toEqual([]);
  });

  it("counts opposing creatures that die, and life the opponent loses", () => {
    const tally = createTally();
    const theirs = [card("a", "ai"), card("b", "ai", { identity: { name: "b", isToken: true } }), card("c", "ai"), card("mine", "me"), card("land", "ai", { types: ["Land"] })];
    tally.see(view({ field: theirs }));
    // "c" goes back to hand.
    tally.see(view({ hand: [card("c", "ai")], grave: [theirs[0]!, theirs[3]!, theirs[4]!], life: 15 }));
    tally.see(view({ life: 17 }));
    expect(tally.counts).toMatchObject({ kills: 2, damage: 5 });
  });

  it("keeps the most attacking at once, and counts +1/+1 counters and life gained", () => {
    const tally = createTally();
    const attacker = (id: string, counters: object = {}) => card(id, "me", { isAttacking: true, power: "3", keywords: [], counters });
    tally.see(view({ field: [attacker("a"), attacker("b")] }));
    tally.see(view({ field: [attacker("a", { P1P1: 2 })] }));
    expect(tally.counts).toMatchObject({ "best.attackers": 2, "best.power": 3, counters: 2, "best.life": 20, "end.life": 20 });
  });
});
