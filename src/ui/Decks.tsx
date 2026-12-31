// Which deck is showing, and the buttons that change the list of them.
import { activeDeck, addDeck, deleteDeck, editDeck, type Run } from "../run/run";

export function Decks({ run, setRun }: { run: Run; setRun(run: Run): void }) {
  const { name } = activeDeck(run);

  function rename() {
    const next = window.prompt("Name this deck", name)?.trim();
    if (next) setRun(editDeck(run, { name: next }));
  }

  return (
    <div className="decks">
      <label>
        Saved deck{" "}
        <select value={run.deck} onChange={(event) => setRun({ ...run, deck: Number(event.target.value) })}>
          {run.decks.map((deck, i) => (
            <option key={i} value={i}>
              {deck.name}
            </option>
          ))}
        </select>
      </label>
      <button type="button" onClick={() => setRun(addDeck(run))}>
        New
      </button>
      <button type="button" onClick={() => setRun(addDeck(run, true))}>
        Copy
      </button>
      <button type="button" onClick={rename}>
        Rename
      </button>
      <button type="button" disabled={run.decks.length < 2} onClick={() => window.confirm(`Delete "${name}"? Its cards stay yours.`) && setRun(deleteDeck(run))}>
        Delete
      </button>
    </div>
  );
}
