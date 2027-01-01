// The screen of a stop that waits for the player: a recruit, a peddler or a mirror. Nothing here can be
// undone, so a click only shows a card large, and what is done with it is a button there.
import { useEffect, useState } from "react";
import { loadSet, SETS } from "../run/content";
import { cardKey } from "../run/deck";
import { placeOf, visiting } from "../run/map";
import type { CardSet, SetCard } from "../run/packs";
import type { Run } from "../run/run";
import { sellable, shopSets } from "../run/shop";
import { buyCard, copyCard, leaveStop, peddlerPrice, stockPeddler, takeRecruit } from "../run/stops";
import { Tiles } from "./Builder";
import { useFilters } from "./Filters";
import { Printed } from "./Printed";

export const STOP_NAMES = { recruit: "Recruit", peddler: "Peddler", mirror: "Mirror" };

interface Props {
  run: Run;
  setRun(next: (run: Run) => Run): void;
  /** Called once the stop is over. */
  onDone(): void;
}

/** A card shown large, with what can be done with it. */
interface Looked {
  card: SetCard;
  action: string;
  disabled?: boolean;
  act(): void;
}

export function Stop({ run, setRun, onDone }: Props) {
  const kind = visiting(run)!;
  const place = placeOf(run)!;
  const [looked, setLooked] = useState<Looked>();
  const [error, setError] = useState<string>();
  const [tries, setTries] = useState(0);
  const { filters, shown } = useFilters();

  // The peddler's cards come from sets that have to be loaded first.
  const unstocked = kind === "peddler" && !place.cards;
  useEffect(() => {
    if (!unstocked) return;
    setError(undefined);
    void Promise.all(shopSets(run, SETS.map((set) => set.code)).map(loadSet)).then(
      (sets: CardSet[]) => setRun((now) => stockPeddler(now, sets)),
      (cause: Error) => setError(`Could not load the sets: ${cause.message}`),
    );
  }, [unstocked, tries]);

  /** Does what ends the stop, and moves on. */
  const finish = (next: (run: Run) => Run) => (setLooked(undefined), setRun(next), onDone());

  function leave() {
    // A peddler who has sold something is left with no question.
    const question = kind !== "peddler" ? "Take nothing and move on?" : place.sold?.length ? undefined : "Buy nothing and move on?";
    if (!question || window.confirm(`${question} You cannot come back.`)) finish(leaveStop);
  }

  const offered = (place.cards ?? []).map((card, at) => {
    const sold = place.sold?.includes(at);
    const price = peddlerPrice(card);
    const look: Looked =
      kind === "recruit"
        ? { card, action: "Take this card", act: () => finish((now) => takeRecruit(now, at)) }
        : {
            card,
            action: sold ? "Sold" : run.coins < price ? `${price} coins: you have ${run.coins}` : `Buy for ${price} coins`,
            disabled: sold || run.coins < price,
            act: () => (setLooked(undefined), setRun((now) => buyCard(now, at))),
          };
    return (
      <div key={at} className={`offered ${sold ? "sold" : ""}`}>
        <Printed card={card} onClick={() => setLooked(look)} />
        {kind === "peddler" && <span>{sold ? "Sold" : `◉ ${price}`}</span>}
      </div>
    );
  });

  const owned = kind === "mirror" ? [...sellable(run).values()] : [];
  // One entry for each copy, so that the number owned shows.
  const copyable = owned.flatMap(({ card, count }) => Array.from({ length: count }, () => card)).filter(shown);

  return (
    <main className={`run stop is-${kind}`}>
      <header>
        <h1>{STOP_NAMES[kind]}</h1>
        <button type="button" className="done" onClick={leave}>
          {kind === "peddler" ? "Leave" : "Take nothing"}
        </button>
      </header>
      <p>
        {kind === "recruit" && !offered.length && "There is nobody to recruit here."}
        {kind === "recruit" && offered.length > 0 && `Take one of these ${SETS.find((set) => set.code === place.set)?.name ?? place.set} cards to keep.`}
        {kind === "peddler" && `Buy what you like, then leave. You have ${run.coins} coins.`}
        {kind === "mirror" && "Choose a card you own to get one more copy of it."}
      </p>
      {kind === "mirror" ? (
        <>
          <div className="tools">{filters}</div>
          {!copyable.length && <p>{owned.length ? "No card of yours matches." : "You have no card to copy."}</p>}
          <Tiles cards={copyable} layout={run.layout} onClick={(card) => setLooked({ card, action: "Copy this card", act: () => finish((now) => copyCard(now, card)) })} />
        </>
      ) : error ? (
        <p className="error">
          {error}{" "}
          <button type="button" onClick={() => setTries(tries + 1)}>
            Try again
          </button>
        </p>
      ) : unstocked ? (
        <p>The peddler is unpacking…</p>
      ) : (
        <div className="offered-cards">{offered}</div>
      )}
      {looked && (
        <div className="peek" role="dialog" aria-label={looked.card.name} onClick={() => setLooked(undefined)} onKeyDown={(event) => event.key === "Escape" && setLooked(undefined)}>
          <div className="peek-card">
            <Printed key={cardKey(looked.card)} card={looked.card} />
          </div>
          <div className="peek-actions">
            <button type="button" className="done" disabled={looked.disabled} onClick={looked.act}>
              {looked.action}
            </button>
            {/* Focus comes here, where a stray Enter does no harm. */}
            <button type="button" autoFocus>
              Back
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
