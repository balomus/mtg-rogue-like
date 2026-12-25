# Engine test (throwaway)

Proves whether `forge-wasm` is good enough to build on. Results are in [docs/discovery.md](../../docs/discovery.md). Delete this folder once the real engine adapter exists.

- `bot.js`: answers every prompt so games play themselves against Forge's AI, and records timings.
- `page.js`, `index.html`: the browser page. `npm run build`, then serve `dist/` from any static server.
- `pools.json`: card names per set from [Scryfall](https://scryfall.com/docs/api), for random 40-card test decks.
- `engine/modify.py`: our changes to the engine before building (card scripts per match, a fix for partly paid costs).
- `cards.js`: picks the card scripts a match needs.
- `.github/workflows/engine-test.yml` builds 0.3.0 from [manabrew](https://github.com/witchesofthehill/manabrew) source and publishes the page to GitHub Pages.
