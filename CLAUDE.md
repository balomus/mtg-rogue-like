# MTG Roguelike

A free, single-player browser game: open packs, build a 40-card deck, fight AI opponents. Currently in planning.

- Read [docs/discovery.md](docs/discovery.md) before design or architecture work. Update its Decisions when the user decides something.
- Use the `publish` skill for all commits and publishing.
- Record every change to the engine, and every workaround for it, in [engine/README.md](engine/README.md).
- Never commit card images. They load from Scryfall.
- Anything a player might want to customize belongs in JSON content files, not code.
- Licensed AGPL-3.0-or-later. Check that any code or data we copy is compatible, and credit it.
