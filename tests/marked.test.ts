import { expect, it } from "vitest";
import type { GameViewDto } from "../src/engine";
import { trackMarks, unmarked } from "../src/ui/marked";

const view = (turn: number, board: string[], stack: object[] = []) =>
  ({ turn, stack, zones: [{ zone: "battlefield", cards: board.map((id) => ({ id })) }] }) as unknown as GameViewDto;

it("remembers a warped permanent while it stays, and a saddled mount until the turn ends", () => {
  const warp = view(1, ["mount"], [{ id: "s1", sourceId: "whale", isPermanentSpell: true, text: "Whale - Creature 3 / 5 (Warped)", targets: [] }]);
  const saddle = view(1, ["mount", "whale"], [{ id: "s2", sourceId: "mount", text: "", sourceAbilityText: "Saddle 1 (This Mount becomes saddled.)", targets: [] }]);
  let marked = trackMarks(unmarked(), undefined, warp);
  marked = trackMarks(marked, warp, saddle);
  expect(marked.saddled.size).toBe(0);
  marked = trackMarks(marked, saddle, view(1, ["mount", "whale"]));
  expect([...marked.warped]).toEqual(["whale"]);
  expect([...marked.saddled.keys()]).toEqual(["mount"]);
  marked = trackMarks(marked, view(1, ["mount", "whale"]), view(2, ["mount"]));
  expect(marked.warped.size + marked.saddled.size).toBe(0);
});
