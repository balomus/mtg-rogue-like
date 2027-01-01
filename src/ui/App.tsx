import type { CardDto, CardView, GameViewDto, PlayerDto, PromptOutput, TargetRef, ZoneKind } from "@manabrew/protocol";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Card, statusOf } from "./Card";
import { choiceControls, confirmButton } from "./choices";
import { dropIn, placeBlockers, pulse } from "./combat";
import { CombatPopup } from "./CombatPopup";
import { group } from "./group";
import { imageFor, imageKey } from "./images";
import { Life } from "./Life";
import { PhaseBar } from "./PhaseBar";
import type { Rank } from "./likely";
import { Library, Pile } from "./Piles";
import { usePhone } from "./phone";
import { Preview } from "./Preview";
import { askToReport } from "./Report";
import { TouchView, type Offer } from "./Touch";
import type { Prepared } from "./prepared";
import { Symbols } from "./Symbols";
import { answers, brief, castLabel, declineLabel, letters, plain, stackText } from "./words";
import { noAttack, pauseReplay, replaySpeed, update, useMatch, visibleCards, type Pending, type State, concede } from "./store";

/** What the player has picked so far for the current prompt. */
interface Picks {
  number: number;
  ids: string[];
  /** Blocker or attacker to what it is assigned to. */
  assigned: Record<string, string>;
  /** The card waiting for a second click: a choice of action, or whom to block. */
  focus?: string;
}

interface Controls {
  title: string;
  body?: ReactNode;
  self?: string;
  /** What the box of cards is headed, if not the prompt's title. */
  heading?: string;
  /** The big button. */
  main?: ReactNode;
  /** Cards to choose from or look at, shown over the board. */
  dialog?: ReactNode;
  /** The card whose ability is asking. */
  source?: string;
  /** Attackers picked but not yet confirmed. */
  lunging?: Set<string>;
  /** Blocks picked but not yet confirmed. */
  blocks?: { blockerId: string; attackerId: string }[];
  /** Cards on the board that can be clicked right now. */
  cards: Map<string, () => void>;
  /** Of those, the ones that can only make or take back mana. */
  quiet?: Set<string>;
  players: Map<string, () => void>;
  selected: Set<string>;
  /** What the space bar does. Left out where a stray press would decide something. */
  primary?: () => void;
  badges: Map<string, string>;
  /** What a card can be made to do, by name, for the large view on a phone. */
  offers: Map<string, Offer[]>;
}

interface Props {
  /** The buttons under a finished match. */
  onAgain(): void;
  onDeck?(): void;
  /** When given, a won or lost match offers only this. */
  onContinue?(): void;
  /** What the finished match earned in a run. */
  rewards?: Rewards;
  /** What is at stake, when this is a bonus match. */
  bonus?: string;
  /** The run's map, to look at. */
  map?: ReactNode;
  /** A finished match is being watched, so there is nothing to decide. */
  replay?: Watching;
  /** Watches the match that has just ended. */
  onWatch?(): void;
  /** Opens the list of goals. */
  onAchievements?(): void;
}

export interface Watching {
  /** Which match this is, and how it ended. */
  title: string;
  ending: string;
  onAgain(): void;
  onClose(): void;
}

export interface Rewards {
  coins: number;
  total: number;
  notes: string[];
  /** It was a bonus match. */
  bonus?: boolean;
}

export function App({ onAgain, onDeck, onContinue, rewards, bonus, map, replay, onWatch, onAchievements }: Props) {
  const match = useMatch();
  const phone = usePhone();
  const [menu, setMenu] = useState(false);
  const [stored, setPicks] = useState<Picks>({ number: 0, ids: [], assigned: {} });
  const { view, pending, result, error } = match;
  const keys = useRef<{ primary?: () => void; endTurn?: () => void }>({});
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key === "Escape") (setOpen(undefined), setMapOpen(false), setMenu(false));
      if (event.key !== " " && event.key !== "Enter") return;
      // A popup or list over the match keeps its keys, for its own buttons.
      if (event.target instanceof Element && event.target.closest(".overlay")) return;
      // Nor while one is up, or a card is being read on a phone.
      if (document.querySelector(".peek, .overlay")) return void event.preventDefault();
      if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement && (event.target.type === "number" || event.target.type === "search")) return;
      // Also stops the key from clicking whichever button has the focus.
      event.preventDefault();
      if (event.type === "keydown" && !event.repeat) keys.current[event.key === " " ? "primary" : "endTurn"]?.();
    };
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", press);
    return () => {
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", press);
    };
  }, []);
  /** The prompt whose cards have been put aside to see the board. */
  const [aside, setAside] = useState<number>();
  /** The combat pop-up that has been put aside. Held for the step, since tapping each land asks anew. */
  const [hidden, setHidden] = useState<string>();
  /** The pile laid out over the board. */
  const [open, setOpen] = useState<{ owner: string; kind: "graveyard" | "exile" }>();
  // After every render, since where a blocker stands depends on where everything else ended up.
  const [mapOpen, setMapOpen] = useState(false);
  /** A bonus match says what is at stake before anything else. Not again when it is resumed. */
  const [told, setTold] = useState(!bonus || !!match.catching);
  /** In a replay the opponent's hand can be turned face down. */
  const [showHand, setShowHand] = useState(true);
  const blocks = useRef<{ blockerId: string; attackerId: string }[]>([]);
  useLayoutEffect(() => placeBlockers(blocks.current));
  /** Cards already on the battlefield, so that only a newcomer drops in. */
  const landed = useRef(new Set<string>());
  useLayoutEffect(() => {
    const on = view?.zones.flatMap((z) => (z.zone === "battlefield" ? z.cards.map((c) => c.id) : [])) ?? [];
    dropIn(on.filter((id) => !landed.current.has(id)));
    landed.current = new Set(on);
    pulse(match.pulse);
  }, [view]);
  useEffect(() => {
    const again = () => placeBlockers(blocks.current);
    window.addEventListener("resize", again);
    return () => window.removeEventListener("resize", again);
  }, []);
  if (error && replay) {
    return (
      <p className="loading">
        Could not play the replay: {error} <button type="button" onClick={replay.onClose}>Close</button>
      </p>
    );
  }
  if (error) {
    return (
      <p className="loading">
        Could not start the match: {error} <button type="button" onClick={onAgain}>Try again</button>
        {onDeck && <button type="button" onClick={onDeck}>Change deck</button>}
      </p>
    );
  }
  if (match.catching && !result) {
    return (
      <p className="loading">
        Resuming your match… <progress value={match.catching.done} max={match.catching.total} />
      </p>
    );
  }
  if (!view) {
    return (
      <p className="loading">
        {result ? <Result result={result} onAgain={onAgain} onDeck={onDeck} onContinue={onContinue} /> : "Loading the engine…"}
        {replay && <button type="button" onClick={replay.onClose}>Close</button>}
      </p>
    );
  }

  const number = pending?.number ?? 0;
  const picks = stored.number === number ? stored : { number, ids: [], assigned: {} };
  const controls = buildControls(view, pending, match.guarded, match.prepared, match.rank, picks, (change) => setPicks({ ...picks, ...change }), Boolean(phone));
  const me = view.players.find((p) => p.isHuman)!;
  const endTurn = endTurnOf(view, me.id, pending);
  // A key must not play the match from behind what covers it.
  const watching = match.watching;
  const pause = () => pauseReplay(!watching?.paused);
  keys.current = replay ? { primary: pause } : !told ? { primary: () => setTold(true), endTurn: () => setTold(true) } : mapOpen || menu ? {} : { primary: controls.primary, endTurn };
  blocks.current = controls.blocks ?? view.combatAssignments;
  const them = view.players.find((p) => !p.isHuman)!;
  /** A prepared creature's spell shows on the creature, not as a card in exile. */
  const spellCopies = new Set([...match.prepared.values()].map((c) => c.id));
  const zone = (kind: ZoneKind, ownerId: string) => {
    const found = view.zones.find((z) => z.zone === kind && z.ownerId === ownerId);
    if (!found || kind !== "exile") return found;
    const cards = found.cards.filter((c) => !spellCopies.has(c.id));
    return { ...found, cards, count: found.count - (found.cards.length - cards.length) };
  };
  const card = (c: CardView | CardDto) => (
    <Card key={c.id} card={c} onClick={controls.cards.get(c.id)} selected={controls.selected.has(c.id)} badge={controls.badges.get(c.id)} source={controls.source === c.id} lunging={controls.lunging?.has(c.id)} quiet={controls.quiet?.has(c.id)} />
  );
  const busy = new Set(blocks.current.flatMap((pair) => [pair.blockerId, pair.attackerId]));
  /** What two lands or tokens must share to sit in one stack. */
  const alike = (c: CardDto) => {
    if (!c.identity.isToken && !c.types.includes("Land")) return;
    // A card doing something of its own, or carrying something, stands alone.
    if (c.isAttacking || c.attachedTo || c.attachmentIds.length || busy.has(c.id) || controls.lunging?.has(c.id)) return;
    return JSON.stringify([
      imageKey(c.identity), match.prepared.has(c.id), match.marked.warped.has(c.id), match.marked.saddled.has(c.id), match.marked.temporary.get(c.id), c.phasedOut, c.types, c.text, c.keywords, c.types.includes("Creature") && c.summoningSick, c.tapped, statusOf(c),
      controls.cards.has(c.id), controls.selected.has(c.id), controls.badges.get(c.id), controls.source === c.id,
    ]);
  };
  const onBattlefield = view.zones.flatMap((z) => (z.zone === "battlefield" ? z.cards : [])).filter((c) => c.visibility === "visible") as CardDto[];
  const present = new Set(onBattlefield.map((c) => c.id));
  const hosted = new Set(onBattlefield.filter((c) => c.attachedTo && present.has(c.attachedTo)).map((c) => c.id));
  /** Everything attached to a card, and to those. */
  const attachments = (host: CardDto): CardDto[] => onBattlefield.filter((c) => c.attachedTo === host.id).flatMap((c) => [...attachments(c), c]);
  const withAttachments = (host: CardDto) => {
    const under = attachments(host);
    if (!under.length) return card(host);
    return (
      <div key={host.id} className="attached" style={{ "--under": under.length } as CSSProperties}>
        {under.map((c, i) => (
          // One that someone else controls says whose it is.
          <div key={c.id} className={`under ${c.controllerId === host.controllerId ? "" : c.controllerId === me.id ? "yours" : "opponents"}`} style={{ "--i": i } as CSSProperties}>
            {card(c)}
          </div>
        ))}
        {card(host)}
      </div>
    );
  };
  const battlefield = (player: PlayerDto) => {
    // An attached card sits under its host, whoever controls it.
    const mine = onBattlefield.filter((c) => c.controllerId === player.id && !hosted.has(c.id));
    // Creatures stand in front. Behind them are the lands and, apart from those, everything else.
    const creatures = mine.filter((c) => c.types.includes("Creature"));
    const lands = mine.filter((c) => !creatures.includes(c) && c.types.includes("Land"));
    const others = mine.filter((c) => !creatures.includes(c) && !lands.includes(c));
    const rows = [[creatures], [lands, others]];
    if (player === them) rows.reverse();
    const total = [creatures, lands, others].reduce((sum, part) => sum + group(part, alike).length, 0);
    return (
      <section className={`side ${player === me ? "mine" : "theirs"}`} style={{ "--total": total } as CSSProperties}>
        {rows.map((parts, i) => {
          const filled = parts.map((part) => group(part, alike)).filter((stacks) => stacks.length);
          const back = parts.length > 1;
          // The space between two parts takes about a card's room.
          const n = filled.flat().length + filled.length - 1;
          return (
            <div key={back ? "back" : i} className={`row ${back ? "lands" : ""} ${back && others.length ? "support" : ""}`} style={{ "--n": n } as CSSProperties}>
              {filled.map((stacks, at) => (
                <Fragment key={stacks[0]![0]!.types.includes("Land") ? "lands" : "others"}>
                  {at > 0 && <span className="apart" />}
                  {stacks.map((same) =>
                    same.length === 1 ? (
                      withAttachments(same[0]!)
                    ) : (
                      <div key={same[0]!.id} className={`group ${same[0]!.tapped ? "turned" : ""}`}>
                        {/* The newest is on top, so it is seen landing on the stack. */}
                        {card(same[same.length - 1]!)}
                        <b>x{same.length}</b>
                      </div>
                    ),
                  )}
                </Fragment>
              ))}
            </div>
          );
        })}
      </section>
    );
  };
  const hand = (player: PlayerDto) => {
    const held = zone("hand", player.id);
    // The engine only counts the cards it hides, so the rest are drawn as backs.
    const seen = player !== me && !showHand ? [] : (held?.cards ?? []);
    const cards: CardView[] = [...seen, ...Array.from({ length: (held?.count ?? 0) - seen.length }, (_, i) => ({ visibility: "hidden" as const, id: `hidden-${i}` }))];
    return (
      <div className={`hand ${player === me ? "mine" : "theirs"}`} style={{ "--n": cards.length } as CSSProperties}>
        {cards.map((c, i) => (
          <div key={c.id} className="fan" style={{ "--at": i - (cards.length - 1) / 2 } as CSSProperties}>{card(c)}</div>
        ))}
      </div>
    );
  };
  /** Cards that may be played from a graveyard or exile, held beside the hand: in reach, but not in it. */
  const playable = new Set(pending?.prompt.input.type === "chooseAction" ? pending.prompt.input.actions.flatMap((a) => (a.type === "cast" || a.type === "activateAbility" ? [a.cardId] : [])) : []);
  const elsewhere = view.zones.flatMap((z) =>
    z.zone !== "graveyard" && z.zone !== "exile"
      ? []
      : (z.cards.filter((c) => c.visibility === "visible") as CardDto[])
          .filter((c) => !spellCopies.has(c.id))
          // Those with permission to be cast later stay in sight while they cannot be paid for.
          .filter((c) => playable.has(c.id) || (c.ownerId === me.id && (z.zone === "graveyard" ? Boolean(c.flashbackCost) : c.isWarpExiled || c.isPlotted || c.isOnAdventure)))
          .map((c) => ({ card: c, from: z.zone })),
  );
  /** The board names one card of a library only when its owner's permanents let the player see the top. */
  const libraryTop = (owner: string) => {
    const seen = zone("library", owner)?.cards.filter((c) => c.visibility === "visible") ?? [];
    return seen.length === 1 ? (seen[0] as CardDto) : undefined;
  };
  const playerBar = (player: PlayerDto) => {
    const pool = Object.entries(player.manaPool).filter(([, n]) => n);
    return (
      <div className={`player ${player === me ? "mine" : "theirs"}`}>
        <div className="piles">
          <Library count={zone("library", player.id)?.count ?? 0} top={libraryTop(player.id)} onClick={phone ? undefined : controls.cards.get(libraryTop(player.id)?.id ?? "")} />
          {(["graveyard", "exile"] as const).map(
            (kind) =>
              (kind === "graveyard" || (zone(kind, player.id)?.count ?? 0) > 0) && (
                <Pile
                  key={kind}
                  name={kind === "graveyard" ? "Graveyard" : "Exile"}
                  zone={zone(kind, player.id)}
                  wanted={zone(kind, player.id)?.cards.some((c) => controls.cards.has(c.id)) ?? false}
                  onOpen={() => setOpen({ owner: player.id, kind })}
                />
              ),
          )}
        </div>
        <span>Hand {zone("hand", player.id)?.count ?? 0}</span>
        {pool.length > 0 && <span>Mana <Symbols text={pool.map(([color, n]) => `${n} {${color}}`).join(" ")} /></span>}
        {Object.entries(player.counters).map(([name, n]) => <span key={name}>{n} {name}</span>)}
      </div>
    );
  };

  const life = (player: PlayerDto) => {
    const total = <Life key={player.id} player={player} active={view.activePlayerId === player.id} selected={controls.selected.has(player.id)} onClick={controls.players.get(player.id)} />;
    // A phone has no side column, so what it holds sits beside each life total.
    if (!phone) return total;
    return (
      <div className={`seat ${player === me ? "mine" : "theirs"}`}>
        {total}
        {playerBar(player)}
      </div>
    );
  };
  const offers = (id: string): Offer[] => {
    const click = controls.cards.get(id);
    return controls.offers.get(id) ?? (click ? [{ label: controls.selected.has(id) ? "Remove choice" : "Choose", run: click }] : []);
  };
  // Abilities and spells cannot be taken back, as mana can, so on a phone they are pressed in the large view.
  const guarded = (id: string) => pending?.prompt.input.type === "chooseAction" && controls.offers.has(id) && !controls.quiet?.has(id);
  const log = (
    <ul className="log">
      {match.log.map((line, i) => <li key={i}><Symbols text={line} /></li>).reverse()}
    </ul>
  );
  const credit = (
    <small className="credit">
      Icons: <a href="https://github.com/andrewgioia/mana" target="_blank" rel="noreferrer">Mana</a>. Symbol designs © Wizards of the Coast.
    </small>
  );
  const fullControl = !replay && (
    <label className="toggle">
      <input type="checkbox" checked={match.fullControl} onChange={(e) => update({ fullControl: e.target.checked })} /> Full control (stop everywhere)
    </label>
  );
  const concedeButton = !result && !replay && <Concede cost={bonus ? "You move on without losing a life." : "This counts as a loss."} />;
  const report = (kind: "bug" | "feature") => {
    setMenu(false);
    // After the menu has gone, so that the picture shows the match.
    setTimeout(() => askToReport(kind), 100);
  };
  /**
   * Combat is laid out over the board while the player picks blockers, and again once there are blocks to
   * see before damage. Not while something is on the stack, which is about the board.
   */
  const combat = () => {
    if (!pending || result || replay || view.stack.length) return;
    const { input } = pending.prompt;
    const choosing = input.type === "chooseBlockers";
    if (!choosing && !(input.type === "chooseAction" && view.step === "combatDeclareBlockers" && view.combatAssignments.length)) return;
    const attackers = onBattlefield.filter((c) => c.isAttacking || (choosing && input.attackers.some((a) => a.attackerId === c.id)));
    if (!attackers.length) return;
    const mine = !choosing && attackers[0]!.controllerId === me.id;
    const defender = mine ? them : me;
    const able = new Set(choosing ? input.attackers.flatMap((a) => a.validBlockerIds) : []);
    const assigned = new Set(blocks.current.map((pair) => pair.blockerId));
    return {
      key: `${view.turn} ${view.step} ${input.type}`,
      attackers,
      mine,
      blocked: new Set(choosing ? [] : match.blocked),
      canRespond: input.type === "chooseAction" && input.actions.some((a) => a.type === "cast" || (a.type === "activateAbility" && !a.isManaAbility)),
      blockersOf: (id: string) => blocks.current.filter((pair) => pair.attackerId === id).flatMap((pair) => onBattlefield.find((c) => c.id === pair.blockerId) ?? []),
      waiting: onBattlefield.filter((c) => able.has(c.id) && !assigned.has(c.id)),
      aimedAt: (attacker: CardDto) => (attacker.attackTargetId && attacker.attackTargetId !== defender.id ? nameOf(view, { kind: "card", id: attacker.attackTargetId }) : undefined),
      defender: { name: mine ? "Opponent" : "You", life: defender.life },
      // The letters that tell apart attackers with one name, which the help text refers to.
      badges: choosing ? controls.badges : new Map<string, string>(),
      help: choosing ? controls.body : undefined,
    };
  };
  const fight = combat();
  const classes = ["match", replay && showHand && "showing", phone && "phone", phone === "sideways" && "wide", result && "over", replay && "replaying", (blocks.current.length > 0 || visibleCards(view).some((c) => c.isAttacking)) && "fighting"];

  return (
    <div className={classes.filter(Boolean).join(" ")}>
      {!phone && (
        <div className="info">
          {playerBar(them)}
          <details className="logbox">
            <summary>Log</summary>
            {log}
          </details>
          {playerBar(me)}
          {credit}
        </div>
      )}
      <main>
        {hand(them)}
        {life(them)}
        {battlefield(them)}
        <PhaseBar turn={view.turn} step={view.step} mine={view.activePlayerId === me.id} />
        {battlefield(me)}
        {life(me)}
        <div className="hands">
          {hand(me)}
          {elsewhere.length > 0 && (
            <div className="elsewhere">
              {elsewhere.map(({ card: c, from }) => (
                <figure key={c.id}>
                  <figcaption>{from === "exile" ? "Exile" : "Graveyard"}</figcaption>
                  {card(c)}
                </figure>
              ))}
            </div>
          )}
        </div>
        {fight && (hidden === fight.key ? (
          <button type="button" className="show-again" onClick={() => setHidden(undefined)}>
            Show the combat again
          </button>
        ) : (
          <CombatPopup {...fight} key={fight.key} title={<Symbols text={controls.title} />} click={(id) => controls.cards.get(id)} selected={controls.selected} action={controls.main} onHide={() => setHidden(fight.key)} />
        ))}
        {match.banner.length > 0 && <Banner events={match.banner} images={match.images} />}
        {controls.dialog && !result && (aside === number ? (
          <button type="button" className="show-again" onClick={() => setAside(undefined)}>
            Show the cards again
          </button>
        ) : (
          <div className="dialog">
            <header>
              <h2><Symbols text={controls.heading ?? controls.title} /></h2>
              <button type="button" onClick={() => setAside(number)}>
                Hide to see the board
              </button>
            </header>
            {controls.dialog}
          </div>
        ))}
        {view.stack.length > 0 && (
          <ol className="stack">
            {view.stack.map((spell) => (
              <li key={spell.id} data-spell={spell.id} className={spell.controllerId === me.id ? "yours" : "opponents"}>
                {spell.sourceCard && card(spell.sourceCard)}
                <div>
                  <b>{spell.identity?.name || spell.sourceCard?.identity.name}</b> ({spell.controllerId === me.id ? "yours" : "opponent's"})
                  {/* While X is being chosen the text says X is 0. */}
                  {!(pending?.prompt.input.type === "chooseNumber" && pending.prompt.sourceCard?.id === spell.sourceId) && stackText(spell.text, spell.sourceCard?.identity.name) && (
                    <p><Symbols text={stackText(spell.text, spell.sourceCard?.identity.name)} /></p>
                  )}
                  {spell.targets.length > 0 && <p>Targets: {spell.targets.map((t) => nameOf(view, t)).join(", ")}</p>}
                  {controls.cards.has(spell.id) && <button type="button" onClick={controls.cards.get(spell.id)}>Target this</button>}
                </div>
              </li>
            ))}
          </ol>
        )}
      </main>
      <aside>
        {replay && watching && (
          <div className="prompt replay">
            {match.recent.length > 0 && (
              <ul className="recent">{match.recent.map((line, i) => <li key={i}><Symbols text={line} /></li>)}</ul>
            )}
            <h2>Replay: {replay.title}</h2>
            {watching.over ? (
              <>
                <p>{replay.ending}</p>
                <button type="button" onClick={replay.onAgain}>Watch again</button>
              </>
            ) : (
              <>
                <button type="button" className="done" onClick={pause}>{watching.paused ? "Play (Space)" : "Pause (Space)"}</button>
                <div className="speeds" role="group" aria-label="Speed">
                  {[1, 2, 4].map((speed) => (
                    <button key={speed} type="button" aria-pressed={watching.speed === speed} onClick={() => replaySpeed(speed)}>
                      {speed}x
                    </button>
                  ))}
                </div>
              </>
            )}
            <label className="toggle">
              <input type="checkbox" checked={showHand} onChange={(e) => setShowHand(e.target.checked)} /> Show the opponent's hand
            </label>
            <button type="button" onClick={replay.onClose}>Close replay</button>
          </div>
        )}
        {match.notice && (
          <button type="button" className="notice" onClick={() => update({ notice: undefined })}><Symbols text={match.notice} /></button>
        )}
        {!result && !replay && (
          <div className="prompt">
            {match.recent.length > 0 && (
              <ul className="recent">{match.recent.map((line, i) => <li key={i}><Symbols text={line} /></li>)}</ul>
            )}
            {bonus && <p className="bonus">Bonus match. {bonus}</p>}
            <h2><Symbols text={controls.title} /></h2>
            {controls.body}
          </div>
        )}
        {!phone && fullControl}
        {!result && !replay && (
          <div className="actions">
            {phone && (
              <button type="button" className="menu-button" aria-label="Menu" onClick={() => setMenu(true)}>
                ☰
              </button>
            )}
            {endTurn && <button type="button" onClick={endTurn}>{phone ? "End turn" : "End turn (Enter)"}</button>}
            {controls.main}
          </div>
        )}
        {!phone && concedeButton}
        {map && !result && !phone && (
          <button type="button" className="open-map" onClick={() => setMapOpen(true)}>
            Map
          </button>
        )}
        {!phone && !result && !replay && onAchievements && (
          <button type="button" className="open-map" onClick={onAchievements}>
            Achievements
          </button>
        )}
      </aside>
      {open && (
        <div className="zone-view">
          <h2>
            {open.owner === me.id ? "Your" : "Opponent's"} {open.kind}
          </h2>
          <div className="choices">{zone(open.kind, open.owner)?.cards.map(card)}</div>
          <button type="button" className="done" onClick={() => setOpen(undefined)}>
            Done
          </button>
        </div>
      )}
      {mapOpen && !result && (
        <div className="zone-view match-map">
          <h2>Map</h2>
          {map}
          <button type="button" className="done" onClick={() => setMapOpen(false)}>
            Back to the match
          </button>
        </div>
      )}
      {!told && !result && (
        <div className="zone-view" role="dialog" aria-label="Bonus match">
          <div className="stake">
            <h2>Bonus match</h2>
            <p>{bonus}</p>
            <button type="button" className="done" onClick={() => setTold(true)}>
              Start
            </button>
          </div>
        </div>
      )}
      {result && (
        <div className="result-screen">
          <Result result={result} why={whyOver(view)} rewards={rewards} onAgain={onAgain} onDeck={onDeck} onContinue={onContinue} onWatch={onWatch} />
        </div>
      )}
      {phone && menu && !result && (
        <div className="zone-view phone-menu" role="dialog" aria-label="Menu">
          {fullControl}
          {map && <button type="button" onClick={() => (setMenu(false), setMapOpen(true))}>Map</button>}
          {onAchievements && <button type="button" onClick={() => (setMenu(false), onAchievements())}>Achievements</button>}
          {document.fullscreenEnabled && (
            <button type="button" onClick={() => (setMenu(false), void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()))}>
              {document.fullscreenElement ? "Leave full screen" : "Full screen"}
            </button>
          )}
          <button type="button" onClick={() => report("bug")}>Report a bug</button>
          <button type="button" onClick={() => report("feature")}>Request a feature</button>
          {concedeButton}
          <div className="menu-log">{log}</div>
          {credit}
          <button type="button" className="done" onClick={() => setMenu(false)}>
            Back to the match
          </button>
        </div>
      )}
      {phone ? <TouchView offers={offers} guarded={guarded} /> : <Preview />}
    </div>
  );
}

/** Asks again before giving the match up. Asked on the page, since a dialog would hold up the engine. */
function Concede({ cost }: { cost: string }) {
  const [asking, setAsking] = useState(false);
  return (
    <div className="concede">
      {asking ? (
        <>
          <span>Concede? {cost}</span>
          <button type="button" onClick={() => (setAsking(false), concede())}>
            Yes, concede
          </button>
          <button type="button" onClick={() => setAsking(false)}>
            Keep playing
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setAsking(true)}>
          Concede
        </button>
      )}
    </div>
  );
}

/** What just happened, over the middle of the board. */
function Banner({ events, images }: { events: State["banner"]; images: State["images"] }) {
  const image = events.map((e) => e.card && imageFor(images, e.card)).find(Boolean);
  return (
    <div className="banner">
      {image && <img src={image} crossOrigin="anonymous" alt="" />}
      {events.map((e, i) => <p key={i}><Symbols text={e.text} /></p>)}
    </div>
  );
}

/** Passes the rest of the player's own turn, when that is something they can do now. */
function endTurnOf(view: GameViewDto, me: string, pending: Pending | undefined): (() => void) | undefined {
  if (!pending || view.activePlayerId !== me) return;
  // With the opponent's spell waiting, passing is a decision of its own.
  if (view.stack.some((spell) => spell.controllerId !== me)) return;
  const { input } = pending.prompt;
  if (input.type !== "chooseAction" && input.type !== "chooseAttackers") return;
  return () => {
    // Full control would stop again at once, so asking to end the turn switches it off.
    update({ endTurn: view.turn, fullControl: false });
    pending.answer(input.type === "chooseAttackers" ? noAttack(input) : { type: input.type, output: { type: "pass", exhaustStack: false } });
  };
}

function Result({ result, why, rewards, onAgain, onDeck, onContinue, onWatch }: { result: NonNullable<State["result"]>; why?: string } & Props) {
  return (
    <div className={`result ${result.outcome}`}>
      <h2>{result.outcome === "won" ? "You won" : result.outcome === "lost" ? "You lost" : "The match failed"}</h2>
      {why && result.outcome !== "failed" && <p>{why}</p>}
      {rewards && (
        <>
          {(rewards.coins > 0 || !rewards.bonus) && <p className="earned">+{rewards.coins} coins</p>}
          <p>You now have {rewards.total} coins.</p>
          {rewards.notes.map((note) => <p key={note}>{note}</p>)}
        </>
      )}
      {result.outcome === "failed" && (
        <>
          <p>{result.reason}</p>
          <pre>{result.log.join("\n")}</pre>
        </>
      )}
      {result.unsupportedCards.length > 0 && <p>Blank cards: {result.unsupportedCards.join(", ")}</p>}
      {onContinue && result.outcome !== "failed" ? (
        <button type="button" className="done" onClick={onContinue}>Continue</button>
      ) : (
        <>
          <button type="button" className="done" onClick={onAgain}>Play again</button>
          {onDeck && <button type="button" onClick={onDeck}>Change deck</button>}
        </>
      )}
      {onWatch && result.outcome !== "failed" && <button type="button" onClick={onWatch}>Watch replay</button>}
    </div>
  );
}

/** What ended the game, as far as the last board shows it. */
function whyOver(view: GameViewDto): string | undefined {
  const loser = view.players.find((p) => p.id !== view.winnerId);
  // Conceding ends the match here, without the engine naming a winner.
  if (!view.winnerId) return "You conceded.";
  if (!loser) return;
  const whose = loser.isHuman ? "Your" : "The opponent's";
  if (loser.life <= 0) return `${whose} life reached 0.`;
  if ((loser.counters.poison ?? 0) >= 10) return `${loser.isHuman ? "You have" : "The opponent has"} 10 poison counters.`;
  const library = view.zones.find((z) => z.zone === "library" && z.ownerId === loser.id);
  if (library?.count === 0) return `${whose} library ran out.`;
}

function nameOf(view: GameViewDto, target: Pick<TargetRef, "kind" | "id">): string {
  if (target.kind === "player") return view.players.find((p) => p.id === target.id)?.isHuman ? "You" : "Opponent";
  const card = visibleCards(view).find((c) => c.id === target.id);
  if (card) return `${card.identity.name}${card.zone === "battlefield" ? "" : ` (${card.zone ?? "card"})`}`;
  const spell = view.stack.find((s) => s.id === target.id || s.sourceId === target.id);
  return spell?.identity?.name || spell?.sourceCard?.identity.name || target.id;
}

/** By name, so as not to give away the order of a library. */
const byName = (cards: CardDto[]) => [...cards].sort((a, b) => a.identity.name.localeCompare(b.identity.name));

/** The first of each set of choices that come to the same thing. */
const distinct = <T,>(items: T[], key: (item: T) => string) => [...new Map(items.map((item) => [key(item), item] as const).reverse()).values()].reverse();

const toggle = (ids: string[], id: string, max = Infinity) =>
  ids.includes(id) ? ids.filter((x) => x !== id) : max === 1 ? [id] : ids.length < max ? [...ids, id] : ids;

function buildControls(view: GameViewDto, pending: Pending | undefined, guarded: boolean, prepared: Prepared, rank: Rank, picks: Picks, pick: (change: Partial<Picks>) => void, phone: boolean): Controls {
  const controls: Controls = { title: "Waiting for the opponent…", cards: new Map(), players: new Map(), selected: new Set(picks.ids), badges: new Map(), offers: new Map() };
  if (!pending) return controls;
  const { input } = pending.prompt;
  const send = (output: object) => pending.answer({ type: input.type, output } as PromptOutput);
  const button = (label: string, onClick: () => void, disabled = false, key = label) => (
    <button type="button" key={key} disabled={disabled} onClick={onClick}><Symbols text={phone ? label.replace(/ \((Space|Enter)\)$/, "") : label} /></button>
  );
  const name = (id: string) => nameOf(view, { kind: "card", id });
  const byId = new Map(visibleCards(view).map((c) => [c.id, c]));
  const click = phone ? "Tap" : "Click";
  /** Whether a phone shows this card somewhere it can be tapped, so it needs no button of its own. */
  // What is attached shows only as a strip above its host, too thin to count on.
  const tappable = (id: string) => phone && ["hand", "battlefield", "graveyard", "exile"].includes(byId.get(id)?.zone ?? "") && !byId.get(id)?.attachedTo;
  /** `others` are there to be seen, and cannot be picked. */
  const chooser = (cards: CardDto[], max: number, others: CardDto[] = []) => (
    <div className="choices">
      {cards.map((c) => (
        <Card key={c.id} card={c} selected={picks.ids.includes(c.id)} onClick={() => pick({ ids: toggle(picks.ids, c.id, max) })} />
      ))}
      {others.map((c) => <Card key={c.id} card={c} />)}
    </div>
  );
  /** Such as "Don't sacrifice", for the optional cost of an ability already on the battlefield. */
  const decline = () => {
    const { sourceCard, sourceAbilityText } = pending.prompt;
    if (!sourceCard || byId.get(sourceCard.id)?.zone !== "battlefield") return;
    return declineLabel(sourceAbilityText ?? sourceCard.text);
  };
  const held = new Set(view.zones.find((z) => z.zone === "hand" && view.players.some((p) => p.isHuman && p.id === z.ownerId))?.cards.map((c) => c.id));
  /** Makes cards in the hand clickable, when they are all there is to pick from. */
  const fromHand = (cards: CardDto[], max: number) => {
    if (!cards.length || !cards.every((c) => held.has(c.id))) return false;
    for (const c of cards) controls.cards.set(c.id, () => pick({ ids: toggle(picks.ids, c.id, max) }));
    return true;
  };
  const describe = (p: { title: string; description?: string; text?: string }) => {
    controls.title = p.title;
    return [p.description, p.text].filter(Boolean).map((t) => <p key={t}><Symbols text={plain(t!, pending.prompt.sourceCard?.identity.name)} /></p>);
  };

  switch (input.type) {
    case "chooseStartingPlayer":
      controls.title = "Who goes first?";
      controls.body = input.playerIds.map((id) =>
        button(nameOf(view, { kind: "player", id }), () => send({ type: "chooseStartingPlayerDecision", playerId: id }), false, id),
      );
      break;
    case "mulligan":
      controls.title = input.mulliganCount ? `Keep this hand? (mulligan ${input.mulliganCount})` : "Keep this hand?";
      controls.body = button("Mulligan", () => send({ type: "mulliganDecision", keep: false }));
      controls.main = button("Keep", () => send({ type: "mulliganDecision", keep: true }));
      break;
    case "mulliganPutBack":
      controls.title = `Put ${input.count} on the bottom`;
      if (picks.ids.length === input.count) controls.primary = () => send({ type: "mulliganPutBackDecision", cardIds: picks.ids });
      if (fromHand(input.cards, input.count)) controls.body = <p>{click} {input.count === 1 ? "it" : "them"} in your hand.</p>;
      else controls.dialog = chooser(input.cards, input.count);
      controls.main = [
        button("Confirm", () => send({ type: "mulliganPutBackDecision", cardIds: picks.ids }), picks.ids.length !== input.count),
      ];
      break;
    case "chooseAction": {
      controls.title = "Your move";
      // In combat, say which chance this is.
      const attacking = visibleCards(view).some((c) => c.isAttacking);
      const window = !attacking
        ? undefined
        : view.step === "combatDeclareAttackers"
          ? { title: "Attack declared: respond before blocks?", pass: "To blocks (Space)" }
          : view.step === "combatDeclareBlockers"
            ? { title: `${view.combatAssignments.length ? "Blocks declared" : "No blockers"}: last chance before damage`, pass: "To damage (Space)" }
            : view.step === "combatFirstStrikeDamage"
              ? { title: "First-strike damage dealt: respond before the rest?", pass: "To damage (Space)" }
              : undefined;
      if (window) controls.title = window.title;
      // A prepared creature's spell is offered on the creature.
      const creatureOf = new Map([...prepared].map(([creature, spell]) => [spell.id, creature]));
      const on = (a: (typeof input.actions)[number]) => creatureOf.get(a.cardId) ?? a.cardId;
      /** A card cast from somewhere other than the hand says so. */
      const elsewhere = (id: string) => {
        const zone = creatureOf.has(id) ? undefined : byId.get(id)?.zone;
        return zone === "exile" || zone === "graveyard" ? ` (from ${zone})` : "";
      };
      const label = (a: (typeof input.actions)[number]) =>
        a.type === "cast" ? `${creatureOf.has(a.cardId) ? `${name(on(a))}: ` : ""}${castLabel(a.label || `Cast ${name(a.cardId)}`, byId.get(a.cardId)?.identity.name ?? name(a.cardId))}${elsewhere(a.cardId)}` : a.type === "activateAbility" ? `${name(a.cardId)}: ${brief(plain(a.description, name(a.cardId)))}` : `Undo: tap ${name(a.cardId)}`;
      const act = (actionId: string) => send({ type: "act", actionId });
      // Every untapped land can make mana; lighting them all up would hide what else can be done.
      const mana = (a: (typeof input.actions)[number]) => a.type === "undoMana" || (a.type === "activateAbility" && a.isManaAbility);
      controls.quiet = new Set(input.actions.filter((a) => input.actions.filter((b) => on(b) === on(a)).every(mana)).map(on));
      for (const action of input.actions) {
        const own = input.actions.filter((a) => on(a) === on(action));
        const ways = phone ? distinct(own, label) : own;
        controls.cards.set(on(action), () => (ways.length === 1 ? act(ways[0]!.id) : pick({ focus: on(action) })));
        controls.offers.set(on(action), distinct(own, label).map((a) => ({ label: label(a), run: () => act(a.id) })));
      }
      const spell = view.stack.find((s) => s.id === pending.respondTo);
      if (spell) controls.title = `Respond to ${spell.identity?.name || spell.sourceCard?.identity.name}?`;
      if (!guarded) controls.primary = () => send({ type: "pass", exhaustStack: false });
      // Tapping a land for mana goes without saying, so it is only listed once the land is clicked.
      const lands = new Set(visibleCards(view).flatMap((c) => (c.types.includes("Land") ? [c.id] : [])));
      const shown = input.actions.filter((a) =>
        tappable(on(a)) ? false : picks.focus ? on(a) === picks.focus : !(a.type === "activateAbility" && a.isManaAbility && lands.has(a.cardId)),
      );
      controls.body = [
        spell && <p key="spell"><Symbols text={plain(spell.text, spell.sourceCard?.identity.name)} /></p>,
        spell && spell.targets.length > 0 && <p key="targets" className="error">Targets: {spell.targets.map((t) => nameOf(view, t)).join(", ")}</p>,
        ...distinct(shown, (a) => {
          const c = byId.get(a.cardId);
          return JSON.stringify([label(a), c && [c.zone, c.tapped, c.summoningSick, c.attachedTo, c.attachmentIds.length, statusOf(c)]]);
        }).map((a) => {
          const host = byId.get(a.cardId)?.attachedTo;
          return button(host ? `${label(a)} (on ${name(host)})` : label(a), () => act(a.id), false, a.id);
        }),
        picks.focus && button("Show all actions", () => pick({ focus: undefined })),
      ];
      controls.main = button(spell ? "Don't respond (Space)" : (window?.pass ?? "Pass (Space)"), () => controls.primary?.(), guarded, "pass");
      break;
    }
    case "payManaCost": {
      const body = describe(input.presentation);
      controls.title = `Pay ${input.manaCost} for ${input.cardName}`;
      type Way = (typeof input.actions)[number];
      const text = (a: Way) =>
        a.type === "payLife" ? `Pay ${a.amount} life`
        : a.type === "undoMana" ? `Undo: tap ${name(a.cardId)}`
        : a.type === "activateManaAbility" && a.description !== name(a.cardId) ? `${name(a.cardId)}: ${brief(plain(a.description, name(a.cardId)))}`
        : `Tap ${name(a.cardId)}`;
      const act = (a: Way) => send({ type: "act", actionId: a.id });
      for (const a of input.actions) {
        if (a.type === "payLife") continue;
        const own = input.actions.filter((b) => b.type !== "payLife" && b.cardId === a.cardId);
        const ways = phone ? distinct(own as Way[], text) : own;
        controls.cards.set(a.cardId, () => (ways.length === 1 ? act(a) : pick({ focus: a.cardId })));
        controls.offers.set(a.cardId, distinct(own as Way[], text).map((b) => ({ label: text(b), run: () => act(b) })));
      }
      controls.primary = () => send({ type: "pay", auto: !input.canConfirmFromPool });
      // A land with one thing to do is clicked on the board. A land with a choice lists it once clicked.
      const listed = input.actions.filter((a) => a.type === "payLife" || (!tappable(a.cardId) && (picks.focus ? a.cardId === picks.focus : !byId.get(a.cardId)?.types.includes("Land"))));
      controls.body = [
        ...body,
        <p key="help">{click} your lands to pay, or a tapped one to take it back.</p>,
        ...distinct(listed, text).map((a) => button(text(a), () => act(a), false, a.id)),
        picks.focus && button("Back", () => pick({ focus: undefined })),
        input.cancellable && button("Cancel", () => send({ type: "cancel" })),
      ];
      controls.main = button(input.canConfirmFromPool ? "Confirm payment" : "Auto-pay", controls.primary);
      break;
    }
    case "chooseAttackers": {
      controls.title = "Choose attackers";
      const fallback = input.attackTargets.find((t) => t.kind === "player") ?? input.attackTargets[0];
      const targetName = (t: (typeof input.attackTargets)[number]) => (t.kind === "player" ? "Opponent" : name(t.id));
      const targetOf = (id: string) => {
        const option = input.attackers.find((a) => a.attackerId === id)!;
        const wanted = picks.assigned[id] ?? option.suggestedTargetId ?? fallback?.id;
        return wanted && option.validTargetIds.includes(wanted) ? wanted : option.validTargetIds[0]!;
      };
      const ids = [...new Set([...input.attackers.filter((a) => a.mustAttack).map((a) => a.attackerId), ...picks.ids])];
      controls.selected = new Set(ids);
      controls.lunging = controls.selected;
      const drop = (id: string) => {
        const { [id]: _, ...assigned } = picks.assigned;
        pick({ ids: toggle(picks.ids, id), assigned });
      };
      for (const { attackerId } of input.attackers) controls.cards.set(attackerId, () => drop(attackerId));
      const several = input.attackTargets.length > 1;
      /** Sends the attackers picked since the last time, or if there are none, all of them. */
      const aim = (target: string) => {
        const fresh = ids.filter((id) => !picks.assigned[id]);
        pick({ assigned: { ...picks.assigned, ...Object.fromEntries((fresh.length ? fresh : ids).map((id) => [id, target])) } });
      };
      if (several && ids.length) {
        for (const t of input.attackTargets) (t.kind === "player" ? controls.players : controls.cards).set(t.id, () => aim(t.id));
        for (const id of ids) {
          const at = input.attackTargets.find((t) => t.id === targetOf(id));
          if (at && at !== fallback) controls.badges.set(id, `at ${targetName(at)}`);
        }
      }
      controls.primary = () =>
        send({ type: "declareAttackers", assignments: ids.map((attackerId) => ({ attackerId, targetId: targetOf(attackerId) })) });
      const all = input.attackers.map((a) => a.attackerId);
      controls.body = [
        input.error && <p key="error" className="error">{input.error}</p>,
        <p key="help">{click} your creatures to attack with them.{several && ` To attack something else, pick them, then ${click.toLowerCase()} it.`}</p>,
        ...(several
          ? input.attackTargets.map((t) =>
              button(`All attack ${targetName(t)} (${ids.filter((id) => targetOf(id) === t.id).length} now)`, () => pick({ ids: all, assigned: Object.fromEntries(all.map((id) => [id, t.id])) }), false, t.id),
            )
          : [button("Attack with all", () => pick({ ids: all }))]),
      ];
      controls.main = button(ids.length ? `Attack with ${ids.length}` : "No attack", controls.primary, false, "confirm");
      break;
    }
    case "chooseBlockers": {
      controls.title = "Choose blockers";
      const blockerIds = new Set(input.attackers.flatMap((a) => a.validBlockerIds));
      for (const id of blockerIds) {
        controls.cards.set(id, () => {
          if (!picks.assigned[id]) return pick({ focus: picks.focus === id ? undefined : id });
          const { [id]: _, ...assigned } = picks.assigned;
          pick({ assigned, focus: undefined });
        });
      }
      const focus = picks.focus;
      for (const attacker of input.attackers) {
        if (focus && attacker.validBlockerIds.includes(focus)) {
          controls.cards.set(attacker.attackerId, () => pick({ assigned: { ...picks.assigned, [focus]: attacker.attackerId }, focus: undefined }));
        }
      }
      controls.selected = new Set(focus ? [focus] : []);
      const marked = letters(input.attackers.map((a) => a.attackerId), name);
      for (const [id, letter] of marked) controls.badges.set(id, letter);
      for (const [blocker, attacker] of Object.entries(picks.assigned)) controls.badges.set(blocker, `blocks ${name(attacker)} ${marked.get(attacker) ?? ""}`);
      const assignments = Object.entries(picks.assigned).map(([blockerId, attackerId]) => ({ blockerId, attackerId }));
      controls.blocks = assignments;
      controls.primary = () => send({ type: "declareBlockers", assignments });
      controls.body = [
        input.error && <p key="error" className="error">{input.error}</p>,
        <p key="help">{focus ? `Now ${click.toLowerCase()} the attacker ${name(focus)} should block.` : `${click} your creature, then the attacker it blocks.`}</p>,
        // Only what the board cannot show.
        <ul key="attackers">
          {input.attackers.filter((a) => a.mustBeBlocked || a.minBlockers > 1).map((a) => (
            <li key={a.attackerId}>
              {name(a.attackerId)} {marked.get(a.attackerId)}{a.mustBeBlocked && " must be blocked"}{a.minBlockers > 1 && ` needs ${a.minBlockers} blockers`}
            </li>
          ))}
        </ul>,
      ];
      controls.main = button(assignments.length ? `Confirm ${assignments.length} block(s)` : "No blocks", controls.primary, false, "confirm");
      break;
    }
    case "chooseCombatDamageAssignment": {
      const attacker = visibleCards(view).find((c) => c.id === input.attackerId);
      const receivers = [...input.blockerIds, ...(input.defenderId && !input.blockerIds.includes(input.defenderId) ? [input.defenderId] : [])];
      /** What it takes to destroy a blocker. */
      const lethal = (id: string) => {
        const c = visibleCards(view).find((x) => x.id === id);
        if (!c) return 0;
        return input.attackerHasDeathtouch ? 1 : Math.max(0, Number(c.toughness) - c.damage);
      };
      // To begin with, destroy blockers in turn and send the rest onward.
      let spare = input.totalDamage;
      const suggested = receivers.map((id, i) => {
        const amount = i === receivers.length - 1 ? spare : Math.min(spare, lethal(id));
        spare -= amount;
        return amount;
      });
      const amounts = receivers.map((id, i) => Number(picks.assigned[id] ?? suggested[i]));
      const left = input.totalDamage - amounts.reduce((a, b) => a + b, 0);
      // Trample: nothing gets past until every blocker has been dealt enough.
      const past = receivers.length > input.blockerIds.length && amounts[amounts.length - 1]! > 0;
      const short = past && input.blockerIds.some((id, i) => amounts[i]! < lethal(id));
      const set = (id: string, value: number) =>
        pick({ assigned: { ...Object.fromEntries(receivers.map((r, i) => [r, String(amounts[i])])), [id]: String(value) } });
      controls.title = `Assign ${input.totalDamage} damage from ${attacker?.identity.name ?? "your attacker"}`;
      controls.source = input.attackerId;
      controls.body = [
        <p key="help">{left ? `${left} still to assign.` : "All assigned."}</p>,
        short && <p key="short" className="error">Each blocker needs lethal damage before any can go past.</p>,
      ];
      controls.heading = controls.title;
      controls.dialog = (
        <div className="choices">
          {attacker && (
            <div className="assign attacker">
              <Card card={attacker} />
              <b>deals {input.totalDamage}</b>
            </div>
          )}
          {receivers.map((id, i) => {
            const c = visibleCards(view).find((x) => x.id === id);
            return (
              <div key={id} className="assign">
                {c && input.blockerIds.includes(id) ? <Card card={c} /> : <b>{c?.identity.name ?? nameOf(view, { kind: "player", id })}</b>}
                <div>
                  {button("−", () => set(id, amounts[i]! - 1), amounts[i]! <= 0, "less")}
                  <output>{amounts[i]}</output>
                  {button("+", () => set(id, amounts[i]! + 1), left <= 0, "more")}
                </div>
                {input.blockerIds.includes(id) && <small>{amounts[i]! >= lethal(id) ? "destroyed" : `${lethal(id)} to destroy`}</small>}
              </div>
            );
          })}
        </div>
      );
      controls.main = button(
        "Assign damage",
        () => send({ type: "combatDamageAssignmentDecision", assignments: receivers.map((assigneeId, i) => ({ assigneeId, damage: amounts[i]! })) }),
        left !== 0 || short,
      );
      break;
    }
    case "chooseBoardTargets": {
      const body = describe(input.presentation);
      const chosen = input.candidates.filter((c) => picks.ids.includes(c.id));
      for (const c of input.candidates) {
        const click = () => pick({ ids: toggle(picks.ids, c.id, input.maxTargets) });
        (c.kind === "player" ? controls.players : controls.cards).set(c.id, click);
      }
      // With one legal target for a spell, picking it is enough: paying for the spell can still be cancelled.
      const source = pending.prompt.sourceCard;
      const atOnce = input.cancellable && input.candidates.length === 1 && input.minTargets === 1 && input.maxTargets === 1 && Boolean(source?.manaCost) && byId.get(source!.id)?.zone !== "battlefield";
      if (atOnce) {
        const only = input.candidates[0]!;
        (only.kind === "player" ? controls.players : controls.cards).set(only.id, () => send({ type: "boardTargets", chosen: [only] }));
      }
      const state = (c: (typeof input.candidates)[number]) => {
        const card = c.kind === "player" ? undefined : byId.get(c.id);
        if (!card) return nameOf(view, c);
        const facts = [
          view.players.find((p) => p.id === card.controllerId)?.isHuman ? "yours" : "opponent's",
          card.zone !== "battlefield" && card.zone,
          card.tapped && "tapped",
          card.zone === "battlefield" && card.power != null && `${card.power}/${Number(card.toughness) - card.damage}`,
          card.attachedTo && `on ${name(card.attachedTo)}`,
        ];
        return `${card.identity.name} (${facts.filter(Boolean).join(", ")})`;
      };
      // With one to pick, those that read the same are one choice. With more, they are lettered to tell them apart.
      const single = input.maxTargets === 1;
      const marked = single ? new Map<(typeof input.candidates)[number], string>() : letters(input.candidates, state);
      for (const [c, letter] of marked) controls.badges.set(c.id, letter);
      const described = (c: (typeof input.candidates)[number]) => (marked.has(c) ? `${marked.get(c)}: ${state(c)}` : state(c));
      const rows = group(input.candidates, (c) => (single ? state(c) : c.id));
      const complete = chosen.length >= input.minTargets && chosen.length <= input.maxTargets;
      if (complete && chosen.length) controls.primary = () => send({ type: "boardTargets", chosen });
      controls.body = [
        ...body,
        <p key="help">Choose {input.minTargets === input.maxTargets ? input.minTargets : `${input.minTargets} to ${input.maxTargets}`}.</p>,
        ...rows.map((same) => {
          const c = same.find((x) => picks.ids.includes(x.id)) ?? same[0]!;
          return button(`${picks.ids.includes(c.id) ? "✓ " : ""}${described(c)}`, () => (atOnce ? send({ type: "boardTargets", chosen: [c] }) : pick({ ids: toggle(picks.ids, c.id, input.maxTargets) })), false, `${c.kind}-${c.id}`);
        }),
        input.cancellable && button(decline() ?? "Cancel", () => send({ type: "cancel" }), false, "cancel"),
      ];
      // Having picked some already, picking no more is not a slip.
      const confirm = () => confirmButton(button, picks, pick, { empty: !chosen.length && !input.chosenTargets && input.candidates.length > 0, send: () => send({ type: "boardTargets", chosen }), disabled: !complete });
      controls.main = atOnce ? undefined : confirm();
      const heaped = input.candidates.flatMap((c) => {
        const card = c.kind === "player" ? undefined : byId.get(c.id);
        return card && (card.zone === "graveyard" || card.zone === "exile") ? [card] : [];
      });
      if (heaped.length && heaped.length === input.candidates.length) {
        controls.heading = `${pending.prompt.sourceCard?.identity.name}: choose ${input.minTargets === input.maxTargets ? input.minTargets : `${input.minTargets} to ${input.maxTargets}`} from a ${heaped[0]!.zone}`;
        controls.dialog = (
          <>
            <div className="choices">
              {heaped.map((c) => <Card key={c.id} card={c} selected={picks.ids.includes(c.id)} onClick={controls.cards.get(c.id)} badge={view.players.find((p) => p.id === c.ownerId)?.isHuman ? undefined : "opponent's"} />)}
            </div>
            <div className="confirm">{confirm()}</div>
          </>
        );
      }
      break;
    }
    case "chooseBoolean":
      const [yes, no] = answers(input.confirmLabel, input.denyLabel, `${input.presentation.title} ${input.presentation.description ?? ""} ${pending.prompt.sourceAbilityText ?? ""}`);
      controls.body = [
        ...describe(input.presentation),
        button(no, () => send({ type: "decision", value: false }), false, "no"),
      ];
      controls.main = button(yes, () => send({ type: "decision", value: true }), false, "yes");
      break;
    case "chooseCards": {
      if (picks.ids.length && picks.ids.length >= input.min && picks.ids.length <= input.max) {
        controls.primary = () => send({ type: "chooseCardsDecision", chosenCardIds: picks.ids });
      }
      // Everything being looked through is shown, with what can be taken first and lit up.
      // Without a reveal to go by, that is the pile the cards are in.
      const ids = new Set(input.cards.map((c) => c.id));
      const pile = view.zones
        .filter((z) => z.zone === "hand" || z.zone === "graveyard" || z.zone === "exile")
        .map((z) => z.cards.filter((c) => c.visibility === "visible") as CardDto[])
        .find((cards) => input.cards.every((c) => cards.some((other) => other.id === c.id)));
      const others = (pending.looked ?? pile ?? []).filter((c) => !ids.has(c.id));
      controls.body = [...describe(input.presentation)];
      const station = `${input.presentation.title} ${input.presentation.description ?? ""}`.includes("Tap for cost") && /station/i.test(pending.prompt.sourceAbilityText ?? "");
      if (station) controls.title = "Tap a creature to station: its power is added";
      controls.body = [
        controls.body,
        <p key="help">{station ? "Choose 1." : `Choose ${input.min === input.max ? input.min : `${input.min} to ${input.max}`}.`}</p>,
      ];
      const chosenIds = picks.ids.filter((id) => ids.has(id));
      if (input.cards.every((c) => byId.get(c.id)?.zone === "battlefield")) {
        for (const c of input.cards) controls.cards.set(c.id, () => pick({ ids: toggle(picks.ids, c.id, input.max) }));
        // Crew, saddle and the like ask for an amount of power.
        const need = Number(`${input.presentation.title} ${input.presentation.description ?? ""}`.match(/total power (\d+)/)?.[1] ?? 0);
        const power = chosenIds.reduce((sum, id) => sum + Math.max(0, Number(byId.get(id)?.power ?? 0)), 0);
        const short = need > 0 && power < need;
        // Where power is what counts, how many to choose is beside the point.
        controls.body = station ? [<p key="help">Choose 1.</p>, <p key="board">{click} it on the board.</p>] : need > 0 ? [describe(input.presentation), <p key="board">{click} them on the board.</p>, <p key="power" className="power">Power {power} of {need} needed</p>] : [controls.body, <p key="board">{click} them on the board.</p>];
        const answer = () => send({ type: "chooseCardsDecision", chosenCardIds: chosenIds });
        // Choosing none turns the cost down, so the button says that.
        const turnDown = !chosenIds.length && input.min === 0 ? decline() ?? (station || need > 0 ? "Cancel" : undefined) : undefined;
        controls.main = turnDown
          ? button(turnDown, answer, false, "confirm")
          : confirmButton(button, picks, pick, { empty: !chosenIds.length, send: answer, disabled: short || chosenIds.length < input.min });
        controls.primary = !short && chosenIds.length && chosenIds.length >= input.min ? answer : undefined;
        break;
      }
      const sought = [pending.prompt.sourceAbilityText, pending.prompt.sourceCard?.text].join("\n").match(/search your library for ([^,.]*?cards?)\b/i)?.[1];
      if (fromHand(input.cards, input.max)) {
        controls.body = [controls.body, <p key="hand">{click} in your hand.</p>];
        controls.main = confirmButton(button, picks, pick, { empty: !chosenIds.length, send: () => send({ type: "chooseCardsDecision", chosenCardIds: chosenIds }), disabled: chosenIds.length < input.min || chosenIds.length > input.max });
        break;
      }
      controls.heading = (sought && /library/i.test(input.presentation.description ?? "") ? `Search your library for ${sought}` : plain(input.presentation.description || input.presentation.title));
      controls.dialog = chooser(byName(input.cards), input.max, byName(others));
      controls.main = confirmButton(button, picks, pick, { empty: !picks.ids.length && input.cards.length > 0, send: () => send({ type: "chooseCardsDecision", chosenCardIds: picks.ids }), disabled: picks.ids.length < input.min || picks.ids.length > input.max });
      break;
    }
    case "revealCards":
      controls.primary = () => send({ type: "revealCardsAcknowledged" });
      controls.body = [
        ...describe(input.presentation),
      ];
      controls.dialog = <div className="choices">{input.cards.map((c) => <Card key={c.id} card={c} />)}</div>;
      controls.main = button("OK", controls.primary);
      break;
    default:
      controls.self = pending.prompt.sourceCard?.identity.name;
      choiceControls(controls, input, picks, pick, send, button, rank);
  }
  // Say who is asking: a triggered ability is not on the stack while its targets are chosen.
  const { sourceCard, sourceAbilityText } = pending.prompt;
  if (sourceCard && (input.type === "chooseBoardTargets" || input.type === "chooseBoolean" || input.type === "chooseCards" || input.type === "chooseFromSelection" || input.type === "chooseColor" || input.type === "chooseNumber")) {
    controls.source = sourceCard.id;
    // The engine often titles a choice with nothing but the card's name.
    const asks = input.type === "chooseBoardTargets" ? "choose targets" : controls.title === sourceCard.identity.name ? "choose" : controls.title;
    controls.title = `${sourceCard.identity.name}: ${asks}`;
    controls.body = [
      <div key="source" className="source-ability">
        <Card card={sourceCard} />
        <p><Symbols text={plain(sourceAbilityText || sourceCard.text)} /></p>
      </div>,
      controls.body,
    ];
  }
  return controls;
}
