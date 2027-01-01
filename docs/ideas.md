# Ideas to implement

The user's list, added 2026-12-30. Nothing here is designed or scheduled yet. When one is agreed, record it under "Decisions" in [discovery.md](discovery.md).

"Notes" are Claude's first answers. They have not been tested unless they say so.

## 1. Submit Bug and Submit Feature Request buttons

**Built on 2026-12-31:** `src/ui/Report.tsx` and the relay in [relay/](../relay/README.md).

For testers, until a full release.

- **Submit Bug:** on every screen. Creates an issue on the GitHub repository, with a text field for details.
- **Submit Feature Request:** the same, for new ideas.
- Both offer a screenshot taken by the app (not uploaded by the user), and send whatever else the app knows without asking, such as the full match log.
- Long term: ask Claude in VS Code to go through the reports, summarize them, and decide together what to do.

**Notes**

- GitHub calls both "issues" and tells them apart by label. The usual labels are `bug` and `enhancement` (a feature request, close to a "story").
- Reading them later works today with GitHub's command-line tool, which this project already uses.
- **The catch is sending.** The game is a static site, and a key that can create issues cannot be put in it, since anyone could take it. Two ways:
  - Open GitHub's "new issue" page with the text filled in. No server, but the tester needs a GitHub account, and a screenshot and a full log do not fit in the link.
  - A small free relay (for example a Cloudflare Worker) that holds the key. Testers need no account, and logs and screenshots can be sent. It needs spam protection.
- The user is fine with using a relay (2026-12-30). GitHub does not offer one, so it would be an outside service such as Cloudflare Workers.
- The repository is public, so reports would be too. Screenshots show card art, which we otherwise never put in the repository; they may be better stored by the relay, privately.
- A screenshot taken by the app looks feasible: card images already allow it. A log plus the match's seed and answers (see 4) would help more than a picture.

## 2. Unlocks and upgrades between runs

**Built on 2026-12-31:** see "Unlocks between runs" under "Decisions" in [discovery.md](discovery.md). A reroll and choosing a changing shop set are not built. Sparks and buying were replaced by goals on 2027-01-01.

Either spend the existing coins, or a rarer currency (say 1 per win, 2 per boss).

- **Must not arcade-ify the match itself:** no extra starting life, no one-use damage items and the like.
- Ideas: new characters with other sets; a "carry-forward" slot to keep chosen cards into the next run; extra starting packs; extra starting coins; more coins per match. Open to more.

**Notes**

- A second currency keeps unlocks from competing with packs during a run. With one currency, players choose between now and later, but balancing is harder.
- More ideas in the same spirit: a third life; a pack reroll; choosing one of the two changing shop sets; a better sale price; a look at the next opponent's colours; extra bosses in the pool.

## 3. Save a match in progress

More important to the user than replays (2026-12-30).

Close the tab on turn 4, reopen, choose to continue, and be exactly where you were: tapped cards, life, land drop and all. Today the match restarts.

**Notes**

- The engine has promising tools, seen in its interface but **not tried**: a fixed shuffle seed, a journal of every decision (with checks of the game state and random numbers), and rewind.
- The likely way: save the seed and decisions, and replay them quickly on reload. The open questions are whether the opponent's AI repeats its choices exactly, and how long catching up takes late in a match.
- Needs a short experiment before any promise.
- **Tried on 2026-12-30** (headless Chrome, bot against Forge's AI, engine-1ec00ac): the seed plus the player's answers, fed to a new engine after a page reload, gave the same board at every prompt, AI included.
  Six matches with `forgeAiPolicy: "deterministic-v1"` and six without, 11 to 19 turns. Catch-up took 7 to 13 s, about 45 ms per answer.
- Use that setting anyway: without it the AI has a time limit per decision, so a slower or busy computer could play differently. It was not seen here.
- A saved match will not survive an engine update: the engine's notes (manabrew `docs/DECISION_REPLAY.md`) say replay needs the same build.
- Not tried: a person's answers (undoing mana, cancelling, ordering), a slow computer, Firefox. Design: [match-saving.md](match-saving.md).

## 4. Replays

**Built on 2026-12-31:** see "Replays" under "Decisions" in [discovery.md](discovery.md). Stepping through a replay is not built.

Watch a match back: to see why you lost, how a combo worked, why a creature died, and to help with bug reports. How hard?

**Notes**

- **Recording what the screen showed is the easier way** (moderate work). The screen already receives every board state, so they can be stored and stepped through. It shows only what the player could see then.
- The user asked whether replays can come from the same data as 3. If 3 works, yes: run the match again from the seed and decisions, pausing between steps. The saved data is small enough to attach to a bug report.
- Re-running the engine from the seed and decisions shares its unknowns with 3, and may not survive an engine update.
- This would replace the decision "No way to rewatch matches is needed".

## 5. A visual run map

**Built on 2026-12-31,** without horde mode: see "Run map" under "Decisions" in [discovery.md](discovery.md).

- Nodes to choose between, with the path taken highlighted. Viewable any time during a run (shop, deck builder, match), not on the start screen.
- Branching paths. Some information on nodes, such as the set an opponent uses.
- Bosses randomized. Special nodes: random events (a short horde mode, a match against a weaker opponent, gain a life), treasure rooms (coins, packs).

**Notes**

- Yes, the run is linear today: 8 matches, bosses at 4 and 8. Each boss is already picked from two by the run's seed; more bosses would give more variety.
- Nodes, rewards and odds belong in JSON, like other content. Horde mode needs its own rules and is the most work of the events listed.

## 6. Several saved decks

- Save several decks in one run and pick one before a match. A card can be in any number of them.
- If possible, a short summary of the kind of deck the opponent has.
- Selling: warn before selling a card that is in a deck; sort or filter by in a deck or not; keep deck cards out of sales by default.
- A button to sell everything not in any deck, after a confirmation.

**Notes**

- The opponent summary is feasible: its deck is built before the match, so colours, creature count, cost curve and notable card types can be counted. A label such as "aggressive" would be a rough rule of thumb.

## 7. An easier map to read

Asked for on 2026-12-31. The map feels crunched and its lines are hard to follow. Look at how other roguelikes and roguelites lay theirs out.

**Notes**

- Code: `src/ui/Map.tsx`, the `.map` rules in `src/ui/style.css`, and `src/run/mapmaker.ts`, which decides what links to what.
- At 1920x1080 several links from one step to the next are long and cross, mostly around the stops.
- The map is also shown during a match, and is stored in the save, so a change to how it is drawn must still read old maps.

**Built on 2026-12-31:** see "Easier run map" under "Decisions" in [discovery.md](discovery.md).
New kinds of stop, such as a shop or a card reward, are for later.

## 8. A mobile view

Asked for on 2026-12-31: every screen should work in a phone's browser without problems.

**Notes**

- The layouts assume a wide window, a pointer that can hover (card preview) and a keyboard (Space, Enter).
- Memory is not expected to block the user's phone (a Pixel 8a with 8 GB): a match peaked near 1.2 GB in desktop Chrome with only the match's cards ("Engine test results" in [discovery.md](discovery.md)).
  Untested on any phone: memory, speed, Android closing a background tab, and iOS Safari with the cross-origin workaround.
- The user tried a phone on 2026-12-31: the hand cannot be seen, so no match can be played. So the first step is just enough of a match layout for a phone to play one, then the memory test, then the other screens.
- A first visit downloads about 25 MB.
- `scripts/browser.mjs` only emulates a desktop window.

**Built:** the match screen on 2026-12-31, and the other screens on 2027-01-01. See "Phone layout" under "Decisions" in [discovery.md](discovery.md).

## Small tweaks

- Bought packs should be opened automatically and their cards added to the collection.

Settled (2026-12-30): go straight into opening the pack after buying, keeping the existing option to skip the animation.

## Later acts

Raised on 2027-01-01 while settling goals: more acts after the second, and achievements that let a player who has done an act often enough start at a later one. Not designed.

## Card backs and sleeves

Raised on 2027-01-01: other card backs or sleeves as achievement rewards. Not designed.
