import type { CardDto, CardView } from "@manabrew/protocol";
import { useState } from "react";
import { useMatch } from "./store";

interface Props {
  card: CardView | CardDto;
  onClick?: () => void;
  selected?: boolean;
  /** A short label over the card, such as what it blocks. */
  badge?: string;
}

export function Card({ card, onClick, selected, badge }: Props) {
  const { images } = useMatch();
  const [broken, setBroken] = useState(false);
  const classes = ["card", onClick && "clickable", selected && "selected"];
  if ("visibility" in card && card.visibility === "hidden") return <div className="card back" />;
  const face = card as CardDto;
  const url = face.identity.isToken || face.isFaceDown || broken ? undefined : images.get(card.identity.name);
  classes.push(card.tapped && "tapped", card.isAttacking && "attacking");
  const status = statusOf(card);
  return (
    <button
      type="button"
      className={classes.filter(Boolean).join(" ")}
      data-card={card.id}
      title={`${card.identity.name} ${card.manaCost}\n${card.text}`}
      onClick={onClick}
    >
      {url ? (
        <img src={url} crossOrigin="anonymous" alt={card.identity.name} onError={() => setBroken(true)} />
      ) : (
        <span className="face">
          <b>{card.identity.name}</b>
          <small>{card.manaCost}</small>
          <small>{[...card.types, ...card.subtypes].join(" ")}</small>
          <small className="text">{card.text}</small>
        </span>
      )}
      {status && <span className="status">{status}</span>}
      {badge && <span className="badge">{badge}</span>}
    </button>
  );
}

// The image shows the printed card, so show what is true now.
function statusOf(card: CardDto): string {
  const parts: string[] = [];
  if (card.power != null && card.zone !== "hand") parts.push(`${card.power}/${card.toughness}`);
  if (card.damage) parts.push(`${card.damage} dmg`);
  for (const [name, count] of Object.entries(card.counters)) parts.push(`${count} ${name}`);
  if (card.summoningSick && card.types.includes("Creature") && card.zone === "battlefield") parts.push("sick");
  return parts.join(" · ");
}
