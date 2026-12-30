// Shortcuts for testing a run, on the dev server only: open the game with ?dev in the address.
import { bossOpponent } from "../run/boss";
import { BOSSES, loadRanking, loadSet, RULES } from "../run/content";
import { fromEntries } from "../run/deck";
import { buildDeck } from "../run/opponent";
import { finishMatch, type Run } from "../run/run";
import { shopOpen } from "../run/shop";

/** Always false in a built game, which leaves all of this out of it. */
export const DEV = import.meta.env.DEV && new URLSearchParams(location.search).has("dev");

interface Props {
  run: Run;
  setRun(change: (run: Run) => Run): void;
  show(screen: "deck" | "shop"): void;
  onError(message: string): void;
}

export function DevTools({ run, setRun, show, onError }: Props) {
  const fail = (cause: Error) => onError(cause.message);

  /** As if the match had been played. */
  function finish(outcome: "won" | "lost") {
    const next = finishMatch(run, outcome);
    setRun(() => next);
    show(shopOpen(next) ? "shop" : "deck");
  }

  /** The boss's match, against that boss. */
  async function face(name: string) {
    const boss = BOSSES.find((b) => b.name === name);
    if (!boss) return;
    const opponent = bossOpponent(boss, await loadSet(boss.set));
    setRun((now) => ({ ...now, match: boss.match, opponent }));
    show("deck");
  }

  /** A deck from the pool, built as an opponent's is. */
  async function fill() {
    const [set, ranking] = await Promise.all([loadSet(run.lands), loadRanking(run.set)]);
    const pool = run.pool.flatMap(({ card, count }) => Array.from({ length: count }, () => card));
    const basics = new Set(set.basics.map((card) => card.name));
    // The basic lands are left to be added as usual.
    const picks = [...fromEntries([...buildDeck(pool, ranking, set.basics).values()]).values()].filter(({ card }) => !basics.has(card.name));
    setRun((now) => ({ ...now, picks, manual: undefined }));
  }

  return (
    <details className="dev" open>
      <summary>Dev tools</summary>
      <button type="button" onClick={() => finish("won")}>
        Win match
      </button>
      <button type="button" onClick={() => finish("lost")}>
        Lose match
      </button>
      <button type="button" onClick={() => setRun((now) => ({ ...now, coins: now.coins + 500 }))}>
        +500 coins
      </button>
      <button type="button" onClick={() => setRun((now) => ({ ...now, lives: now.lives + 1 }))}>
        +1 life
      </button>
      <button type="button" onClick={() => void fill().catch(fail)}>
        Fill my deck
      </button>
      <select aria-label="Go to match" value="" onChange={(event) => setRun((now) => ({ ...now, match: Number(event.target.value), opponent: undefined }))}>
        <option value="">Go to match…</option>
        {Array.from({ length: RULES.matches }, (_, i) => (
          <option key={i} value={i + 1}>
            Match {i + 1}
          </option>
        ))}
      </select>
      <select aria-label="Fight a boss" value="" onChange={(event) => void face(event.target.value).catch(fail)}>
        <option value="">Fight a boss…</option>
        {BOSSES.map((boss) => (
          <option key={boss.name} value={boss.name}>
            {boss.name} (match {boss.match})
          </option>
        ))}
      </select>
    </details>
  );
}
