# MTG Roguelike

A free, single-player browser game: open packs, build a 40-card deck, fight AI opponents. Currently in planning.

- Read [docs/discovery.md](docs/discovery.md) before design or architecture work. Update its Decisions when the user decides something.
- Use the `publish` skill for all commits and publishing.
- Record every change to the engine, and every workaround for it, in [engine/README.md](engine/README.md).
- Never commit card images. They load from Scryfall.
- Anything a player might want to customize belongs in JSON content files, not code.
- Run `npm test` from PowerShell: from Git Bash every test file fails on the drive letter's case.
- Licensed AGPL-3.0-or-later. Check that any code or data we copy is compatible, and credit it.

## How to work

The user has usage to spare: choose what finishes sooner or comes out better over what saves tokens.

- Use subagents when they save time or add a second view: review, research, independent pieces of work. Small edits are quicker done directly.
- Run anything slow (whole games, engine builds, deploys) in the background and carry on meanwhile.
- While working, run only the tests that cover the change. Run the whole suite once, before the pull request.
- Check UI changes with the `check-screen` skill.
- Before merging a feature, run the `code-review` skill on it and fix what it finds.
- For a bug that is not obvious, use the `diagnosing-bugs` skill.
