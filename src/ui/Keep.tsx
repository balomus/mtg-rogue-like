// Picking the cards to keep, as a run ends.
import { useState } from "react";
import { cardKey, isBasic } from "../run/deck";
import { rarityRank } from "../run/group";
import type { SetCard } from "../run/packs";
import type { Run } from "../run/run";
import { usePhone } from "./phone";
import { Preview } from "./Preview";
import { Printed } from "./Printed";
import { TouchView } from "./Touch";

interface Props {
  run: Run;
  /** How many may be kept. */
  slots: number;
  onKeep(cards: SetCard[]): void;
  onBack(): void;
}

export function Keep({ run, slots, onKeep, onBack }: Props) {
  /** Places in the list of copies. */
  const [picked, setPicked] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const phone = usePhone();
  // The whole collection but the basic lands, which are free anyway.
  // A card owned more than once is listed as often as there are slots for it.
  const copies = run.pool.filter(({ card }) => !isBasic(card)).flatMap(({ card, count }) => Array.from({ length: Math.min(count, slots) }, (_, i) => ({ card, id: `${cardKey(card)}/${i}` })));
  const shown = copies
    .filter(({ card }) => `${card.name} ${card.type}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => rarityRank(b.card) - rarityRank(a.card) || a.card.name.localeCompare(b.card.name));
  const chosen = picked.map((id) => copies.find((copy) => copy.id === id)!.card);

  function pick(id: string) {
    if (picked.includes(id)) return setPicked(picked.filter((other) => other !== id));
    // With the slots full, the oldest pick makes way.
    setPicked([...picked, id].slice(-slots));
  }

  return (
    <main className="run shop">
      <header>
        <h1>Keep {slots === 1 ? "a card" : `up to ${slots} cards`} for your next run</h1>
        <input type="search" placeholder="Search name or type" value={search} onChange={(event) => setSearch(event.target.value)} />
        <button type="button" className="done" disabled={!chosen.length} onClick={() => onKeep(chosen)}>
          {chosen.length ? `Keep ${chosen.map((card) => card.name).join(" and ")}` : "Choose a card"}
        </button>
        <button type="button" onClick={() => onKeep([])}>
          Keep nothing
        </button>
        <button type="button" onClick={onBack}>
          Back
        </button>
      </header>
      <div className="grid">
        {shown.map(({ card, id }) => (
          <div key={id} className="selling">
            <Printed card={card} onClick={() => pick(id)} />
            <button type="button" aria-pressed={picked.includes(id)} onClick={() => pick(id)}>
              {picked.includes(id) ? "Kept" : "Keep"}
            </button>
          </div>
        ))}
      </div>
      {phone ? <TouchView /> : <Preview />}
    </main>
  );
}
