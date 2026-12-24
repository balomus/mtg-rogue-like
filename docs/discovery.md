# Discovery: MTG roguelike web app

Status: draft, updated 2026-12-24. "Decisions" is agreed. Everything under "Proposed" or "Open questions" is not.

## Goal

A single-player, self-contained web app: a roguelike run built on real Magic games against AI opponents.
[Rogue Duelist](https://github.com/Thronior/ygo-rogue-duelist) is the model for the first version.
Later possibilities: modes beyond the roguelike, Android and desktop builds.

## Decisions

- **License:** open source, AGPL-3.0-or-later.
- **Format:** 1v1 with 40-card decks. It should feel like Limited (draft or prerelease), with new packs improving your pool during a run.
- **Core loop:** open packs, build a deck, play an opponent, earn coins, buy packs, repeat, with bosses.
- **No relics for now.** Matches are plain games of Magic. Extra rules can come once the core loop is fun.
- **Characters:** three original characters. Later they may have their own starting packs and powers.
- **Card pool:** all current Standard sets that stay after the January 2027 rotation, including the licensed ones. See "Card pool".
- **Starting packs:** 6 packs from one set, like a prerelease. Each character has their own set.
- **Lives:** 3 per run, to be adjusted through playtesting.
- **Selling:** players can sell cards for coins. Buying single cards is left out for now.
- **Opponents:** early ones build decks from simulated packs, later ones use stronger ready-made decks. See "Opponent decks".
- **Content is JSON wherever possible,** so players can swap in other eras or write their own opponents.
- **Free and non-commercial,** with a public repository.
- **Hosting:** a free static host, GitHub Pages preferred.

## How Rogue Duelist works

- Loop: pick a character, open packs, build a deck, duel a CPU opponent, earn coins, shop for packs and relics, repeat, with bosses along the way.
- Rules engine: the EDOPro core compiled to WebAssembly, running in the browser.
- Campaign rules: Python, run in the browser through Pyodide.
- Content: JSON files for packs, characters, relics and opponents.
- Its repository license is CC0. That does not cover the Yu-Gi-Oh! art and names in it.

Worth copying: engine in the browser, campaign rules kept apart from the engine, content as data.
Not worth copying: Python in the browser. We have no existing Python to reuse, so TypeScript throughout is simpler.

## Card pool

Standard has 20 sets with boosters today, and Forge has booster definitions for all 20. Six leave on 2027-01-29, when Nauctis enters.

| Group | Sets |
| --- | --- |
| Magic's own settings, staying (7) | Foundations, Aetherdrift, Tarkir: Dragonstorm, Edge of Eternities, Lorwyn Eclipsed, Secrets of Strixhaven, Reality Fracture |
| Licensed from other companies, staying (7) | Final Fantasy, Spider-Man, Avatar, Teenage Mutant Ninja Turtles, Marvel Super Heroes, The Hobbit, Star Trek |
| Leaving 2027-01-29 (6) | Wilds of Eldraine, Lost Caverns of Ixalan, Murders at Karlov Manor, Outlaws of Thunder Junction, Bloomburrow, Duskmourn |

The size of the pool is not a technical problem: Standard is about 5,500 cards, and each match only needs two decks.

**Decided:** use all 14 staying sets, as other open source projects do, and add Nauctis once Forge has its booster data.
Each set is its own content file, so any one can be removed quickly if a rights holder objects. Rotation need not remove a set from the game.

## Opponent decks

| Stage | Source | Why |
| --- | --- | --- |
| Early | Built automatically from simulated packs, using fewer packs or a weaker build | Same process as the player, so strength is comparable |
| Middle | Built from more packs than the player has opened | Gets stronger without hand-written decks |
| Bosses and late | Ready-made decks with a theme | Memorable, and stronger on purpose |

What we can build on:

- **Forge's Limited deck builder** (`forge-gui/src/main/java/forge/gamemodes/limited`, GPL-3.0): `LimitedDeckBuilder` picks colors and builds a 40-card deck from a pool.
  It is about 750 lines of Java to use as the model for a TypeScript version.
- **Forge's draft rankings** (`forge-gui/res/draft/rankings`): a ranked card list for each of our 14 sets.
- **[MTGJSON](https://mtgjson.com/) deck lists:** official products as JSON. Among them: Jumpstart half-decks (10 for Foundations, 121 for Jumpstart 2025, 51 for Marvel),
  and five single-color Welcome Decks each for Strixhaven, Spider-Man, Marvel, The Hobbit and Star Trek. Two Jumpstart halves make a 40-card deck.
  Check that a deck's cards are in our pool before using it. Jumpstart 2025 is its own set, outside the 14.
- **Forge's Adventure and Quest decks:** candidates for late bosses.
- **Moxfield and similar sites:** good for inspiration by hand. We found no official public Moxfield API, so do not collect decks from it automatically.

## Rules engine options

| Option | Runs in browser | AI opponent | License | Notes |
| --- | --- | --- | --- | --- |
| [`@manabrew/forge-wasm`](https://github.com/witchesofthehill/manabrew/tree/main/packages/forge-wasm) | Yes, WebAssembly | Forge's AI | AGPL-3.0+ | Has a typed TypeScript protocol and a Vite plugin. Young and pre-1.0. |
| [Forge](https://github.com/Card-Forge/forge) with its `forge-gui-web` module | No, needs a Java server | Forge's AI | GPL-3.0 | Includes a finished web match screen. Built for people hosting it on their own machine. |
| [Ironsmith](https://github.com/Chiplis/ironsmith) | Yes, WebAssembly | None found: the other seat passes automatically | Dual, one option is BSL 1.1 | A separate engine in Rust, not based on Forge. |
| Write our own | Yes | We would write it | Ours | Not realistic. |

### Facts checked about `@manabrew/forge-wasm`

- npm has 0.2.0, published 2026-08-31. The repository has been at 0.3.0 since 2026-09-21, but that version is not on npm.
- The README says `forgeAi`, `forgeAiSeats` and `seed` need 0.3.0.
- In 0.2.0 the engine is 35 MB (12 MB gzipped) and the card archive is 36 MB.
- The page must be cross-origin isolated (COOP and COEP headers). This rules out hosts that cannot set headers.
- **Not tested:** no game has been played on it yet. See "First task".

## Forge content we could reuse (GPL-3.0)

- **Rogue Commander**, an existing roguelike mode in Forge: about 19,000 lines of Java in `forge-gui/src/main/java/forge/gamemodes/rogue`,
  with paths, chests, bazaars, events, bosses and 172 custom card scripts in `forge-gui/res/rogue`. It has a desktop screen; we found no web one.
- Adventure mode: over 1,000 opponent decks (many are likely too strong for a Limited card pool), plus enemies, rewards and shops as data.
- Quest mode: opponent decks and 441 preconstructed decks.
- Edition files, with card lists, rarities and booster slot odds for each set.
- The card scripting language, which could power character abilities later.

## Card data and art

Use [Scryfall](https://scryfall.com/docs/api).

- **Data:** build a trimmed card file from the daily bulk download (Oracle Cards is 26 MB compressed). The game makes no live API calls.
- **Images:** load from `cards.scryfall.io` when needed and cache in the browser. Do not commit card images.
- Search, named, random and collection calls are limited to 2 per second, and other API calls to 10. The `*.scryfall.io` file hosts are exempt.
- Checked on one card: images send `access-control-allow-origin: *`, so `<img crossorigin="anonymous">` should work under COEP.
- Still to read by hand: Scryfall's image rules (its docs pages refused automated access).

## Legal points

- **License:** shipping `forge-wasm` means releasing this app under AGPL-3.0 or a compatible license, with source available. A closed-source version would not be possible.
- **Wizards of the Coast:** the [Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy) says not to use Wizards' IP in other games, and restricts logos and mana symbols.
  Many fan projects like Forge exist, but that is tolerance, not permission. Keep the app free, show the unofficial notice, ship no card images, and accept that a takedown is possible.

## Other references

- [Manabrew](https://github.com/witchesofthehill/manabrew): React client on the same engine. Best reference for the match screen (AGPL-3.0+).
- [Endstep](https://endstep.cc/): interface reference only, closed source.
- [MTGA-Forge](https://github.com/Gerrard-Capashen/MTGA-Forge): patches the Arena client and points it at a local Forge server.
  Useful only for ideas, since it depends on an Arena install.

## Hosting

The engine needs COOP and COEP headers, and GitHub Pages cannot set custom headers. The usual fix is
[coi-serviceworker](https://github.com/gzuidhof/coi-serviceworker), a small script that adds them in the browser and reloads the page once on the first visit.
The engine and card archive are large, so the first visit downloads tens of megabytes, then should come from cache.
If the workaround proves unreliable, move to a free host that lets us set headers, after checking its file size limit against the 35 MB engine.

## Proposed architecture

1. **Engine adapter:** the only code that knows about `forge-wasm`. Takes two decks and match settings, returns a result. Lets us swap engines.
2. **Run rules:** plain TypeScript with no interface or engine code. Seeded, fully unit-testable.
3. **Content packs:** JSON for sets, boosters, opponents, characters and shop prices. The built-in content uses the same format as player-made content.
   Files are checked against a schema when loaded, with errors a player can understand.
4. **Interface:** React and Vite, with a match screen and run screens.
5. **Saves:** in the browser (IndexedDB), with export and import.

## Proposed first version

- Pick one of three characters, open 6 starting packs and build a 40-card deck. Basic lands are free.
- 8 matches, with bosses at 4 and 8. Best of one, 20 life, 3 lives per run.
- Winning and selling cards pay coins. The shop sells packs, and the deck can be rebuilt between matches.
- Opponents play 40-card decks that start at Limited strength and improve through the run.
- One saved run, stored in the browser.
- Players can load their own content pack from a file.

Left out: relics, character powers, unlocks, overworld map, multiplayer, Commander, Android, importing decks from other sites.

## Open questions

- What are the three characters, and which set does each start with?
- How many coins do wins, packs and sold cards give or cost?
- Does losing a match cost a life and replay it, or cost a life and move on?

## First task: prove the engine

Before any game design is built, make a throwaway page that:

1. Loads the engine in Chrome and Firefox, and records load time and memory.
2. Plays a full 1v1 game against Forge's AI.
3. Measures how long the AI takes per decision.
4. Works when hosted on GitHub Pages with the header workaround.
5. Settles whether we use npm 0.2.0, wait for 0.3.0, or build it ourselves (needs JDK 18 to 21; this machine has 17).

If it fails, the fallback is a Java Forge server, which gives up "self-contained in the browser".

## Reference versions

| Repository | Commit |
| --- | --- |
| Card-Forge/forge | `16a4481` |
| witchesofthehill/manabrew | `1ec00ac` |
| Thronior/ygo-rogue-duelist | `cf95353` |
| mattpocock/skills | `688f28b` |
