import type { StepKind } from "@manabrew/protocol";

/** The steps a player can tell apart, each with the engine's steps it stands for. */
const PHASES: [string, StepKind[]][] = [
  ["Upkeep", ["untap", "upkeep"]],
  ["Draw", ["draw"]],
  ["Main", ["main1"]],
  ["Combat", ["combatBegin"]],
  ["Attack", ["combatDeclareAttackers"]],
  ["Block", ["combatDeclareBlockers"]],
  ["Damage", ["combatFirstStrikeDamage", "combatDamage", "combatEnd"]],
  ["Main 2", ["main2"]],
  ["End", ["endOfTurn", "cleanup"]],
];

export function PhaseBar({ turn, step, mine }: { turn: number; step: StepKind; mine: boolean }) {
  return (
    <div className={`phases ${mine ? "mine" : "theirs"}`}>
      <b>Turn {turn} · {mine ? "your turn" : "opponent's turn"}</b>
      <ol>
        {PHASES.map(([name, steps]) => (
          <li key={name} className={steps.includes(step) ? "now" : ""}>{name}</li>
        ))}
      </ol>
    </div>
  );
}
