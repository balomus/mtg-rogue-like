// The goals to work on and what has been unlocked, and the news of a goal just met.
import { useState } from "react";
import { SETS } from "../run/content";
import { goals, toggle, towards, unlocked, UNLOCKS, type Progress, type Unlock } from "../run/unlocks";

/** What an unlock does, in words. */
function effectOf({ coins, effect, sets, stop, boss }: Unlock): string {
  if (coins) return `${coins.toLocaleString("en")} coins, paid into your run`;
  if (sets) return `A character who starts with ${sets.map((code) => SETS.find((set) => set.code === code)?.name ?? code).join(" and ")}`;
  if (stop) return "A new kind of stop on the map";
  if (boss) return "A new boss may wait on the map";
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

interface Props {
  progress: Progress;
  setProgress(change: (progress: Progress) => Progress): void;
  onClose(): void;
}

export function Achievements({ progress, setProgress, onClose }: Props) {
  const [done, setDone] = useState(false);
  const shown = done ? UNLOCKS.filter((unlock) => progress.owned.includes(unlock.id)) : goals(progress);
  return (
    <main className="run achievements overlay">
      <header>
        <h1>Achievements</h1>
        <b>
          {unlocked(progress)} of {UNLOCKS.length} unlocked
        </b>
        <button type="button" onClick={onClose}>
          Close
        </button>
        <nav>
          {[false, true].map((tab) => (
            <button key={String(tab)} type="button" aria-pressed={done === tab} onClick={() => setDone(tab)}>
              {tab ? "Unlocked" : "Goals"}
            </button>
          ))}
        </nav>
      </header>
      <p>{done ? "A switch takes effect from your next run, though a keepsake also counts for the run you are in." : "Coins are paid at once, and other rewards start with your next run. A match is counted when it ends."}</p>
      {!shown.length && <p>{done ? "Nothing yet." : "Every achievement is done."}</p>}
      <div className="unlock-list">
        {shown.map((unlock) => (
          <article key={unlock.id} className={done ? "owned" : undefined}>
            <b>{unlock.goal.text}</b>
            <span>
              {unlock.coins ? unlock.name : `${done ? "Unlocked" : "Unlocks"}: ${unlock.name}`}
            </span>
            <span className="goal">{effectOf(unlock)}</span>
            {!done ? (
              <label>
                <progress value={towards(progress, unlock)} max={unlock.goal.count} /> {towards(progress, unlock)}/{unlock.goal.count}
              </label>
            ) : (
              unlock.effect && (
                <label>
                  <input type="checkbox" checked={!progress.off.includes(unlock.id)} onChange={() => setProgress((now) => toggle(now, unlock.id))} /> On
                </label>
              )
            )}
          </article>
        ))}
      </div>
    </main>
  );
}

/** One goal just met. Several are read one after another. */
export function Announce({ unlock, waiting, onNext }: { unlock?: Unlock; waiting: number; onNext(): void }) {
  return (
    <div className="announce overlay">
      <div role="alertdialog" aria-label="Achievement completed">
        <h2>Achievement completed</h2>
        {unlock && (
          <>
            <p>{unlock.goal.text}</p>
            <p>
              {!unlock.coins && "You unlocked: "}
              <b>{unlock.name}</b>
            </p>
            <p className="goal">{effectOf(unlock)}</p>
          </>
        )}
        <button type="button" className="done" autoFocus onClick={onNext}>
          {waiting > 1 ? `Next (${waiting - 1} more)` : "OK"}
        </button>
      </div>
    </div>
  );
}
