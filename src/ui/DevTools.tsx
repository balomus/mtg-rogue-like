// Shortcuts for testing a run, on the dev server only: open the game with ?dev in the address.
import { bossOpponent } from "../run/boss";
import { BOSSES, loadSet, RULES } from "../run/content";
import { isBonus, placeOf, settle } from "../run/map";
import { finishMatch, type Run } from "../run/run";
import { REPLAYS_KEY } from "../run/replays";
import { MATCH_KEY } from "../run/resume";
import { SAVE_KEY } from "../run/save";

/** Always false in a built game, which leaves all of this out of it. */
export const DEV = import.meta.env.DEV && new URLSearchParams(location.search).has("dev");

/**
 * Puts back what came with a bug report (`attachments.json` from scripts/get-report.mjs):
 * Continue then carries on its unfinished match, and its replays can be watched.
 */
export function loadReport(text: string) {
  const { run, match, replays } = JSON.parse(text) as { run?: string; match?: string; replays?: unknown[] };
  if (!run && !replays) throw new Error("it holds neither a run nor replays");
  const put = (key: string, value: string | undefined) => (value ? localStorage.setItem(key, value) : localStorage.removeItem(key));
  put(SAVE_KEY, run);
  put(MATCH_KEY, match);
  put(REPLAYS_KEY, replays && JSON.stringify(replays));
  location.reload();
}

interface Props {
  run: Run;
  setRun(change: (run: Run) => Run): void;
  /** A match finished with these buttons counts towards unlocks. */
  onFinish(outcome: "won" | "lost"): void;
  onUnlockAll(): void;
  show(screen: "map" | "deck"): void;
  onError(message: string): void;
}

export function DevTools({ run, setRun, onFinish, onUnlockAll, show, onError }: Props) {
  const fail = (cause: Error) => onError(cause.message);

  /** As if the match had been played. */
  function finish(outcome: "won" | "lost") {
    const next = finishMatch(run, outcome);
    onFinish(outcome);
    setRun(() => next);
    show("map");
  }

  /** The boss's match, against that boss. */
  async function face(name: string) {
    const boss = BOSSES.find((b) => b.name === name);
    if (!boss) return;
    const opponent = bossOpponent(boss, await loadSet(boss.set));
    setRun((now) => settle({ ...now, match: boss.match, opponent }));
    show("deck");
  }

  return (
    <details className="dev" open>
      <summary>Dev tools</summary>
      <button type="button" disabled={!run.opponent} onClick={() => finish("won")}>
        Win match
      </button>
      <button type="button" disabled={!run.opponent} onClick={() => finish("lost")}>
        Lose match
      </button>
      <button type="button" onClick={() => setRun((now) => ({ ...now, coins: now.coins + 500 }))}>
        +500 coins
      </button>
      <button type="button" onClick={() => setRun((now) => ({ ...now, lives: now.lives + 1 }))}>
        +1 life
      </button>
      <button type="button" onClick={onUnlockAll}>
        Unlock all
      </button>
      <select aria-label="Go to match" value="" onChange={(event) => setRun((now) => settle({ ...now, match: Number(event.target.value), opponent: undefined }))}>
        <option value="">Go to match…</option>
        {/* Only onwards: the map does not remember what a jump passes. */}
        {Array.from({ length: RULES.matches }, (_, i) => i).filter((i) => i + 1 > run.match).map((i) => (
          <option key={i} value={i + 1}>
            Match {i + 1}
          </option>
        ))}
      </select>
      <select aria-label="Fight a boss" value="" onChange={(event) => void face(event.target.value).catch(fail)}>
        <option value="">Fight a boss…</option>
        {BOSSES.filter((boss) => boss.match >= run.match).map((boss) => (
          <option key={boss.name} value={boss.name}>
            {boss.name} (match {boss.match})
          </option>
        ))}
      </select>
    </details>
  );
}
