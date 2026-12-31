// The run's map, left to right: where the player has been, and where to go next.
// Clicking a place shows what is there; going to it is a button of its own.
import { useState, type CSSProperties } from "react";
import { SETS } from "../run/content";
import { isLand } from "../run/deck";
import { rarityRank } from "../run/group";
import { choices, placeOf, type Place } from "../run/map";
import type { Replay } from "../run/replays";
import { RULES, type Opponent, type Run } from "../run/run";
import { WatchButton } from "./Replays";
import { Scouting } from "./Scouting";

const setName = (code: string | undefined) => SETS.find((set) => set.code === code)?.name ?? code;
const lives = (n: number) => `${n} ${n === 1 ? "life" : "lives"}`;
const packs = (place: Place) => `${place.packs!.length} ${setName(place.set)} ${place.packs!.length === 1 ? "pack" : "packs"}`;

/** What a bonus match is worth, said before and during it. */
export const bonusTerms = (run: Run) => `Win ${Math.round((RULES.coins.bonusWin * (100 + (run.perks?.winPay ?? 0))) / 100)} coins, or move on without losing a life.`;

/** The art of the opponent's best card. A deck from an older save has none named, so its rarest will do. */
function artOf({ art, deck }: Opponent) {
  const id = art ?? deck.map(({ card }) => card).filter((card) => !isLand(card)).sort((a, b) => rarityRank(b) - rarityRank(a))[0]?.art;
  return id && `https://cards.scryfall.io/art_crop/front/${id[0]}/${id[1]}/${id}.jpg`;
}

interface Props {
  run: Run;
  /** Left out during a match, when the map can only be looked at. */
  onGo?(at: number): void;
  onTake?(what: "coins" | "packs"): void;
  onDeck?(): void;
  /** This run's finished matches. Left out during a match, as is `onWatch`. */
  replays?: Replay[];
  playable?(replay: Replay): boolean;
  onWatch?(replay: Replay): void;
}

export function RunMap({ run, onGo, onTake, onDeck, replays = [], playable, onWatch }: Props) {
  const [picked, setPicked] = useState<{ step: number; at: number }>();
  const { steps, path, cleared } = run.map!;
  const here = placeOf(run);
  const open = onGo ? choices(run) : [];
  const chosen = picked ?? (here && { step: cleared, at: path[cleared]! });
  const place = chosen && steps[chosen.step]!.places[chosen.at]!;
  const isHere = !!chosen && !!here && chosen.step === cleared && chosen.at === path[cleared];
  const canGo = !!chosen && chosen.step === cleared && open.includes(chosen.at);
  /** Where a place stands, in hundredths of the map. */
  const x = (step: number) => ((step + 0.5) / steps.length) * 100;
  /** The matches played at the picked place: each try, when it took more than one. */
  const played = chosen && path[chosen.step] === chosen.at ? replays.filter((r) => r.run.step === chosen.step && (r.info.place ?? chosen.at) === chosen.at) : [];
  const y = (step: number, at: number) => ((at + 0.5) / steps[step]!.places.length) * 100;

  return (
    <div className="map">
      <div className="map-scroll">
        <div className="map-board" style={{ "--steps": steps.length } as CSSProperties}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {steps.flatMap((step, i) =>
              step.places.flatMap((from, at) =>
                from.links.map((to) => (
                  <line key={`${i}-${at}-${to}`} className={path[i] === at && path[i + 1] === to ? "taken" : path[i] === at && i === cleared - 1 && open.includes(to) ? "open" : ""} x1={x(i)} y1={y(i, at)} x2={x(i + 1)} y2={y(i + 1, to)} />
                )),
              ),
            )}
          </svg>
          {steps.map((step, i) =>
            step.places.map((node, at) => {
              const taken = path[i] === at;
              const now = taken && i === cleared;
              const state = now ? "here" : taken ? "taken" : i < path.length ? "missed" : i === cleared && open.includes(at) ? "open" : "";
              return (
                <button
                  key={`${i}-${at}`}
                  type="button"
                  className={`place is-${node.kind} ${state}`}
                  style={{ left: `${x(i)}%`, top: `${y(i, at)}%` }}
                  aria-pressed={chosen?.step === i && chosen.at === at}
                  aria-label={`${step.match ? `Match ${step.match}` : "Stop"}: ${titleOf(node)}${now ? ", you are here" : taken ? ", visited" : state === "open" ? ", can be chosen" : ""}`}
                  onClick={() => setPicked({ step: i, at })}
                >
                  <Picture place={node} />
                  <span>{shortName(node)}</span>
                </button>
              );
            }),
          )}
        </div>
      </div>
      <section className="map-detail">
        {place ? (
          <>
            <div>
              <h2>
                {steps[chosen.step]!.match ? `Match ${steps[chosen.step]!.match}: ` : ""}
                {titleOf(place)}
              </h2>
              <Detail run={run} place={place} known={path[chosen.step] === chosen.at} />
              {!canGo && !isHere && open.length > 0 && <p>Choose where to go next among the lit places.</p>}
              {/* It stays picked, which tells what was found there. */}
              {canGo && (
                <button type="button" className="done" onClick={() => (setPicked(chosen), onGo!(chosen.at))}>
                  Go here
                </button>
              )}
              {isHere && place.kind === "treasure" && onTake && (
                <p className="map-take">
                  <button type="button" className="done" onClick={() => (setPicked(undefined), onTake("coins"))}>
                    Take {RULES.coins.treasure} coins
                  </button>
                  <button type="button" className="done" onClick={() => (setPicked(undefined), onTake("packs"))}>
                    Take {packs(place)}
                  </button>
                </p>
              )}
              {isHere && place.opponent && onDeck && (
                <button type="button" className="done" onClick={onDeck}>
                  Prepare your deck
                </button>
              )}
              {onWatch &&
                played.map((replay, i) => (
                  <WatchButton key={replay.info.at} replay={replay} label={played.length > 1 ? `Watch attempt ${i + 1} (${replay.info.outcome})` : "Watch replay"} playable={!playable || playable(replay)} onWatch={onWatch} />
                ))}
            </div>
            {place.opponent && (place.kind !== "mystery" || path[chosen.step] === chosen.at) && <Scouting deck={place.opponent.deck} />}
          </>
        ) : (
          <p>{open.length ? "Choose where to go next. The places you can reach are lit; click any place to see what is there." : "Click any place to see what is there."}</p>
        )}
      </section>
    </div>
  );
}

function titleOf(place: Place) {
  const { kind, opponent } = place;
  if (kind === "boss") return `${opponent?.name ?? setName(opponent?.set)} (boss)`;
  if (kind === "past") return "Already behind you";
  if (kind === "match" || kind === "hard") return `${setName(opponent?.set)}${kind === "hard" ? " (hard)" : ""}`;
  return { treasure: "Treasure", rest: "Rest", mystery: "Mystery" }[kind];
}

const shortName = (place: Place) => (place.kind === "past" ? "" : ["match", "hard"].includes(place.kind) ? setName(place.opponent?.set) : place.kind === "boss" ? (place.opponent?.name ?? "Boss") : titleOf(place));

/** What is known of a place. A mystery keeps its secret until it has been visited. */
function Detail({ run, place, known }: { run: Run; place: Place; known: boolean }) {
  const { coins, opponent } = RULES;
  switch (place.kind) {
    case "past":
      return <p>You passed here before this run had a map.</p>;
    case "treasure":
      return (
        <p>
          {coins.treasure} coins, or {packs(place)}.
        </p>
      );
    case "rest":
      if (known) return <p>You gained a life.</p>;
      return <p>Gain a life, even beyond those you start with.</p>;
    case "mystery":
      if (!known) return <p>Coins, a pack, a life, or a bonus match against a weaker opponent. You find out by going there.</p>;
      if (place.outcome === "match") return <p>A bonus match against a {setName(place.opponent!.set)} deck. {bonusTerms(run)}</p>;
      return <p>You found {place.outcome === "coins" ? `${coins.mystery} coins` : place.outcome === "life" ? lives(1) : packs(place)}.</p>;
    default:
      return (
        <>
          {place.kind === "boss" && place.opponent?.theme && (
            <p>
              {place.opponent.theme}. Plays {setName(place.opponent.set)}.
            </p>
          )}
          {place.kind === "hard" && <p>A stronger deck, built from {opponent.hardPacks} more packs than usual.</p>}
          <p>
            Win: {place.kind === "boss" ? coins.bossWin : place.kind === "hard" ? coins.hardWin : coins.win} coins. Loss: {coins.loss} coins and a life.
          </p>
        </>
      );
  }
}

function Picture({ place }: { place: Place }) {
  const art = place.kind !== "mystery" && place.opponent && artOf(place.opponent);
  if (art) return <img src={art} crossOrigin="anonymous" alt="" />;
  if (place.kind === "treasure") {
    return (
      <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 11V9a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v2h-7v-1h-4v1zM3 13h7v2h4v-2h7v6H3z" />
      </svg>
    );
  }
  return (
    <b className="icon" aria-hidden="true">
      {{ rest: "♥", mystery: "?", past: "✓" }[place.kind as string]}
    </b>
  );
}
