// The screens of a run around its matches: the start screen, open the starting packs, then
// build a deck and play, until the run is won or lost. The run is saved after every change.
import { useEffect, useState } from "react";
import { CHARACTERS, loadSet, PACK, SETS } from "../run/content";
import { collect, fromEntries, toDeck } from "../run/deck";
import engine from "../../engine/VERSION?raw";
import { isBonus, placeOf, settle, visiting } from "../run/map";
import { makeMap } from "../run/mapmaker";
import { openPack, type CardSet, type SetCard } from "../run/packs";
import { seeded } from "../run/random";
import { addReplay, parseReplays, REPLAYS_KEY, storeReplays, type Replay } from "../run/replays";
import { MATCH_KEY, parseMatch, type SavedMatch } from "../run/resume";
import { approach, activeDeck, editDeck, atBoss, finishMatch, goTo, matchesOf, RULES, startRun, takeTreasure, type Run as RunState } from "../run/run";
import { parse, SAVE_KEY, serialize } from "../run/save";
import { buyPack, packSet, sell, sellExtras, sellUnused, shopOpen, shopSets } from "../run/shop";
import { countMatch, countPack, countStop, holdCoins, newProgress, parseProgress, perks, PROGRESS_KEY, unlockedCharacters, type Progress } from "../run/unlocks";
import { App, type Rewards } from "./App";
import { Builder, deckOf, type Build } from "./Builder";
import { Decks } from "./Decks";
import { DEV, DevTools } from "./DevTools";
import { Keep } from "./Keep";
import { bonusTerms, RunMap } from "./Map";
import { Menu } from "./Menu";
import { Nav, type Screen } from "./Nav";
import { Packs } from "./Packs";
import { usePhone } from "./phone";
import { Preview } from "./Preview";
import { endingOf, Replays, titleOf } from "./Replays";
import { Scouting } from "./Scouting";
import { Shop } from "./Shop";
import { Stop, STOP_NAMES } from "./Stop";
import { TouchView } from "./Touch";
import { sparks, Unlocks } from "./Unlocks";
import { closeReplay, startMatch } from "./store";

/** The saved run, and whether there was one that could not be read. */
function read(): { run?: RunState; broken?: boolean } {
  try {
    const text = localStorage.getItem(SAVE_KEY);
    if (!text) return {};
    const run = parse(text);
    return run ? { run } : { broken: true };
  } catch {
    return { broken: true };
  }
}

/** What has been earned so far. Text that cannot be read is put aside, not written over. */
function readProgress(): Progress {
  try {
    const text = localStorage.getItem(PROGRESS_KEY);
    if (!text) return newProgress();
    const progress = parseProgress(text);
    if (progress) return progress;
    localStorage.setItem(`${PROGRESS_KEY}-broken`, text);
  } catch {
    // Without storage nothing is kept, the run included.
  }
  return newProgress();
}

const ENGINE = engine.trim();

/** A shuffle, as the engine takes it: a positive integer. */
const newShuffle = () => (crypto.getRandomValues(new Uint32Array(1))[0]! >>> 1) || 1;

/** The match this run was in the middle of. */
function readMatch(run: RunState): SavedMatch | undefined {
  try {
    return parseMatch(localStorage.getItem(MATCH_KEY), run);
  } catch {
    return;
  }
}

/** Without it only resuming is lost, so a failure is left alone. */
function writeMatch(saved: SavedMatch | undefined) {
  try {
    if (saved) localStorage.setItem(MATCH_KEY, JSON.stringify(saved));
    else localStorage.removeItem(MATCH_KEY);
  } catch {
    // The match goes on.
  }
}

function readReplays(): Replay[] {
  try {
    return parseReplays(localStorage.getItem(REPLAYS_KEY));
  } catch {
    return [];
  }
}

/** Keeps a finished match to be watched again, and returns it. */
function keepReplay(saved: SavedMatch, info: Replay["info"]): Replay[] {
  return storeReplays(localStorage, addReplay(readReplays(), { ...saved, info }));
}

export function Run() {
  const phone = usePhone();
  /** What the match just played was worth, for its result screen. */
  const [rewards, setRewards] = useState<Rewards>();
  const [saved] = useState(read);
  const [run, setRun] = useState(saved.run);
  const [playing, setPlaying] = useState(false);
  const [match, setMatch] = useState(0);
  const [error, setError] = useState<string>();
  const [screen, setScreen] = useState<Screen>("menu");
  /** The first of the bought or found packs being opened now. */
  const [opening, setOpening] = useState<number>();
  const [progress, setProgress] = useState(readProgress);
  const [unlocking, setUnlocking] = useState(false);
  /** Choosing what to keep, on the way out of a run, and what to do after. */
  const [keeping, setKeeping] = useState<{ then(): void }>();
  const [replays, setReplays] = useState(readReplays);
  /** The replay being watched, and how many times it has been started. */
  const [watched, setWatched] = useState<{ replay: Replay; time: number }>();
  const set = useSet(run && packSet(run, run.opened), setError);
  const lands = useSet(run && activeDeck(run).lands, setError);

  useEffect(() => {
    if (!run) return;
    try {
      localStorage.setItem(SAVE_KEY, serialize(run));
    } catch (cause) {
      setError(`The run could not be saved: ${(cause as Error).message}`);
    }
  }, [run]);

  useEffect(() => {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    } catch (cause) {
      setError(`Your unlocks could not be saved: ${(cause as Error).message}`);
    }
  }, [progress]);

  // Another tab's earnings are taken up, so that this one does not write over them.
  useEffect(() => {
    const changed = ({ key, newValue }: StorageEvent) => {
      const next = key === PROGRESS_KEY && newValue ? parseProgress(newValue) : undefined;
      if (next) setProgress(next);
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);

  useEffect(() => {
    if (run) setProgress((now) => holdCoins(now, run.coins));
  }, [run?.coins]);

  // A new run is drawn its map while the first packs are opened. A run from before there were maps gets one here too.
  const mapless = run?.status === "playing" && !run.map;
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!run || !mapless) return;
    makeMap(run.seed).then(
      (map) => setRun((now) => (now && now.seed === run.seed && !now.map ? settle({ ...now, map }) : now)),
      (cause: Error) => setError(`Could not draw the map: ${cause.message}`),
    );
  }, [run?.seed, mapless, tries]);

  async function begin(character: (typeof CHARACTERS)[number]) {
    try {
      const own = await Promise.all(character.sets.map(loadSet));
      const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
      const random = seeded(seed);
      const extra = perks(progress);
      const packs = Array.from({ length: RULES.startingPacks + extra.startingPacks }, (_, i) => openPack(own[i % own.length]!, random));
      const sets = character.sets.length > 1 ? character.sets : undefined;
      // Kept cards wait while their slot is switched off, or the pack they came from is not loaded.
      const usable = progress.keptPack === undefined || progress.keptPack === PACK?.name;
      const kept = usable ? progress.kept.slice(0, extra.carry) : [];
      const pool = [...collect([...packs.flat(), ...kept]).values()];
      setError(undefined);
      setRun(startRun({ seed, character: character.id, set: character.sets[0]!, sets, pack: PACK?.name, packs, pool }, { ...extra, kept: kept.length > 0 }));
      if (kept.length) setProgress((now) => ({ ...now, kept: now.kept.slice(kept.length) }));
      setScreen("map");
    } catch (cause) {
      setError(`Could not load the set: ${(cause as Error).message}`);
    }
  }

  function end() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // Nothing was saved, so there is nothing to remove.
    }
    writeMatch(undefined);
    setRun(undefined);
    setPlaying(false);
    setScreen("menu");
    setOpening(undefined);
    setError(undefined);
    setKeeping(undefined);
  }

  const slots = perks(progress).carry;
  /** Every way out of a run comes through here, so that a card can always be kept from it. */
  const leaveRun = (then: () => void) => (run && slots ? setKeeping({ then }) : then());
  const finish = () => leaveRun(end);

  function keep(cards: SetCard[], then: () => void) {
    // Cards of a content pack's own sets wait for that pack. Any other goes to whatever run is next.
    const own = cards.some((card) => PACK?.sets?.some((set) => set.code === card.set));
    const next = { ...progress, kept: cards, keptPack: own ? PACK?.name : undefined };
    try {
      // At once, as what follows may reload the page.
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(next));
    } catch {
      // Reported by the effect that saves it.
    }
    setProgress(next);
    setKeeping(undefined);
    then();
  }

  function watch(replay: Replay) {
    // The match just played is left behind, as the replay takes over the screen's memory.
    setPlaying(false);
    setScreen((now) => (playing ? "map" : now));
    setWatched((now) => ({ replay, time: (now?.time ?? 0) + 1 }));
    // Nothing is recorded: the record is only played.
    void startMatch(replay.decks, { seed: replay.seed, replay, watch: true, failed: replay.info.outcome === "failed" });
  }

  if (watched) {
    const { replay, time } = watched;
    return (
      <App
        key={`replay-${time}`}
        onAgain={() => watch(replay)}
        replay={{
          title: titleOf(replay),
          ending: endingOf(replay),
          onAgain: () => watch(replay),
          onClose: () => (closeReplay(), setWatched(undefined)),
        }}
      />
    );
  }

  /** What can be watched: only what this build of the engine recorded. */
  const playable = (replay: Replay) => replay.engine === ENGINE;

  if (run && keeping) {
    return (
      <Keep
        run={run}
        slots={slots}
        onKeep={(cards) => keep(cards, keeping.then)}
        onBack={() => setKeeping(undefined)}
      />
    );
  }

  if (unlocking) return <Unlocks progress={progress} setProgress={setProgress} onClose={() => setUnlocking(false)} />;

  if (!run || screen === "menu") {
    return (
      <Menu
        characters={[...CHARACTERS, ...(PACK?.onlyOwn?.includes("characters") ? [] : unlockedCharacters(progress))]}
        progress={progress}
        onUnlocks={() => setUnlocking(true)}
        onProgress={setProgress}
        run={run}
        broken={saved.broken}
        error={error}
        // The map screen can try again when drawing it has failed.
        ready={!mapless || !!error}
        onContinue={() => {
          setScreen("map");
          // A match in progress is always resumed, once there is a map to go back to.
          if (run!.map && readMatch(run!)) play();
        }}
        onBegin={(character) => void begin(character)}
        onAbandon={finish}
        onImport={(imported) => leaveRun(() => (end(), setRun(imported)))}
        onLeave={leaveRun}
        replays={<Replays replays={replays} run={run?.seed} playable={playable} onWatch={watch} />}
      />
    );
  }

  const deck = activeDeck(run);
  const build: Build | undefined = lands && { picks: fromEntries(deck.picks), manual: deck.manual, lands, layout: run.layout };
  const opponent = run.opponent;

  /** Resumes the saved match if there is one, and otherwise starts a new one. */
  function play() {
    const saved = readMatch(run!);
    if (saved) return saved.engine === ENGINE ? begun(saved) : restart(saved, "The game has been updated, so your match starts again.");
    if (!build || !opponent) return;
    const decks = { player: toDeck(deckOf(build), "Your deck"), opponent: toDeck(fromEntries(opponent.deck), "Opponent") };
    const { seed, match: at, lives, map } = run!;
    begun({ version: 1, engine: ENGINE, run: { seed, match: at, lives, step: map?.cleared }, decks, seed: newShuffle(), answers: [], checks: [] });
  }

  /** The same decks, shuffled afresh. */
  function restart(saved: SavedMatch, notice: string) {
    begun({ ...saved, engine: ENGINE, seed: newShuffle(), answers: [], checks: [] }, notice);
  }

  function begun(saved: SavedMatch, notice?: string) {
    setMatch((now) => now + 1);
    setPlaying(true);
    setRewards(undefined);
    const before = run!;
    let latest = saved;
    writeMatch(saved);
    const saving = { seed: saved.seed, replay: saved.answers.length ? saved : undefined, onRecord: (record: Pick<SavedMatch, "answers" | "checks">) => writeMatch((latest = { ...saved, ...record })) };
    const { opponent } = before;
    const info = {
      opponent: opponent?.name ?? SETS.find((s) => s.code === opponent?.set)?.name ?? "Opponent",
      ...(isBonus(before) && { bonus: true }),
      ...(before.map && { place: before.map.path[before.map.cleared] }),
    };
    const record = (outcome: Replay["info"]["outcome"], turns: number) => setReplays(keepReplay(latest, { ...info, outcome, turns, at: new Date().toISOString() }));
    void startMatch(saved.decks, saving, notice).then((result) => {
      if (!result) return;
      if (result.outcome === "failed") {
        // Kept for looking into, unless the engine never started.
        if (result.saved !== "keep" && latest.answers.length) record("failed", result.turns);
        if (result.saved === "restart") return restart(saved, "Your saved match could not be restored, so it starts again.");
        // A crash would only happen again on replaying. An engine that never started leaves the match as it was.
        if (result.saved !== "keep" || !latest.answers.length) writeMatch(undefined);
        return;
      }
      writeMatch(undefined);
      record(result.conceded ? "conceded" : result.outcome, result.turns);
      // Counted the moment the match ends, so that reloading cannot undo it.
      const rewards = rewardsOf(before, finishMatch(before, result.outcome), result.outcome);
      const earned = countMatch(progress, before, result.outcome);
      const gained = earned.sparks - progress.sparks;
      if (gained) rewards.notes.push(`+${sparks(gained)}: you have ${earned.sparks}.`);
      setRewards(rewards);
      setProgress((now) => countMatch(now, before, result.outcome));
      setRun((now) => now && finishMatch(now, result.outcome));
    });
  }

  // A new key for each match, so nothing of the last one's board is left.
  if (playing) {
    return (
      <App
        key={match}
        rewards={rewards}
        // From the run as it was when the match began: winning moves it on.
        bonus={isBonus(run) || rewards?.bonus ? bonusTerms(run) : undefined}
        map={run.map && <RunMap run={run} />}
        onAgain={play}
        onDeck={() => (setPlaying(false), setScreen("deck"))}
        onContinue={() => (setPlaying(false), setScreen("map"))}
        // Kept by now: it is recorded as the result appears.
        onWatch={rewards && replays.length ? () => watch(replays[replays.length - 1]!) : undefined}
      />
    );
  }

  if (run.status !== "playing") {
    return (
      <main className="run start">
        <h1>{run.status === "won" ? "You won the run" : "Game over"}</h1>
        <p>
          {run.status === "won" ? `You won all ${matchesOf(run)} matches with ${run.lives} ${run.lives === 1 ? "life" : "lives"} left` : `You were stopped at match ${run.match} of ${matchesOf(run)}`}, holding {run.coins} coins.
        </p>
        <p>You have {sparks(progress.sparks)} to spend under Unlocks.</p>
        <button type="button" className="done" onClick={finish}>
          New run
        </button>
      </main>
    );
  }
  // The starting packs come before everything else. Bought ones are opened from the shop.
  const starting = run.opened < run.packs.length - (run.bought?.length ?? 0);
  if (!set || !build) return <p className="loading">{error ?? "Loading your run…"}</p>;

  const unopened = run.packs.length - run.opened;
  const change = (changes: Partial<RunState>) => setRun({ ...run, ...changes });
  const faced = opponent && placeOf(run);
  const status = (
    <section className="run-status">
      {opponent ? (
        <>
          <h2>
            {opponent.name ?? SETS.find((s) => s.code === opponent.set)?.name}
            {faced?.kind === "hard" && " (hard)"}
          </h2>
          {opponent.theme && <p>{opponent.theme}</p>}
          {isBonus(run) ? <p className="bonus">Bonus match. {bonusTerms(run)}</p> : opponent.name && <p>Opponent plays {SETS.find((s) => s.code === opponent.set)?.name}</p>}
          <Scouting deck={opponent.deck} />
        </>
      ) : (
        <>
          <p>{visiting(run) ? `You are at the ${STOP_NAMES[visiting(run)!]}.` : "Choose your next opponent or stop on the map."}</p>
          <button type="button" onClick={() => setScreen(visiting(run) ? "stop" : "map")}>
            {visiting(run) ? "Back to it" : "To the map"}
          </button>
        </>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
  const buy = (code: string) =>
    void loadSet(code).then(
      (bought) => {
        setRun((now) => {
          if (!now) return now;
          const next = buyPack(now, bought);
          // Counted by which pack it is, so running this twice does no harm.
          if (next !== now) setProgress((progress) => countPack(progress, now));
          return next;
        });
        // Straight to opening it.
        setOpening(run.opened);
      },
      (cause: Error) => setError(`Could not load the set: ${cause.message}`),
    );
  const leavePacks = () => {
    setOpening(undefined);
    change({ opened: run.packs.length });
  };
  /** After a change at a place on the map: packs found are opened, and an opponent is prepared for. */
  function moved(next: RunState) {
    setRun(next);
    if (next.packs.length > run!.packs.length) setOpening(run!.opened);
    else if (next.opponent) setScreen("deck");
    else if (visiting(next)) setScreen("stop");
  }
  // Waits for the pack's own set, so another set's wrapper never shows.
  const openingBought = opening !== undefined && unopened > 0 && set.code === packSet(run, run.opened);
  const stop = visiting(run);
  const back = { menu: "map", map: "map", deck: "deck", shop: "shop", stop: "stop" }[screen];
  const shopShown = !starting && !openingBought && screen === "shop" && shopOpen(run);
  return (
    <>
      {starting || openingBought ? (
        <Packs
          set={set}
          packs={run.packs}
          from={run.opened}
          first={starting ? 0 : opening}
          doneLabel={starting ? "To the map" : `Back to the ${back}`}
          skipLabel={`Skip to the ${starting ? "map" : back}`}
          onNext={(opened) => change({ opened })}
          onDone={leavePacks}
        />
      ) : (
        <div className={`between ${phone ? `handheld ${phone === "sideways" ? "wide" : ""}` : ""}`}>
          <Nav run={run} screen={screen} show={setScreen} onAbandon={finish} />
          {screen === "shop" && shopOpen(run) ? (
            <Shop
              run={run}
              codes={shopSets(run, SETS.map((s) => s.code))}
              error={error}
              onBuy={buy}
              onOpen={() => setOpening(run.opened)}
              onSell={(card) => setRun((now) => now && sell(now, card))}
              onSellExtras={() => setRun((now) => now && sellExtras(now))}
              onSellUnused={() => setRun((now) => now && sellUnused(now))}
            />
          ) : screen === "stop" && stop ? (
            <Stop run={run} setRun={(next) => setRun((now) => now && next(now))} onDone={() => setScreen("map")} />
          ) : screen === "deck" ? (
            <Builder
              pool={fromEntries(run.pool)}
              build={build}
              setBuild={(next) => {
                // Until this deck's lands have loaded, the last deck's set is still here and must not be saved to it.
                const art = next.lands === build.lands ? deck.lands : next.lands.code;
                setRun({ ...editDeck(run, { picks: [...next.picks.values()], manual: next.manual, lands: art }), layout: next.layout });
              }}
              decks={<Decks run={run} setRun={setRun} />}
              onPlay={play}
              status={status}
              // What stops the match from starting has to be seen on a phone without opening anything.
              notice={
                (!opponent || error) && (
                  <>
                    {!opponent && (
                      <button type="button" onClick={() => setScreen(stop ? "stop" : "map")}>
                        {stop ? `Finish at the ${STOP_NAMES[stop]} first` : "Choose an opponent on the map"}
                      </button>
                    )}
                    {error && <p className="error">{error}</p>}
                  </>
                )
              }
              ready={!!opponent && build.lands.code === deck.lands}
            />
          ) : (
            <main className="run map-screen">
              <h1>Map</h1>
              {error && <p className="error">{error}</p>}
              {run.map ? (
                <RunMap run={run} replays={replays.filter((r) => r.run.seed === run.seed)} playable={playable} onWatch={watch} onGo={(to) => {
                  const from = approach(run, to);
                  setProgress((now) => countStop(now, from, to.at));
                  moved(goTo(from, to.at));
                }} onTake={(what) => moved(takeTreasure(run, what))} onDeck={() => setScreen("deck")} onStop={() => setScreen("stop")} />
              ) : error ? (
                <button type="button" onClick={() => (setError(undefined), setTries(tries + 1))}>
                  Try again
                </button>
              ) : (
                <p>Drawing the map…</p>
              )}
            </main>
          )}
        </div>
      )}
      {DEV && !starting && opening === undefined && (
        <DevTools
          run={run}
          setRun={(next) => setRun((now) => now && next(now))}
          onFinish={(outcome) => setProgress((now) => countMatch(now, run, outcome))}
          onSparks={() => setProgress((now) => ({ ...now, sparks: now.sparks + 50 }))}
          show={setScreen}
          onError={setError}
        />
      )}
      {!phone ? <Preview /> : !shopShown && <TouchView />}
    </>
  );
}

/** A set's content, once loaded. The last one stays up while another loads. */
function useSet(code: string | undefined, onError: (message: string) => void): CardSet | undefined {
  const [set, setSet] = useState<CardSet>();
  useEffect(() => {
    if (!code) return;
    let wanted = true;
    loadSet(code).then(
      (loaded) => wanted && setSet(loaded),
      (cause: Error) => onError(`Could not load the set: ${cause.message}`),
    );
    return () => void (wanted = false);
  }, [code]);
  return set;
}

/** Coins and what the match did to the run, from before and after it. */
function rewardsOf(before: RunState, after: RunState, outcome: "won" | "lost"): Rewards {
  const coins = { coins: after.coins - before.coins, total: after.coins };
  if (isBonus(before)) return { ...coins, bonus: true, notes: [outcome === "won" ? "Bonus match won. The run moves on." : "You move on without losing a life."] };
  const notes =
    outcome === "won"
      ? [after.status === "won" ? `All ${matchesOf(after)} matches won: the run is yours.` : `Match ${before.match} of ${matchesOf(before)} won${atBoss(before) ? ": the boss is beaten" : ""}.`]
      : [after.status === "lost" ? "No lives left: the run is over." : `You lose a life: ${after.lives} left. The same opponent waits.`];
  return { ...coins, notes };
}
