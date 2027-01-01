import { useEffect, useRef, useState } from "react";
import { Symbols } from "./Symbols";

export interface Offer {
  label: string;
  run(): void;
}

/** How long a finger rests on a card before it is shown large. */
const HOLD_MS = 450;
/** A finger that moves this far is swiping, not holding. */
const SLIP = 12;

/**
 * The large view of a card on a phone, with what can be done with it. A tap on a card does what a click
 * does, except in the hand, on a card with nothing to do, with more than one thing to do, or with an ability
 * that a tap meant for reading must not set off. Holding always looks.
 */
export function TouchView({ offers = () => [], guarded = () => false }: { offers?: (id: string) => Offer[]; guarded?: (id: string) => boolean }) {
  const [shown, setShown] = useState<{ id: string; image?: string; other?: string; text: string; status?: string }>();
  /** Whether a card printed on both sides has been turned over. */
  const [turned, setTurned] = useState(false);
  const latest = useRef({ offers, guarded });
  latest.current = { offers, guarded };
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let held = false;
    let from = { x: 0, y: 0 };
    const cardAt = (event: Event) => (event.target as Element).closest<HTMLElement>("[data-text]");
    const look = (card: HTMLElement) => {
      // A phone shows the stack as cards alone, so what an entry does and aims at is read here.
      const said = [...(card.closest(".stack li")?.querySelectorAll("p") ?? [])].map((p) => p.textContent);
      setTurned(false);
      setShown({ id: card.dataset.card ?? "", image: card.dataset.image, other: card.dataset.other, text: card.dataset.text!, status: [card.dataset.status, ...said].filter(Boolean).join("\n") });
    };
    const cancel = () => clearTimeout(timer);
    const down = (event: PointerEvent) => {
      cancel();
      held = false;
      const card = cardAt(event);
      if (!card) return;
      from = { x: event.clientX, y: event.clientY };
      timer = setTimeout(() => {
        held = true;
        look(card);
      }, HOLD_MS);
    };
    const move = (event: PointerEvent) => {
      if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > SLIP) cancel();
    };
    // Heard before the card itself, so that a tap which only looks goes no further.
    const click = (event: MouseEvent) => {
      const card = cardAt(event);
      if (!held) {
        // A pile has a tap of its own, which lays it out. A card out of a pack can only be looked at.
        if (!card?.dataset.card && !card?.matches(".reveal .printed")) return;
        const acts = card.matches(".clickable, .usable") && !card.closest(".hand, .elsewhere") && latest.current.offers(card.dataset.card!).length < 2 && !latest.current.guarded(card.dataset.card!);
        if (acts) return;
        look(card);
      }
      held = false;
      event.stopPropagation();
      event.preventDefault();
    };
    const menu = (event: Event) => event.preventDefault();
    const listeners = [["pointerdown", down], ["pointermove", move], ["pointerup", cancel], ["pointercancel", cancel], ["click", click], ["contextmenu", menu]] as [string, EventListener][];
    for (const [type, listener] of listeners) document.addEventListener(type, listener, true);
    return () => {
      cancel();
      for (const [type, listener] of listeners) document.removeEventListener(type, listener, true);
    };
  }, []);
  if (!shown) return null;
  const close = () => setShown(undefined);
  return (
    <div className="peek" role="dialog" aria-label="Card" onClick={close}>
      <div className="peek-card">{shown.image ? <img src={turned ? shown.other : shown.image} crossOrigin="anonymous" alt="" /> : <p><Symbols text={shown.text} /></p>}</div>
      <div className="peek-actions">
        {shown.status && <p>{shown.status}</p>}
        {offers(shown.id).map((offer) => (
          <button key={offer.label} type="button" className="done" onClick={() => offer.run()}>
            <Symbols text={offer.label} />
          </button>
        ))}
        {shown.other && (
          // Turning it over must not close the view.
          <button type="button" onClick={(e) => (e.stopPropagation(), setTurned(!turned))}>
            Show the other side
          </button>
        )}
        <button type="button">Back</button>
      </div>
    </div>
  );
}
