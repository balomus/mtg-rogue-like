// The bar above every screen between matches: where the run stands, and the way to the other screens.
import { destinations, isBonus, placeOf, visiting } from "../run/map";
import { atBoss, matchesOf, type Run } from "../run/run";
import { shopOpen } from "../run/shop";
import { usePhone } from "./phone";
import { PhoneMenu } from "./Sheet";
import { STOP_NAMES } from "./Stop";

export type Screen = "menu" | "map" | "deck" | "shop" | "stop";

interface Props {
  run: Run;
  screen: Screen;
  show(screen: Screen): void;
  onAbandon(): void;
  onAchievements(): void;
}

export function Nav({ run, screen, show, onAbandon, onAchievements }: Props) {
  const phone = usePhone();
  const unopened = run.packs.length - run.opened;
  const steps = run.map?.steps;
  // Still at a stop, or about to choose one.
  const next = destinations(run);
  const stop = !!steps && (placeOf(run) ? !steps[run.map!.cleared]!.match : next.length > 0 && next.every(({ step }) => !steps[step]!.match));
  // A stop that waits for the player has a tab of its own, until it is done with.
  const at = visiting(run);
  const screens: [Screen, string][] = [["map", "Map"], ["deck", "Deck"], ["shop", unopened > 0 ? `Shop (${unopened}${phone ? "" : " unopened"})` : "Shop"]];
  if (at) screens.push(["stop", STOP_NAMES[at]]);
  const tabs = screens.map(([name, label]) => {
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
  const achievements = (
    <button type="button" onClick={onAchievements}>
      Achievements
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
            {(close) => (
              <>
                <button type="button" onClick={() => (close(), onAchievements())}>
                  Achievements
                </button>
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
      {achievements}
      {mainMenu}
      {abandon}
    </nav>
  );
}
