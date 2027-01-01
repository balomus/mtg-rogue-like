// The bar above every screen between matches: where the run stands, and the way to the other screens.
import { destinations, isBonus, placeOf } from "../run/map";
import { atBoss, matchesOf, type Run } from "../run/run";
import { shopOpen } from "../run/shop";
import { usePhone } from "./phone";
import { PhoneMenu } from "./Sheet";

export type Screen = "menu" | "map" | "deck" | "shop";

interface Props {
  run: Run;
  screen: Screen;
  show(screen: Screen): void;
  onAbandon(): void;
}

export function Nav({ run, screen, show, onAbandon }: Props) {
  const phone = usePhone();
  const unopened = run.packs.length - run.opened;
  const steps = run.map?.steps;
  // Still at a stop, or about to choose one.
  const next = destinations(run);
  const stop = !!steps && (placeOf(run) ? !steps[run.map!.cleared]!.match : next.length > 0 && next.every(({ step }) => !steps[step]!.match));
  const tabs = ([["map", "Map"], ["deck", "Deck"], ["shop", unopened > 0 ? `Shop (${unopened}${phone ? "" : " unopened"})` : "Shop"]] as const).map(([name, label]) => {
    const closed = name === "shop" && !shopOpen(run);
    return (
      <button key={name} type="button" aria-current={screen === name ? "page" : undefined} disabled={closed} title={closed ? "Opens after your first match" : undefined} onClick={() => show(name)}>
        {label}
      </button>
    );
  });
  const where = <b>{isBonus(run) ? "Bonus match" : stop ? `Stop before match ${run.match} of ${matchesOf(run)}` : `Match ${run.match} of ${matchesOf(run)}${atBoss(run) ? " (boss)" : ""}`}</b>;
  const mainMenu = (
    <button type="button" onClick={() => show("menu")}>
      Main menu
    </button>
  );
  const abandon = (
    <button type="button" onClick={() => window.confirm("Abandon this run? It cannot be brought back.") && onAbandon()}>
      Abandon run
    </button>
  );
  // A phone has room for one line of where the run stands, with the screens as tabs at the bottom.
  if (phone) {
    return (
      <>
        <header className="run-top">
          {where}
          <span aria-label={`Lives: ${run.lives}`}>♥ {run.lives}</span>
          <span aria-label={`Coins: ${run.coins}`}>◉ {run.coins}</span>
          <PhoneMenu>
            {() => (
              <>
                {mainMenu}
                {abandon}
              </>
            )}
          </PhoneMenu>
        </header>
        <nav className="run-tabs">{tabs}</nav>
      </>
    );
  }
  return (
    <nav className="run-nav">
      {tabs}
      {where}
      <span>Lives: {run.lives}</span>
      <span>Coins: {run.coins}</span>
      {mainMenu}
      {abandon}
    </nav>
  );
}
