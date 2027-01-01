import type { CardDto, CardView, ZoneDto } from "@manabrew/protocol";
import { imageFor, imageKey, otherSide } from "./images";
import { Back } from "./Back";
import { statusOf } from "./Card";
import { useMatch } from "./store";

/** A graveyard or exile as a heap showing its top card. Clicking it lays the cards out. */
export function Pile({ name, zone, wanted, onOpen }: { name: string; zone: ZoneDto | undefined; wanted: boolean; onOpen: () => void }) {
  const { images } = useMatch();
  const count = zone?.count ?? 0;
  const newest: CardView | undefined = zone?.cards[zone.cards.length - 1];
  const top = newest?.visibility === "visible" ? (newest as CardDto) : undefined;
  const image = top && imageFor(images, imageKey(top.identity));
  return (
    <figure>
      <button
        type="button"
        className={`card heap ${count > 1 ? "deep" : ""} ${count ? "clickable-pile" : "empty"} ${wanted ? "clickable" : ""}`}
        onClick={count ? onOpen : undefined}
        data-image={image}
        data-other={image && otherSide(top!.identity.name, image)}
        data-text={top && `${top.identity.name} ${top.manaCost}\n${top.text}`}
        data-status={top && statusOf(top)}
      >
        {image ? <img src={image} crossOrigin="anonymous" alt="" /> : top?.identity.name}
      </button>
      <figcaption>
        {name} {count}
      </figcaption>
    </figure>
  );
}

/** `top` is the top card, when something lets the player see it. `onClick` plays it from there. */
export function Library({ count, top, onClick }: { count: number; top?: CardDto; onClick?(): void }) {
  const { images } = useMatch();
  const image = top && imageFor(images, imageKey(top.identity));
  const heap = `heap ${count > 1 ? "deep" : ""} ${count ? "" : "empty"}`;
  return (
    <figure>
      {top ? (
        <button
          type="button"
          className={`card ${heap} ${onClick ? "clickable" : ""}`}
          onClick={onClick}
          // A phone opens the large view for it, as for any card.
          data-card={top.id}
          data-image={image}
          data-other={image && otherSide(top!.identity.name, image)}
          data-text={`${top.identity.name} ${top.manaCost}\n${top.text}`}
          data-status={statusOf(top)}
        >
          {image ? <img src={image} crossOrigin="anonymous" alt={top.identity.name} /> : top.identity.name}
        </button>
      ) : count ? (
        <Back className={heap} />
      ) : (
        <div className={`card ${heap}`} />
      )}
      <figcaption>
        Library {count}
        {top && <small> (top: {top.identity.name})</small>}
      </figcaption>
    </figure>
  );
}
