import { counterKind, counterWords, inkOn } from "./counters";
import { Back } from "./Back";
import type { CardDto, CardView } from "@manabrew/protocol";
import { useState } from "react";
import { imageFor, imageKey, otherSide } from "./images";
import { KeywordIcons, shownKeywords } from "./keywords";
import { Symbols } from "./Symbols";
import { useMatch } from "./store";

interface Props {
  card: CardView | CardDto;
  onClick?: () => void;
  selected?: boolean;
  /** A short label over the card, such as what it blocks. */
  badge?: string;
  /** This card's ability is asking for something. */
  source?: boolean;
  /** Picked to attack, so it steps forward before that is confirmed. */
  lunging?: boolean;
  /** Clickable, but not worth drawing the eye to. */
  quiet?: boolean;
  /** The combat damage this attacker is about to get through, written out. */
  hit?: string;
}

export function Card({ card, onClick, selected, badge, source, lunging, quiet, hit }: Props) {
  const { images, prepared, marked } = useMatch();
  const [broken, setBroken] = useState(false);
  const classes = ["card", onClick && (quiet ? "usable" : "clickable"), selected && "selected", source && "source", lunging && "lunging"];
  if ("visibility" in card && card.visibility === "hidden") return <Back />;
  const face = card as CardDto;
  // A token copying a card has no token picture of its own, so it takes the card's.
  const url = face.isFaceDown || broken ? undefined : imageFor(images, imageKey(face.identity)) ?? (face.isCopy ? images.get(face.identity.name) : undefined);
  classes.push(card.tapped && "tapped", card.isAttacking && "attacking", face.phasedOut && "phased");
  const status = statusOf(card);
  // Damage is shown as toughness lost, so it needs no words of its own.
  const words = rest(hasPower(face) ? { ...face, damage: 0 } : face).join(" · ");
  const chosen = face.zone === "battlefield" ? choicesOf(face, (color) => `{${color}}`) : "";
  // Sickness is not a keyword to the engine, but is shown like one. Haste makes it not matter.
  const sick = face.summoningSick && face.types?.includes("Creature") && !face.keywords.includes("Haste");
  const keywords = face.zone === "battlefield" ? shownKeywords(sick ? [...face.keywords, "Summoning Sickness"] : face.keywords) : [];
  const spell = face.zone === "battlefield" ? prepared.get(card.id) : undefined;
  const marks: Mark[] = face.zone === "battlefield" ? [...(spell ? [["Prepared", "prepared"] as Mark] : []), ...marksOf(face)] : marksElsewhere(face);
  if (face.zone === "battlefield" && marked.saddled.has(card.id)) marks.push(["Saddled", "level"]);
  if (face.zone === "battlefield" && marked.warped.has(card.id)) marks.push(["Warped: leaves at end step", "leaving"]);
  const goes = face.zone === "battlefield" ? marked.temporary.get(card.id) : undefined;
  if (goes) marks.push([goes, "leaving"]);
  return (
    <button
      type="button"
      className={classes.filter(Boolean).join(" ")}
      data-card={card.id}
      // Read by the large preview.
      data-image={url}
      data-other={url && otherSide(face.identity.name, url)}
      data-text={`${card.identity.name} ${card.manaCost}\n${card.text}`}
      data-status={[keywords.map(([name]) => name).join(", "), status, ...marks.map(([text]) => text).filter((text) => !status.includes(text)), spell && `May cast ${spell.identity.name}`].filter(Boolean).join("\n")}
      onClick={onClick}
    >
      {url ? (
        <img src={url} crossOrigin="anonymous" alt={card.identity.name} onError={() => setBroken(true)} />
      ) : (
        <span className="face">
          <b>{card.identity.name}</b>
          <small>
            <Symbols text={card.manaCost} />
          </small>
          <small>{[...card.types, ...card.subtypes].join(" ")}</small>
          <small className="text">
            <Symbols text={card.text} />
          </small>
        </span>
      )}
      {(hasPower(face) || words || keywords.length > 0 || chosen) && (
        <span className="status">
          <KeywordIcons keywords={keywords} />
          {hasPower(face) && (
            <span>
              <Stat now={face.power} base={face.basePower} />/
              {face.damage ? (
                // What is left until the end of the turn, red even if it is still above the printed value.
                <span className="lowered">{Number(face.toughness) - face.damage}</span>
              ) : (
                <Stat now={face.toughness} base={face.baseToughness} />
              )}
            </span>
          )}
          {words && <span>{hasPower(face) ? `· ${words}` : words}</span>}
          {chosen && <span><Symbols text={chosen} /></span>}
        </span>
      )}
      <span className="discs">
        {Object.entries(face.counters).map(([kind, count]) => {
          const { color, icon } = counterKind(kind);
          // A keyword counter shows the keyword's icon, and a few others have a symbol of their own.
          const [keyword] = shownKeywords([kind]);
          return (
            <span key={kind} className="disc" style={{ background: `radial-gradient(circle at 35% 30%, color-mix(in srgb, ${color}, white 25%), ${color} 75%)`, color: inkOn(color) }} aria-label={counterWords(kind, count)}>
              {keyword ? <KeywordIcons keywords={[keyword]} /> : icon && <i className={`ms ms-counter-${icon}`} />}
              {discText(face, kind, count, Boolean(keyword || icon))}
            </span>
          );
        })}
      </span>
      {marks.length > 0 && (
        <span className="marks">
          {marks.map(([text, kind]) => (
            <span key={text} className={`mark ${kind}`}>{text}</span>
          ))}
        </span>
      )}
      {card.tapped && <i className="ms ms-tap turned-mark" aria-hidden />}
      {badge && <span className="badge">{badge}</span>}
      {hit !== undefined && <span className="hit">{hit}</span>}
    </button>
  );
}

/** +1/+1 counters say what they add up to, and station counters how many are wanted. */
function discText(card: CardDto, kind: string, count: number, hasIcon: boolean) {
  const sign = { P1P1: "+", M1M1: "-" }[kind.toUpperCase().replace(/[^A-Z0-9]/g, "")];
  if (sign) return `${sign}${count}/${sign}${count}`;
  const goal = kind.toUpperCase() === "CHARGE" ? card.stationLevels?.find((level) => level.threshold > count)?.threshold : undefined;
  if (goal) return `${count}/${goal}`;
  return (count > 1 || !hasIcon) && count;
}

const hasPower = (card: CardDto) => card.power != null && card.zone === "battlefield";

/** Blue above the base value and red below it, as in MTG Arena. */
function Stat({ now, base }: { now: string | null; base?: number }) {
  const change = base === undefined || now === null ? 0 : Number(now) - base;
  return <span className={change > 0 ? "raised" : change < 0 ? "lowered" : undefined}>{now}</span>;
}

// The image shows the printed card, so what is true now goes underneath.
function rest(card: CardDto): string[] {
  const parts: string[] = [];
  if (card.damage) parts.push(`${card.damage} dmg`);
  return parts;
}

const COLOR_NAMES = { W: "White", U: "Blue", B: "Black", R: "Red", G: "Green", C: "Colorless" };

/** What was chosen for this card, such as a colour, which the printed card cannot show. */
function choicesOf(card: CardDto, color: (code: keyof typeof COLOR_NAMES) => string): string {
  return (card.choices ?? [])
    .flatMap((choice) =>
      choice.kind === "color" ? choice.colors.map(color)
      : choice.kind === "type" ? choice.values
      : choice.kind === "namedCard" ? choice.names
      : choice.kind === "number" ? [String(choice.value)]
      : choice.kind === "mode" ? [choice.value]
      : choice.kind === "player" ? [choice.name]
      : [],
    )
    .join(" ");
}

/** What it says, and the kind of thing it is, which colours it. */
type Mark = [text: string, kind: string];

/** Why a card off the battlefield is worth remembering. */
function marksElsewhere(card: CardDto): Mark[] {
  if (card.zone !== "exile") return [];
  const why = card.isWarpExiled ? "Warped: cast later" : card.isPlotted ? "Plotted" : card.isOnAdventure ? "On an adventure" : card.isSuspended ? "Suspended" : undefined;
  return why ? [[why, "level"]] : [];
}

/** The markers a card on the battlefield would have beside it in paper. */
function marksOf(card: CardDto): Mark[] {
  const marks: Mark[] = [];
  if (card.phasedOut) marks.push(["Phased out", "leaving"]);
  if (card.subtypes?.includes("Class")) marks.push([`Level ${card.classLevel ?? 1}`, "level"]);
  if (card.subtypes?.includes("Room")) {
    const doors = card.unlockedDoors ?? [];
    marks.push([doors.length > 1 ? "Both doors open" : doors.length ? `${doors[0] === "left" ? "Left" : "Right"} door open` : "Locked", "level"]);
  }
  if (card.isSolved) marks.push(["Solved", "level"]);
  return marks;
}

/** All of it in words, for the large preview. */
export function statusOf(card: CardDto): string {
  const counters = Object.entries(card.counters).map(([kind, count]) => counterWords(kind, count));
  const chosen = card.zone === "battlefield" ? choicesOf(card, (code) => COLOR_NAMES[code]) : "";
  const marks = card.zone === "battlefield" ? marksOf(card).map(([text]) => text) : [];
  return [...(hasPower(card) ? [`${card.power}/${card.toughness}`] : []), ...marks, ...rest(card), ...counters, ...(chosen ? [`Chosen: ${chosen}`] : [])].join(" · ");
}
