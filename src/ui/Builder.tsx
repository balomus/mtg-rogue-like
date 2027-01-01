// The deck builder: the deck above, the rest of the cards below, both in stacked columns.
import { useState, type ReactNode } from "react";
import { loadSet, rankCards, SETS } from "../run/content";
import { autoBasics, BASICS, cardKey, change, deckProblems, isBasic, isLand, MIN_DECK, size, withBasics, type Basics, type Cards } from "../run/deck";
import { group, LAYOUTS, TYPES, typeOf, type Layout } from "../run/group";
import { chooseSpells } from "../run/opponent";
import type { CardSet, SetCard } from "../run/packs";
import { usePhone } from "./phone";
import { Printed } from "./Printed";
import { Scouting } from "./Scouting";
import { Sheet } from "./Sheet";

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
  /** What is wrong or missing, which a phone shows apart from the rest of the status. */
  notice?: ReactNode;
  /** The choice of saved decks, above this one. */
  decks?: ReactNode;
  /** False while there is no one to play yet. */
  ready?: boolean;
}

export function Builder({ pool, build, setBuild, onPlay, status, notice, decks, ready = true }: Props) {
  const [colors, setColors] = useState<string[]>([]);
  const [type, setType] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string>();
  const phone = usePhone();
  const [tab, setTab] = useState<"cards" | "deck">("cards");
  const [sheet, setSheet] = useState<"filter" | "decks" | "deck">();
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

  const sorting = (
    <select value={build.layout} aria-label="Sort by" onChange={(event) => setBuild({ ...build, layout: event.target.value as Layout })}>
      {Object.entries(LAYOUTS).map(([value, name]) => (
        <option key={value} value={value}>
          {name}
        </option>
      ))}
    </select>
  );
  const empty = size(build.picks) > 0 && (
    <button type="button" onClick={() => setBuild({ ...build, picks: new Map(), manual: undefined })}>
      Empty the deck
    </button>
  );
  const filters = (
    <>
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
    </>
  );
  const counts = `${inDeck.filter((card) => typeOf(card) === "Creature").length} creatures, ${inDeck.filter((card) => !isLand(card)).length} spells, ${inDeck.filter(isLand).length} lands`;
  const start = (
    <button type="button" className="done" disabled={problems.length > 0 || !ready} onClick={onPlay}>
      Start the match
    </button>
  );
  const forMe = (
    <button type="button" onClick={buildForMe}>
      Build a deck for me
    </button>
  );
  const lands = (
    <>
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
    </>
  );
  const failed = error && <p className="error">Something could not be loaded: {error}</p>;
  const add = (card: SetCard) => setBuild({ ...build, picks: change(build.picks, card, 1) });

  if (phone) {
    const close = () => setSheet(undefined);
    const filtering = colors.length + (type ? 1 : 0) + (search.trim() ? 1 : 0);
    return (
      <main className="run deckbuild">
        <div className="seg">
          <button type="button" aria-pressed={tab === "cards"} onClick={() => setTab("cards")}>
            Your cards ({left.length})
          </button>
          <button type="button" aria-pressed={tab === "deck"} onClick={() => setTab("deck")}>
            Deck ({size(deck)})
          </button>
        </div>
        <div className="tools">
          {tab === "cards" && (
            <button type="button" aria-pressed={filtering > 0} onClick={() => setSheet("filter")}>
              Filter{filtering > 0 && ` (${filtering})`}
            </button>
          )}
          {sorting}
          <button type="button" onClick={() => setSheet("decks")}>
            Saved decks
          </button>
        </div>
        <div className="deck-cards">
          {notice}
          {tab === "deck" && !inDeck.length && (
            <>
              <p>Tap one of your cards to put it in your deck.</p>
              {forMe}
            </>
          )}
          <Tiles cards={tab === "cards" ? left : inDeck} layout={build.layout} onClick={tab === "cards" ? add : remove} />
        </div>
        <div className="pinned">
          <button type="button" className="count" onClick={() => setSheet("deck")}>
            <b>
              {size(deck)} / {MIN_DECK} ▴
            </b>
            <small>{problems.length ? problems.join(". ") : counts}</small>
          </button>
          {start}
        </div>
        {sheet === "filter" && (
          <Sheet label="Filter" onClose={close}>
            <div className="tools">{filters}</div>
          </Sheet>
        )}
        {sheet === "decks" && (
          <Sheet label="Saved decks" onClose={close}>
            {decks}
            {empty}
          </Sheet>
        )}
        {sheet === "deck" && (
          <Sheet label="Your deck" onClose={close}>
            <p>{counts}</p>
            <Scouting deck={[...deck.values()]} />
            {forMe}
            {lands}
            {failed}
            <h3>Your opponent</h3>
            {status}
          </Sheet>
        )}
      </main>
    );
  }

  return (
    <main className="run builder">
      <section className="cards">
        <header>
          {decks}
          <label>Sort by {sorting}</label>
          <h2>Deck ({size(deck)})</h2>
          {empty}
        </header>
        {inDeck.length ? <Columns cards={inDeck} layout={build.layout} onClick={remove} /> : <p>Click a card below to put it in your deck.</p>}
        <header className="filters">
          <h2>Your cards ({left.length})</h2>
          {filters}
        </header>
        <Columns cards={left} layout={build.layout} onClick={add} />
      </section>
      <aside>
        {status}
        <h2>
          Deck: {size(deck)} / {MIN_DECK}
        </h2>
        <p>{counts}</p>
        {start}
        <p>{problems.join(". ")}</p>
        {forMe}
        {lands}
        {failed}
      </aside>
    </main>
  );
}

/** A phone's cards, side by side, with the copies of a card as one. */
function Tiles({ cards, layout, onClick }: { cards: SetCard[]; layout: Layout; onClick(card: SetCard): void }) {
  return group(cards, layout).map((section) => {
    const copies = new Map<string, { card: SetCard; count: number }>();
    for (const card of section.cards) copies.set(cardKey(card), { card, count: (copies.get(cardKey(card))?.count ?? 0) + 1 });
    return (
      <section key={section.name}>
        <h3>
          {/* A bare number says little without the other columns beside it. */}
          {/^\d/.test(section.name) ? `Costs ${section.name}` : section.name} <span>{section.cards.length}</span>
        </h3>
        <div className="tiles">
          {[...copies.values()].map(({ card, count }) => (
            <div key={cardKey(card)}>
              <Printed card={card} onClick={() => onClick(card)} />
              {count > 1 && <b>×{count}</b>}
            </div>
          ))}
        </div>
      </section>
    );
  });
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
