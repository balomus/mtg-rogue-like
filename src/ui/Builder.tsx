// The deck builder: the deck above, the rest of the cards below, both in stacked columns.
import { useState, type ReactNode } from "react";
import { loadSet, rankCards, SETS } from "../run/content";
import { autoBasics, BASICS, cardKey, change, deckProblems, isBasic, isLand, MIN_DECK, size, withBasics, type Basics, type Cards } from "../run/deck";
import { group, LAYOUTS, TYPES, typeOf, type Layout } from "../run/group";
import { chooseSpells } from "../run/opponent";
import type { CardSet, SetCard } from "../run/packs";
import { Printed } from "./Printed";

/** What the player has chosen, kept from one match to the next. */
export interface Build {
  /** The cards taken from the pool. */
  picks: Cards;
  /** Basic lands set by hand. Without them they follow the picks. */
  manual?: Basics;
  /** The set the basic lands come from. */
  lands: CardSet;
  layout: Layout;
}

export const basicsOf = (build: Build) => build.manual ?? autoBasics(build.picks);
export const deckOf = (build: Build) => withBasics(build.picks, basicsOf(build), build.lands.basics);

const COLORS = [["W", "White"], ["U", "Blue"], ["B", "Black"], ["R", "Red"], ["G", "Green"], ["C", "Colorless"]] as const;

/** One entry for each copy, so each can be seen. */
const copies = (cards: Cards) => [...cards.values()].flatMap(({ card, count }) => Array.from({ length: count }, () => card));

interface Props {
  pool: Cards;
  build: Build;
  setBuild(build: Build): void;
  onPlay(): void;
  /** Where the run stands, above the rest of the side column. */
  status?: ReactNode;
  /** The choice of saved decks, above this one. */
  decks?: ReactNode;
  /** False while there is no one to play yet. */
  ready?: boolean;
}

export function Builder({ pool, build, setBuild, onPlay, status, decks, ready = true }: Props) {
  const [colors, setColors] = useState<string[]>([]);
  const [type, setType] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string>();
  const basics = basicsOf(build);
  const deck = deckOf(build);
  const problems = deckProblems(deck, pool);
  const inDeck = copies(deck);

  function buildForMe() {
    if (build.picks.size && !window.confirm("Replace the cards in your deck?")) return;
    const cards = copies(pool);
    void rankCards(cards).then(
      (ranking) => (setBuild({ ...build, picks: chooseSpells(cards, ranking), manual: undefined }), setError(undefined)),
      (cause: Error) => setError(cause.message),
    );
  }

  const addBasic = (name: keyof Basics, by: number) => setBuild({ ...build, manual: { ...basics, [name]: Math.max(0, (basics[name] ?? 0) + by) } });
  const remove = (card: SetCard) => (isBasic(card) && !build.picks.has(cardKey(card)) ? addBasic(card.name as keyof Basics, -1) : setBuild({ ...build, picks: change(build.picks, card, -1) }));

  /** Any of the colors picked, and the type, and the words. */
  const shown = (card: SetCard) =>
    (!colors.length || colors.some((color) => (color === "C" ? !card.colors && !isLand(card) : card.colors.includes(color)))) &&
    (!type || typeOf(card) === type) &&
    `${card.name} ${card.type}`.toLowerCase().includes(search.trim().toLowerCase());
  const spare = copies(pool).filter((card) => shown(card));
  // The first copies of a card are the ones in the deck.
  const taken = new Map<string, number>();
  const left = spare.filter((card) => {
    const n = (taken.get(cardKey(card)) ?? 0) + 1;
    taken.set(cardKey(card), n);
    return n > (build.picks.get(cardKey(card))?.count ?? 0);
  });

  return (
    <main className="run builder">
      <section className="cards">
        <header>
          {decks}
          <label>
            Sort by{" "}
            <select value={build.layout} onChange={(event) => setBuild({ ...build, layout: event.target.value as Layout })}>
              {Object.entries(LAYOUTS).map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <h2>Deck ({size(deck)})</h2>
          {size(build.picks) > 0 && (
            <button type="button" onClick={() => setBuild({ ...build, picks: new Map(), manual: undefined })}>
              Empty the deck
            </button>
          )}
        </header>
        {inDeck.length ? <Columns cards={inDeck} layout={build.layout} onClick={remove} /> : <p>Click a card below to put it in your deck.</p>}
        <header className="filters">
          <h2>Your cards ({left.length})</h2>
          {COLORS.map(([code, name]) => (
            <button key={code} type="button" aria-pressed={colors.includes(code)} onClick={() => setColors(colors.includes(code) ? colors.filter((c) => c !== code) : [...colors, code])}>
              {name}
            </button>
          ))}
          <select aria-label="Card type" value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">All types</option>
            {TYPES.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <input type="search" placeholder="Search name or type" value={search} onChange={(event) => setSearch(event.target.value)} />
        </header>
        <Columns cards={left} layout={build.layout} onClick={(card) => setBuild({ ...build, picks: change(build.picks, card, 1) })} />
      </section>
      <aside>
        {status}
        <h2>
          Deck: {size(deck)} / {MIN_DECK}
        </h2>
        <p>
          {inDeck.filter((card) => typeOf(card) === "Creature").length} creatures, {inDeck.filter((card) => !isLand(card)).length} spells, {inDeck.filter(isLand).length} lands
        </p>
        <button type="button" className="done" disabled={problems.length > 0 || !ready} onClick={onPlay}>
          Start the match
        </button>
        <p>{problems.join(". ")}</p>
        <button type="button" onClick={buildForMe}>
          Build a deck for me
        </button>
        <h3>Basic lands</h3>
        <label>
          <input type="checkbox" checked={!build.manual} onChange={(event) => setBuild({ ...build, manual: event.target.checked ? undefined : basics })} /> Add them for me
        </label>
        {BASICS.map((name) => (
          <div key={name} className="basic">
            <span>{name}</span>
            <button type="button" aria-label={`One ${name} fewer`} disabled={!basics[name]} onClick={() => addBasic(name, -1)}>
              −
            </button>
            <b>{basics[name] ?? 0}</b>
            <button type="button" aria-label={`One ${name} more`} onClick={() => addBasic(name, 1)}>
              +
            </button>
          </div>
        ))}
        <label>
          Art from{" "}
          <select
            value={build.lands.code}
            onChange={(event) =>
              void loadSet(event.target.value).then(
                (lands) => (setBuild({ ...build, lands }), setError(undefined)),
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
        {error && <p className="error">Something could not be loaded: {error}</p>}
      </aside>
    </main>
  );
}

/** Each card covers all but the name and cost of the one above it. */
function Columns({ cards, layout, onClick }: { cards: SetCard[]; layout: Layout; onClick(card: SetCard): void }) {
  return (
    <div className="columns">
      {group(cards, layout).map((column) => (
        <div key={column.name} className="column">
          <h3>
            {column.name} <span>{column.cards.length}</span>
          </h3>
          {column.cards.map((card, i) => (
            <Printed key={`${cardKey(card)}-${i}`} card={card} onClick={() => onClick(card)} />
          ))}
        </div>
      ))}
    </div>
  );
}
