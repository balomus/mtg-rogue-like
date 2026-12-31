// Draws a run's map from its seed: the steps, the paths between them, and who or what is at each place.
import { bossOpponent, chooseBoss } from "./boss";
import { BOSSES, loadRanking, loadSet, RULES, SETS } from "./content";
import { isLand, type Entry } from "./deck";
import { OUTCOMES, type Place, type RunMap, type Step } from "./map";
import { buildOpponent } from "./opponent";
import { openPack, pick } from "./packs";
import { seeded, type Random } from "./random";
import { opponentPacks } from "./run";

const STOPS = ["treasure", "rest", "mystery"] as const;

function shuffled<T>(list: readonly T[], random: Random): T[] {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [next[i], next[j]] = [next[j]!, next[i]!];
  }
  return next;
}

/** Paths from `from` places to `to` places. Every place has one in and one out, and none cross. */
export function connect(from: number, to: number, random: Random): number[][] {
  const links: number[][] = Array.from({ length: from }, () => []);
  let [a, b] = [0, 0];
  links[0]!.push(0);
  while (a < from - 1 || b < to - 1) {
    const way = Math.floor(random() * 3);
    if (b === to - 1) a++;
    else if (a === from - 1) b++;
    else {
      if (way !== 1) a++;
      if (way !== 0) b++;
    }
    links[a]!.push(b);
  }
  return links;
}

/** The highest ranked spell of a deck, whose art stands for it. */
const bestArt = (deck: Entry[], ranking: string[]) => {
  const place = ({ card }: Entry) => (ranking.indexOf(card.name) + ranking.length + 1) % (ranking.length + 1);
  return deck.filter(({ card }) => !isLand(card)).sort((a, b) => place(a) - place(b))[0]?.card.art;
};

/** The same seed always brings the same map. */
export async function makeMap(seed: number, rules = RULES, bosses = BOSSES): Promise<RunMap> {
  const random = seeded(seed ^ 0x3a9);
  const { fewest, most, stops, hardFrom, hardChance, treasurePacks, mystery } = rules.map;
  const spread = () => Math.max(1, fewest) + Math.floor(random() * (Math.max(0, most - fewest) + 1));
  // Everything is drawn in order here. The decks and packs are made after, each from a seed of its own.
  const making: Promise<void>[] = [];
  const own = () => seeded(Math.floor(random() * 2 ** 32));

  const face = (place: Place, set: string, packs: number) => {
    const random = own();
    making.push(
      Promise.all([loadSet(set), loadRanking(set)]).then(([content, ranking]) => {
        const opponent = buildOpponent(content, ranking, packs, random);
        place.opponent = { ...opponent, art: bestArt(opponent.deck, ranking) };
      }),
    );
  };
  const fill = (place: Place, set: string, count: number) => {
    const random = own();
    place.set = set;
    making.push(loadSet(set).then((content) => void (place.packs = Array.from({ length: count }, () => openPack(content, random)))));
  };

  const steps: Step[] = [];
  for (let match = 1; match <= rules.matches; match++) {
    const boss = rules.bosses.includes(match);
    const count = boss ? 1 : spread();
    const sets = shuffled(SETS, random);
    const hard = !boss && match >= hardFrom && random() * 100 < hardChance ? Math.floor(random() * count) : -1;
    const packs = opponentPacks(match);
    const places = Array.from({ length: count }, (_, i): Place => {
      const place: Place = { kind: boss ? "boss" : i === hard ? "hard" : "match", links: [] };
      const met = boss ? chooseBoss(match, random, bosses) : undefined;
      if (met) {
        making.push(
          Promise.all([loadSet(met.set), loadRanking(met.set)]).then(([set, ranking]) => {
            const opponent = bossOpponent(met, set);
            place.opponent = { ...opponent, art: bestArt(opponent.deck, ranking) };
          }),
        );
      } else face(place, sets[i % sets.length]!.code, packs + (i === hard ? rules.opponent.hardPacks : 0));
      return place;
    });
    steps.push({ match, places });

    if (match < rules.matches && stops.includes(match)) {
      const kinds = shuffled(STOPS, random);
      const sets = shuffled(SETS, random);
      steps.push({
        places: Array.from({ length: spread() }, (_, i): Place => {
          const place: Place = { kind: kinds[i % kinds.length]!, links: [] };
          const set = sets[i % sets.length]!.code;
          if (place.kind === "treasure") fill(place, set, treasurePacks);
          if (place.kind === "mystery") {
            place.outcome = OUTCOMES[pick(OUTCOMES.map((outcome) => mystery[outcome]), random)]!;
            if (place.outcome === "pack") fill(place, set, 1);
            if (place.outcome === "match") face(place, set, rules.opponent.bonusPacks);
          }
          return place;
        }),
      });
    }
  }
  steps.slice(0, -1).forEach((step, i) => connect(step.places.length, steps[i + 1]!.places.length, random).forEach((links, at) => (step.places[at]!.links = links)));
  await Promise.all(making);
  return { steps, path: [], cleared: 0 };
}
