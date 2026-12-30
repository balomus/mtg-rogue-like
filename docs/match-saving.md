# Saving a match in progress

**Status:** proposed on 2026-12-30, not built.

## What the player sees

- Close or reload the tab mid-match, open the game, press **Continue**: a progress bar, then the match as it was, at the same decision.
- The wait grows with the match. About 10 s for a 15 to 19 turn game on a fast desktop.
- If the match cannot be restored, a message says so and it starts again with no penalty, as today.

## How it works

The engine is not saved. We save what it needs to play the same match again: the shuffle seed and every answer given to it.
On Continue a new engine gets those, one at a time, and arrives at the same place. In the experiment it did, AI included
(see idea 3 in [ideas.md](ideas.md)).

### What is saved

A second `localStorage` entry, beside the run, rewritten after each answer:

| Field | Why |
| --- | --- |
| Engine version (`engine/VERSION`) | A replay needs the same engine build |
| Run seed, match number, lives | So it is never resumed into another run or match |
| Both decks, as given to the engine | The replay must start from exactly the same cards |
| Shuffle seed | Today the engine takes one from the clock; we will choose it |
| Each answer, in order, with the engine's check of the game at that point | To replay, and to notice any difference |

The answers took 11 to 14 KB in the experiment. The size with the checks has not been measured.

### Engine settings

Every match starts with `seed`, a fixed `gameId`, `forgeAiPolicy: "deterministic-v1"` and `decisionJournal: true`.

- The AI setting replaces its time limit for each decision with a fixed amount of work, so a slow computer plays the same moves.
- The journal gives, for each answer, a check of the game's state (hidden cards included) and of the random numbers.

### Catching up

- The adapter (`src/engine/match.ts`) sends the saved answers itself and does not ask the screen.
- The screen is still given every board, without animation or pauses, so the log and card marks it builds up are rebuilt.
- Each check from the new engine is compared with the saved one.
- After the last saved answer, play carries on normally.

### When the saved match is thrown away

- The match ends, including by conceding.
- The match **fails** (engine crash or silence). A replay would repeat the crash, again and again.
- A check differs, or an answer is refused that was accepted before. The match then starts again.
- The engine version differs.
- The run is abandoned, replaced by a new one or an imported one.
- It cannot be read, or does not fit the run.

If writing it fails (storage full), the match goes on and only resuming is lost.

## Not restored

- "End turn" and targets picked but not yet sent: the game asks again. "Full control" resets on reload, as it does today.
- Exported saves do not include a match in progress.
- Watching replays and undo. The same data could serve both later.

## Before it ships

1. A test on the real engine: record a match, replay it, and compare. The test bot also undoes mana, cancels a payment, orders triggers and picks several targets.
2. The same in headless Chrome across a reload, with the computer kept busy.
3. Played by hand: reload during mana payment, combat, a search and the opponent's turn.

## To decide

**Should Continue resume the match, with no way to restart it?** Recommended: yes. Reloading would no longer give a fresh shuffle;
Concede still ends a match.
