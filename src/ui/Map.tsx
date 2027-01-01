// The run's map, a trail from left to right (upwards on a phone held upright), an act at a time: where the player has been, and where to go next.
// Pointing at a place lights the routes on from it, clicking shows what is there, and going is a button of its own.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { loadSet, SETS } from "../run/content";
import { isLand } from "../run/deck";
import { rarityRank } from "../run/group";
import { choices, destinations, placeOf, type Destination, type Place, type RunMap as Trail } from "../run/map";
import type { Replay } from "../run/replays";
import { RULES, type Opponent, type Run } from "../run/run";
import { usePhone } from "./phone";
import { STOP_NAMES } from "./Stop";
import { WatchButton } from "./Replays";
import { Scouting } from "./Scouting";

const setName = (code: string | undefined) => SETS.find((set) => set.code === code)?.name ?? code;
const lives = (n: number) => `${n} ${n === 1 ? "life" : "lives"}`;
const packs = (place: Place) => `${place.packs!.length} ${setName(place.set)} ${place.packs!.length === 1 ? "pack" : "packs"}`;

/** What a bonus match is worth, said before and during it. */
export const bonusTerms = (run: Run) => `Win ${Math.round((RULES.coins.bonusWin * (100 + (run.perks?.winPay ?? 0))) / 100)} coins, or move on without losing a life.`;

/** The card whose art stands for an opponent: its best. A deck from an older save has none named, so its rarest will do. */
const artId = ({ art, deck }: Opponent) => art ?? deck.map(({ card }) => card).filter((card) => !isLand(card)).sort((a, b) => rarityRank(b) - rarityRank(a))[0]?.art;

/** Who painted each card of these sets. Looked up in the sets, as a saved run's cards may not say. */
function useArtists(codes: string[]): Map<string, string> {
  const [artists, setArtists] = useState(new Map<string, string>());
  const wanted = [...new Set(codes)].sort().join(" ");
  useEffect(() => {
    // A set that does not load is only left uncredited: its art is then unlikely to show either.
    void Promise.all(wanted.split(" ").filter(Boolean).map((code) => loadSet(code).then((set) => set.cards, () => []))).then((sets) =>
      setArtists(new Map(sets.flat().flatMap((card) => (card.artist ? [[card.art, card.artist] as const] : [])))),
    );
  }, [wanted]);
  return artists;
}

function artOf(opponent: Opponent) {
  const id = artId(opponent);
  return id && `https://cards.scryfall.io/art_crop/front/${id[0]}/${id[1]}/${id}.jpg`;
}

interface Props {
  run: Run;
  /** Left out during a match, when the map can only be looked at. */
  onGo?(to: Destination): void;
  onTake?(what: "coins" | "packs"): void;
  onDeck?(): void;
  /** To the screen of the stop the player is at. */
  onStop?(): void;
  /** This run's finished matches. Left out during a match, as is `onWatch`. */
  replays?: Replay[];
  playable?(replay: Replay): boolean;
  onWatch?(replay: Replay): void;
}

type Spot = { step: number; at: number };

const key = (step: number, at: number) => `${step}:${at}`;

/** The steps of each act. An act ends at its boss. */
function actsOf({ steps }: Trail) {
  const ends = steps.flatMap(({ match, places }, i) => (places.length === 1 && (places[0]!.kind === "boss" || (places[0]!.kind === "past" && RULES.bosses.includes(match!))) ? [i] : []));
  if (ends.at(-1) !== steps.length - 1) ends.push(steps.length - 1);
  return ends.map((to, i) => ({ from: i ? ends[i - 1]! + 1 : 0, to }));
}

/** The place itself and every place a route from it leads on to. No place means the start. */
function onFrom({ steps }: Trail, spot: Spot | undefined) {
  const found = new Set(spot ? [key(spot.step, spot.at)] : (steps[0]?.places.map((_, at) => key(0, at)) ?? []));
  for (let i = spot?.step ?? 0; i < steps.length - 1; i++) {
    steps[i]!.places.forEach((place, at) => found.has(key(i, at)) && place.links.forEach((to) => found.add(key(i + 1, to))));
  }
  return found;
}

export function RunMap({ run, onGo, onTake, onDeck, onStop, replays = [], playable, onWatch }: Props) {
  const [picked, setPicked] = useState<Spot>();
  const [pointed, setPointed] = useState<Spot>();
  const [turned, setTurned] = useState<number>();
  const map = run.map!;
  const { steps, path, cleared } = map;
  const here = placeOf(run);
  const open = onGo ? destinations(run) : [];
  const ahead = onGo ? choices(run) : [];
  const chosen = picked ?? (here && { step: cleared, at: path[cleared]! });
  const place = chosen && steps[chosen.step]!.places[chosen.at]!;
  const isHere = !!chosen && !!here && chosen.step === cleared && chosen.at === path[cleared];
  const way = chosen && open.find((to) => to.step === chosen.step && to.at === chosen.at);
  /** The matches played at the picked place: each try, when it took more than one. */
  const played = chosen && path[chosen.step] === chosen.at ? replays.filter((r) => r.run.step === chosen.step && (r.info.place ?? chosen.at) === chosen.at) : [];

  /** Where the player stands: at a place, or after the last one. None before the first. */
  const last = here ? cleared : cleared - 1;
  const stand = last < 0 ? undefined : { step: last, at: path[last]! };
  const focus = [pointed, picked].find((spot) => spot && spot.step >= last) ?? stand;
  const lit = onFrom(map, focus);
  const pointing = focus?.step !== stand?.step || focus?.at !== stand?.at;

  const acts = actsOf(map);
  const now = acts.findIndex((act) => cleared <= act.to);
  const shown = turned ?? (now < 0 ? acts.length - 1 : now);
  const { from, to: end } = acts[shown]!;
  /** A phone held upright has the trail climb from the bottom. */
  const phone = usePhone();
  const upright = phone === "upright";
  const scroll = useRef<HTMLDivElement>(null);
  // A phone shows only part of an act, so it is brought to where the player stands, with the way on ahead.
  useLayoutEffect(() => {
    const view = scroll.current;
    if (!view || !phone) return;
    const at = view.querySelector<HTMLElement>(".here");
    if (upright) view.scrollTop = at ? at.offsetTop - view.clientHeight * 0.75 : view.scrollHeight;
    else view.scrollTo(at ? at.offsetLeft - view.clientWidth * 0.25 : 0, at ? at.offsetTop - view.clientHeight / 2 : 0);
  }, [phone, shown, cleared, here]);
  /** An act is drawn from where it sets out: the start, or the boss before it. */
  const columns = end - from + 2;
  const rows = Math.max(1, ...steps.flatMap((step) => step.places.map((p) => (p.row ?? 0) + 1)));
  /** Where a place stands, in hundredths of the map. */
  const x = (step: number) => ((step - from + 1.5) / columns) * 100;
  const y = (step: number, at: number) => {
    const { row } = steps[step]!.places[at]!;
    const count = steps[step]!.places.length;
    if (count === 1) return 50;
    if (row === undefined) return ((at + 0.5) / count) * 100;
    // A little off true, so that it reads as a trail and not a grid.
    return ((row + 0.5) / rows) * 100 + (((step * 7 + row * 5) % 3) - 1) * 1.2;
  };

  /** Where that is on the screen, for a place or, before the first step, the start. */
  const spotOf = (step: number, at?: number) => {
    const along = x(step);
    const across = at === undefined ? 50 : y(step, at);
    return upright ? { left: across, top: 100 - along } : { left: along, top: across };
  };
  const line = (step: number, at: number | undefined, next: number) => {
    const a = spotOf(step, at);
    const b = spotOf(step + 1, next);
    return { x1: a.left, y1: a.top, x2: b.left, y2: b.top };
  };
  const placed = (spot: { left: number; top: number }) => ({ left: `${spot.left}%`, top: `${spot.top}%` });

  /** The opponents whose art is on the screen: Scryfall asks for the artists to be named beside it. */
  const pictured = steps.slice(Math.max(0, from - 1), end + 1).flatMap((step) => step.places.flatMap((p) => (p.kind !== "mystery" && p.opponent ? [p.opponent] : [])));
  const artists = useArtists(pictured.map((opponent) => opponent.set));
  const painter = (opponent: Opponent) => artists.get(artId(opponent) ?? "");
  const credited = [...new Set(pictured.flatMap((opponent) => painter(opponent) ?? []))].sort((a, b) => a.localeCompare(b));
  const credit = credited.length > 0 && (
    <details className="map-credit">
      <summary>Art credits</summary>
      {credited.join(", ")}. © Wizards of the Coast.
    </details>
  );

  /** How the path between two places is drawn. */
  function trail(step: number, at: number, next: number) {
    if (path[step] === at && path[step + 1] === next) return "taken";
    // From where the player stands to every next place, and on across a gap.
    const opens = (step === last && path[step] === at && ahead.includes(next)) || (step === cleared && ahead.includes(at) && steps[step]!.places[at]!.kind === "pass");
    if (opens && !pointing) return "open";
    return lit.has(key(step, at)) && lit.has(key(step + 1, next)) ? (pointing ? "open" : "") : "off";
  }

  /** Back to the map as it first shows, with nothing picked. */
  const unpick = () => (setPicked(undefined), setPointed(undefined));
  const turn = (act: number) => (setTurned(act), unpick());

  return (
    <div className="map">
      {acts.length > 1 && (
        <div className="map-acts">
          {acts.map((_, i) => (
            <button key={i} type="button" aria-pressed={i === shown} onClick={() => turn(i)}>
              Act {i + 1}
            </button>
          ))}
        </div>
      )}
      {/* A click anywhere but on a place, the start included, unpicks. */}
      <div className="map-scroll" ref={scroll} onClick={(event) => !(event.target as Element).closest(".place") && unpick()}>
        <div className="map-board" style={{ "--columns": columns, "--rows": rows } as CSSProperties}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {from === 0 &&
              steps[0]!.places.map((_, at) => (
                <line key={`start-${at}`} className={path[0] === at ? "taken" : !pointing && open.some((d) => d.step === 0 && d.at === at) ? "open" : lit.has(key(0, at)) ? (pointing ? "open" : "") : "off"} {...line(-1, undefined, at)} />
              ))}
            {steps.slice(0, end).flatMap((step, i) =>
              i < from - 1
                ? []
                : step.places.flatMap((place, at) => place.links.map((next) => <line key={`${i}-${at}-${next}`} className={trail(i, at, next)} {...line(i, at, next)} />)),
            )}
          </svg>
          {from === 0 && (
            <div className={`map-start ${last < 0 ? "here" : ""}`} style={placed(spotOf(-1))} role="img" aria-label={last < 0 ? "Start, you are here" : "Start"}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 2h2v1h12l-3 5 3 5H7v9H5z" />
              </svg>
              <span>Start</span>
            </div>
          )}
          {steps.slice(0, end + 1).flatMap((step, i) =>
            i < from - 1
              ? []
              : step.places.map((node, at) => {
                  // A route going by is only the line through where the place would be.
                  if (node.kind === "pass") return null;
                  const taken = path[i] === at;
                  const stands = taken && i === last;
                  const canGo = open.some((d) => d.step === i && d.at === at);
                  const state = stands ? "here" : taken ? "taken" : canGo && !pointing ? "open" : !lit.has(key(i, at)) ? "off" : canGo ? "open" : "";
                  const point = () => setPointed({ step: i, at });
                  const leave = () => setPointed(undefined);
                  return (
                    <button
                      key={`${i}-${at}`}
                      type="button"
                      className={`place is-${node.kind} ${state} ${(node.row ?? at) % 2 ? "odd" : ""}`}
                      style={placed(spotOf(i, at))}
                      aria-pressed={chosen?.step === i && chosen.at === at}
                      aria-label={`${step.match ? `Match ${step.match}` : "Stop"}: ${titleOf(node)}${stands ? ", you are here" : taken ? ", visited" : canGo ? ", can be chosen" : ""}`}
                      // The picked place unpicks, and so does the one stood on while another is picked.
                      onClick={() => (picked && ((picked.step === i && picked.at === at) || stands) ? unpick() : setPicked({ step: i, at }))}
                      onPointerEnter={point}
                      onPointerLeave={leave}
                      onFocus={point}
                      onBlur={leave}
                    >
                      <Picture place={node} />
                      {shortName(node) && <span>{shortName(node)}</span>}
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
              {place.kind !== "mystery" && place.opponent && painter(place.opponent) && <p className="map-artist">Art by {painter(place.opponent)}</p>}
              {!way && !isHere && open.length > 0 && <p>Choose where to go next among the glowing places.</p>}
              {/* It stays picked, which tells what was found there. */}
              {way && (
                <button type="button" className="done" onClick={() => (setPicked(chosen), setTurned(undefined), onGo!(way))}>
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
              {isHere && onStop && (place.kind === "recruit" || place.kind === "peddler" || place.kind === "mirror") && (
                <button type="button" className="done" onClick={onStop}>
                  Go to the {STOP_NAMES[place.kind]}
                </button>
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
            {credit}
          </>
        ) : (
          <div>
          <p>
            {phone
              ? `${open.length ? "Choose where to go next: the glowing places. " : ""}Tap any place to see what is there and where it leads.`
              : open.length ? "Choose where to go next: the glowing places. Point at any place to see where it leads, and click it to see what is there." : "Click any place to see what is there."}
          </p>
            {credit}
          </div>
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
  return { treasure: "Treasure", rest: "Rest", mystery: "Mystery", ...STOP_NAMES, pass: "" }[kind];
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
    case "recruit":
      if (place.cards && !known) return <p>Take one of {place.cards.length} rare or mythic cards from {setName(place.set)} to keep.</p>;
      return <p>A choice of rare and mythic cards from {setName(place.set)}.</p>;
    case "peddler":
      return <p>Single cards for coins, from the sets the shop is selling.</p>;
    case "mirror":
      return <p>Get one more copy of a card you own.</p>;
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

/** A banner, a coin bag and a hand mirror. */
const ICONS: Partial<Record<Place["kind"], string>> = {
  recruit: "M3 2h18v2.5H3zM5 5.5h14V22l-7-4-7 4zM12 8l1.2 2.5 2.8.4-2 2 .5 2.8-2.5-1.3-2.5 1.3.5-2.8-2-2 2.8-.4z",
  peddler: "M8 2h8l-2 4h-4zM10 7h4c4 3 6 7 6 10 0 4-3 5-8 5s-8-1-8-5c0-3 2-7 6-10zM11 10v1.2c-3 .5-3 4 0 4.3l2 .3v1h-3.500v1.500H11V20h2v-1.700c3-.5 3-4 0-4.300l-2-.3v-1h3.500v-1.500H13V10z",
  mirror: "M12 1c4 0 6.5 3 6.5 7.5S16 16 12 16 5.5 13 5.5 8.5 8 1 12 1zm0 2c-2.8 0-4.5 2.2-4.5 5.5S9.2 14 12 14s4.5-2.2 4.5-5.5S14.8 3 12 3zm0 1c2.2 0 3.5 1.8 3.5 4.5S14.2 13 12 13s-3.5-1.8-3.5-4.5S9.8 4 12 4zM9.5 8.5l3-3 1 1-3 3zM9 16h6v1.5H9zM10.5 17.5h3l-.5 4.8a1 1 0 0 1-2 0z",
};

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
  const drawing = ICONS[place.kind];
  if (drawing) {
    return (
      <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d={drawing} fillRule="evenodd" />
      </svg>
    );
  }
  return (
    <b className="icon" aria-hidden="true">
      {{ rest: "♥", mystery: "?", past: "✓" }[place.kind as string]}
    </b>
  );
}
