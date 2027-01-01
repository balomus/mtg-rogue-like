import { useEffect, useState } from "react";
import { useMatch } from "./store";
import { Symbols } from "./Symbols";

/** A large view of whichever card the pointer is over. */
export function Preview() {
  const [card, setCard] = useState<HTMLElement>();
  useMatch(); // Looks again whenever the board changes: the card may have left it.
  useEffect(() => {
    // Asked of the page, not of each card: a card that leaves the board never says the pointer left it.
    const over = (event: PointerEvent) => setCard((event.target as Element).closest<HTMLElement>("[data-text]") ?? undefined);
    const hide = () => setCard(undefined);
    document.addEventListener("pointerover", over);
    document.addEventListener("pointerdown", hide);
    return () => {
      document.removeEventListener("pointerover", over);
      document.removeEventListener("pointerdown", hide);
    };
  }, []);
  // One already shown large needs no second view.
  if (!card?.isConnected || card.closest(".peek")) return null;
  const { image, other, text, status } = card.dataset;

  // A card in hand, or laid out from a pile, grows where it is. Any other is shown beside itself.
  const inHand = card.closest(".hand") !== null;
  const inPlace = inHand || card.closest(".zone-view") !== null;
  const at = card.getBoundingClientRect();
  // Two faces are kept to half the window, so that they still fit beside the card.
  const height = Math.min(innerHeight * (inPlace ? 0.45 : 0.52), 640, other ? ((innerWidth / 2 - 28) / 2) * (680 / 488) : Infinity);
  const face = (height * 488) / 680;
  // A card printed on both sides shows both, the one it is on first.
  const width = other ? face * 2 + 8 : face;
  const clamp = (value: number, size: number, room: number) => Math.max(8, Math.min(value, room - size - 8));
  const middle = at.left + at.width / 2;
  const beside = at.right + 10 + width < innerWidth ? at.right + 10 : at.left - width - 10;
  const left = clamp(inPlace ? middle - width / 2 : beside, width, innerWidth);
  // Held a little off the bottom, clear of the hand.
  const top = inHand ? innerHeight * 0.92 - height : clamp(at.top + at.height / 2 - height / 2, height, innerHeight);
  return (
    <div className={other ? "preview both" : "preview"} style={{ left, top, width, height }}>
      {image ? <img src={image} crossOrigin="anonymous" alt="" /> : <p className="words">
          <Symbols text={text!} />
        </p>}
      {other && <img src={other} crossOrigin="anonymous" alt="The other side" />}
      {status && <p className={inHand ? "above" : ""}>{status}</p>}
    </div>
  );
}
