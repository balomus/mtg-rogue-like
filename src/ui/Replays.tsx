// The list of finished matches on the start screen, and the button that watches one.
import { runsOf, type Replay } from "../run/replays";

const OUTCOMES = { won: "Won", lost: "Lost", conceded: "Conceded", failed: "Failed" };

export const titleOf = ({ run, info }: Replay) => `${info.bonus ? "Bonus match" : `Match ${run.match}`} against ${info.opponent}`;

export const endingOf = ({ info }: Replay) =>
  ({ won: "You won.", lost: "You lost.", conceded: "You conceded here.", failed: "The match failed here." })[info.outcome];

interface ButtonProps {
  replay: Replay;
  label: string;
  /** False when another version of the engine recorded it. */
  playable: boolean;
  onWatch(replay: Replay): void;
}

export function WatchButton({ replay, label, playable, onWatch }: ButtonProps) {
  return (
    <button type="button" disabled={!playable} title={playable ? undefined : "Recorded on an older version of the game"} onClick={() => onWatch(replay)}>
      {playable ? label : `${label}: older version`}
    </button>
  );
}

interface Props {
  replays: Replay[];
  /** The seed of the run there is now, to tell it from an earlier one. */
  run?: number;
  playable(replay: Replay): boolean;
  onWatch(replay: Replay): void;
}

export function Replays({ replays, run, playable, onWatch }: Props) {
  if (!replays.length) return null;
  return (
    <details className="replays">
      <summary>Replays ({replays.length})</summary>
      {runsOf(replays).map((seed, i) => (
        <section key={seed}>
          <h3>{seed === run ? "This run" : i === 0 ? "Latest run" : "The run before"}</h3>
          <ul>
            {replays
              .filter((replay) => replay.run.seed === seed)
              .reverse()
              .map((replay) => (
                <li key={replay.info.at}>
                  <span>
                    {titleOf(replay)} · {OUTCOMES[replay.info.outcome]} · {replay.info.turns} {replay.info.turns === 1 ? "turn" : "turns"}
                  </span>
                  <WatchButton replay={replay} label="Watch" playable={playable(replay)} onWatch={onWatch} />
                </li>
              ))}
          </ul>
        </section>
      ))}
    </details>
  );
}
