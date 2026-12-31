// The shop: buy packs, open them, and sell cards for coins.
import { useEffect, useState } from "react";
import { loadSet, SETS } from "../run/content";
import { cardKey, fromEntries, size } from "../run/deck";
import { rarityRank } from "../run/group";
import type { CardSet, SetCard } from "../run/packs";
import { RULES, type Run } from "../run/run";
import { decksOver, extras, inDecks, KEEP, sellable, sellPrice, unused } from "../run/shop";
import { usePackPicture } from "./Packs";
import { Printed } from "./Printed";

interface Props {
  run: Run;
  /** The sets on sale. */
  codes: string[];
  error?: string;
  onBuy(code: string): void;
  onOpen(): void;
  onSell(card: SetCard): void;
  onSellExtras(): void;
  onSellUnused(): void;
  onDone(): void;
}

export function Shop({ run, codes, error, onBuy, onOpen, onSell, onSellExtras, onSellUnused, onDone }: Props) {
  const [rarity, setRarity] = useState("");
  const [search, setSearch] = useState("");
  const [where, setWhere] = useState<"unused" | "used" | "all">("unused");
  const unopened = run.packs.length - run.opened;
  const used = inDecks(run);
  const owned = sellable(run);
  const free = unused(run);
  const shown = [...(where === "unused" ? free : owned).values()]
    .filter(({ card }) => where !== "used" || used.has(cardKey(card)))
    .filter(({ card }) => (!rarity || card.rarity === rarity) && `${card.name} ${card.type}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => rarityRank(b.card) - rarityRank(a.card) || a.card.name.localeCompare(b.card.name));
  const spare = extras(run);
  const spareCount = spare.reduce((sum, { count }) => sum + count, 0);
  const spareCoins = spare.reduce((sum, { card, count }) => sum + count * sellPrice(card), 0);
  const freeCount = size(free);
  const freeCoins = [...free.values()].reduce((sum, { card, count }) => sum + count * sellPrice(card), 0);

  /** Asks first when the copy sold would come out of a deck. */
  function sellOne(card: SetCard) {
    const losing = decksOver(run, card, fromEntries(run.pool).get(cardKey(card))!.count - 1).map((deck) => deck.name);
    if (!losing.length || window.confirm(`${card.name} is in ${losing.join(", ")}. Sell it and take it out?`)) onSell(card);
  }

  return (
    <main className="run shop">
      <header>
        <h1>Shop</h1>
        <b>Coins: {run.coins}</b>
        {unopened > 0 && (
          <button type="button" className="done" onClick={onOpen}>
            Open {unopened === 1 ? "your pack" : `${unopened} packs`}
          </button>
        )}
        <button type="button" className={unopened ? undefined : "done"} onClick={onDone}>
          Back to deck building
        </button>
      </header>
      {error && <p className="error">{error}</p>}
      <div className="offers">
        {codes.map((code) => (
          <Offer key={code} code={code} disabled={run.coins < RULES.shop.packPrice} onBuy={() => onBuy(code)} />
        ))}
      </div>
      <header>
        <h2>Sell cards ({size(owned)})</h2>
        <select aria-label="In a deck or not" value={where} onChange={(event) => setWhere(event.target.value as typeof where)}>
          <option value="unused">Not in a deck</option>
          <option value="used">In a deck</option>
          <option value="all">All cards</option>
        </select>
        <select aria-label="Rarity" value={rarity} onChange={(event) => setRarity(event.target.value)}>
          <option value="">All rarities</option>
          {Object.keys(RULES.shop.sell).map((name) => (
            <option key={name} value={name}>
              {name[0]!.toUpperCase() + name.slice(1)}
            </option>
          ))}
        </select>
        <input type="search" placeholder="Search name or type" value={search} onChange={(event) => setSearch(event.target.value)} />
        <button type="button" disabled={!spareCount} onClick={() => window.confirm(`Sell ${spareCount} extra cards for ${spareCoins} coins?`) && onSellExtras()}>
          Sell extras beyond {KEEP} ({spareCount})
        </button>
        <button
          type="button"
          // With every deck empty this would be the whole collection.
          disabled={!freeCount || !used.size}
          onClick={() => window.confirm(`Sell all ${freeCount} cards not in a deck for ${freeCoins} coins?`) && onSellUnused()}
        >
          Sell all not in a deck ({freeCount})
        </button>
      </header>
      <div className="grid">
        {shown.map(({ card, count }) => {
          const inDeck = used.get(cardKey(card));
          return (
            <div key={cardKey(card)} className="selling">
              <Printed card={card} />
              <span title={inDeck ? `In ${decksOver(run, card, 0).map((deck) => deck.name).join(", ")}` : undefined}>
                ×{count}
                {inDeck ? ` · ${inDeck} in deck` : ""}
              </span>
              <button type="button" onClick={() => sellOne(card)}>
                Sell for {sellPrice(card)}
              </button>
            </div>
          );
        })}
      </div>
    </main>
  );
}

/** One set's pack on sale, with its picture once that has loaded. */
function Offer({ code, disabled, onBuy }: { code: string; disabled: boolean; onBuy(): void }) {
  const [set, setSet] = useState<CardSet>();
  // Without the file the pack is drawn with its name, and buying it reports the error.
  useEffect(() => void loadSet(code).then(setSet, () => {}), [code]);
  const picture = usePackPicture(set);
  const name = SETS.find((s) => s.code === code)?.name;
  return (
    <button type="button" disabled={disabled} onClick={onBuy}>
      {picture ? <img src={picture} alt="" /> : <span className="plain">{name}</span>}
      <b>{name}</b>
      <span>Buy for {RULES.shop.packPrice} coins</span>
    </button>
  );
}
