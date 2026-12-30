// The shop: buy packs, open them, and sell cards for coins.
import { useEffect, useState } from "react";
import { loadSet, SETS } from "../run/content";
import { cardKey, fromEntries, size } from "../run/deck";
import { rarityRank } from "../run/group";
import type { CardSet, SetCard } from "../run/packs";
import { RULES, type Run } from "../run/run";
import { extras, KEEP, sellable, sellPrice } from "../run/shop";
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
  onDone(): void;
}

export function Shop({ run, codes, error, onBuy, onOpen, onSell, onSellExtras, onDone }: Props) {
  const [rarity, setRarity] = useState("");
  const [search, setSearch] = useState("");
  const unopened = run.packs.length - run.opened;
  const picks = fromEntries(run.picks);
  const owned = sellable(run);
  const shown = [...owned.values()]
    .filter(({ card }) => (!rarity || card.rarity === rarity) && `${card.name} ${card.type}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => rarityRank(b.card) - rarityRank(a.card) || a.card.name.localeCompare(b.card.name));
  const spare = extras(run);
  const spareCount = spare.reduce((sum, { count }) => sum + count, 0);
  const spareCoins = spare.reduce((sum, { card, count }) => sum + count * sellPrice(card), 0);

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
      </header>
      <div className="grid">
        {shown.map(({ card, count }) => {
          const inDeck = picks.get(cardKey(card))?.count;
          return (
            <div key={cardKey(card)} className="selling">
              <Printed card={card} />
              <span>
                ×{count}
                {inDeck ? ` · ${inDeck} in deck` : ""}
              </span>
              <button type="button" onClick={() => onSell(card)}>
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
