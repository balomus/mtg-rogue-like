// The bar above every screen between matches: where the run stands, and the way to the other screens.
import { destinations, isBonus, placeOf } from "../run/map";
import { atBoss, matchesOf, type Run } from "../run/run";
import { shopOpen } from "../run/shop";

export type Screen = "menu" | "map" | "deck" | "shop";

interface Props {
  run: Run;
  screen: Screen;
  show(screen: Screen): void;
  onAbandon(): void;
}

export function Nav({ run, screen, show, onAbandon }: Props) {
  const unopened = run.packs.length - run.opened;
  const steps = run.map?.steps;
  // Still at a stop, or about to choose one.
  const next = destinations(run);
  const stop = !!steps && (placeOf(run) ? !steps[run.map!.cleared]!.match : next.length > 0 && next.every(({ step }) => !steps[step]!.match));
  return (
    <nav className="run-nav">
      {([["map", "Map"], ["deck", "Deck"], ["shop", `Shop${unopened > 0 ? ` (${unopened} unopened)` : ""}`]] as const).map(([name, label]) => {
        const closed = name === "shop" && !shopOpen(run);
        return (
          <button key={name} type="button" aria-current={screen === name ? "page" : undefined} disabled={closed} title={closed ? "Opens after your first match" : undefined} onClick={() => show(name)}>
            {label}
          </button>
        );
      })}
      <b>{isBonus(run) ? "Bonus match" : stop ? `Stop before match ${run.match} of ${matchesOf(run)}` : `Match ${run.match} of ${matchesOf(run)}${atBoss(run) ? " (boss)" : ""}`}</b>
      <span>Lives: {run.lives}</span>
      <span>Coins: {run.coins}</span>
      <button type="button" onClick={() => show("menu")}>
        Main menu
      </button>
      <button type="button" onClick={() => window.confirm("Abandon this run? It cannot be brought back.") && onAbandon()}>
        Abandon run
      </button>
    </nav>
  );
}
