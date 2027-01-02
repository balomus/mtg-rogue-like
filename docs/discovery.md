# Discovery: MTG roguelike web app

Status: draft, updated 2026-12-24 with the engine test. "Decisions" is agreed. Everything under "Proposed" or "Open questions" is not.

## Goal

A single-player, self-contained web app: a roguelike run built on real Magic games against AI opponents.
[Rogue Duelist](https://github.com/Thronior/ygo-rogue-duelist) is the model for the first version.
Later possibilities: modes beyond the roguelike, Android and desktop builds.
The user's list of ideas, not yet agreed, is in [ideas.md](ideas.md).

## Decisions

- **License:** open source, AGPL-3.0-or-later.
- **Format:** 1v1 with 40-card decks. It should feel like Limited (draft or prerelease), with new packs improving your pool during a run.
- **Core loop:** open packs, build a deck, play an opponent, earn coins, buy packs, repeat, with bosses.
- **No relics for now.** Matches are plain games of Magic. Extra rules can come once the core loop is fun.
- **Characters:** three original characters, each starting with boosters from one set. Powers for them were considered and dropped on 2027-01-01, see "More content".
  - Starship Captain: Star Trek
  - Echoverse Planeswalker: Reality Fracture
  - Master of the Elements: Avatar: The Last Airbender
- **Card pool:** all current Standard sets that stay after the January 2027 rotation, including the licensed ones. See "Card pool".
- **Starting packs:** 6 packs from one set, like a prerelease. Each character has their own set.
- **Lives** (2026-12-31): a run starts with 1, and unlocks add up to 3 more (before this it was 3).
- **Losing:** a lost match costs a life. You must beat an opponent to move on. With no lives left, the run ends and you start over.
- **Replays** (2026-12-31): finished matches can be watched again. This replaces "no way to rewatch matches is needed".
  - **Kept:** every match of the current run and of the previous one. A run pushes out the previous one only once it has a finished match.
  - **Opened from:** the match result screen, a completed node on the map, and a list on the start screen.
  - **Controls:** play, pause and speed (1x, 2x, 4x). Stepping and turn jumps are left out for now.
  - **Opponent's hand:** face up in replays, with a switch to hide it. Live matches are unchanged.
  - **Engine updates:** older replays stay listed, marked as from an older version, and cannot be played in the game.
  - **Bug reports** attach every kept replay and the match in progress, dropping the oldest if too large. A crashed match's record is kept too.
  - **Developer tool:** loads a report's attachments, to watch its replays or carry on its unfinished match. No replay export or import for players.
- **Coins:** starting values, to be adjusted through playtesting. See "Coin values".
- **Selling:** players can sell cards for coins. Buying single cards is left out for now.
- **Opponents:** early ones build decks from simulated packs, later ones use stronger ready-made decks. See "Opponent decks".
- **Content is JSON wherever possible,** so players can swap in other eras or write their own opponents.
- **Free and non-commercial,** with a public repository.
- **Hosting:** a free static host, GitHub Pages preferred.
- **Rules engine:** `forge-wasm`, using our own build of 0.3.0 from a pinned manabrew commit until npm has it. A new engine for every match, given only that match's card scripts. See "Engine test results".
- **Engine build:** built by CI from `engine/` and kept as a GitHub Release, named in `engine/VERSION`.
- **Engine differences** (2026-12-30): each one is listed in `engine/README.md` with how to tell that upstream has caught up.
- **Engine adapter:** `src/engine/`. It passes prompts and board state through in the engine's own types, and reports won, lost or failed.
- **Match pacing follows MTG Arena:** pass automatically when the player has no real response, stop only at a few key moments, and always allow a response to the opponent's spells and abilities when one is possible.
- **Match screen look takes cues from Arena** (and the projects under "Other references"): larger cards, with a bigger view on hover.
- **Cards entering the battlefield** drop onto the table, with no pop-up. Unblocked attacks are announced with "No blockers" before they hit.
- **Life totals** sit at the top and bottom centre, beside each hand, as in Arena.
- **Combat is animated:** attackers step forward, blockers move in front of them, and damage shows only after the hit has played.
- **Damage from spells and abilities** is a bolt from its source and an impact, shown before the board changes.
- **Card preview** sits beside the card under the pointer; a card in hand grows where it is, as in Arena.
- **Library, graveyard and exile** are drawn as piles. Clicking a graveyard or exile lays its cards out.
- **Identical lands and tokens stack** with a count. Any difference (tapped, counters, damage) makes a separate stack.
- **Tapped cards** tilt, with an arrow over the art.
- **Player portraits** are for later, perhaps pixel art.
- **Keyword icons** come from the Mana font, set in `content/keyword-icons.json`; mana and tap symbols from its npm package. The user accepted the risk on 2026-12-27: the designs are Wizards'.
  If anyone objects, copy `content/keyword-icons.game-icons.json` over it.
- **Art-only cards on the battlefield** may become a player option later. Not now.
- **Creature status** (power, toughness, keywords, counters) sits under the card, so the whole card shows.
- **Changed power or toughness** shows blue above the base value and red below it. +1/+1 and -1/-1 counters are numbered discs on the card, as in Arena.
- **Opponent's pace:** each of its actions stays up long enough to follow, like playing a person who decides quickly. Timings are in `content/pacing.json`.
- **Player-adjustable pacing** may be added later as a setting. Not needed for now.
- **The player orders all their own triggers,** identical ones too.
- **Triggers and what they do** are held briefly, with a small pulse on the card, so they can be followed (`triggerMs` in `content/pacing.json`).
- **Choices made for a card,** such as a colour, show under it and in the large view.
- **Damage on a creature** shows as lower toughness under the card, in red, until it wears off. The large view still gives the real toughness and the damage.
- **Every kind of counter** (2026-12-30) is a coloured disc with its number on the card, one for each kind; the large view names them. Names and colours are in `content/counters.json`, from Forge's `CounterEnumType`.
- **Token art** is the official token from the set of the card that made it, for example Bloomburrow's Food from a Bloomburrow card.
- **Paying mana:** auto-pay, with the option to tap chosen sources by hand.
- **Opening packs feels like a real one:** the sealed pack's picture, a tearing animation, then the cards turning over, rare ones last.
- **Deck builder follows [Draftmancer](https://draftmancer.com/):** cards stacked in columns with name and cost showing, sorted by mana value, color, rarity or type, with filters.
- **Automatic basic lands,** as in Draftmancer: fill up to 40 cards, aiming for 17 lands, shared by color. They follow the deck and can be set by hand.
- **Auras and equipment** are tucked under the card they are attached to, name showing.
- **Blockers** stand side by side in front of their attacker, which is given room so it is clear who blocks whom.
- **The player can always see a response window in combat:** "No blockers" is said as soon as blocks are settled, and the prompt says which chance this is (before blocks, before damage, after first-strike damage).
- **Pack pictures are the official ones, from TCGplayer's image host.** The user accepted the risk on 2026-12-28 and is not asking TCGplayer for permission.
  `content/pack-pictures.json` changes the address, for all sets or one.
- **Opponent strength** (2026-12-29): built from 4, 5 and 6 packs in matches 1 to 3, and 7, 8 and 9 in matches 5 to 7. Set in `content/run.json`; the numbers for matches 4 and 8 are used only if a match has no boss.
- **Bosses** (2026-12-29): ready-made 40-card themed decks in `content/bosses.json`, two for match 4 and two for match 8, one picked by the run's seed. The builder names the boss and theme beforehand.
- **A match counts as soon as it ends,** so reloading cannot undo a loss. Reloading mid-match returns to the start screen (2026-12-30).
- **Scry, surveil and the like** (2026-12-29) show each destination as its own column.
- **Searching** a library, hand or graveyard is one prompt showing every card: those that can be taken first and lit, the rest visible but not selectable.
- **Battlefield** (2026-12-29): creatures in front; behind them the lands and, apart from those, other permanents, as in Arena. Attached cards stay with their host.
- **Tapping lands for mana is not listed** among the actions; click the land.
- **The shop** (2026-12-29) opens after each match, and from the deck builder. Not before the first match, so starting cards cannot be sold early.
- **Selling** is one copy at a time, or all extras beyond 4 of a name. The extras button never sells a copy that is in the deck.
- **Shop sets' rotation:** the two other sets never repeat from one win to the next.
- **Memory is a concern:** up to 5 GB is too much. Look into lowering it early rather than late.
- **Start screen** (2026-12-30): shown every time. With a saved run it offers Continue and New run; saves and content packs are handled there.
- **Content packs** (2026-12-30): one JSON file, one loaded at a time, format in `docs/content-packs.md`. Meant to be easy to extend, including by people who are only comfortable editing JSON.
  Characters, sets and bosses are added to the built-in ones, and one with the same name replaces the original; a line in the file can leave the built-in characters or bosses out.
  Run settings override only what is given. Changing the pack abandons the run.
- **Characters with several sets** (2026-12-30): starting packs are dealt across the sets in turn, the shop sells all of them plus the two changing ones, and basic lands start from the first.
- **Rankings are optional in a pack:** without one, cards keep their place on the built-in lists, and others are judged by rarity.
- **Character portraits from packs** are for later.
- **Confirming an empty choice** (2026-12-30) asks "Choose none?" first, when there was something to choose.
- **Cards the computer plays badly** (2027-01-01) are left out of the decks built for opponents, never out of the player's packs. The list is `content/ai-weak.json`, from Forge's `AI:RemoveDeck:All`.
- **Card backs** (2027-01-01) are the official one, loaded from Scryfall (`content/card-back.json`). The design is Wizards'; the user accepted that. Other backs or sleeves may become achievement rewards.
- **Face-down and face-up piles** show as cards to choose between, and a library's top card shows on the library when something lets its owner see it.
- **Attacking and blocking** (2027-01-01): shown on the battlefield itself. A pop-up was tried first and dropped, as the user found going back and forth to respond too much. Blockers stand across from their attacker, joined by lines, with no numbers, since damage lands together. Blocked attackers stay in their row, and those getting through step forward, labelled with their damage. Creatures out of the fight are dimmed, and the defender's life shows what it will become. An attack that gets blocked pauses even when there is nothing to respond with.
- **Cards printed on both sides** (2027-01-01): both faces can be viewed. Hovering shows them side by side, and a phone's large view has a button to turn the card over.
- **Undo** beyond that is left for later. The engine's rewind feature may be looked at then; it is untested.
- **Build a deck for me** (2026-12-30) is in the deck builder, ranking cards from every set.
- **Concede** (2026-12-30): a match can be given up, which counts as a loss.
- **Scry** (2026-12-30): label the top and bottom of the library, and reorder the cards horizontally.
- **Choosing a creature type** (2026-12-30): search over every type, with the types in the player's deck offered first.
- **Cards playable from a graveyard or exile** (2026-12-30) are in a second hand to the right, with a purple glow when they can be played. Picks that are only from the hand are made in the hand.
- **Summoning sickness** (2026-12-30) shows on every creature, whoever's turn it is.
- **Bought packs** (2026-12-30) go straight to opening after purchase, with the option to skip the animation kept.
- **Saving mid-match** (2026-12-30) matters more than replays. A replay may be re-run from the same saved data, with its limits accepted.
- **Online** (2026-12-30): public at <https://balomus.github.io/mtg-rogue-like/>, published from `main` by the Deploy workflow.
- **Working through the ideas** (2026-12-30): agreed. Proposed order: bug reports (1), saved decks (6), run map (5), unlocks (2), replays (4) when convenient. Going online and bug reports are done.
- **Bug and feature reports** (2026-12-30): sent through our own relay on Cloudflare ([relay/README.md](../relay/README.md)). The text is public on GitHub; the picture, log and saves are kept by the relay.
- **Match result** (2026-12-30): shows what was earned and stays until the player clicks.
- **Resuming a match** (2026-12-30): by replaying it from the seed and answers. A wait of about 10 seconds is fine. Continue always resumes, with no restart option. Design: [match-saving.md](match-saving.md).
- **Several saved decks** (2026-12-31): a run holds any number of decks, and the one showing is played. A card can be in any of them. The shop lists cards not in a deck by default, asks before taking a copy from one, and can sell all the rest. The opponent's colours, spell counts and mana curve are shown, with no "aggressive" style label.
- **Run map** (2026-12-31): connected paths, left to right, 2 or 3 nodes per step, meeting at each boss. Fixed when the run starts and kept in the save. Numbers are in JSON.
  - **Length:** every path has 8 matches, bosses at 4 and 8, and a stop after matches 2 and 6.
  - **Everything is visible from the start,** including each opponent's set, colours, spell counts and curve, and the bosses. A trial: the user wants to see how it feels. Only what a mystery stop holds is hidden.
  - **Hard matches:** 3 extra packs, 175 coins for a win. At most one per step, none in match 1.
  - **Treasure:** 150 coins, or 2 packs of a set named on the map. **Rest:** one life, which can go above 3.
  - **Mystery:** 40% a bonus match, 20% each 100 coins, a pack or a life.
  - **Bonus match:** one try against a 3-pack opponent. A win pays 150 coins; a loss costs no life and pays nothing. Either way the run moves on, and the player is told this as the match begins.
  - **Choosing** a node is final. Between matches the map is the main screen, and the map, deck builder and shop are always reachable (the shop once the first match is over). In a match the map can only be looked at; leaving means playing it out or conceding.
  - **Look:** opponents are shown by art from their best card, stops by icons, the path taken is highlighted.
  - **Runs from before the map** keep their match and opponent, and branch from there. Horde mode and more bosses are left for later.

- **Easier run map** (2026-12-31): replaces the path widths, stops, hard matches and look above where they differ.
  - **Look:** a trail, left to right: round art-only places joined by dotted lines. The places that can be chosen next are named; others show their name when pointed at or clicked. The routes on from a pointed-at or picked place light up and the rest dims. Clicking the picked place again, the start, the place stood on or blank map unpicks it (2027-01-01).
  - **Acts:** two, of 4 matches each, each on its own screen. Either can be looked at at any time; the map opens on the current one.
  - **Shape:** up to 6 rows, as few as 2 or 3 in places, 1 or 2 links on from a place, so that a choice shuts other routes off, as in Slay the Spire.
  - **Stops:** three stop columns per act, after matches 1, 2 and 3 of it. Every route gets 1 to 3 stops per act, and at most one rest. Still treasure, rest and mystery only.
  - **Matches:** 8 on every route, bonus matches not counted. A route may be made easier by choosing it.
  - **Hard matches:** about one match in five, never match 1.
  - **Runs in progress** keep their places and links, drawn the new way.
  - **Start:** a marker where the run sets out, leading to the first choices. Act 2 sets out from act 1's boss.
  - A phone layout may later turn the trail upright.
- **Phone layout** (2026-12-31): designed for a phone held upright, and players are never asked to turn it. Held sideways, the match rearranges for the wider, shorter screen. The desktop layout is unchanged.
  - **Address bar:** a Full screen button is in the menu. Installing to the home screen as an app is not decided.
  - **First step:** everything a match can ask of the player, and the result screen. Replays, the map during a match and the other screens come after the user has tried it.
  - **Hand:** fanned and always shown. A tap opens the large view, with a button to cast or play the card.
  - **Battlefield:** a tap does what a click does, and press and hold opens the large view. A tap on a card with nothing to do opens it too. So does a tap on a card with an ability or spell to use, which is then a button there: mana can be taken back, but these cannot (the user set off a planeswalker ability while trying to read it, on 2027-01-01).
  - **On screen:** life totals, hand and library counts, graveyard and exile, turn and current step, the prompt and two buttons. The log, Full control, Concede and the report buttons are behind a menu button.
  - **Crowded battlefield:** cards shrink as a row fills, down to a smallest readable size, then the row swipes sideways.
  - **Between matches** (agreed from mockups on 2027-01-01):
    - One line shows the match, lives and coins, with Map, Deck and Shop as tabs at the bottom. Main menu, Abandon run and the report buttons are behind ☰.
    - **Map:** upright it climbs from the bottom to the boss, with what is at a picked place under it. Sideways it stays left to right.
    - **Deck builder:** "Your cards" and "Deck" tabs, three cards to a row, with the count and Start pinned. The count opens the curve, basic lands, "Build a deck for me" and the opponent. A tap adds or removes and holding shows the card large, as both are easy to undo.
    - **Shop:** Buy packs and Sell cards tabs. A card is sold from the large view, never by one tap, as a sale cannot be undone.
    - **Start screen:** Continue or the characters, and Achievements. Saves and content packs are behind ☰.
    - **The rest** (packs, unlocks, keeping a card, replays, the end of a run) is only made to fit.
    - **Sideways:** the tabs go down the left, and panels sit beside what they are about.
- **Unlocks between runs** (2026-12-31; sparks and buying were replaced by goals, see "More content"). The user wants a very long list over time, as in Vampire Survivors.
  - **Unlocks** are on for later runs, each upgrade with a switch. None may change the match itself.
  - **Keeping cards:** whenever a run ends or is replaced, however far it got, pick any card from its collection to start the next run with, whichever character. It is used up by that run, and can be picked again from it. No win is needed: the user chose this on 2026-12-31, knowing a card can be fished for by abandoning runs. A second slot can be unlocked.
  - **Progress** is stored apart from the run, and can be exported and imported.

- **Recruit, Peddler and Mirror** (2027-01-01). Numbers are in `content/run.json`.
  - **How often:** each kind of stop has a weight: treasure 3, mystery 3, rest 2, Recruit 2, Peddler 2, Mirror 1. At most one Mirror on a route, as with rest. Mystery keeps its four outcomes.
  - **Recruit:** take one of three rares or mythics (mythics about as often as in packs), each of a different colour, or none, which gives nothing. All three are from one set, named on the map; the cards are hidden until there.
  - **Peddler:** 4 uncommons, 3 rares and 1 mythic, one copy each, no restocking, from the sets the shop is selling then. Prices 30, 100 and 200 coins.
  - **Mirror:** copy one card you own, once, for free. Not basic lands or cards in unopened packs. The copy can be sold like any other.
  - **On the map:** round icons of our own drawing: a banner, a coin bag and a hand mirror.
  - **Screens:** each stop has its own. A tap or click shows a card large, with a Take, Buy or Copy button: three cards side by side for Recruit (on a phone too), a grid like the shop's for Peddler, the collection with the deck builder's filters for Mirror.
  - **Moving around:** until the stop is taken or left, the player can go freely between it, the map, the collection and the shop, to learn what they need before choosing.
- **More content** (agreed 2027-01-01; stages 1 to 3, the bosses, map stops and goals, are built, the rest is not). **Reference Vampire Survivors** when designing it.
  - **Order,** each stage released on its own: bosses, map stops, goals, rivals, horde mode. Bosses and stops are open to everyone until the goal system locks them.
  - **No character powers,** and no others like them: the user wants to steer clear. Making bosses special beyond their decks may come, but is to be discussed first.
  - **Bosses:** six new ones, making five each at matches 4 and 8, each from a different set with its own theme and original name. Claude writes the names and decks, the user judges how hard they are. Of the six new ones, two are open from the start and four are unlocked.
  - **Map stops:** **Recruit** (pick one of three rare cards to keep), **Peddler** (buy single cards, an exception to not selling singles, at this stop only) and **Mirror** (copy a card you own). All unlocked by goals.
  - **Goals replace sparks:** every reward, upgrades included, comes from meeting a goal (an "achievement").
    - All are active at once; none is chosen or pinned in the game.
    - The list shows everything the player could get done in their next run: the next step of a chain, and nothing that needs content not yet unlocked. A total is shown, but not what the rest are.
    - The list can be opened at any time, in a match too. It has the open ones and an Unlocked part. Nothing about goals shows on the match screen itself.
    - A met goal gives its reward at once, with a message saying what was done and what it unlocked. Never during a match: after it. Outside a match, at once. Several are shown one at a time.
    - Goals may count things done in matches: spells cast of each colour, creature spells, opposing creatures that die, damage dealt.
    - Progress counts in lost and abandoned runs too.
    - Keep the start small. Early goals are easy, so that something new turns up in the first run or two.
    - Unlocks apply from the next run, as a run's map is fixed at its start (Claude's choice).
    - Totals count from when this is released; nothing from before is credited.
    - **Locked at the start:** the Recruit, Peddler, Mirror and mystery stops (treasure and rest are open), and the bosses Tamsin Redline, Professor Quillon Frond, Madam Vesper and Admiral Sorrel Vance.
    - Goals name bosses by act ("Beat an act 1 boss"), and more acts may come.
    - **Extensible:** more goals and rewards keep being added, as in Vampire Survivors, so the list is content and a new goal should rarely need code.
    - **Starting clean:** the release wipes unlocks already bought. This replaces "what is already bought stays owned".
    - **The list:** closest to done first, with the number unlocked at the top. In a match it is behind ☰ on a phone and a button on desktop, with totals as of the last finished match.
    - **No pile-up of rewards** (2027-01-01): a goal counts from the start of tracking, even before it is listed, so the numbers are set high enough that one sitting does not meet a string of them.
    - **First 36 goals** (numbers are guesses), goal then reward:
      - Open at once: win a match, Recruit; win 3 matches, second life; cast 20 creature spells, mystery stop; 15 opposing creatures die, +50 starting coins; deal 100 damage, wins pay 15% more; earn 3,000 coins, Peddler; buy 15 packs, cards sell for 25% more; visit 2 treasures, keep a card.
      - After a first win: cast 40 white / blue / black / red / green spells, the Marvel / Strixhaven / Lorwyn / Tarkir / Hobbit character; rest 3 times, Turtles character; beat an act 1 boss, seventh pack.
      - After the reward before in brackets: win 10 matches, third life (second life); win a run, fourth life (third life); spend 5,000 coins, +50 more (starting coins); deal 500 damage, +15% more pay (pay); sell 300 cards, +25% more (sale); win a run that began with a kept card, second keepsake (keepsake); win 10 hard matches, eighth pack (seventh pack); take 3 Recruit cards, Mirror (Recruit); copy 3 cards, Aetherdrift character (Mirror); buy 5 Peddler cards, Spider-Man character (Peddler); hold 1,500 coins at once, Final Fantasy character (Peddler); win 3 bonus matches, Edge of Eternities character (mystery).
      - After the seventh pack: win 5 hard matches, Foundations character; beat 3 act 1 bosses, Tamsin Redline; beat Snikka Cinderpot, Professor Frond; reach the act 2 boss, Madam Vesper; beat Thane Brannoc, Admiral Vance; win a run as the Captain / Planeswalker / Master of the Elements, and win 3 runs, the four mixed characters.
  - **Mixed characters:** Frontier Admiral (Star Trek, Edge of Eternities), Rift Scholar (Reality Fracture, Strixhaven), Dojo Master (Avatar, Turtles) and Team-Up Champion (Spider-Man, Marvel). Built with the goals.
  - **Rivals:** named, hand-built themed decks met at hard matches once unlocked, six at first, weaker than bosses. **Ask before building:** how hard (medium?), whether any start unlocked, and more.
  - **More achievements** (agreed and built 2027-01-01, before rivals): long-term grinds, one-game feats and goals for each set, borrowed from MTG Arena's achievements. They reward coins, which go into the run being played or wait for the next, and count toward the goal for earning coins, raised from 3,000 to 5,000 to match. New card backs for the big ones are left for later. Rivals are to be unlocked by achievements too (the user's idea). The numbers are guesses.
  - **Horde mode:** an occasional map stop, unlocked by a goal: hold out for a set number of turns against waves of creatures. Winning gives a big reward, losing gives nothing and costs no life. Its rules are not designed, and it needs changes to our engine build.

## Run loop

**Agreed on 2026-12-28.** A starting point that may change.

- **Run shape:** 8 matches, bosses at 4 and 8, best of one, 20 life, 1 life plus unlocked ones.
- **After a win:** collect coins (see "Coin values"), visit the shop, face the next opponent.
- **After a loss:** collect coins, visit the shop, face the same opponent with the same deck. The payout is kept low, so that winning is what pays.
- **Closing the tab mid-match** loses nothing: Continue resumes it. See [match-saving.md](match-saving.md).
- **Engine failure:** replay the match, with no life lost and no coins.
- **Shop packs:** the character's set, plus two other sets that change after each win.
- **Deck editing:** between any two matches the player can change the deck or build a new one from their whole collection.
  There is no sideboard.
- **Deck rules:** at least 40 cards, any number of copies owned, free unlimited basic lands.
  The player can choose basic lands from any set in the game.
- **Between matches** the player picks a way on the map, with a stop after matches 2 and 6. See "Run map" under "Decisions".
- **Pack contents:** follow the real packs and their ratios, not a simplified version.
- **Opponents' sets:** a random one of the 14 each. Rebalance if playtesting shows some are much stronger.
- **Pack data:** MTGJSON, see "Pack data".
- **Saves:** one run in `localStorage`, saved after every change outside a match. It holds the character, seed, card pool,
  deck, coins, lives, match number, unopened packs and the current opponent's deck.
- **Later:** export and import of saves, and possibly resuming a match partway through.

Build order, each slice playable:

1. Pick a character, open 6 packs, build a 40-card deck, play one match against the fixed Black-Red deck.
2. The run: 8 matches, lives, coins, opponents built from simulated packs, win and game-over screens, save and continue.
3. Shop: buy and open packs, sell cards, rebuild the deck between matches.
4. Bosses: themed ready-made decks and a difficulty curve.
5. Content packs loaded from a file, and save export and import.

JSON in `content/`: a file per set (cards and booster odds), characters, run settings (match count, bosses, lives, coins, prices),
opponents and card rankings. Code: pack opening, run rules (`src/run/`, plain, seeded, tested), the opponent deck builder,
screens and content checks.

## Pack data

Checked on 2026-12-28.

- [MTGJSON](https://mtgjson.com/) (MIT) has play booster sheets and weights for all 14 sets. Its set codes for the two newest are `FRA` and `TRK`.
- Play boosters draw on bonus sheets too (`SPG`, `EOS`, `SOA`, `FCA`, `MAR`, `TLE`, `PZA`, `SDS`), so those files are needed.
- The engine has every card in all 14 play boosters. One name differs: MTGJSON's "All Good Things..." is "All Good Things . . ." in Forge.
- Its booster data comes from [magic-sealed-data](https://github.com/taw/magic-sealed-data), from
  [magic-search-engine](https://github.com/taw/magic-search-engine) (MIT). Sheet-based odds do not reproduce the printers' exact collation.
- For balance later: [17lands](https://www.17lands.com/) has draft play data. Permission has not been confirmed: its pages refused an automated reader on 2026-12-28, and a search found no clause
  allowing reuse. Check the copyright section of its [Terms of Service](https://help.tcgplayer.com/hc/en-us/articles/205004918) before release.

## Coin values

Claude's first guess, at the user's request. These belong in a JSON content file.

| Item | Coins |
| --- | --- |
| Start of a run | 0 |
| Win a match | 100 |
| Win a hard match | 175 |
| Win a boss match | 200 |
| Win a bonus match | 150 |
| Treasure, if the coins are taken | 150 |
| Coins from a mystery | 100 |
| Lose a match | 25 |
| Buy a pack | 100 |
| Sell a common / uncommon / rare / mythic | 2 / 5 / 25 / 50 |
| Sell a basic land | 0 |

## Match screen plan

Runs locally with two fixed decks. No menus, run rules or deployment yet.

1. **An ordinary game in the browser:** board, hand, stack, life totals, card images, and controls for the common prompts
   (starting player, mulligan, actions, mana, attackers, blockers, targets, yes/no, choosing cards, reveals, game over).
   Any other prompt is answered automatically, with a notice, so the game never stalls.
2. **The rest:** controls for the remaining prompts, then a check of memory use and hidden-tab behaviour in Chrome and Firefox.

### After part 1

Part 1 is built in `src/ui/` and was played by hand once. Agreed next, in this order.

**A: pacing** (done, and approved after play-testing on 2026-12-26)

- Pass automatically when there is nothing to do. The engine only offers actions the player can pay for; in three bot games about 92% of "Your move" prompts offered nothing but Pass.
- With a real action (a cast, or an ability that is not a mana ability), stop only for the opponent's spells and abilities, the player's two main phases, after attackers or blockers are declared, and the opponent's end step.
- Pause briefly on each opponent spell, even with no response, so it can be seen. (Replaced after testing by "Opponent's pace" under "Decisions".)
- An "End turn" button, a "Full control" switch that stops everywhere, and Space and Enter as shortcuts.
- Fix the log listing one spell two or three times.

**B: looks** (done, and approved after play-testing on 2026-12-27)

- Much bigger cards, scaled to the window (too small now on a 1440p screen), with a large preview on hover.
- Closer to Arena: centred battlefield, fanned hand, phase bar, stack floating over the board, main button at bottom right.
- Tapped cards tilt slightly instead of turning sideways.
- Foundations printings: images are looked up by name alone now, so lands come out with Marvel art.

- Triggered abilities: when asking for targets, show which ability is asking and what it does (unclear with Felidar Savior).
- Token images from the right set (see "Decisions").

Use Manabrew's screen as a reference and write our own code.

Tested by hand after A: instants, undoing mana, basic blocking, targeting and the keys.
Firefox and tab switching wait until there is a first playable version; assume Chrome until then.

### Part 2

Built on 2026-12-27, Chrome only. Played by hand on 2026-12-28: trigger ordering, scry and Ponder, colour, kicker, the die roll and blocking menace were fine.
An X cost (Primal Might), the trigger pulse and damaged toughness were marked as tested on 2026-12-28.

- Every prompt the protocol has now has controls (`src/ui/choices.tsx`); `diceRolled`, `scry`, colour, number, option and ordering prompts were the missing ones.
  With the current decks only the opening die roll and trigger ordering reach the player.
- The player orders their triggers, identical ones included.
- `?test=order`, `?test=look` and `?test=choose` reach the new controls. Ordering blockers for damage and picking several options or colours have not been seen in a game.
- **Hidden tab:** minimised or behind another tab, the match pauses; it resumed by itself after 60 seconds away.
- **Memory between matches:** fixed on 2026-12-28. About 0.8 GB for one match, but matches back to back grew by about 2.5 GB each from the fifth, until the tab crashed.
  - Cause: V8 shares compiled WASM between workers given the same bytes, and counts how often each function runs across them.
    After a few matches its optimising compiler (TurboFan) started on the engine's largest functions, at about 1 GB of memory each, several at once.
    A Chrome trace showed this, and with the optimiser off (`--js-flags=--liftoff-only`) eight matches stayed flat.
    A 20-second pause or a new tab helped because V8 had dropped the compiled engine, and the count with it.
  - Fix: every engine gets its own copy of the WASM, a few random bytes longer, so the count starts again each match (`src/engine/load.ts`). The engine build is unchanged.
  - Measured in headless Chrome, eight matches each: "Play again" stayed near 0.8 GB (dev server and production build);
    new engines in one page, playing finished matches, stayed between 1.2 and 1.5 GB (dev server). Three matches of about 63 turns stayed under 1.8 GB.
  - Not covered: one match with much more engine work than that (a very large board, say) could still reach the optimiser. Firefox is untested.
- **Engine crash (not reproduced):** casting Burst Lightning kicked without the mana, pressing Auto-pay, then Cancel was seen
  to fail the match ("type incompatibility when transforming from/to JS").
  - Tried again on 2026-12-28 with the same engine build: the match carried on, in Node, in headless Chrome and on the match
    screen (`?test=choose`), targeting either player or a creature, and on the screen during the opponent's turn too.
  - `tests/engine.test.ts` covers cancelling that payment after Auto-pay, after tapping by hand and at once, then undoing the mana.
  - Cause unknown, so nothing was changed. If it recurs, record the error screen's log and what was on the battlefield.
  - Not tried: other optional costs, Firefox.

## Next task

Sessions since the last retro: 4

The phone layout ([ideas.md](ideas.md) 8) was finished on 2027-01-01, see "Phone layout" under "Decisions". The user tried the first match screen on a Pixel 8a; the screens between matches have only been checked with touch emulation in headless Chrome. The user said on 2027-01-01 that the phone is good enough for now, and will report small issues as found.

**Agreed next** (2027-01-01): more content, see "More content" under "Decisions". Stage 1, the six new bosses, stage 2, the Recruit, Peddler and Mirror stops, and stage 3, goals, were built on 2027-01-01. The Arena-style achievements were added on 2027-01-01. **Next is stage 4, rivals**; ask before building. The combat pop-up and the two-sided card view were added on 2027-01-01 from the user's play testing, and the user said things are "looking good so far".
The new ones are Snikka Cinderpot, Tamsin Redline and Professor Quillon Frond (match 4), and Madam Vesper, Thane Brannoc Stonebraid and Admiral Sorrel Vance (match 8).
How hard they are has not been judged.
Nobody has watched whether the computer crews Tamsin Redline's vehicles or stations Admiral Sorrel Vance's spacecraft sensibly.
**To do** (asked for on 2027-01-01): automated tests that watch the computer play those mechanics. The user wants this kind of checking automated where possible, and will report what casual play turns up.
`content/bosses.json` holds the decks (card names as in `content/sets/`, at least 40), `src/run/boss.ts` picks and builds them, and `tests/engine.test.ts` plays each in a game.
The run map names the artist of each picture it shows (done 2027-01-01).

The new stops were checked in headless Chrome on desktop and emulated phone, and have not been played by hand. Their rules are in `src/run/stops.ts`, their screen in `src/ui/Stop.tsx`. Runs that already had a map have none of them.
Claude's choices: leaving asks first (a Peddler only if nothing was bought), each colour combination counts as its own colour for a Recruit, the one Mirror is per act as with rest, places above one another avoid holding the same stop. On the map, clicking the place stood on with nothing picked still opens it, for its replay button.

`src/ui/phone.ts` says what counts as a phone, `Touch.tsx` has tap and hold, `Sheet.tsx` the bottom panels and ☰ menu, and the layouts are at the end of `style.css`.

- **Claude's choices, not yet seen by the user:** in a match the stack is a card thumbnail at the right edge (hold it to read its text and targets), and the bottom panel keeps one height, so long prompts scroll.
- **Also Claude's, not yet seen by the user:** a match's ☰ menu has a Map button; copies shown together have a ×N badge; deck groups are headed "Costs 2"; New, Copy, Rename and Delete are behind "Saved decks"; on the upright map every other name sits above its place.
- **Still unasked:** is hold to read reliable while scrolling the deck builder, are the map's names large enough, and does the empty panel under the map (before a place is tapped) bother them.
- **Not tried on a phone:** pressing the Full screen button, a row crowded enough to swipe, Equipment, and speed and memory.

The easier map ([ideas.md](ideas.md) 7) was built on 2026-12-31 and checked in headless Chrome at 1920x1080; it has not been played by hand.
Numbers are under `map` in `content/run.json`, and are Claude's guesses: in particular `skipChance` 45 and `hardChance` 20. In a smaller window the map scrolls.
The map names the artist of each picture it shows, as Scryfall's image rules ask: the set files carry the names (2027-01-01).

Replays were built on 2026-12-31 and checked in headless Chrome; they have not been watched by hand. See [match-saving.md](match-saving.md).

Goals were built on 2027-01-01 and checked in headless Chrome on desktop and emulated phone; they have not been played by hand. The numbers are guesses.
`content/unlocks.json` holds the goals and rewards, `src/run/unlocks.ts` the rules, `src/ui/tally.ts` counts what happens in a match, `src/ui/Achievements.tsx` and `Keep.tsx` are the screens. A new goal on an existing total needs only a JSON line; a new total must be counted first.
A run keeps what was locked when it began (`locked` in the save), and its map is drawn without it.
Claude's choices, not yet seen by the user: damage counts any life the opponent loses; a token that leaves the battlefield for no visible zone counts as dying; coins earned include sales; bosses and characters added by a content pack are open from the start; on the packs and keep-a-card screens the list has a corner button.

The run map was built on 2026-12-31 and checked in headless Chrome; it has not been played by hand.

- `src/run/map.ts` has its rules, `mapmaker.ts` draws it from the run's seed, `src/ui/Map.tsx` shows it and `src/ui/Nav.tsx` is the bar between matches. Numbers are under `map`, `coins` and `opponent` in `content/run.json`.
- A route going by a column of stops is a place of kind `pass`, which is never drawn or stopped at.
- The whole map, with every deck and found pack, is in the save (185 KB early in a run). `settle()` brings a run without a map, or one played on in a tab with the old version, level with it.

Several saved decks was built on 2026-12-31 and checked in headless Chrome; it has not been played by hand. `parse()` in `save.ts` turns a save with one deck into "Deck 1".

Done on 2026-12-30 and 31: playtest finding L16, opening bought packs straight away, match saving ([match-saving.md](match-saving.md)),
putting the game online, and bug reports ([relay/README.md](../relay/README.md)).

The other Low and Feel findings are fixed and merged (pull requests #33 to #36). None of it has been played by hand.

Slice 5 (content packs, save export and import, the start screen) was built on 2026-12-30 and checked in headless Chrome; it has not been played by hand.
`src/run/content.ts` is the one place content comes from, `pack.ts` checks and applies packs, `src/ui/Menu.tsx` is the start screen, and `examples/example-pack.json` is a sample.
A boss's cards must all come from its one set.

Slice 4 (bosses) was built on 2026-12-29. Claude wrote the four decks; how hard they are has not been judged.
`src/run/boss.ts` picks and builds them, and `tests/engine.test.ts` plays each in a game.

Slice 3 (the shop) was built on 2026-12-29 and checked in headless Chrome; it has not been played by hand.
`src/run/shop.ts` has its rules, `src/ui/Shop.tsx` the screen, and prices are under `shop` in `content/run.json`.
A bought pack's cards are in the pool at once, but cannot be sold until it is opened or skipped.
"Sell extras" has only been exercised by the tests.

Slice 1 (packs to match) was built and played by hand on 2026-12-28.

Slice 2 (the run) was built on 2026-12-28 and has been played by hand in part. The match screen feedback from that was acted on
on 2026-12-29: each set's own land art, one prompt for searches, a column per destination for scry and surveil,
a shorter action list, and creatures apart from other permanents. A whole run has not been played.

- `src/run/run.ts` has the run rules, `opponent.ts` builds decks from simulated packs, `save.ts` reads and writes the save; `src/ui/Run.tsx` has the screens.
- `scripts/build-rankings.mjs` writes `content/rankings/` from Forge's draft rankings.
- The opponent builder leaves out nonbasic lands and Forge's card-synergy hints. With few packs it takes a third color or more.
- `?test=` addresses go straight to a match; `?test=combat` has an aura and creatures to block with.
- `?test=search` has a library search and surveil; `?test=hand` has a hand search, auras and other permanents.
- Pack pictures use the product number MTGJSON gives, see "Decisions". Without a picture the pack is drawn with the set's name.
  No clause allowing reuse was found in TCGplayer's terms, which could not be read automatically.
- The opening animation plays even when the system asks for reduced motion (the user's Windows does).
  **Proposed:** a setting to skip it.

Not yet checked by hand since the last fixes:

- The combat prompts and "No blockers" before damage. The user once saw damage land with no chance to respond; in tests the game
  did stop after blocks, so the likely cause was that the prompt did not say so. If it recurs, record what the prompt said.
- Two blockers on one attacker, seen only with blockers placed by a test script.
- First strike: two damage steps are correct by the rules.
- A search of a graveyard, and an aura on a creature since the battlefield was split (2026-12-29).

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
| [`@manabrew/forge-wasm`](https://github.com/witchesofthehill/manabrew/tree/main/packages/forge-wasm) | Yes, WebAssembly | Forge's AI | AGPL-3.0+ | Has a typed TypeScript protocol and a Vite plugin. Young and pre-1.0. Tested: see "Engine test results". |
| [Forge](https://github.com/Card-Forge/forge) with its `forge-gui-web` module | No, needs a Java server | Forge's AI | GPL-3.0 | Includes a finished web match screen. Built for people hosting it on their own machine. |
| [Ironsmith](https://github.com/Chiplis/ironsmith) | Yes, WebAssembly | None found: the other seat passes automatically | Dual, one option is BSL 1.1 | A separate engine in Rust, not based on Forge. |
| Write our own | Yes | We would write it | Ours | Not realistic. |

### Facts checked about `@manabrew/forge-wasm`

- npm has 0.2.0, published 2026-08-31. The repository has been at 0.3.0 since 2026-09-21, but that version is not on npm.
- The README says `forgeAi`, `forgeAiSeats` and `seed` need 0.3.0.
- In 0.2.0 the engine is 35 MB (12 MB gzipped) and the card archive is 36 MB.
- The page must be cross-origin isolated (COOP and COEP headers). This rules out hosts that cannot set headers.
- Tested on 2026-12-24. See "Engine test results".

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
- **Image rules** (from <https://scryfall.com/docs/api>, read by the user on 2026-12-27): do not cover or crop the artist name or copyright;
  do not distort, recolor, desaturate, blur or watermark card images. `art_crop` is allowed if the artist and copyright are shown
  elsewhere in the same interface, or the full card is.

## Legal points

- **Symbols and icons** (checked 2026-12-27): the Fan Content Policy's list of what may not be used without permission includes the mana symbols,
  and the [Mana font](https://github.com/andrewgioia/mana) says its symbol art is Wizards' copyright, so its open license does not cover it.
  The policy does not mention keyword icons. The safe choice is our own or [game-icons.net](https://game-icons.net/faq.html) (CC BY, needs credit).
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

Possible later, rogue-lite style: permanent upgrades that build up across runs.

Left out: relics, character powers, unlocks, overworld map, multiplayer, Commander, Android, importing decks from other sites.

## Open questions

- Is Firefox's memory use acceptable for the first version, or do we recommend Chrome?

## Engine test results

Run on 2026-12-24. Page: https://balomus.github.io/mtg-rogue-like/ (test code in [PR #1](https://github.com/balomus/mtg-rogue-like/pull/1), closed unmerged; the engine build now lives in `engine/`).

**Verdict (accepted): good enough to build on, using our own build of 0.3.0 and a new engine for every match.**
Whole games against Forge's AI run in Chrome and Firefox from GitHub Pages, and the AI is fast enough.
The weak points are memory, especially in Firefox, and a young package with real bugs.

### How it was tested

- A bot answered every prompt for the player's seat, against Forge's AI.
- Decks: random two-color 40-card decks, 23 spells from one set's commons and uncommons and 17 basic lands.
- Node for bulk games; Chrome 159 and Firefox 154, headless, against the GitHub Pages site.
- One fast desktop: Ryzen 7 5800X, 32 GB.

### Which version

| | 0.2.0 from npm | 0.3.0 built from source |
| --- | --- | --- |
| Our sets | 12 of 14. Missing most of Reality Fracture (249 of 280 cards checked) and Star Trek (236 of 306). The other 12 sets have every card script | All 14 played. Every card script is inside the engine |
| Blank cards | Cards that borrow another card's face load blank (21 scripts, mostly Secrets of Strixhaven) | None seen |
| Download on first visit | about 19 MB | about 25 MB |
| Reusing an engine for the next match | Broken: later games get blank cards, with no error | Runs out of memory: died silently in game 23, twice |
| Games | 36 of 36 finished (Node) | 52 played with a new engine each; 51 reached a winner, 1 hit an engine bug (Node) |

**Decided:** build 0.3.0 ourselves and switch to npm once 0.3.0 is published there.

- It does not need a JDK on this machine. A GitHub Actions job downloads GraalVM and builds it in about 6 minutes
  (`.github/workflows/engine-test.yml` in [PR #1](https://github.com/balomus/mtg-rogue-like/pull/1)), from manabrew `1ec00ac`.
- The source says 0.3.0, but it has no release tag and npm does not have it, so it is unreleased code. Pin the commit.
- Manabrew's own package check fails on this build at its test game. We skipped that check and tested with our bot.
- Pass `forgeAi: true` to `startGame`. Without it the opponent is a much simpler bot, not Forge's AI.

### Load time

Seconds from opening the page to the first decision, when "Play" is pressed at once. Depends on the connection.

| | 0.2.0 first visit | 0.2.0 return visit | 0.3.0 first visit | 0.3.0 return visit |
| --- | --- | --- | --- | --- |
| Chrome | 4.8 | 2.3 | 4.2 | 3.5 |
| Firefox | 4.3 | 3.7 | 10.0 | 8.5 |

With a new engine per match, every match starts with roughly the return-visit wait: about 3.4 s in Chrome and 8.4 s in Firefox on 0.3.0.
Preparing the next engine during the shop screen could hide it (not tried).

### Memory

Private memory of the whole browser, all processes. An idle test page is about 0.25 GB in Chrome and 0.7 GB in Firefox.

| | Chrome | Firefox |
| --- | --- | --- |
| 0.2.0, after one game | 0.8 GB | 1.7 GB |
| 0.3.0, after one game | 1.4 GB | 2.4 GB |
| 0.3.0, about 11 matches with a new engine each | flat at about 1.45 GB | grew to 3.8 GB, peak 5 GB |

Reloading the page frees most of it in Firefox, but the floor still rose: 0.9, 1.2, 1.5, then 1.9 GB after each three matches.
This rules out phones for now and will strain computers with 8 GB.

### Lowering memory

We built variants of 0.3.0 and played 8 matches with a new engine each, on the same machine, from a local server.

| Variant | Chrome, typical / peak | Firefox, first to eighth match / peak | Start of each match, Chrome / Firefox |
| --- | --- | --- | --- |
| As built | 1.4 / 1.8 GB | 2.6 to 3.3 / 4.5 GB | 3.4 s / 7.8 s |
| Without debug names (engine 89 to 75 MB) | 1.4 / 1.5 GB | 2.7 to 3.1 / 4.5 GB | 3.4 s / 7.3 s |
| Also only 1,918 card scripts instead of all of them (engine 51 MB) | 0.9 / 1.0 GB | 2.1 to 2.5 / 3.1 GB | 1.8 s / 2.8 s |

- **The card scripts are what costs memory and start time.** Removing debug names saves about 4 MB of download and little else.

**Built: the engine now gets only the current match's cards,** 37 to 54 scripts instead of 34,481.

| | Chrome, typical / peak | Firefox, third to eighth match / peak | Start of each match, Chrome / Firefox |
| --- | --- | --- | --- |
| As first built | 1.4 / 1.8 GB | 2.6 to 3.3 / 4.5 GB | 3.4 s / 7.8 s |
| Only the match's cards | 1.05 / 1.2 GB | 2.2 to 2.5 / 3.3 GB | 2.2 s / 3.7 s |

- **Play speed is about the same.** Run back to back, medians differed by a few milliseconds in Chrome and not at all in Firefox.
  Both builds measured slower that day than in "AI speed" below.
- **Correctness:** 47 games across all 14 sets had no errors, no blank cards and no missing-card messages.
  The six test-pool cards that borrow another card's face work, which 0.2.0 got wrong.
  Other references between cards were not tested one by one.
- **Download** is about the same: the engine is 19 MB compressed and the card file 5 MB.
- **How:** the engine is built without card scripts. The page holds them all in `cards.txt`, picks the decks' cards and every
  card they refer to (`cards.js`), and passes them to `startGame`. Dungeons stay in the engine. The engine adapter has to do the same.
  Custom content can still use any card.
- **Limit:** an effect that asks a player to name any card can only offer the cards loaded for that match.
- **Still open:** Firefox grows a little with each match. Reloading the page between matches is untested with this build.

The build changes, including the fix for partly paid costs, are in `engine/modify.py`.

### AI speed

Milliseconds from the player's answer to the next prompt. This includes the AI's thinking, the rules engine and message passing;
the package does not report AI decisions separately.

| Browser and version | Median | 95% under | 99% under | Longest |
| --- | --- | --- | --- | --- |
| Chrome, 0.2.0 | 24 | 61 | 115 | 394 |
| Chrome, 0.3.0 | 30 | 49 | 67 | 151 |
| Firefox, 0.2.0 | 48 | 170 | 345 | 842 |
| Firefox, 0.3.0 | 55 | 97 | 224 | 1424 |

Each browser row is about 1,200 to 1,500 prompts over six games. In Node the longest wait seen was under 2 s.
How well the AI plays was not judged.

### GitHub Pages

It works with [coi-serviceworker](https://github.com/gzuidhof/coi-serviceworker) 0.1.7 in both browsers; the page reloads once on the first visit.
Pages also compresses the card archive. The one oddity: in Chrome, the automation tool's reload command on the first tab came up without the headers until reloaded again.
Reloading from the page, opening a new tab and reloading that tab all worked.

### Bugs and limits to design around

- **A partly paid cost can end the game.** Group Project's flashback needs exactly three creatures, or none to back out, but the prompt says "0 to 3".
  Answering 1 or 2 throws and the game ends with no winner. Seen on our 0.3.0 build; nothing newer upstream fixes it.
  We can patch it in our build ("treat too few as backing out"), tested in [PR #1](https://github.com/balomus/mtg-rogue-like/pull/1).
  The engine adapter should still treat a game with no winner as a failed match, not a loss.
- **A dead engine is silent.** `startGame` never resolves. The adapter needs a timeout.
- **A stale "game over" prompt** can reach the next game on a reused 0.3.0 engine.
- **Mana payment takes two steps:** auto-pay, then confirm when `canConfirmFromPool` is true.
- **Blank cards raise no error.** Their text says "This card is not supported by Forge". Content checks should look for it.

### Not tested

- A person playing, and any match screen.
- Visible (not headless) browsers, including pressing F5 by hand. The engine reads messages on animation frames, so a hidden tab will likely pause the game.
- Phones, slower computers, and Scryfall images on the isolated page.
- The engine's 256 KB message limit: the largest board state seen was 69 KB.

## Reference versions

| Repository | Commit |
| --- | --- |
| Card-Forge/forge | `16a4481` |
| witchesofthehill/manabrew | `1ec00ac` |
| Thronior/ygo-rogue-duelist | `cf95353` |
| mattpocock/skills | `688f28b` |
