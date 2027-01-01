# MTG Roguelike (working title)

A free, single-player web game: open booster packs, build a 40-card deck, and fight your way through a run of computer opponents in real games of Magic: The Gathering.

**Play it:** <https://balomus.github.io/mtg-rogue-like/> (a desktop browser, ideally Chrome; the first visit downloads tens of megabytes).

Found a problem, or want something? Use **Report a bug** or **Request a feature** at the top of any screen.

**Status:** early development. You can pick a character, open six packs, build a deck and play a run of eight matches, starting with one life. The run is saved in the browser. Between matches you choose your way on a map of opponents and stops, and a shop sells packs and buys cards. Matches 4 and 8 are against bosses with ready-made decks, set in [content/bosses.json](content/bosses.json). Lives, coins, prices and opponent strength are set in [content/run.json](content/run.json). Achievements unlock more lives, upgrades, characters, bosses and kinds of stop for later runs ([content/unlocks.json](content/unlocks.json)). Saves and achievements can be exported and imported, and your own characters, sets, bosses and settings can be loaded as a [content pack](docs/content-packs.md). See [docs/discovery.md](docs/discovery.md).

## Development

To test without playing every match, open the dev server with `?dev` in the address (`http://localhost:5173/?dev`). A panel on the deck and shop screens can win or lose the match, add coins or lives, or jump to a match or boss.

Needs Node 24 or newer.

```sh
npm run engine   # downloads the built rules engine into vendor/
npm install
npm test
npm run typecheck
```

The card lists and booster odds in [content/sets/](content/sets/) are generated: `node scripts/build-sets.mjs` rebuilds them, and `node scripts/build-rankings.mjs` rebuilds the card rankings in [content/rankings/](content/rankings/).

To change the engine build, edit [engine/modify.py](engine/modify.py) or the workflow, and raise the number in [engine/VERSION](engine/VERSION). Pushing that builds it and publishes a new release.

## Publishing

Every push to `main` is checked, built and published by [the Deploy workflow](.github/workflows/deploy.yml).

## Credits

[modern-screenshot](https://github.com/qq15725/modern-screenshot) (MIT) takes the picture sent with a bug report.

[coi-serviceworker](https://github.com/gzuidhof/coi-serviceworker) 0.1.7 by Guido Zuidhof (MIT) is copied into [public/](public/coi-serviceworker.js).

Card lists and booster odds come from [MTGJSON](https://mtgjson.com/) (MIT). Pack pictures load from [TCGplayer](https://www.tcgplayer.com/) and are not part of this project.

The rules engine is [Forge](https://github.com/Card-Forge/forge), compiled to WebAssembly by [Manabrew](https://github.com/witchesofthehill/manabrew).

The counter names and colours in [content/counters.json](content/counters.json) are Forge's, GPL-3.0.

The card rankings are Forge's draft rankings, and the opponent deck builder is a simpler version of Forge's `LimitedDeckBuilder`, both GPL-3.0. So are the lists of cards its computer player handles badly, [content/ai-weak.json](content/ai-weak.json), and of cards printed on both sides, [content/two-sided.json](content/two-sided.json).

Keyword icons, mana and tap symbols are from the [Mana font](https://github.com/andrewgioia/mana) by Andrew Gioia. The symbol designs are property of Wizards of the Coast, and the font's open license does not cover them. [content/keyword-icons.game-icons.json](content/keyword-icons.game-icons.json) is a replacement set from [game-icons.net](https://game-icons.net) by Lorc, Delapouite, Zeromancer and Skoll, licensed [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/): copy it over `keyword-icons.json` to use it.

## License

Code is licensed under [AGPL-3.0-or-later](LICENSE).

This is unofficial fan software. It is not affiliated with, endorsed by, or sponsored by Wizards of the Coast. Magic: The Gathering, its card names, rules text and art are property of Wizards of the Coast LLC. This project ships no card images; they load from [Scryfall](https://scryfall.com/).
