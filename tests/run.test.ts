import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CHARACTERS, loadSet, SETS } from "../src/run/content";
import { autoBasics, change, collect, deckProblems, size, toDeck, withBasics, type Cards } from "../src/run/deck";
import { group } from "../src/run/group";
import { openPack, type CardSet, type SetCard } from "../src/run/packs";
import { seeded } from "../src/run/random";

const card = (name: string, type = "Creature — Bear", number = name): SetCard => ({ set: "TST", number, name, art: "", rarity: "common", colors: "G", mv: 2, cost: "{1}{G}", type });

const set: CardSet = {
  code: "TST",
  name: "Test",
  basics: [],
  cards: ["a", "b", "c", "d"].map((name) => card(name)),
  boosters: [{ weight: 1, contents: { common: 2, pair: 3, never: 0 } }],
  sheets: {
    common: { cards: [[0, 1000], [1, 1]] },
    pair: { fixed: true, cards: [[2, 2], [3, 1]] },
    never: { cards: [[0, 1]] },
  },
};

describe("opening a pack", () => {
  it("takes each sheet's cards without repeats, and all of a fixed sheet", () => {
    const pack = openPack(set, seeded(1)).map((c) => c.name);
    expect(pack.slice(0, 2).sort()).toEqual(["a", "b"]);
    expect(pack.slice(2)).toEqual(["c", "c", "d"]);
  });

  it("repeats with a seed", async () => {
    const real = await loadSet("TRK");
    expect(openPack(real, seeded(7))).toEqual(openPack(real, seeded(7)));
    expect(openPack(real, seeded(7))).not.toEqual(openPack(real, seeded(8)));
  });

  it("gives 14 cards from every set, whichever kind of pack comes up", async () => {
    for (const { code } of SETS) {
      const real = await loadSet(code);
      const random = seeded(3);
      for (let i = 0; i < 200; i++) expect(openPack(real, random), code).toHaveLength(14);
    }
  });
});

describe("the content", () => {
  it("has a set for each character", () => {
    for (const character of CHARACTERS) for (const code of character.sets) expect(SETS.map((s) => s.code)).toContain(code);
  });

  // The engine's card file is downloaded by `npm run engine`.
  it("names only cards the engine has", async () => {
    const { createCardIndex } = await import("../src/engine");
    const index = createCardIndex(readFileSync("vendor/forge-wasm/cards.txt", "utf8"));
    for (const { code } of SETS) {
      const real = await loadSet(code);
      expect([...real.cards, ...real.basics].filter((c) => !index.has(c.name)).map((c) => c.name), code).toEqual([]);
    }
  });
});

describe("deck rules", () => {
  const bear = card("bear");
  const forest = card("Forest", "Basic Land — Forest");
  const pool = collect([bear, bear]);
  const add = (deck: Cards, what: SetCard, count: number) => change(deck, what, count);

  it("wants 40 cards", () => {
    expect(deckProblems(add(new Map(), forest, 39), pool)).toHaveLength(1);
    expect(deckProblems(add(new Map(), forest, 40), pool)).toEqual([]);
  });

  it("allows only the copies owned, and any number of basic lands", () => {
    const lands = add(new Map(), forest, 38);
    expect(deckProblems(add(lands, bear, 2), pool)).toEqual([]);
    expect(deckProblems(add(lands, bear, 3), pool)).toEqual(["You do not own 3 of bear"]);
    expect(deckProblems(add(lands, card("wolf"), 2), pool)).toHaveLength(1);
  });

  it("adds, removes and hands the deck to the engine", () => {
    const deck = add(add(new Map(), forest, 3), forest, -1);
    expect(size(deck)).toBe(2);
    expect(size(add(deck, forest, -5))).toBe(0);
    expect(toDeck(deck, "Mine").cards).toEqual([{ name: "Forest", set: "TST", art: "", count: 2 }]);
  });
});

describe("automatic basic lands", () => {
  const spell = (name: string, cost: string) => ({ ...card(name), cost });
  const picks = (...list: [SetCard, number][]) => list.reduce((cards, [what, count]) => change(cards, what, count), new Map() as Cards);
  const total = (basics: object) => Object.values(basics).reduce((sum: number, n) => sum + (n as number), 0);

  it("fills up to 40 cards, shared by color", () => {
    const basics = autoBasics(picks([spell("a", "{G}{G}"), 14], [spell("b", "{2}{U}"), 14]));
    expect(basics).toEqual({ Island: 4, Forest: 8 });
  });

  it("aims for 17 lands, counting the lands picked", () => {
    expect(total(autoBasics(picks([spell("a", "{W}"), 5])))).toBe(17);
    const land = card("gate", "Land");
    expect(total(autoBasics(picks([spell("a", "{W}"), 5], [land, 2])))).toBe(15);
  });

  it("gives each color a land, and none without colors or room", () => {
    expect(autoBasics(picks([spell("a", "{B}"), 30], [spell("b", "{R}"), 1]))).toEqual({ Swamp: 8, Mountain: 1 });
    expect(autoBasics(new Map())).toEqual({});
    expect(autoBasics(picks([spell("a", "{B}"), 40]))).toEqual({});
  });

  it("splits a hybrid symbol", () => {
    expect(autoBasics(picks([spell("a", "{W/U}"), 30]))).toEqual({ Plains: 5, Island: 5 });
  });

  it("goes into the deck as the chosen printings", () => {
    const forest = card("Forest", "Basic Land — Forest");
    expect(size(withBasics(new Map(), { Forest: 3 }, [forest]))).toBe(3);
  });
});

describe("columns", () => {
  it("groups and sorts by each layout, leaving empty columns out", () => {
    const cards = [card("Forest", "Basic Land — Forest"), { ...card("big"), mv: 9 }, { ...card("zap", "Instant"), rarity: "rare" }].map((c) => (c.name === "Forest" ? { ...c, mv: 0, colors: "" } : c));
    expect(group(cards, "mv").map((c) => c.name)).toEqual(["0", "2", "6+"]);
    expect(group(cards, "color").map((c) => c.name)).toEqual(["Green", "Lands"]);
    expect(group(cards, "rarity").map((c) => c.name)).toEqual(["Common", "Rare"]);
    expect(group(cards, "type").map((c) => c.name)).toEqual(["Creature", "Instant", "Land"]);
  });
});
