// Controls for the prompts that ask for a number, a colour, an option or an order.
import type { CardDto, Prompt, ScryDestination } from "@manabrew/protocol";
import type { ReactNode } from "react";
import { Back } from "./Back";
import { Card } from "./Card";
import { PileChoice } from "./PileChoice";
import type { Rank } from "./likely";
import { isPile } from "./pileLabels";
import { optionalCost, plain } from "./words";
import { Symbols } from "./Symbols";

export interface ChoicePicks {
  ids: string[];
  assigned: Record<string, string>;
}

export interface ChoiceControls {
  title: string;
  body?: ReactNode;
  main?: ReactNode;
  dialog?: ReactNode;
  primary?: () => void;
  /** The card asking, which the engine's text may only call "CARDNAME". */
  self?: string;
}

export type Button = (label: string, onClick: () => void, disabled?: boolean, key?: string) => ReactNode;

/** The button that sends a choice. Choosing nothing, when something could have been chosen, is asked about first. */
export function confirmButton(
  button: Button,
  picks: ChoicePicks,
  pick: (change: Partial<ChoicePicks>) => void,
  { label = "Confirm", empty, send, disabled = false }: { label?: string; empty: boolean; send: () => void; disabled?: boolean },
): ReactNode {
  const ask = (asking: string) => pick({ assigned: { ...picks.assigned, asking } });
  if (!empty || !picks.assigned.asking) return button(label, empty ? () => ask("yes") : send, disabled, "confirm");
  return [<p key="asking">Choose none?</p>, button("Go back", () => ask(""), false, "back"), button("Choose none", send, false, "confirm")];
}

interface Option {
  label: string;
  weight: number;
  canRepeat: boolean;
}

const COLORS: Record<string, string> = { white: "W", blue: "U", black: "B", red: "R", green: "G", colorless: "C" };
const ZONES: Record<ScryDestination, string> = {
  libraryTop: "Top of library",
  libraryBottom: "Bottom of library",
  graveyard: "Graveyard",
  exile: "Exile",
  hand: "Hand",
};
const ORDINALS = ["1st", "2nd", "3rd"];

/** A library seen from the side: what is on the left is drawn first. */
const Library = ({ children }: { children: ReactNode }) => (
  <div className="library-strip">
    <b className="end">◀ TOP</b>
    {children}
    <b className="end">BOTTOM ▶</b>
  </div>
);

const COUNTERS: Record<string, string> = { P1P1: "+1/+1 counter", M1M1: "-1/-1 counter" };

const move = <T,>(list: T[], from: number, to: number) => {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

export function choiceControls(
  controls: ChoiceControls,
  input: Prompt["input"],
  picks: ChoicePicks,
  pick: (change: Partial<ChoicePicks>) => void,
  send: (output: object) => void,
  button: Button,
  rank: Rank = () => 0,
) {
  const about = (p: { title: string; description?: string; text?: string }) => {
    controls.title = p.title;
    return [p.description, p.text].filter(Boolean).map((t) => <p key={t}><Symbols text={plain(t!, controls.self)} /></p>);
  };

  /** Picks worth between `min` and `max`, answered with the index of each, repeats and all. */
  const choose = (options: Option[], min: number, max: number, answer: (chosen: number[]) => void) => {
    // Too many to read: a box to search them, with what the deck is about first.
    if (max === 1 && min === 1 && options.length > 20) return search(options, (i) => answer([i]));
    // A cost that may be paid or left is a yes or no.
    const cost = options.length === 1 && min === 0 && max === 1 ? optionalCost(options[0]!.label) : undefined;
    if (cost) {
      controls.title = `${cost.use}?`;
      controls.main = button("Don't", () => answer([]), false, "none");
      return [cost.detail && <p key="cost"><Symbols text={plain(cost.detail, controls.self)} /></p>, button(cost.use, () => answer([0]), false, "use")];
    }
    // With one pick to make, clicking it is the answer.
    if (max === 1 && options.every((o) => o.weight <= 1)) {
      if (min === 0) controls.main = confirmButton(button, picks, pick, { label: "None", empty: options.length > 0, send: () => answer([]) });
      return options.map((o, i) => button(plain(o.label, controls.self), () => answer([i]), false, `option-${i}`));
    }
    const counts = options.map((_, i) => Number(picks.assigned[i] ?? 0));
    const total = options.reduce((sum, o, i) => sum + counts[i]! * (o.weight || 1), 0);
    const set = (i: number, count: number) => pick({ assigned: { ...picks.assigned, [i]: String(count) } });
    const confirm = () => answer(counts.flatMap((count, i) => Array<number>(count).fill(i)));
    const complete = total >= min && total <= max;
    if (complete && total) controls.primary = confirm;
    controls.main = confirmButton(button, picks, pick, { empty: !total && options.length > 0, send: confirm, disabled: !complete });
    return [
      <p key="help">Choose {min === max ? min : `${min} to ${max}`}. Chosen: {total}.</p>,
      ...options.map((o, i) => (
        <div key={i} className="tally">
          <span><Symbols text={plain(o.label, controls.self)} /></span>
          {button("−", () => set(i, counts[i]! - 1), counts[i] === 0, "less")}
          <output>{counts[i]}</output>
          {button("+", () => set(i, counts[i]! + 1), total + (o.weight || 1) > max || (!o.canRepeat && counts[i]! > 0), "more")}
        </div>
      )),
    ];
  };

  const search = (options: Option[], answer: (i: number) => void) => {
    const typed = (picks.assigned.search ?? "").trim().toLowerCase();
    const all = options.map((o, i) => ({ label: o.label, i })).sort((a, b) => a.label.localeCompare(b.label));
    // What starts with the typed letters comes before what only contains them.
    const starts = (label: string) => Number(label.toLowerCase().startsWith(typed));
    const found = all.filter((o) => o.label.toLowerCase().includes(typed)).sort((a, b) => starts(b.label) - starts(a.label));
    const likely = found.filter((o) => rank(o.label) > 0).sort((a, b) => starts(b.label) - starts(a.label) || rank(b.label) - rank(a.label)).slice(0, 8);
    const list = (items: typeof found) => <div className="options">{items.map((o) => button(o.label, () => answer(o.i), false, `option-${o.i}`))}</div>;
    return (
      <div key="search" className="search">
        <input
          type="search"
          autoFocus
          placeholder="Type to search"
          value={picks.assigned.search ?? ""}
          onChange={(e) => pick({ assigned: { search: e.target.value } })}
          onKeyDown={(e) => {
            const first = likely[0] ?? found[0];
            if (e.key === "Enter" && typed && first) answer(first.i);
          }}
        />
        <div className="found">
          {likely.length > 0 && <h3>In your deck</h3>}
          {likely.length > 0 && list(likely)}
          <h3>{typed ? "Matches" : "All"}</h3>
          {found.length ? list(found) : <p>Nothing matches.</p>}
        </div>
      </div>
    );
  };

  /** Cards in a row, moved left and right. */
  const lineUp = (cards: { id: string; card: CardDto; note?: string }[], set: (ids: string[]) => void, extra?: (id: string) => ReactNode) => {
    const ids = cards.map((c) => c.id);
    return (
      <div className="choices">
        {cards.map(({ id, card, note }, i) => (
          <div key={id} className="assign">
            <Card card={card} />
            {note && <p><Symbols text={note} /></p>}
            {cards.length > 1 && (
              <div>
                {button("◀", () => set(move(ids, i, i - 1)), i === 0, "left")}
                {button("▶", () => set(move(ids, i, i + 1)), i === cards.length - 1, "right")}
              </div>
            )}
            {extra?.(id)}
          </div>
        ))}
      </div>
    );
  };
  /** The order picked so far, or the given one. */
  const ordered = (ids: string[]) => (picks.ids.length === ids.length ? picks.ids : ids);
  const confirmWith = (output: object) => {
    controls.primary = () => send(output);
    controls.main = button("Confirm", controls.primary, false, "confirm");
  };

  switch (input.type) {
    case "diceRolled":
      controls.body = [
        ...about(input.presentation),
        <ul key="rolls">
          {input.rolls.map((roll, i) => (
            <li key={i}>
              {roll.label ?? "Roll"}: <b>{roll.finalResults.join(", ")}</b>
              {roll.round > 0 && ` (reroll ${roll.round})`}
              {roll.highlighted && " — highest"}
            </li>
          ))}
        </ul>,
      ];
      controls.primary = () => send({ type: "diceRolledAcknowledged" });
      controls.main = button("OK", controls.primary);
      break;
    case "chooseFromSelection": {
      const body = about(input.presentation);
      if (controls.title === "Choose a Creature") controls.title = "Choose a creature type";
      if (input.options.length && input.options.every((o) => isPile(o.label))) {
        controls.body = body;
        controls.dialog = <PileChoice labels={input.options.map((o) => o.label)} onPick={(at) => send({ type: "selectionDecision", chosenIndices: [at] })} />;
        break;
      }
      const options = input.options.map((o) => ({ ...o, label: COUNTERS[o.label] ?? o.label }));
      controls.body = [...body, choose(options, input.minTotal, input.maxTotal, (chosenIndices) => send({ type: "selectionDecision", chosenIndices }))];
      break;
    }
    case "chooseColor": {
      about(input.presentation);
      controls.title = input.amount === 1 ? "Choose a colour" : `Choose ${input.amount} colours`;
      const options = input.validColors.map((color) => {
        const code = COLORS[color.toLowerCase()];
        return { label: code ? `{${code}} ${color}` : color, weight: 1, canRepeat: input.repeatAllowed };
      });
      controls.body = choose(options, input.amount, input.amount, (chosen) => {
        const chosenColors: Record<string, number> = {};
        for (const i of chosen) chosenColors[input.validColors[i]!] = (chosenColors[input.validColors[i]!] ?? 0) + 1;
        send({ type: "colorDecision", chosenColors });
      });
      break;
    }
    case "chooseNumber": {
      const body = about(input.presentation);
      const answer = (chosenNumber: number) => send({ type: "numberDecision", chosenNumber });
      if (input.max - input.min <= 20) {
        controls.body = [
          ...body,
          <div key="numbers" className="numbers">
            {Array.from({ length: input.max - input.min + 1 }, (_, i) => input.min + i).map((n) => button(String(n), () => answer(n)))}
          </div>,
        ];
        break;
      }
      const typed = Number(picks.assigned.number ?? input.min);
      const valid = Number.isInteger(typed) && typed >= input.min && typed <= input.max;
      controls.body = [
        ...body,
        <label key="number">
          {input.min} to {input.max}{" "}
          <input type="number" min={input.min} max={input.max} value={typed} onChange={(e) => pick({ assigned: { number: e.target.value } })} />
        </label>,
      ];
      controls.main = button("Confirm", () => answer(typed), !valid, "confirm");
      break;
    }
    case "scry": {
      const byId = new Map(input.cards.map((c) => [c.id, c]));
      const order = ordered(input.cards.map((c) => c.id));
      const zoneOf = (id: string) => Number(picks.assigned[id] ?? 0);
      const zones = input.zones.map((_, i) => order.filter((id) => zoneOf(id) === i));
      controls.body = [...about(input.presentation), <p key="help">Left is the top of your library, right is the bottom.</p>];
      const move_ = (id: string, to: number) => pick({ ids: order, assigned: { ...picks.assigned, [id]: String(to) } });
      /** A place a card can go, so it is plain where each one is headed. */
      const column = (at: number) => {
        const zone = input.zones[at]!;
        return (
          <section key={zone} className={zone}>
            <h3>{ZONES[zone]}</h3>
            {lineUp(
              zones[at]!.map((id, i) => ({ id, card: byId.get(id)!, note: zone === "libraryTop" ? `Draw ${ORDINALS[i] ?? `${i + 1}th`}` : undefined })),
              // The other zones keep their order behind this one.
              (ids) => pick({ ids: [...ids, ...order.filter((id) => !ids.includes(id))] }),
              (id) => input.zones.map((other, to) => (to === at ? null : button(`To ${ZONES[other].toLowerCase()}`, () => move_(id, to), false, other))),
            )}
            {!zones[at]!.length && <p className="none">Nothing</p>}
          </section>
        );
      };
      const top = input.zones.indexOf("libraryTop");
      const bottom = input.zones.indexOf("libraryBottom");
      controls.dialog = (
        <div className="scry">
          <Library>
            {top >= 0 && column(top)}
            <div className="rest">
              <Back />
              The rest of your library
            </div>
            {bottom >= 0 && column(bottom)}
          </Library>
          {input.zones.map((_, at) => (at === top || at === bottom ? null : column(at)))}
        </div>
      );
      confirmWith({ type: "scryDecision", zoneCardIds: zones });
      break;
    }
    case "reorder": {
      const byId = new Map(input.items.map((item) => [item.id, item]));
      // The engine reads the last one as the top, so that is shown first.
      const order = ordered(input.items.map((item) => item.id).reverse());
      const triggers = input.presentation.title === "Order triggered abilities";
      controls.body = [
        ...about(input.presentation),
        <p key="help">{triggers ? "The leftmost happens first." : "Left is the top of your library, right is the bottom."}</p>,
      ];
      const row = lineUp(
        order.map((id) => ({ id, card: byId.get(id)!.card, note: plain(byId.get(id)!.oracle ?? "") })),
        (ids) => pick({ ids }),
      );
      controls.dialog = triggers ? row : <Library>{row}</Library>;
      confirmWith({ type: "reorderDecision", orderedIds: [...order].reverse() });
      break;
    }
    case "chooseDamageAssignmentOrder": {
      const byId = new Map(input.blockerCards.map((c) => [c.id, c]));
      const order = ordered(input.blockerIds);
      controls.title = "Order the blockers";
      controls.body = <p>The leftmost is dealt damage first.</p>;
      controls.dialog = lineUp(order.map((id) => ({ id, card: byId.get(id)! })), (ids) => pick({ ids }));
      confirmWith({ type: "damageAssignmentOrderDecision", orderedBlockerIds: order });
      break;
    }
  }
}
