import type { CardDto, CardView, ZoneDto } from "@manabrew/protocol";
import { imageFor, imageKey } from "./images";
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

export function Library({ count }: { count: number }) {
  return (
    <figure>
      <div className={`card back heap ${count > 1 ? "deep" : ""} ${count ? "" : "empty"}`} />
      <figcaption>Library {count}</figcaption>
    </figure>
  );
}
