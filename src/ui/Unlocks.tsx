// What sparks buy, and the goals still to be met. Reached from the start screen.
import { SETS } from "../run/content";
import { buy, canBuy, reached, toggle, UNLOCKS, type Progress, type Unlock } from "../run/unlocks";

interface Props {
  progress: Progress;
  setProgress(change: (progress: Progress) => Progress): void;
  onClose(): void;
}

export const sparks = (n: number) => `${n} ${n === 1 ? "spark" : "sparks"}`;

/** What an unlock does, in words. */
function effectOf({ effect, sets }: Unlock): string {
  if (sets) return `A character who starts with ${sets.map((code) => SETS.find((set) => set.code === code)?.name ?? code).join(", ")}`;
  const { lives, startCoins, startingPacks, winPay, sellPay, carry } = effect ?? {};
  return [
    lives && `Start each run with ${lives} more life`,
    startCoins && `Start each run with ${startCoins} more coins`,
    startingPacks && `${startingPacks} more starting pack`,
    winPay && `Won matches pay ${winPay}% more`,
    sellPay && `Cards sell for ${sellPay}% more`,
    carry && `Keep ${carry} more card from a run you finish or give up, for the next`,
  ]
    .filter(Boolean)
    .join(". ");
}

export function Unlocks({ progress, setProgress, onClose }: Props) {
  const groups = [...new Set(UNLOCKS.map((unlock) => unlock.group))];
  return (
    <main className="run unlocks">
      <header>
        <h1>Unlocks</h1>
        <b>You have {sparks(progress.sparks)}</b>
        <button type="button" onClick={onClose}>
          Back
        </button>
      </header>
      <p>Winning matches earns sparks. A change takes effect from your next run, though a keepsake also counts for the run you are in.</p>
      {groups.map((group) => (
        <section key={group}>
          <h2>{group}</h2>
          <div className="unlock-list">
            {UNLOCKS.filter((unlock) => unlock.group === group).map((unlock) => {
              const owned = progress.owned.includes(unlock.id);
              const before = !owned && unlock.after && !progress.owned.includes(unlock.after) ? UNLOCKS.find((other) => other.id === unlock.after) : undefined;
              const locked = !owned && (!reached(progress, unlock) || !!before);
              return (
                <article key={unlock.id} className={owned ? "owned" : locked ? "locked" : undefined}>
                  <b>{unlock.name}</b>
                  <span>{effectOf(unlock)}</span>
                  {unlock.goal && !owned && (
                    <span className="goal">
                      Goal: {unlock.goal.text} ({Math.min(progress.stats[unlock.goal.stat] ?? 0, unlock.goal.count)}/{unlock.goal.count})
                    </span>
                  )}
                  {before && <span className="goal">Needs {before.name} first</span>}
                  {!owned ? (
                    <button type="button" disabled={!canBuy(progress, unlock)} onClick={() => setProgress((now) => buy(now, unlock))}>
                      Unlock for {sparks(unlock.price)}
                    </button>
                  ) : unlock.effect ? (
                    <label>
                      <input type="checkbox" checked={!progress.off.includes(unlock.id)} onChange={() => setProgress((now) => toggle(now, unlock.id))} /> On
                    </label>
                  ) : (
                    <span>Unlocked</span>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </main>
  );
}
