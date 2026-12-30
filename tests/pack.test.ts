import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bossOpponent } from "../src/run/boss";
import { BUILT_IN, loadSet } from "../src/run/content";
import { collect } from "../src/run/deck";
import { applyPack, checkPack, rankSet, type ContentPack } from "../src/run/pack";
import { openPack } from "../src/run/packs";
import { seeded } from "../src/run/random";
import { startRun } from "../src/run/run";
import { importSave, serialize } from "../src/run/save";
import { packSet, shopSets } from "../src/run/shop";

const example = readFileSync(new URL("../examples/example-pack.json", import.meta.url), "utf8");
const check = (pack: unknown) => checkPack(typeof pack === "string" ? pack : JSON.stringify(pack), BUILT_IN, loadSet);
const problems = async (pack: unknown) => (await check(pack)).problems.join("\n");
/** The example pack with one thing changed. */
const changed = (change: (pack: any) => void) => {
  const pack = JSON.parse(example);
  change(pack);
  return pack;
};

describe("a content pack", () => {
  it("accepts the example, whose set opens and whose boss has a deck", async () => {
    const { pack, problems } = await check(example);
    expect(problems).toEqual([]);
    const set = pack!.sets![0]!;
    expect(openPack(set, seeded(1))).toHaveLength(11);
    expect(bossOpponent(pack!.bosses![0]!, set).deck.reduce((sum, e) => sum + e.count, 0)).toBeGreaterThanOrEqual(40);
  });

  it("adds to the built-in content and changes only the settings given", async () => {
    const content = applyPack(BUILT_IN, (await check(example)).pack);
    expect(content.sets).toHaveLength(BUILT_IN.sets.length + 1);
    expect(content.characters).toHaveLength(BUILT_IN.characters.length + 1);
    expect(content.bosses).toHaveLength(BUILT_IN.bosses.length + 1);
    expect(content.rules).toMatchObject({ lives: 5, matches: 8, coins: { start: 100, win: 100 } });
  });

  it("replaces an entry with the same name, and can leave out the built-in ones", () => {
    const own = { name: BUILT_IN.characters[0]!.name, sets: ["FDN"] };
    const pack: ContentPack = { name: "p", characters: [own] };
    const replaced = applyPack(BUILT_IN, pack).characters;
    expect(replaced).toHaveLength(BUILT_IN.characters.length);
    expect(replaced[0]!.sets).toEqual(["FDN"]);
    expect(applyPack(BUILT_IN, { ...pack, onlyOwn: ["characters"] }).characters).toHaveLength(1);
  });

  it("says what is wrong with a bad one", async () => {
    expect(await problems("{ nope")).toContain("not valid JSON");
    expect(await problems([1])).toContain("not a content pack");
    expect(await problems({ name: "p" })).toContain("has no characters");
    expect(await problems({ name: "p", charcters: [] })).toContain(`"charcters" is not part`);
    expect(await problems({ name: "p", characters: [{ name: "A", sets: ["XYZ"] }] })).toContain(`no set "XYZ"`);
    expect(await problems({ name: "p", run: { lifes: 2 } })).toContain(`"run.lifes" is not a setting`);
    expect(await problems({ name: "p", run: { lives: 0 } })).toContain("1 or more");
    expect(await problems({ name: "p", run: { coins: { win: "lots" } } })).toContain(`"run.coins.win"`);
    expect(await problems(changed((p) => (p.sets[0].boosters[0].contents.foil = 1)))).toContain(`sheet "foil" is missing`);
    expect(await problems(changed((p) => (p.sets[0].boosters[0].contents.rare = 9)))).toContain("has only 5");
    expect(await problems(changed((p) => p.sets[0].basics.pop()))).toContain("no Forest");
    expect(await problems(changed((p) => delete p.sets[0].cards[0].art))).toContain("missing a field");
    expect(await problems(changed((p) => (p.bosses[0].cards["Black Lotus"] = 1)))).toContain("does not have Black Lotus");
    expect(await problems(changed((p) => (p.bosses[0].match = 3)))).toContain("boss matches, 4 or 8");
    expect(await problems(changed((p) => (p.bosses[0].cards = { Plains: 10 })))).toContain("at least 40");
  });

  it("checks a boss of a built-in set against that set's cards", async () => {
    const boss = { ...BUILT_IN.bosses[0]!, name: "Copy" };
    expect((await check({ name: "p", bosses: [boss] })).problems).toEqual([]);
  });

  it("ranks a set without a list by the built-in lists, then by rarity", async () => {
    const set = (await check(example)).pack!.sets![0]!;
    const [first, second] = set.cards.filter((card) => card.rarity === "common");
    const rare = set.cards.find((card) => card.rarity === "rare")!;
    const ranking = rankSet(set, [], [[second!.name, "Other"]]);
    expect(ranking.indexOf(second!.name)).toBe(0);
    expect(ranking.indexOf(rare.name)).toBeLessThan(ranking.indexOf(first!.name));
    // The set's own built-in list wins over the others.
    expect(rankSet(set, [["x", first!.name]], [[first!.name]]).indexOf(rare.name)).toBeLessThan(rankSet(set, [["x", first!.name]], [[first!.name]]).indexOf(first!.name));
  });
});

describe("a character with two sets", () => {
  const run = startRun({ seed: 1, character: "pack:A", set: "TLA", sets: ["TLA", "FIN"], packs: [[], [], [], [], [], []], pool: [] });

  it("is dealt its packs in turn, and sells both sets", () => {
    expect([0, 1, 2, 3].map((at) => packSet(run, at))).toEqual(["TLA", "FIN", "TLA", "FIN"]);
    const codes = shopSets(run, BUILT_IN.sets.map((s) => s.code));
    expect(codes.slice(0, 2)).toEqual(["TLA", "FIN"]);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toHaveLength(2 + BUILT_IN.rules.shop.otherSets);
  });
});

describe("an exported save", () => {
  const codes = BUILT_IN.sets.map((s) => s.code);
  const made = async (pack?: string) => {
    const cards = openPack(await loadSet("TRK"), seeded(3));
    return startRun({ seed: 3, character: "captain", set: "TRK", pack, packs: [cards], pool: [...collect(cards).values()] });
  };

  it("comes back as it was", async () => {
    for (const pack of [undefined, "Mine"]) {
      const run = await made(pack);
      expect(importSave(serialize(run), pack, codes)).toEqual({ run: JSON.parse(serialize(run)) });
    }
  });

  it("is refused when damaged, or made with other content", async () => {
    const problem = (text: string, pack?: string) => (importSave(text, pack, codes) as { problem: string }).problem;
    const plain = serialize(await made());
    expect(problem(plain.slice(0, -20))).toContain("damaged");
    expect(problem(serialize(await made("Mine")))).toContain(`needs the content pack "Mine"`);
    expect(problem(plain, "Mine")).toContain(`Remove "Mine"`);
    expect(problem(serialize({ ...(await made()), set: "XYZ" }))).toContain("XYZ");
  });
});
