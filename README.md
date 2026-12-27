# MTG Roguelike (working title)

A free, single-player web game: open booster packs, build a 40-card deck, and fight your way through a run of computer opponents in real games of Magic: The Gathering.

**Status:** early development. You can play one match locally with two fixed decks, set in [content/decks.json](content/decks.json). See [docs/discovery.md](docs/discovery.md).

## Development

Needs Node 24 or newer.

```sh
npm run engine   # downloads the built rules engine into vendor/
npm install
npm test
npm run typecheck
```

To change the engine build, edit [engine/modify.py](engine/modify.py) or the workflow, and raise the number in [engine/VERSION](engine/VERSION). Pushing that builds it and publishes a new release.

## Credits

The rules engine is [Forge](https://github.com/Card-Forge/forge), compiled to WebAssembly by [Manabrew](https://github.com/witchesofthehill/manabrew).

Keyword icons, mana and tap symbols are from the [Mana font](https://github.com/andrewgioia/mana) by Andrew Gioia. The symbol designs are property of Wizards of the Coast, and the font's open license does not cover them. [content/keyword-icons.game-icons.json](content/keyword-icons.game-icons.json) is a replacement set from [game-icons.net](https://game-icons.net) by Lorc, Delapouite, Zeromancer and Skoll, licensed [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/): copy it over `keyword-icons.json` to use it.

## License

Code is licensed under [AGPL-3.0-or-later](LICENSE).

This is unofficial fan software. It is not affiliated with, endorsed by, or sponsored by Wizards of the Coast. Magic: The Gathering, its card names, rules text and art are property of Wizards of the Coast LLC. This project ships no card images; they load from [Scryfall](https://scryfall.com/).
