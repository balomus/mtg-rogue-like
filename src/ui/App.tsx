import type { CardDto, CardView, GameViewDto, PlayerDto, PromptOutput, TargetRef, ZoneKind } from "@manabrew/protocol";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Card } from "./Card";
import { noAttack, update, useMatch, visibleCards, type Pending, type State } from "./store";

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
  /** Cards on the board that can be clicked right now. */
  cards: Map<string, () => void>;
  players: Map<string, () => void>;
  selected: Set<string>;
  /** What the space bar does. Left out where a stray press would decide something. */
  primary?: () => void;
  badges: Map<string, string>;
}

export function App() {
  const match = useMatch();
  const [stored, setPicks] = useState<Picks>({ number: 0, ids: [], assigned: {} });
  const { view, pending, result, error } = match;
  const keys = useRef<{ primary?: () => void; endTurn?: () => void }>({});
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key !== " " && event.key !== "Enter") return;
      if (event.target instanceof HTMLSelectElement) return;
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
  if (error) return <p className="loading">Could not start the match: {error}</p>;
  if (!view) return <p className="loading">{result ? <Result result={result} /> : "Loading the engine…"}</p>;

  const number = pending?.number ?? 0;
  const picks = stored.number === number ? stored : { number, ids: [], assigned: {} };
  const controls = buildControls(view, pending, match.guarded, picks, (change) => setPicks({ ...picks, ...change }));
  const me = view.players.find((p) => p.isHuman)!;
  const endTurn = endTurnOf(view, me.id, pending);
  keys.current = { primary: controls.primary, endTurn };
  const them = view.players.find((p) => !p.isHuman)!;
  const zone = (kind: ZoneKind, owner: PlayerDto) => view.zones.find((z) => z.zone === kind && z.ownerId === owner.id);
  const card = (c: CardView | CardDto) => (
    <Card key={c.id} card={c} onClick={controls.cards.get(c.id)} selected={controls.selected.has(c.id)} badge={controls.badges.get(c.id)} />
  );
  const battlefield = (player: PlayerDto) => {
    const mine = view.zones
      .flatMap((z) => (z.zone === "battlefield" ? z.cards : []))
      .filter((c) => c.visibility === "visible" && c.controllerId === player.id) as CardDto[];
    const lands = mine.filter((c) => c.types.includes("Land") && !c.types.includes("Creature"));
    const rows = [mine.filter((c) => !lands.includes(c)), lands];
    if (player === them) rows.reverse();
    return rows.map((row, i) => (
      <div key={i} className="row">{row.map(card)}</div>
    ));
  };
  const playerBar = (player: PlayerDto) => {
    const click = controls.players.get(player.id);
    const pool = Object.entries(player.manaPool).filter(([, n]) => n);
    return (
      <div className={`player ${view.activePlayerId === player.id ? "active" : ""}`}>
        <button type="button" className={`life ${click ? "clickable" : ""} ${controls.selected.has(player.id) ? "selected" : ""}`} onClick={click}>
          {player.isHuman ? "You" : "Opponent"}: {player.life} life
        </button>
        <span>Hand {zone("hand", player)?.count ?? 0}</span>
        <span>Library {zone("library", player)?.count ?? 0}</span>
        {(["graveyard", "exile"] as const).map((kind) => (
          <details key={kind}>
            <summary>{kind} {zone(kind, player)?.count ?? 0}</summary>
            <div className="pile">{zone(kind, player)?.cards.map(card)}</div>
          </details>
        ))}
        {pool.length > 0 && <span>Mana {pool.map(([color, n]) => `${n}${color}`).join(" ")}</span>}
        {Object.entries(player.counters).map(([name, n]) => <span key={name}>{n} {name}</span>)}
      </div>
    );
  };

  return (
    <div className="match">
      {match.banner.length > 0 && <Banner events={match.banner} images={match.images} />}
      <main>
        {playerBar(them)}
        <div className="row hand">{zone("hand", them)?.cards.map(card)}</div>
        <section className="side">{battlefield(them)}</section>
        <section className="side mine">{battlefield(me)}</section>
        {playerBar(me)}
        <div className="row hand">{zone("hand", me)?.cards.map(card)}</div>
      </main>
      <aside>
        <div className="step">
          Turn {view.turn} · {view.step} · {view.activePlayerId === me.id ? "your turn" : "opponent's turn"}
        </div>
        {match.notice && (
          <button type="button" className="notice" onClick={() => update({ notice: undefined })}>{match.notice}</button>
        )}
        {result ? (
          <Result result={result} />
        ) : (
          <div className="prompt">
            {match.recent.length > 0 && (
              <ul className="recent">{match.recent.map((line, i) => <li key={i}>{line}</li>)}</ul>
            )}
            <h2>{controls.title}</h2>
            {controls.body}
            {endTurn && <button type="button" onClick={endTurn}>End turn (Enter)</button>}
          </div>
        )}
        <label className="toggle">
          <input type="checkbox" checked={match.fullControl} onChange={(e) => update({ fullControl: e.target.checked })} /> Full control (stop everywhere)
        </label>
        <h3>Stack</h3>
        <ol className="stack">
          {[...view.stack].map((spell) => (
            <li key={spell.id}>
              {spell.sourceCard && card(spell.sourceCard)}
              <div>
                <b>{spell.identity?.name || spell.sourceCard?.identity.name}</b> ({spell.controllerId === me.id ? "yours" : "opponent's"})
                <p>{spell.text}</p>
                {spell.targets.length > 0 && <p>Targets: {spell.targets.map((t) => nameOf(view, t)).join(", ")}</p>}
                {controls.cards.has(spell.id) && <button type="button" onClick={controls.cards.get(spell.id)}>Target this</button>}
              </div>
            </li>
          ))}
        </ol>
        <h3>Log</h3>
        <ul className="log">
          {match.log.map((line, i) => <li key={i}>{line}</li>).reverse()}
        </ul>
      </aside>
    </div>
  );
}

/** What just happened, over the middle of the board. */
function Banner({ events, images }: { events: State["banner"]; images: State["images"] }) {
  const image = events.map((e) => e.card && images.get(e.card)).find(Boolean);
  return (
    <div className="banner">
      {image && <img src={image} crossOrigin="anonymous" alt="" />}
      {events.map((e, i) => <p key={i}>{e.text}</p>)}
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

function Result({ result }: { result: NonNullable<State["result"]> }) {
  return (
    <div className="prompt">
      <h2>{result.outcome === "won" ? "You won" : result.outcome === "lost" ? "You lost" : "The match failed"}</h2>
      {result.outcome === "failed" && (
        <>
          <p>{result.reason}</p>
          <pre>{result.log.join("\n")}</pre>
        </>
      )}
      {result.unsupportedCards.length > 0 && <p>Blank cards: {result.unsupportedCards.join(", ")}</p>}
      <button type="button" onClick={() => location.reload()}>Play again</button>
    </div>
  );
}

function nameOf(view: GameViewDto, target: Pick<TargetRef, "kind" | "id">): string {
  if (target.kind === "player") return view.players.find((p) => p.id === target.id)?.isHuman ? "You" : "Opponent";
  const card = visibleCards(view).find((c) => c.id === target.id);
  if (card) return `${card.identity.name}${card.zone === "battlefield" ? "" : ` (${card.zone ?? "card"})`}`;
  const spell = view.stack.find((s) => s.id === target.id || s.sourceId === target.id);
  return spell?.identity?.name || spell?.sourceCard?.identity.name || target.id;
}

const toggle = (ids: string[], id: string, max = Infinity) =>
  ids.includes(id) ? ids.filter((x) => x !== id) : max === 1 ? [id] : ids.length < max ? [...ids, id] : ids;

function buildControls(view: GameViewDto, pending: Pending | undefined, guarded: boolean, picks: Picks, pick: (change: Partial<Picks>) => void): Controls {
  const controls: Controls = { title: "Waiting for the opponent…", cards: new Map(), players: new Map(), selected: new Set(picks.ids), badges: new Map() };
  if (!pending) return controls;
  const { input } = pending.prompt;
  const send = (output: object) => pending.answer({ type: input.type, output } as PromptOutput);
  const button = (label: string, onClick: () => void, disabled = false, key = label) => (
    <button type="button" key={key} disabled={disabled} onClick={onClick}>{label}</button>
  );
  const name = (id: string) => nameOf(view, { kind: "card", id });
  const chooser = (cards: CardDto[], max: number) => (
    <div className="choices">
      {cards.map((c) => (
        <Card key={c.id} card={c} selected={picks.ids.includes(c.id)} onClick={() => pick({ ids: toggle(picks.ids, c.id, max) })} />
      ))}
    </div>
  );
  const describe = (p: { title: string; description?: string; text?: string }) => {
    controls.title = p.title;
    return [p.description, p.text].filter(Boolean).map((t) => <p key={t}>{t}</p>);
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
      controls.body = [
        button("Keep", () => send({ type: "mulliganDecision", keep: true })),
        button("Mulligan", () => send({ type: "mulliganDecision", keep: false })),
      ];
      break;
    case "mulliganPutBack":
      controls.title = `Put ${input.count} on the bottom`;
      if (picks.ids.length === input.count) controls.primary = () => send({ type: "mulliganPutBackDecision", cardIds: picks.ids });
      controls.body = [
        <div key="cards">{chooser(input.cards, input.count)}</div>,
        button("Confirm", () => send({ type: "mulliganPutBackDecision", cardIds: picks.ids }), picks.ids.length !== input.count),
      ];
      break;
    case "chooseAction": {
      controls.title = "Your move";
      const label = (a: (typeof input.actions)[number]) =>
        a.type === "cast" ? a.label || `Cast ${name(a.cardId)}` : a.type === "activateAbility" ? `${name(a.cardId)}: ${a.description}` : `Undo mana: ${name(a.cardId)}`;
      const act = (actionId: string) => send({ type: "act", actionId });
      for (const action of input.actions) {
        const own = input.actions.filter((a) => a.cardId === action.cardId);
        controls.cards.set(action.cardId, () => (own.length === 1 ? act(action.id) : pick({ focus: action.cardId })));
      }
      const spell = view.stack.find((s) => s.id === pending.respondTo);
      if (spell) controls.title = `Respond to ${spell.identity?.name || spell.sourceCard?.identity.name}?`;
      if (!guarded) controls.primary = () => send({ type: "pass", exhaustStack: false });
      const shown = picks.focus ? input.actions.filter((a) => a.cardId === picks.focus) : input.actions;
      controls.body = [
        spell && <p key="spell">{spell.text}</p>,
        spell && spell.targets.length > 0 && <p key="targets" className="error">Targets: {spell.targets.map((t) => nameOf(view, t)).join(", ")}</p>,
        button(spell ? "Don't respond (Space)" : "Pass (Space)", () => controls.primary?.(), guarded, "pass"),
        ...shown.map((a) => button(label(a), () => act(a.id), false, a.id)),
        picks.focus && button("Show all actions", () => pick({ focus: undefined })),
      ];
      break;
    }
    case "payManaCost": {
      const body = describe(input.presentation);
      controls.title = `Pay ${input.manaCost} for ${input.cardName}`;
      for (const a of input.actions) {
        if (a.type !== "payLife") controls.cards.set(a.cardId, () => send({ type: "act", actionId: a.id }));
      }
      controls.primary = () => send({ type: "pay", auto: !input.canConfirmFromPool });
      controls.body = [
        ...body,
        button(input.canConfirmFromPool ? "Confirm payment" : "Auto-pay", controls.primary),
        ...input.actions.map((a) => {
          const text = a.type === "payLife" ? `Pay ${a.amount} life` : a.type === "activateManaAbility" ? `${name(a.cardId)}: ${a.description}` : `${a.type}: ${name(a.cardId)}`;
          return button(text, () => send({ type: "act", actionId: a.id }), false, a.id);
        }),
        input.cancellable && button("Cancel", () => send({ type: "cancel" })),
      ];
      break;
    }
    case "chooseAttackers": {
      controls.title = "Choose attackers";
      const fallback = input.attackTargets.find((t) => t.kind === "player") ?? input.attackTargets[0];
      const targetOf = (id: string) => {
        const option = input.attackers.find((a) => a.attackerId === id)!;
        const wanted = picks.assigned[id] ?? option.suggestedTargetId ?? fallback?.id;
        return wanted && option.validTargetIds.includes(wanted) ? wanted : option.validTargetIds[0]!;
      };
      const ids = [...new Set([...input.attackers.filter((a) => a.mustAttack).map((a) => a.attackerId), ...picks.ids])];
      controls.selected = new Set(ids);
      for (const { attackerId } of input.attackers) controls.cards.set(attackerId, () => pick({ ids: toggle(picks.ids, attackerId) }));
      controls.primary = () =>
        send({ type: "declareAttackers", assignments: ids.map((attackerId) => ({ attackerId, targetId: targetOf(attackerId) })) });
      controls.body = [
        input.error && <p key="error" className="error">{input.error}</p>,
        <p key="help">Click your creatures to attack with them.</p>,
        input.attackTargets.length > 1 &&
          ids.map((id) => (
            <label key={id}>
              {name(id)} attacks{" "}
              <select value={targetOf(id)} onChange={(e) => pick({ assigned: { ...picks.assigned, [id]: e.target.value } })}>
                {input.attackTargets.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </label>
          )),
        button("Attack with all", () => pick({ ids: input.attackers.map((a) => a.attackerId) })),
        button(ids.length ? `Attack with ${ids.length}` : "No attack", controls.primary, false, "confirm"),
      ];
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
      for (const [blocker, attacker] of Object.entries(picks.assigned)) controls.badges.set(blocker, `blocks ${name(attacker)}`);
      const assignments = Object.entries(picks.assigned).map(([blockerId, attackerId]) => ({ blockerId, attackerId }));
      controls.primary = () => send({ type: "declareBlockers", assignments });
      controls.body = [
        input.error && <p key="error" className="error">{input.error}</p>,
        <p key="help">{focus ? `Now click the attacker ${name(focus)} should block.` : "Click your creature, then the attacker it blocks."}</p>,
        <ul key="attackers">
          {input.attackers.map((a) => (
            <li key={a.attackerId}>
              {name(a.attackerId)} is attacking{a.mustBeBlocked && " (must be blocked)"}{a.minBlockers > 1 && ` (needs ${a.minBlockers} blockers)`}
            </li>
          ))}
        </ul>,
        button(assignments.length ? `Confirm ${assignments.length} block(s)` : "No blocks", controls.primary, false, "confirm"),
      ];
      break;
    }
    case "chooseBoardTargets": {
      const body = describe(input.presentation);
      const chosen = input.candidates.filter((c) => picks.ids.includes(c.id));
      for (const c of input.candidates) {
        const click = () => pick({ ids: toggle(picks.ids, c.id, input.maxTargets) });
        (c.kind === "player" ? controls.players : controls.cards).set(c.id, click);
      }
      const complete = chosen.length >= input.minTargets && chosen.length <= input.maxTargets;
      if (complete && chosen.length) controls.primary = () => send({ type: "boardTargets", chosen });
      controls.body = [
        ...body,
        <p key="help">Choose {input.minTargets === input.maxTargets ? input.minTargets : `${input.minTargets} to ${input.maxTargets}`}.</p>,
        ...input.candidates.map((c) =>
          button(`${picks.ids.includes(c.id) ? "✓ " : ""}${nameOf(view, c)}`, () => pick({ ids: toggle(picks.ids, c.id, input.maxTargets) }), false, `${c.kind}-${c.id}`),
        ),
        button("Confirm", () => send({ type: "boardTargets", chosen }), !complete),
        input.cancellable && button("Cancel", () => send({ type: "cancel" })),
      ];
      break;
    }
    case "chooseBoolean":
      controls.body = [
        ...describe(input.presentation),
        button(input.confirmLabel || "Yes", () => send({ type: "decision", value: true }), false, "yes"),
        button(input.denyLabel || "No", () => send({ type: "decision", value: false }), false, "no"),
      ];
      break;
    case "chooseCards":
      if (picks.ids.length && picks.ids.length >= input.min && picks.ids.length <= input.max) {
        controls.primary = () => send({ type: "chooseCardsDecision", chosenCardIds: picks.ids });
      }
      controls.body = [
        ...describe(input.presentation),
        <p key="help">Choose {input.min === input.max ? input.min : `${input.min} to ${input.max}`}.</p>,
        <div key="cards">{chooser(input.cards, input.max)}</div>,
        button("Confirm", () => send({ type: "chooseCardsDecision", chosenCardIds: picks.ids }), picks.ids.length < input.min || picks.ids.length > input.max),
      ];
      break;
    case "revealCards":
      controls.primary = () => send({ type: "revealCardsAcknowledged" });
      controls.body = [
        ...describe(input.presentation),
        <div key="cards" className="choices">{input.cards.map((c) => <Card key={c.id} card={c} />)}</div>,
        button("OK", controls.primary),
      ];
      break;
  }
  return controls;
}
