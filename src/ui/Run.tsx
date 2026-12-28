// The screens around a match: pick a character, open the starting packs, build a deck.
import { useState } from "react";
import fixedDecks from "../../content/decks.json";
import { CHARACTERS, loadSet, SETS, STARTING_PACKS } from "../run/content";
import { collect, toDeck, type Cards } from "../run/deck";
import { openPack, type CardSet, type SetCard } from "../run/packs";
import { seeded } from "../run/random";
import { App } from "./App";
import { Builder, deckOf, type Build } from "./Builder";
import { Packs } from "./Packs";
import { Preview } from "./Preview";
import { startMatch } from "./store";

interface Run {
  set: CardSet;
  packs: SetCard[][];
  pool: Cards;
}

export function Run() {
  const [run, setRun] = useState<Run>();
  const [screen, setScreen] = useState<"packs" | "build" | "match">("packs");
  const [build, setBuild] = useState<Build>();
  const [match, setMatch] = useState(0);
  const [error, setError] = useState<string>();

  async function begin(code: string) {
    try {
      const set = await loadSet(code);
      const random = seeded(crypto.getRandomValues(new Uint32Array(1))[0]!);
      const packs = Array.from({ length: STARTING_PACKS }, () => openPack(set, random));
      setRun({ set, packs, pool: collect(packs.flat()) });
      setBuild({ picks: new Map(), lands: set, layout: "mv" });
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  function play() {
    if (!build) return;
    setMatch(match + 1);
    setScreen("match");
    void startMatch({ player: toDeck(deckOf(build), "Your deck"), opponent: fixedDecks.opponent });
  }

  if (!run || !build) {
    return (
      <main className="run start">
        <h1>Choose your character</h1>
        <div className="characters">
          {CHARACTERS.map((character) => (
            <button key={character.id} type="button" onClick={() => void begin(character.set)}>
              <b>{character.name}</b>
              <span>{SETS.find((set) => set.code === character.set)?.name}</span>
            </button>
          ))}
        </div>
        {error && <p className="error">Could not load the set: {error}</p>}
      </main>
    );
  }
  // A new key for each match, so nothing of the last one's board is left.
  if (screen === "match") return <App key={match} onAgain={play} onDeck={() => setScreen("build")} />;
  return (
    <>
      {screen === "packs" ? (
        <Packs set={run.set} packs={run.packs} onDone={() => setScreen("build")} />
      ) : (
        <Builder pool={run.pool} build={build} setBuild={setBuild} onPlay={play} />
      )}
      <Preview />
    </>
  );
}
