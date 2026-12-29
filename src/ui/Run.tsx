// The screens of a run around its matches: pick a character, open the starting packs, then
// build a deck and play, until the run is won or lost. The run is saved after every change.
import { useEffect, useState } from "react";
import { CHARACTERS, loadRanking, loadSet, SETS, STARTING_PACKS } from "../run/content";
import { collect, fromEntries, toDeck } from "../run/deck";
import { buildOpponent } from "../run/opponent";
import { openPack, type CardSet } from "../run/packs";
import { seeded } from "../run/random";
import { finishMatch, isBoss, RULES, startRun, type Run as RunState } from "../run/run";
import { parse, SAVE_KEY, serialize } from "../run/save";
import { App } from "./App";
import { Builder, deckOf, type Build } from "./Builder";
import { Packs } from "./Packs";
import { Preview } from "./Preview";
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

export function Run() {
  const [saved] = useState(read);
  const [run, setRun] = useState(saved.run);
  const [playing, setPlaying] = useState(false);
  const [match, setMatch] = useState(0);
  const [error, setError] = useState<string>();
  const set = useSet(run?.set, setError);
  const lands = useSet(run?.lands, setError);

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
    const { code } = SETS[Math.floor(random() * SETS.length)]!;
    Promise.all([loadSet(code), loadRanking(code)]).then(
      ([packs, ranking]) => {
        const opponent = buildOpponent(packs, ranking, needed, random);
        setRun((now) => (now && now.seed === run.seed && now.match === needed && !now.opponent ? { ...now, opponent } : now));
      },
      (cause: Error) => setError(`Could not build the opponent: ${cause.message}`),
    );
  }, [run?.seed, needed]);

  async function begin(character: (typeof CHARACTERS)[number]) {
    try {
      const starting = await loadSet(character.set);
      const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
      const random = seeded(seed);
      const packs = Array.from({ length: STARTING_PACKS }, () => openPack(starting, random));
      setError(undefined);
      setRun(startRun({ seed, character: character.id, set: character.set, packs, pool: [...collect(packs.flat()).values()] }));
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
    setRun(undefined);
    setPlaying(false);
    setError(undefined);
  }

  if (!run) {
    return (
      <main className="run start">
        <h1>Choose your character</h1>
        <div className="characters">
          {CHARACTERS.map((character) => (
            <button key={character.id} type="button" onClick={() => void begin(character)}>
              <b>{character.name}</b>
              <span>{SETS.find((s) => s.code === character.set)?.name}</span>
            </button>
          ))}
        </div>
        {saved.broken && <p className="error">The saved run could not be read. Choosing a character replaces it.</p>}
        {error && <p className="error">{error}</p>}
      </main>
    );
  }

  const build: Build | undefined = lands && { picks: fromEntries(run.picks), manual: run.manual, lands, layout: run.layout };
  const opponent = run.opponent;

  function play() {
    if (!build || !opponent) return;
    setMatch(match + 1);
    setPlaying(true);
    const decks = { player: toDeck(deckOf(build), "Your deck"), opponent: toDeck(fromEntries(opponent.deck), "Opponent") };
    // Counted the moment the match ends, so that reloading cannot undo it.
    void startMatch(decks).then((result) => result && setRun((now) => now && finishMatch(now, result.outcome)));
  }

  // A new key for each match, so nothing of the last one's board is left.
  if (playing) return <App key={match} onAgain={play} onDeck={() => setPlaying(false)} onContinue={() => setPlaying(false)} />;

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
  if (!set || !build) return <p className="loading">{error ?? "Loading your run…"}</p>;

  const change = (changes: Partial<RunState>) => setRun({ ...run, ...changes });
  const status = (
    <section className="run-status">
      <h2>
        Match {run.match} of {RULES.matches}
        {isBoss(run.match) && " (boss)"}
      </h2>
      <button type="button" onClick={() => window.confirm("Abandon this run? It cannot be brought back.") && end()}>
        Abandon run
      </button>
      <p>
        Lives: {run.lives} · Coins: {run.coins}
      </p>
      <p>{opponent ? `Opponent plays ${SETS.find((s) => s.code === opponent.set)?.name}` : "Finding an opponent…"}</p>
      {error && <p className="error">{error}</p>}
    </section>
  );
  return (
    <>
      {run.opened < run.packs.length ? (
        <Packs set={set} packs={run.packs} from={run.opened} onNext={(opened) => change({ opened })} onDone={() => change({ opened: run.packs.length })} />
      ) : (
        <Builder
          pool={fromEntries(run.pool)}
          build={build}
          setBuild={(next) => change({ picks: [...next.picks.values()], manual: next.manual, lands: next.lands.code, layout: next.layout })}
          onPlay={play}
          status={status}
          ready={!!opponent}
        />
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
