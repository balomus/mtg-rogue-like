// The screens of a run around its matches: the start screen, open the starting packs, then
// build a deck and play, until the run is won or lost. The run is saved after every change.
import { useEffect, useState } from "react";
import { bossOpponent, chooseBoss } from "../run/boss";
import { CHARACTERS, loadRanking, loadSet, PACK, SETS } from "../run/content";
import { collect, fromEntries, toDeck } from "../run/deck";
import engine from "../../engine/VERSION?raw";
import { buildOpponent } from "../run/opponent";
import { openPack, type CardSet } from "../run/packs";
import { seeded } from "../run/random";
import { MATCH_KEY, parseMatch, type SavedMatch } from "../run/resume";
import { activeDeck, editDeck, finishMatch, isBoss, RULES, startRun, type Run as RunState } from "../run/run";
import { parse, SAVE_KEY, serialize } from "../run/save";
import { buyPack, packSet, sell, sellExtras, sellUnused, shopOpen, shopSets } from "../run/shop";
import { App, type Rewards } from "./App";
import { Builder, deckOf, type Build } from "./Builder";
import { Decks } from "./Decks";
import { DEV, DevTools } from "./DevTools";
import { Menu } from "./Menu";
import { Packs } from "./Packs";
import { Preview } from "./Preview";
import { Scouting } from "./Scouting";
import { Shop } from "./Shop";
import { startMatch } from "./store";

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

export function Run() {
  /** What the match just played was worth, for its result screen. */
  const [rewards, setRewards] = useState<Rewards>();
  const [saved] = useState(read);
  const [run, setRun] = useState(saved.run);
  const [playing, setPlaying] = useState(false);
  const [match, setMatch] = useState(0);
  const [error, setError] = useState<string>();
  const [screen, setScreen] = useState<"menu" | "deck" | "shop">("menu");
  /** The first of the bought packs being opened now. */
  const [opening, setOpening] = useState<number>();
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

  // The next opponent's deck is built as soon as it is known to be needed.
  const needed = run?.status === "playing" && !run.opponent ? run.match : undefined;
  useEffect(() => {
    if (!run || needed === undefined) return;
    // The same run and match always bring the same opponent.
    const random = seeded(run.seed + needed * 0x9e3779b9);
    const boss = isBoss(needed) ? chooseBoss(needed, random) : undefined;
    const code = boss?.set ?? SETS[Math.floor(random() * SETS.length)]!.code;
    const built = boss
      ? loadSet(code).then((set) => bossOpponent(boss, set))
      : Promise.all([loadSet(code), loadRanking(code)]).then(([set, ranking]) => buildOpponent(set, ranking, needed, random));
    built.then(
      (opponent) => setRun((now) => (now && now.seed === run.seed && now.match === needed && !now.opponent ? { ...now, opponent } : now)),
      (cause: Error) => setError(`Could not build the opponent: ${cause.message}`),
    );
  }, [run?.seed, needed]);

  async function begin(character: (typeof CHARACTERS)[number]) {
    try {
      const own = await Promise.all(character.sets.map(loadSet));
      const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
      const random = seeded(seed);
      const packs = Array.from({ length: RULES.startingPacks }, (_, i) => openPack(own[i % own.length]!, random));
      const sets = character.sets.length > 1 ? character.sets : undefined;
      setError(undefined);
      setRun(startRun({ seed, character: character.id, set: character.sets[0]!, sets, pack: PACK?.name, packs, pool: [...collect(packs.flat()).values()] }));
      setScreen("deck");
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
  }

  if (!run || screen === "menu") {
    return (
      <Menu
        run={run}
        broken={saved.broken}
        error={error}
        onContinue={() => {
          setScreen("deck");
          // A match in progress is always resumed.
          if (readMatch(run!)) play();
        }}
        onBegin={(character) => void begin(character)}
        onAbandon={end}
        onImport={(imported) => (end(), setRun(imported))}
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
    const { seed, match: at, lives } = run!;
    begun({ version: 1, engine: ENGINE, run: { seed, match: at, lives }, decks, seed: newShuffle(), answers: [], checks: [] });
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
    void startMatch(saved.decks, saving, notice).then((result) => {
      if (!result) return;
      if (result.outcome === "failed") {
        if (result.saved === "restart") return restart(saved, "Your saved match could not be restored, so it starts again.");
        // A crash would only happen again on replaying. An engine that never started leaves the match as it was.
        if (result.saved !== "keep" || !latest.answers.length) writeMatch(undefined);
        return;
      }
      writeMatch(undefined);
      // Counted the moment the match ends, so that reloading cannot undo it.
      setRewards(rewardsOf(before, finishMatch(before, result.outcome)));
      setRun((now) => now && finishMatch(now, result.outcome));
    });
  }

  // A new key for each match, so nothing of the last one's board is left.
  if (playing) return <App key={match} rewards={rewards} onAgain={play} onDeck={() => setPlaying(false)} onContinue={() => (setPlaying(false), setScreen("shop"))} />;

  if (run.status !== "playing") {
    return (
      <main className="run start">
        <h1>{run.status === "won" ? "You won the run" : "Game over"}</h1>
        <p>
          {run.status === "won" ? `You won all ${RULES.matches} matches with ${run.lives} of ${RULES.lives} lives left` : `You were stopped at match ${run.match} of ${RULES.matches}`}, holding {run.coins} coins.
        </p>
        <button type="button" className="done" onClick={end}>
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
  const status = (
    <section className="run-status">
      <h2>
        Match {run.match} of {RULES.matches}
        {isBoss(run.match) && " (boss)"}
      </h2>
      <span>
        <button type="button" onClick={() => setScreen("menu")}>
          Main menu
        </button>{" "}
        <button type="button" onClick={() => window.confirm("Abandon this run? It cannot be brought back.") && end()}>
          Abandon run
        </button>
      </span>
      <p>
        Lives: {run.lives} · Coins: {run.coins}
      </p>
      {shopOpen(run) && (
        <button type="button" onClick={() => setScreen("shop")}>
          Shop{unopened > 0 && ` (${unopened} unopened)`}
        </button>
      )}
      {opponent?.name && (
        <p>
          <b>{opponent.name}</b>: {opponent.theme}
        </p>
      )}
      <p>{opponent ? `Opponent plays ${SETS.find((s) => s.code === opponent.set)?.name}` : "Finding an opponent…"}</p>
      {opponent && <Scouting deck={opponent.deck} />}
      {error && <p className="error">{error}</p>}
    </section>
  );
  const buy = (code: string) =>
    void loadSet(code).then(
      (bought) => {
        setRun((now) => now && buyPack(now, bought));
        // Straight to opening it.
        setOpening(run.opened);
      },
      (cause: Error) => setError(`Could not load the set: ${cause.message}`),
    );
  const leavePacks = () => {
    setOpening(undefined);
    change({ opened: run.packs.length });
  };
  // Waits for the pack's own set, so another set's wrapper never shows.
  const openingBought = opening !== undefined && unopened > 0 && set.code === packSet(run, run.opened);
  return (
    <>
      {starting || openingBought ? (
        <Packs
          set={set}
          packs={run.packs}
          from={run.opened}
          first={starting ? 0 : opening}
          doneLabel={starting ? "Build your deck" : "Back to the shop"}
          skipLabel={starting ? "Skip to deck building" : "Skip to the shop"}
          onNext={(opened) => change({ opened })}
          onDone={leavePacks}
        />
      ) : screen === "shop" && shopOpen(run) ? (
        <Shop
          run={run}
          codes={shopSets(run, SETS.map((s) => s.code))}
          error={error}
          onBuy={buy}
          onOpen={() => setOpening(run.opened)}
          onSell={(card) => setRun((now) => now && sell(now, card))}
          onSellExtras={() => setRun((now) => now && sellExtras(now))}
          onSellUnused={() => setRun((now) => now && sellUnused(now))}
          onDone={() => setScreen("deck")}
        />
      ) : (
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
          ready={!!opponent && build.lands.code === deck.lands}
        />
      )}
      {DEV && !starting && opening === undefined && (
        <DevTools run={run} setRun={(next) => setRun((now) => now && next(now))} show={setScreen} onError={setError} />
      )}
      <Preview />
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
function rewardsOf(before: RunState, after: RunState): Rewards {
  const won = after.lives === before.lives;
  const notes = won
    ? [after.status === "won" ? `All ${RULES.matches} matches won: the run is yours.` : `Match ${before.match} of ${RULES.matches} won${isBoss(before.match) ? ": the boss is beaten" : ""}.`]
    : [after.status === "lost" ? "No lives left: the run is over." : `You lose a life: ${after.lives} of ${RULES.lives} left. The same opponent waits.`];
  return { coins: after.coins - before.coins, total: after.coins, notes };
}
