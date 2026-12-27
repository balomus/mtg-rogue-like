import type { PlayerDto } from "@manabrew/protocol";
import { useState } from "react";

interface Props {
  player: PlayerDto;
  active: boolean;
  selected: boolean;
  onClick?: () => void;
}

/** A player's life total, with each change floating off it. */
export function Life({ player, active, selected, onClick }: Props) {
  const [last, setLast] = useState({ life: player.life, change: 0, number: 0 });
  if (last.life !== player.life) setLast({ life: player.life, change: player.life - last.life, number: last.number + 1 });
  return (
    <div className="life-row">
      <button type="button" data-player={player.id} className={`life ${active ? "active" : ""} ${onClick ? "clickable" : ""} ${selected ? "selected" : ""}`} onClick={onClick}>
        {player.isHuman ? "You" : "Opponent"} <b>{player.life}</b>
        {last.number > 0 && (
          <span key={last.number} className={`delta ${last.change < 0 ? "lost" : "gained"}`}>
            {last.change > 0 ? "+" : ""}
            {last.change}
          </span>
        )}
      </button>
    </div>
  );
}
