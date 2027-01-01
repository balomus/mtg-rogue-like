import { useState, type CSSProperties } from "react";
import type { SetCard } from "../run/packs";
import { artUrl, otherSide } from "./images";

/** A card from a pack or the pool. */
/** `id` lets a phone's large view offer what can be done with the card. */
export function Printed({ card, onClick, style, id }: { card: SetCard; onClick?: () => void; style?: CSSProperties; id?: string }) {
  const [broken, setBroken] = useState(false);
  const url = artUrl(card.art);
  return (
    <button type="button" className="card printed" style={style} data-card={id} data-text={card.name} data-image={broken ? undefined : url} data-other={broken ? undefined : otherSide(card.name, url)} onClick={onClick}>
      {broken ? (
        <span className="face">
          <b>{card.name}</b> <small>{card.cost}</small>
        </span>
      ) : (
        <img src={url} crossOrigin="anonymous" alt={card.name} onError={() => setBroken(true)} />
      )}
    </button>
  );
}
