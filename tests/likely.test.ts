import { expect, it } from "vitest";
import { rankFor } from "../src/ui/likely";

it("ranks what the deck is over what it only mentions", () => {
  const rank = rankFor(["Name:A\nTypes:Creature Elf Druid\nOracle:Goblins you control get +1/+1.", "Name:B\nTypes:Creature Elf\nOracle:Other Elves."]);
  expect(rank("Elf")).toBeGreaterThan(rank("Goblin"));
  expect(rank("Goblin")).toBeGreaterThan(0);
  expect(rank("Rat")).toBe(0);
});
