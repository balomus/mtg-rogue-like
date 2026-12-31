# Saving a match in progress

**Status:** built on 2026-12-30; the user tried reloading by hand and it works. The record and replay are in `src/engine/match.ts`, the saved entry in `src/run/resume.ts`.

## What the player sees

- Close or reload the tab mid-match, open the game, press **Continue**: a progress bar, then the match as it was, at the same decision.
- The wait grows with the match. On a fast desktop: 6 s at turn 10, and about 10 s for a 15 to 19 turn game (engine time).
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

The whole entry is about 30 KB for a game of 180 answers.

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

- The brief damage number beside a life total.
- "End turn" and targets picked but not yet sent: the game asks again. "Full control" resets on reload, as it does today.
- Exported saves do not include a match in progress.
- Undo. The same data could serve it later.

## Replays

Built on 2026-12-31. A finished match's saved entry is kept, with its result, in `mtg-roguelike-replays` (`src/run/replays.ts`): every match of the last two runs.

- Watching sends the record to a new engine and asks nobody (`watch` in `src/engine/match.ts`). The screen paces the boards, with pause and speed.
- The engine shows every hand while watching. Its check of the game still leaves them hidden, so the record matches.
- A record only plays on the engine build that made it. To look into one from an older build, check out a commit whose `engine/VERSION` names it.
- Bug reports attach the kept replays. `node scripts/get-report.mjs <issue>` writes `attachments.json`, which "Load report (dev)" on the start screen takes (dev server, `?dev`).

## Checked

- On the real engine (`tests/resume.test.ts`): a record replayed to the end gives the same boards and result, a replay from halfway
  carries on, and a changed check is refused. The player there also taps by hand, undoes mana and cancels payments.
- In headless Chrome across reloads, up to turn 10, once with the computer kept busy: same board. Also an old engine version,
  a changed check and conceding.
- **Not yet:** ordering triggers, picking several targets, reloading in the middle of a payment or a search, Firefox.

## Decided

Continue always resumes the match, with no way to restart it (2026-12-30). Concede still ends a match.
