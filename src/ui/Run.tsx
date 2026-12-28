// The screens around a match: pick a character, open the starting packs, build a deck.
import { useState } from "react";
import fixedDecks from "../../content/decks.json";
import { CHARACTERS, loadSet, SETS, STARTING_PACKS } from "../run/content";
import { cardKey, change, collect, deckProblems, isBasic, MIN_DECK, size, toDeck, type Cards } from "../run/deck";
import { openPack, type CardSet, type SetCard } from "../run/packs";
import { seeded } from "../run/random";
import { App } from "./App";
import { artUrl } from "./images";
import { Preview } from "./Preview";
import { startMatch } from "./store";

interface Run {
  set: CardSet;
  packs: SetCard[][];
  pool: Cards;
}

export function Run() {
  const [run, setRun] = useState<Run>();
  const [screen, setScreen] = useState<"packs" | "build" | "match">("packs");
  const [deck, setDeck] = useState<Cards>(new Map());
  const [match, setMatch] = useState(0);
  const [error, setError] = useState<string>();

  async function begin(code: string) {
    try {
      const set = await loadSet(code);
      const random = seeded(crypto.getRandomValues(new Uint32Array(1))[0]!);
      const packs = Array.from({ length: STARTING_PACKS }, () => openPack(set, random));
      setRun({ set, packs, pool: collect(packs.flat()) });
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  function play() {
    setMatch(match + 1);
    setScreen("match");
    void startMatch({ player: toDeck(deck, "Your deck"), opponent: fixedDecks.opponent });
  }

  if (!run) {
    return (
      <main className="run start">
        <h1>Choose your character</h1>
        <div className="characters">
          {CHARACTERS.map((character) => (
            <button key={character.id} type="button" onClick={() => void begin(character.set)}>
              <b>{character.name}</b>
              <span>{SETS.find((set) => set.code === character.set)?.name}</span>
            </button>
          ))}
        </div>
        {error && <p className="error">Could not load the set: {error}</p>}
      </main>
    );
  }
  // A new key for each match, so nothing of the last one's board is left.
  if (screen === "match") return <App key={match} onAgain={play} onDeck={() => setScreen("build")} />;
  return (
    <>
      {screen === "packs" ? (
        <Packs packs={run.packs} onDone={() => setScreen("build")} />
      ) : (
        <Builder home={run.set} pool={run.pool} deck={deck} setDeck={setDeck} onPlay={play} />
      )}
      <Preview />
    </>
  );
}

function Packs({ packs, onDone }: { packs: SetCard[][]; onDone(): void }) {
  const [opened, setOpened] = useState(0);
  const pack = packs[opened - 1];
  const left = packs.length - opened;
  return (
    <main className="run">
      <header>
        <h1>{opened ? `Pack ${opened} of ${packs.length}` : `${packs.length} packs to open`}</h1>
        {left > 0 && (
          <button type="button" className="done" onClick={() => setOpened(opened + 1)}>
            Open {opened ? "the next pack" : "a pack"}
          </button>
        )}
        <button type="button" className={left ? undefined : "done"} onClick={onDone}>
          {left ? "Skip to deck building" : "Build your deck"}
        </button>
      </header>
      {pack && (
        <div className="grid" key={opened}>
          {pack.map((card, i) => (
            <Printed key={i} card={card} />
          ))}
        </div>
      )}
    </main>
  );
}

const COLORS = [["", "All"], ["W", "White"], ["U", "Blue"], ["B", "Black"], ["R", "Red"], ["G", "Green"], ["C", "Colorless"], ["L", "Lands"]] as const;

const isLand = (card: SetCard) => card.type.includes("Land");

const fits = (card: SetCard, color: string) =>
  !color || (color === "L" ? isLand(card) : color === "C" ? !card.colors && !isLand(card) : card.colors.includes(color));

/** White, blue, black, red, green, several colours, none, lands; cheap ones first. */
function order(a: SetCard, b: SetCard): number {
  const group = (card: SetCard) => (isLand(card) ? 8 : card.colors.length > 1 ? 6 : card.colors ? "WUBRG".indexOf(card.colors) : 7);
  return group(a) - group(b) || a.mv - b.mv || a.name.localeCompare(b.name);
}

const sorted = (cards: Cards) => [...cards.values()].sort((a, b) => order(a.card, b.card));

interface BuilderProps {
  home: CardSet;
  pool: Cards;
  deck: Cards;
  setDeck(deck: Cards): void;
  onPlay(): void;
}

function Builder({ home, pool, deck, setDeck, onPlay }: BuilderProps) {
  const [color, setColor] = useState("");
  /** The set the basic lands come from. */
  const [lands, setLands] = useState(home);
  const [error, setError] = useState<string>();
  const problems = deckProblems(deck, pool);
  const inDeck = [...deck.values()];
  const count = (test: (card: SetCard) => boolean) => inDeck.reduce((sum, entry) => sum + (test(entry.card) ? entry.count : 0), 0);
  const spare = sorted(pool).flatMap(({ card, count }) => {
    const left = count - (deck.get(cardKey(card))?.count ?? 0);
    return left > 0 && fits(card, color) ? [{ card, count: left }] : [];
  });

  return (
    <main className="run builder">
      <section className="pool">
        <header>
          <h1>Your cards</h1>
          {COLORS.map(([code, name]) => (
            <button key={code} type="button" aria-pressed={color === code} onClick={() => setColor(code)}>
              {name}
            </button>
          ))}
        </header>
        <div className="grid">
          {spare.map(({ card, count }) => (
            <Printed key={cardKey(card)} card={card} count={count} onClick={() => setDeck(change(deck, card, 1))} />
          ))}
        </div>
      </section>
      <aside>
        <h2>
          Deck: {size(deck)} / {MIN_DECK}
        </h2>
        <p>
          {count((card) => card.type.includes("Creature"))} creatures, {count(isLand)} lands
        </p>
        <button type="button" className="done" disabled={problems.length > 0} onClick={onPlay}>
          Start the match
        </button>
        <p>{problems.join(". ")}</p>
        <label>
          Basic lands from{" "}
          <select
            value={lands.code}
            onChange={(event) =>
              void loadSet(event.target.value).then(
                (set) => (setLands(set), setError(undefined)),
                (cause: Error) => setError(cause.message),
              )
            }
          >
            {SETS.map((set) => (
              <option key={set.code} value={set.code}>
                {set.name}
              </option>
            ))}
          </select>
        </label>
        {error && <p className="error">Could not load the set: {error}</p>}
        <div className="basics">
          {lands.basics.map((land) => (
            <button key={land.name} type="button" onClick={() => setDeck(change(deck, land, 1))}>
              + {land.name}
            </button>
          ))}
        </div>
        <ul>
          {sorted(deck).map(({ card, count }) => (
            <li key={cardKey(card)}>
              <button type="button" data-text={card.name} data-image={artUrl(card.art)} onClick={() => setDeck(change(deck, card, -1))}>
                <span>
                  {count} {card.name}
                  {isBasic(card) && ` (${card.set})`}
                </span>
                <span>−</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </main>
  );
}

/** A card from a pack or the pool. */
function Printed({ card, count = 1, onClick }: { card: SetCard; count?: number; onClick?: () => void }) {
  const [broken, setBroken] = useState(false);
  const url = artUrl(card.art);
  return (
    <button type="button" className="card printed" data-text={card.name} data-image={broken ? undefined : url} onClick={onClick}>
      {broken ? (
        <span className="face">
          <b>{card.name}</b>
          <small>{card.type}</small>
        </span>
      ) : (
        <img src={url} crossOrigin="anonymous" loading="lazy" alt={card.name} onError={() => setBroken(true)} />
      )}
      {count > 1 && <span className="badge">×{count}</span>}
    </button>
  );
}
