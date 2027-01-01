// Opening the packs: the wrapper shakes and tears, then the cards turn over, rarest last.
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Back } from "./Back";
import pictures from "../../content/pack-pictures.json";
import { usePhone } from "./phone";
import { rarityRank } from "../run/group";
import type { CardSet, SetCard } from "../run/packs";
import { Printed } from "./Printed";

/** Matches the tearing animation in style.css. */
const TEAR_MS = 1100;

interface Props {
  set: CardSet;
  packs: SetCard[][];
  /** The pack to start at, after a reload. */
  from: number;
  /** Where this batch of packs begins, for counting them. */
  first?: number;
  /** The button that leaves, once the last pack is open and before. */
  doneLabel: string;
  skipLabel: string;
  onNext(at: number): void;
  onDone(): void;
}

export function Packs({ set, packs, from, first = 0, doneLabel, skipLabel, onNext, onDone }: Props) {
  const [at, setAt] = useState(from);
  const phone = usePhone();
  const [stage, setStage] = useState<"sealed" | "tearing" | "open">("sealed");
  const picture = usePackPicture(set);
  const cards = useMemo(() => [...packs[at]!].sort((a, b) => rarityRank(a) - rarityRank(b)), [packs, at]);
  const last = at === packs.length - 1;

  useEffect(() => {
    // Fetched while the pack is still sealed, so the cards are there when it opens.
    for (const card of cards) Object.assign(new Image(), { crossOrigin: "anonymous", src: `https://cards.scryfall.io/normal/front/${card.art[0]}/${card.art[1]}/${card.art}.jpg` });
  }, [cards]);
  useEffect(() => {
    if (stage !== "tearing") return;
    const timer = setTimeout(() => setStage("open"), TEAR_MS);
    return () => clearTimeout(timer);
  }, [stage]);

  const next = () => (setAt(at + 1), setStage("sealed"), onNext(at + 1));
  const wrapper = picture ? <img src={picture} alt="" /> : <span className="plain">{set.name}</span>;
  return (
    <main className="run packs">
      <header>
        <h1>
          Pack {at - first + 1} of {packs.length - first}
        </h1>
        {stage === "open" && !last && (
          <button type="button" className="done" onClick={next}>
            Next pack
          </button>
        )}
        <button type="button" className={stage === "open" && last ? "done" : undefined} onClick={onDone}>
          {stage === "open" && last ? doneLabel : skipLabel}
        </button>
      </header>
      {stage === "open" ? (
        <div className="grid reveal" key={at}>
          {cards.map((card, i) => (
            // Rare and better wait a beat, and keep glowing.
            <div key={i} className={`flip ${rarityRank(card) >= 2 ? card.rarity : ""}`} style={{ "--delay": `${i * 110 + (rarityRank(card) >= 2 ? 450 : 0)}ms` } as CSSProperties}>
              <Back />
              <Printed card={card} />
            </div>
          ))}
        </div>
      ) : (
        <div className="stage">
          <button type="button" className={`pack ${stage}`} key={at} aria-label="Open the pack" onClick={() => setStage("tearing")}>
            <span className="half body">{wrapper}</span>
            <span className="half strip">{wrapper}</span>
          </button>
          {stage === "tearing" && <span className="burst" />}
          {stage === "sealed" && <p>{phone ? "Tap" : "Click"} the pack to open it</p>}
        </div>
      )}
    </main>
  );
}

/**
 * The sealed pack's picture, with its white margin cut off.
 * Undefined until it has loaded, and if it cannot.
 */
export function usePackPicture(set: CardSet | undefined): string | undefined {
  const own = set && (pictures.sets as Record<string, string>)[set.code];
  const address = own ?? (set?.pack && pictures.address.replace("{product}", set.pack));
  const [picture, setPicture] = useState<{ address: string; data: string }>();
  useEffect(() => {
    if (!address) return;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => setPicture({ address, data: trim(image) });
    image.src = address;
  }, [address]);
  // Never the last set's picture while this one's is still loading.
  return picture && picture.address === address ? picture.data : undefined;
}

function trim(image: HTMLImageElement): string {
  const canvas = document.createElement("canvas");
  const { naturalWidth: width, naturalHeight: height } = image;
  Object.assign(canvas, { width, height });
  const context = canvas.getContext("2d")!;
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, width, height);
  // How much of each column and row is pack: anything but near-white.
  const columns = new Array<number>(width).fill(0);
  const rows = new Array<number>(height).fill(0);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (Math.min(data[i]!, data[i + 1]!, data[i + 2]!) >= 244) continue;
      columns[x]!++;
      rows[y]!++;
    }
  }
  // A few stray pixels in the margin, such as a soft shadow, do not count.
  const [left, right] = span(columns, height * 0.2);
  const [top, bottom] = span(rows, width * 0.2);
  if (right <= left || bottom <= top) return image.src;
  // A little inside the edge, which keeps a sliver of white.
  const inset = 3;
  const cut = document.createElement("canvas");
  Object.assign(cut, { width: right - left + 1 - 2 * inset, height: bottom - top + 1 - 2 * inset });
  cut.getContext("2d")!.drawImage(canvas, -left - inset, -top - inset);
  return cut.toDataURL("image/jpeg", 0.92);
}

/** The first and last places with more than this. */
const span = (counts: number[], least: number) => [counts.findIndex((n) => n > least), counts.length - 1 - [...counts].reverse().findIndex((n) => n > least)] as const;
