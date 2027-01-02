// content/set-sizes.json says how many different cards a set's packs can give, for "every card" goals.
import { expect, it } from "vitest";
import sizes from "../content/set-sizes.json";
import { loadBuiltInSet, SETS } from "../src/run/content";
import { isBasic } from "../src/run/deck";

it("counts the cards each set's packs can give", async () => {
  const found = await Promise.all(
    SETS.map(async ({ code }) => {
      const set = await loadBuiltInSet(code);
      const seen = new Set(Object.values(set.sheets).flatMap((sheet) => sheet.cards.map(([at]) => at!)));
      return [code, new Set([...seen].map((at) => set.cards[at]!).filter((card) => card.set === code && !isBasic(card)).map((card) => card.name)).size] as const;
    }),
  );
  expect(sizes).toEqual(Object.fromEntries(found));
});
