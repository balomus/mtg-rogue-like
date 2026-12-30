import { describe, expect, it } from "vitest";
import type { GameViewDto } from "../src/engine";
import { pairPrepared } from "../src/ui/prepared";

const card = (id: string, types: string[], isToken = false, cardNumber = "162") =>
  ({ visibility: "visible", id, types, controllerId: "me", identity: { name: id, setCode: "SOS", cardNumber, isToken } });
const view = (battlefield: object[], exile: object[]) =>
  ({ zones: [{ zone: "battlefield", cards: battlefield }, { zone: "exile", cards: exile }] }) as unknown as GameViewDto;
const ids = (pairs: ReturnType<typeof pairPrepared>) => Object.fromEntries([...pairs].map(([creature, spell]) => [creature, spell.id]));

describe("prepared creatures", () => {
  const creature = (id: string) => card(id, ["Creature"]);
  const copy = (id: string) => card(id, ["Sorcery"], true);

  it("pairs a creature with the copy of its own printing only", () => {
    const board = view([creature("a"), card("other", ["Creature"], false, "7")], [copy("x"), card("exiled", ["Sorcery"])]);
    expect(ids(pairPrepared(new Map(), undefined, board))).toEqual({ a: "x" });
  });

  it("gives a new copy to the newcomer, and drops a spent one", () => {
    const spent = view([creature("a")], []);
    const arrived = view([creature("a"), creature("b")], [copy("y")]);
    const pairs = pairPrepared(new Map(), spent, arrived);
    expect(ids(pairs)).toEqual({ b: "y" });
    expect(ids(pairPrepared(pairs, arrived, view([creature("a")], [])))).toEqual({});
  });
});
