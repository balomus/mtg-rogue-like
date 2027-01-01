# Where we differ from upstream

The engine is [manabrew](https://github.com/witchesofthehill/manabrew) at the commit in `.github/workflows/engine.yml`,
with the changes below. Add to this list with every new change, including a workaround on our side for something the engine does not do.

## Changes to the engine (`modify.py`)

| Change | Why | Upstream has it when | Then |
| --- | --- | --- | --- |
| Too few cards for a "tap three" style cost backs out | It threw and ended the game | A cost that allows 0 or exactly N accepts 1 without an error | Remove the patch |
| Card scripts are split out, and each match is given only its own | Memory and start time (see "Engine test results" in `docs/discovery.md`) | The package can be given cards at start | Remove the patch and `split` |
| `revealHands` at start sends every hand's cards, for replays | The seat is told only how many cards the opponent holds | The engine has an option to show a seat all hands | Remove the patch and pass that option |
| Odd or even, left or right and sector are sent as card choices | They could not be shown | `choices` in the engine's card data includes them | Remove the patch |

The workflow also skips manabrew's package check, which fails on its own test game at this commit, and generates the protocol package, which npm does not have.

## Workarounds in our code

These stand in for data the engine does not send. They are not patches, so nothing fails when upstream adds the data: check them by hand.

| Workaround | Where | Drop it when the engine sends |
| --- | --- | --- |
| Saddled mounts, warped permanents and temporary tokens are remembered from the stack | `src/ui/marked.ts` | Flags for them on a permanent |
| Prepared creatures are paired with their spell copy in exile | `src/ui/prepared.ts` | Which creature is prepared |
| Piles to choose between come as text such as `-- Pile 2 (3 cards) -- Island Bear Cub`, and the card names are read back out of it | `src/ui/pileLabels.ts` | The cards of each pile |
| Each engine loads a slightly different copy of the WASM, to hold memory down | `src/engine/load.ts` | Not a data gap: retest memory without it |

## Moving to a newer engine

1. Read upstream's changes for anything in the tables above. Upstream may fix a problem in different code from ours, leaving both fixes in.
2. Raise `MANABREW_COMMIT`. A patch whose surrounding code changed stops the build (`modify.py` expects each piece of text exactly once).
3. For each change upstream now covers, remove ours, then raise the number in `VERSION` and run `npm test` on the new build.
4. Update the tables.
