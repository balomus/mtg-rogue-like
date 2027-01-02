import type { PlayerDto } from "@manabrew/protocol";
import { useState } from "react";

interface Props {
  player: PlayerDto;
  active: boolean;
  selected: boolean;
  onClick?: () => void;
  /** What the total will be if combat goes as it stands. */
  after?: number;
}

/** What a player has in paper as a card or marker beside them: its name, what it means, and whether to stress it. */
function statesOf(player: PlayerDto): [string, string, boolean?][] {
  const states: [string, string, boolean?][] = [];
  const { speed, ringLevel, dungeonState } = player;
  if (speed > 0) states.push([speed >= 4 ? "Max speed" : `Speed ${speed} of 4`, "Goes up once on each of your turns when an opponent loses life", speed >= 4]);
  if (ringLevel > 0) states.push([`Ring ${ringLevel} of 4`, "How many times the Ring has tempted this player"]);
  if (player.hasCityBlessing) states.push(["City's blessing", "Has the city's blessing"]);
  if (player.hasEnduringStory) states.push(["Enduring story", "Has an enduring story"]);
  if (dungeonState) states.push([`${dungeonState.name}: ${dungeonState.room}`, "The room this player is in"]);
  for (const keyword of player.playerKeywords) states.push([keyword, "An effect on this player"]);
  return states;
}

/** A player's life total, with each change floating off it. */
export function Life({ player, active, selected, onClick, after }: Props) {
  const [last, setLast] = useState({ life: player.life, change: 0, number: 0 });
  if (last.life !== player.life) setLast({ life: player.life, change: player.life - last.life, number: last.number + 1 });
  const states = statesOf(player);
  return (
    <div className="life-row">
      <div className="total">
        {states.length > 0 && (
          <ul className="states">
            {states.map(([name, meaning, strong]) => (
              <li key={name} className={strong ? "strong" : ""} title={meaning}>{name}</li>
            ))}
          </ul>
        )}
      <button type="button" data-player={player.id} className={`life ${active ? "active" : ""} ${onClick ? "clickable" : ""} ${selected ? "selected" : ""}`} onClick={onClick}>
        {player.isHuman ? "You" : "Opponent"} <b>{player.life}</b>
        {after !== undefined && <b className="after"> → {after}</b>}
        {last.number > 0 && (
          <span key={last.number} className={`delta ${last.change < 0 ? "lost" : "gained"}`}>
            {last.change > 0 ? "+" : ""}
            {last.change}
          </span>
        )}
      </button>
      </div>
    </div>
  );
}
