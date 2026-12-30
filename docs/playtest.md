# Match screen playtest

Started 2026-12-30. Looking for places where the match screen differs from what a player would expect in paper.
The user picks what to fix; what has been done is under "Fix plan".

**Severity:** High = wrong or misleading, or can cost a game. Medium = slows or confuses. Low = polish. Feel = a judgement for the user to make.
**Source:** *real* = seen in a match against the engine; *mock* = a temporary page with made-up data; *code* = read in the source only.

## How it was run

- Headless Chrome, 2560x1300 window, driven over the DevTools protocol by a throwaway script (not committed).
- Temporary `pt-*` decks in `content/test-decks.json`, removed afterwards.
- Mechanics per set come from the card scripts in `vendor/forge-wasm/cards.txt` for the names in `content/sets/`.

## Fix plan

Chosen by the user on 2026-12-30. Fix in this order. "Best shot" means the fixer decides how, starting from the suggested fix in each finding.

| Order | Findings | What the user said | Status |
| --- | --- | --- | --- |
| 1 | H4 prepare cards | Best shot | Done |
| 2 | H3 creature type | A search over every type. Surface the likely ones first, from type words in the player's deck | Done |
| 3 | H2 speed | Best shot | Done |
| 4 | H5 class level | Best shot | Done |
| 5 | H1 scry | Show which end is "top" and which is "bottom" of the library, and reorder horizontally. Must be easy to understand at a glance | Done |
| 6 | M1, M3, M6, M17: unreadable lists and prompts | Best shot (the user was not sure what this group meant, so show before and after) | Done |
| 7 | M9, M11, M13, M16: state you cannot see | Best shot | Done |
| 8 | M7, M10, M15: picking away from the board | Best shot | Done |
| 9 | M14: match result | A clear result that shows what was earned (coins and any other rewards) and stays until the player clicks | Done |
| 10 | M2, M4, M5: things covered up | Best shot | Done |

M8 and M12 (two vague prompts) were not in the groups the user answered. They are small, so fix them with group 6.
### Low and Feel

Gone through with the user on 2026-12-30, who chose to fix all of them except L1.

| Findings | What was done | Status |
| --- | --- | --- |
| L1 summoning sickness icon | Kept on every creature: a creature with a tap ability could be used on the other player's turn | Not changing |
| L2 aura on the other side | "Yours" or "Opponent's" on the attached card | Done (#34) |
| L3, L6, L10, L12, L14, L15 wording | Plainer stack text and buttons | Done (#33) |
| L4 "Choose none?" | Asked in the side panel | Done (#33) |
| L5 numbering in stack text | Already fixed with M6 | Done (#28) |
| L7 temporary tokens | "Leaves at end step" mark, remembered from what made the token | Done (#34) |
| L8 second copy of the hand | Picked from the hand itself | Done (#35) |
| L9 single legal target | One click for a spell; payment still has Cancel | Done (#36) |
| L11 counters and keywords spilling | They wrap | Done (#34) |
| L13 station progress | Shows as 1/7 | Done (#34) |
| L16 choices not shown | Engine change, see `engine/README.md` | Done |
| F1 small cards | Larger cards and text; with both rows filled, creatures are about 17% wider | Done (#36) |
| F2 bare counter numbers | "+1/+1" and "-1/-1" | Done (#34) |

Also from the same pass: cards playable from a graveyard or exile have a second hand (#35), and the station prompt from M12, which never matched, is fixed (#34).

## Coverage

Tick = exercised in a match (or marked mock).

### Batch 1: shared

- [x] Every prompt type: die roll, who starts, mulligan, put back, action, payment, attackers, blockers, damage assignment, targets, yes/no, cards, reveal, selection, colour, number, scry, reorder, blocker order
  - Seen: die roll, mulligan, put back, action, payment, attackers, blockers, damage assignment, targets, yes/no, cards, reveal, selection, colour, number (X), scry, reorder. Not seen: who starts when the engine asks another way, blocker order (not used by current rules).
  - Counters of several kinds and the very wide board are mock. Graveyard was targeted, not searched by a "choose cards" prompt. Attacking an opposing planeswalker is not covered.
- [x] Counters of several kinds on one card
- [x] Aura and equipment on own and on an opponent's creature
- [x] Tokens and copies
- [x] Planeswalkers
- [x] Stacks of identical cards, a very wide board
- [x] Multiple blockers, first strike, trample
- [x] Library search, graveyard search
- [x] Targeting (several targets, players, spells on the stack), X costs, modal spells

### Batch 2: FDN, DFT, EOE, TRK

- [x] FDN: tokens, equipment, auras, planeswalkers, modal, X, scry/surveil, copy, colour and type choices
- [x] DFT: vehicles and crew, saddle, start your engines (speed), affinity
- [x] EOE: spacecraft and station, warp, charge counters, lander and other tokens
- [x] TRK: spacecraft, sagas, beam me up, modal, investigate

### Batch 3: TDM, ECL, SOS, FRA

- [x] TDM: omen cards, sagas, sieges (choose on entry), harmonize, mobilize, finality counters (partly; see "Not reached" below)
- [x] ECL: transforming double-faced cards, -1/-1 counters, convoke, evoke, changeling, choose a type (partly; see "Not reached" below)
- [x] SOS: prepare cards, paradigm and lessons, spree, increment, storm (partly; see "Not reached" below)
- [x] FRA: prepare cards, planeswalkers, modal, type cycling (partly; see "Not reached" below)

### Batch 4: FIN, SPM, TLA

- [x] FIN: saga creatures, job select, transform, adventure, tiered, meld (partly; see "Not reached" below)
- [x] SPM: modal double-faced cards, web-slinging, mayhem, connive (partly; see "Not reached" below)
- [x] TLA: earthbend, airbend, firebending, waterbending, lessons, transforming sagas (partly; see "Not reached" below)

### Batch 5: TMT, MSH, HOB

- [x] TMT: sneak, classes and levels, disguise-like tricks, equipment (partly; see "Not reached" below)
- [x] MSH: teamwork, modal double-faced cards, keyword counters, plan counters, sagas (partly; see "Not reached" below)
- [x] HOB: adventure, amass, storied, sagas (partly; see "Not reached" below)

## Findings

### M1. Identical attackers and blockers cannot be told apart (Medium, real)
- **Did:** two Bear Cubs attacked; assigned a blocker.
- **Saw:** the panel lists "Bear Cub is attacking" twice and the badge says "blocks Bear Cub". Neither says which.
- **Paper:** you point at one of them.
- **Fix:** drop the list, or highlight its card on hover; draw a line or number linking blocker and attacker.

### M2. Blockers cover the attacker they block (Medium, real)
- **Did:** blocked with one and two creatures; attacked into four blockers.
- **Saw:** blockers sit on top of the attacker and the phase bar. The upper half of each attacker (name, art, or its power/toughness) is hidden, in both directions.
- **Fix:** move the blocker less far, or open a combat gap between the two rows.

### F1. Small cards and side-panel text with much empty space on 1440p (Feel)
- **Saw:** with a normal board, battlefield cards are about 150px wide in a 2560x1300 window, the phase bar and panel text are small, and the right panel is mostly empty.
- **Opinion:** cards could be about a third bigger on a sparse board, and the phase bar and prompt text larger.

### M3. Identical entries in action, target and payment lists (Medium, real)
- **Saw:** "Play Plains" x3 as three buttons; two "Bear Cub" target buttons (one tapped, one not); "Quick-Draw Katana: Equip" twice; the payment panel lists "Plains: Plains" once per untapped Plains, five times.
- **Paper:** there is one choice to make ("play a Plains", "pay with these"), and targets are pointed at.
- **Fix:** merge interchangeable actions; for targets, rely on clicking cards and label list entries with owner and state; leave land buttons out of payment (the lands are clickable).

### L1. Summoning sickness icon shows where it means nothing (Low, real)
- **Saw:** the icon on the opponent's creatures during my turn, and on my creature during the opponent's turn. It is also too small to read without the preview.
- **Fix:** show it only on the active player's creatures.

### L2. Aura on the opponent's creature: nothing shows whose it is (Low, real)
- **Saw:** my Twinblade Blessing tucks correctly under the opponent's Bear Cub. Only the previewed card says anything, and not the controller.
- **Paper:** you remember, or it sits on your side.
- **Fix:** tint or mark an attachment whose controller differs from its host's.

### L3. Stack entry repeats the card's name as its text (Low, real)
- **Saw:** "Twinblade Blessing (yours) / Twinblade Blessing" while casting.
- **Fix:** leave out text equal to the name, or show the rules text.

### Checked and fine
- Auras and equipment tuck under their host, name edge showing, on both sides, with a tapped host and during attack and block (real). The showing strip is thin and hard to read at this size.
- Summed power (2/1 to 4/1) and first-strike icon from Quick-Draw Katana on its owner's turn (real).

### M4. Damage assignment hides the fight it is about (Low, real)
- **Did:** Colossal Dreadmaw (trample) blocked by one Bear Cub.
- **Saw:** the box sits over the attackers and blockers and does not show the attacker itself. The starting split (lethal to the blocker, 4 over) is right.
- **Paper:** you see both creatures while dividing damage.
- **Fix:** show the attacker in the box, or move the box clear of the combat.

### L4. "Choose none?" is a browser dialog (Feel)
- **Saw:** Ajani's +1 confirmed with no target asks through the browser's own pop-up (Cancel returns to the choice, as intended).
- **Opinion:** it works; a question in the side panel, as Concede does it, would look like part of the game.

### Checked and fine
- +1/+1 and loyalty counters show as coloured discs; raised power and toughness turn blue (real).
- Two blockers on one attacker stand side by side; first-strike and trample icons; trample assignment (real).
- A board of eight creatures a side fits without shrinking oddly (real).

### M5. A search covers the board and its instruction is buried (Medium, real)
- **Did:** cast Bushwhack and searched the library.
- **Saw:** the box of cards fills the middle, with no heading of its own, and cannot be moved aside to look at the board. The title reads "Bushwhack: choose"; "Select a card from your library" sits below the card's whole rules text.
- **Paper:** you know you are searching for a basic land, and you can look at the table while you do.
- **Fix:** heading on the box ("Search your library for a basic land"), and a "Hide" button to see the board.

### L5. Engine numbering shows in stack text (Low, real)
- **Saw:** the stack entry reads "Bushwhack (3) - Search your library...".
- **Fix:** strip the " (n) - " prefix.

### M6. Internal words and ids show in prompts and the stack (Medium, real)
- **Saw:** after auto-pay the payment panel lists "undoMana: Forest", "undoMana: Mountain". The stack entry for Goblin Negotiation reads "Goblin Negotiation (20) - Goblin Negotiation (20) deals 2 damage to Bear Cub (42). You creates X 1/1 red Goblin Token creature tokens. (X=2)".
- **Paper:** card names and plain English.
- **Fix:** label these "Undo: tap Forest" or leave them out; strip "(number)" ids, or show the card's printed text with "X = 2".

### L6. Stack shows X = 0 while X is still being chosen (Low, real)
- **Saw:** "Wildwood Scourge - Creature 0 / 0 (X=0)" on the stack behind the "Choose a value for X" buttons.
- **Fix:** hide the entry's text until the spell is cast.

### M7. Targets in a graveyard are offered as a small heap and a text button (Medium, real)
- **Did:** cast Macabre Waltz with a creature card in the graveyard.
- **Saw:** the graveyard heap glows and the panel has a "Vampire Spawn (graveyard)" button. Opening the heap works (click the card, Done, then Confirm), but the layout dims the instruction and Confirm.
- **Paper:** you fan out the graveyard and pick.
- **Fix:** open the graveyard by itself when the targets are in it, with the instruction and Confirm inside.

### L7. Temporary token copies look permanent (Low, real)
- **Did:** Electroduplicate on a Goblin token.
- **Saw:** the copy differs only by a haste icon; nothing says it is sacrificed at the end step, and the preview does not either.
- **Paper:** you mark it (a die or turned token) so you remember.
- **Fix:** a small "until end of turn" mark, from the card's delayed trigger if the engine exposes it.

### Checked and fine
- Modal spell: one button per mode, mode remembered on the stack. X cost: buttons for only the values you can pay (real).
- Tokens have token art, identical ones stack with a count, a copy with different state stands apart (real).

### L8. Cards are picked from a second copy of your hand (Low, real)
- **Did:** mulligan, put one card on the bottom; also a discard.
- **Saw:** a box in the middle repeats the hand, which is still shown below and cannot be clicked. The box has no heading.
- **Paper:** you pick the card out of your hand.
- **Fix:** pick straight from the hand for hand-only choices.

### H1. Scry: cards stack top to bottom while the text and arrows say left and right (High, real)
- **Did:** Preordain, scry 2.
- **Saw:** the two cards in "Top of library" are stacked vertically in a narrow column. The panel says "The leftmost card on top is drawn first" and the buttons are ◀ ▶. You have to guess which card you draw first.
- **Paper:** you put them back with one clearly on top.
- **Fix:** widen the column so cards sit in a row, or stack on purpose with "Top" marked and ▲ ▼ buttons.

### M8. A revealed hand with nothing to take does not say what you are looking at (Medium, real)
- **Did:** Duress against a hand of creatures and lands.
- **Saw:** a box of seven cards titled only "Look at these cards": not whose they are, or that none can be chosen.
- **Fix:** "Opponent's hand: no noncreature, nonland card".

### L9. A single legal target still takes a click and Confirm (Feel)
- **Did:** Duress (only "Opponent" is legal), single-target auras and abilities.
- **Saw:** pick, then press Confirm.
- **Opinion:** for exactly-one-target spells, picking could send it at once, with Cancel kept for the payment step.

### L10. Yes/no and ordering wording comes straight from the engine (Low, real)
- **Saw:** Ponder's shuffle question offers "Accept / Decline"; its stack text says "Look at the top 3 cards of Your library... You may have that player shuffle their library".
- **Fix:** "Shuffle / Keep order"; show printed text on the stack (see M6).

### Checked and fine
- Colour choice, X choice, die roll, mulligan, shuffle question, reorder, reveal (real).
- "Order the blockers" (damage assignment order) never appeared: current rules dropped it (code).

### M9. Keyword counters all look the same (Medium, mock)
- **Did:** a card with flying, trample and lifelink counters; another with shield and loyalty.
- **Saw:** three identical grey discs each reading "1". Shield, loyalty and stun are all similar pale discs. Only the large preview names them.
- **Paper:** keyword counters have the word or symbol on them.
- **Fix:** put the keyword icon (already drawn under cards) in the disc; give shield, stun and finality their own symbol.

### L11. Many counter kinds or keywords spill off the card (Low, mock)
- **Saw:** seven kinds of counter make a column twice the card's height, over the row behind. Eight keyword icons are wider than the card and cover the neighbour's side.
- **Fix:** wrap into two columns or rows. Rare in play.

### F2. Counter discs show a bare number (Feel)
- **Saw:** a blue "3" for +1/+1, purple "2" for -1/-1. Readable once you know the colours (mock and real).
- **Opinion:** "+1" style marking or a tiny "+1/+1" under the number would read without learning a key.

## Batch 2: Foundations, Aetherdrift, Edge of Eternities, Star Trek

### H2. Speed is not shown anywhere (High, real)
- **Did:** Aetherdrift "Start your engines!" creature (Goblin Surveyor), then attacked.
- **Saw:** no speed by either player, in the side bar or on the board. The engine sends it (`PlayerDto.speed`).
- **Paper:** each player has a speed card or die, and "max speed" abilities depend on it.
- **Fix:** show speed by the life total. Same place for the other player states the engine sends and the screen drops: ring level, city's blessing, enduring story, dungeon, player keywords.

### M10. Crew and saddle are picked from a box, not by tapping creatures (Medium, real)
- **Did:** crewed Burner Rocket.
- **Saw:** a box of your creatures, "Select creatures to tap (total power 1 or greater)", "Choose 0 to 1". The vehicle then moves to the creature row and shows 3/1, which is good.
- **Paper:** you turn your creatures sideways on the table.
- **Fix:** click creatures on the board, showing power chosen against power needed.

### M11. A saddled mount looks the same as an unsaddled one (Medium, real)
- **Did:** saddled Gilded Ghoda.
- **Saw:** the rider taps; nothing marks the mount.
- **Paper:** you put the rider by or under the mount.
- **Fix:** a "Saddled" mark. The engine's card data has no saddled flag that we found, so it may need the engine or remembering the ability.

### L12. Ability buttons carry their whole reminder text (Low, real)
- **Saw:** "Gilded Ghoda: Saddle 1 (Tap any number of other creatures you control with total power 1 or more: This Mount becomes saddled until end of turn. Saddle only as a sorcery.)" as a button; four lines, and it pushes other actions up.
- **Fix:** drop the bracketed text on buttons; the preview has it.

### M12. "Tap any/another creature" costs have vague prompts (Medium, real)
- **Did:** stationed Larval Scoutlander.
- **Saw:** a box titled by nothing but "Tap for cost" under the reminder text, "Choose 0 to 1", for a cost that needs exactly one.
- **Fix:** "Tap a creature to station (adds its power)"; say 1 when it must be 1.

### L13. Station progress is not shown (Low, real)
- **Saw:** a disc with "2"; the threshold (7+) is only on the printed card.
- **Fix:** show "2/7" on the disc or under the card.

### L14. "You may" choices are declined with "Cancel" (Low, real)
- **Did:** Larval Scoutlander's "you may sacrifice a land or Lander".
- **Saw:** "Choose 1." with target buttons and Cancel.
- **Fix:** "Don't sacrifice".

### H3. Choosing a creature type is a list of about 500 buttons in no order (High, real)
- **Did:** played Secluded Courtyard. The same prompt serves every "choose a creature type" card (Lorwyn Eclipsed has many).
- **Saw:** the side panel fills with an unsorted scroll: Pilot, Serf, Rat, Troll, Dreadnought... No search. Finding "Goblin" means reading the list.
- **Paper:** you say the type.
- **Fix:** a type-to-filter box, types in your own deck first, then alphabetical.

### M13. A warped permanent looks like any other (Medium, real)
- **Did:** cast Starbreach Whale for its warp cost.
- **Saw:** nothing says it leaves at the end step. It then disappears to exile, where an Exile heap appears under the graveyard.
- **Paper:** you keep it marked, and keep the exiled card where you remember it can be cast again.
- **Fix:** mark warped permanents; in the exile heap, mark cards that can be cast later; say "from exile" on that action. Same need for plot, adventure and suspend.

### M14. Winning or losing is barely announced (Medium, real)
- **Did:** lost to six attackers.
- **Saw:** "You lost" in small text at the bottom of the side panel, with a grey "Play again". Life shows -4; no banner, no final blow to watch, no reason (damage, empty library, poison).
- **Paper:** the game visibly ends.
- **Fix:** a large result over the board with the reason, after the last damage animation.

### Checked and fine (batch 2)
- Crewed vehicles and charged spacecraft move to the creature row and show power/toughness (real).
- Saga lore counters show and chapters ask their targets; Clue tokens work; warp is offered as its own action (real).
- Not reached: beam me up, lander tokens, affinity, type cycling.

## Batch 3: Tarkir, Lorwyn, Strixhaven, Reality Fracture

### H4. A prepared creature shows as a mystery card in exile (High, real)
- **Did:** cast Studious First-Year (enters prepared).
- **Saw:** the creature has no mark. An "Exile 1" heap appears with a blank card reading "Rampant Growth", and the action "Cast Rampant Growth". Affects 57 cards across Strixhaven and Reality Fracture.
- **Paper:** the creature has a "prepared" marker and you cast its spell from it; nothing is in exile.
- **Fix:** a prepared mark on the creature, offer the spell when the creature is clicked, and leave the copy out of the exile heap. Draw it with the creature's card image.

### L15. Omen (second-name) actions do not say which card they are (Low, real)
- **Saw:** "Cast Roost Seek" three times for three Sagu Wildlings; nothing ties it to the card until clicked.
- **Fix:** "Sagu Wildling: cast Roost Seek".

### M15. Attacking a planeswalker means a dropdown per creature (Medium, real)
- **Did:** five attackers against an opponent with Chandra.
- **Saw:** five "X attacks [Brewy bot ▾]" dropdowns, all defaulting to the player, and a horizontal scrollbar in the panel. The opponent is called "Brewy bot" here and "Opponent" everywhere else.
- **Paper:** "these two go at Chandra, the rest at you".
- **Fix:** click the planeswalker to send the selected attackers to it (keep "Attack with all" per target); call the player "Opponent".

### M16. Phased-out permanents would look normal (Medium, code)
- **Saw:** the engine sends `phasedOut`, and `Card.tsx` does not use it (Robe of Stars, Teferi's Protection and others).
- **Paper:** you push them aside; they do not count.
- **Fix:** fade them and label them "Phased out".

### Checked and fine (batch 3)
- Siege asks Abzan or Mardu and keeps the answer under the card; -1/-1 counters are purple discs; trigger ordering shows each card with its ability; back faces of double-faced cards load the right image (real, and mock for the faces).
- Omen cards are offered under the omen's name (see L15).
- Not reached: transforming a card in a match, convoke payment, harmonize, mobilize tokens, spree, paradigm.

## Batch 4: Final Fantasy, Spider-Man, Avatar

No new problems of their own; earlier findings show up again (identical "Forest" target buttons, M3).

### Checked and fine (batch 4)
- Job select: the Hero token appears with the equipment tucked under it. Earthbend: the land moves to the creature row with its counters, haste and 4/4 (real).
- Not reached: adventure lands, transforming sagas and summons, meld, tiered, web-slinging, mayhem, a modal double-faced card's back side, airbend, firebending, paying a waterbend cost. Airbend's "cast it from exile" has the same gap as M13.

## Batch 5: Turtles, Marvel Super Heroes, The Hobbit

### H5. A Class's level is not shown (High, real)
- **Did:** levelled Leader's Talent.
- **Saw:** the enchantment looks the same at level 1 and 2; only the next action ("Level 3") hints at it. The engine sends `classLevel`.
- **Paper:** you keep a marker on the level.
- **Fix:** a "Level 2" mark on the card. Also check Rooms' unlocked doors and solved cases, which the screen ignores the same way (no such cards in these sets' tests).

### M17. Optional costs are asked with placeholder text and "None" (Medium, real)
- **Did:** cast HULK SMASH! (teamwork).
- **Saw:** "Tap any number of untapped creatures you control other than CARDNAME with total power 4 or greater" as one button, "None" as the other. The text above reads "Choose X. If this spell was cast using teamwork...".
- **Paper:** "Pay teamwork, or not?"
- **Fix:** replace CARDNAME with the card's name; label the buttons "Use teamwork" and "Don't". Check kicker and other optional costs for the same.

### L16. Some choices made as a card enters are not shown (Low, real)
- **Did:** Gollum, Riddle Master: chose Odds.
- **Saw:** nothing on the card or in its preview says which. (Siege modes do show.)
- **Fix:** keep the answer under the card.

### Checked and fine (batch 5)
- Amass: the Army token gets its counter, and equipment tucks under it (real).
- Not reached: sneak, Turtles equipment, keyword counters and plan counters in a match (see M9 for the mock), Marvel modal double-faced cards, Hobbit adventures and storied, sagas in these sets (sagas were checked in Star Trek).

## Where to pick up

All five batches have had a pass. The "Not reached" lines above are what is left, plus: the two damage steps of first strike (a first striker attacked, but was never blocked), a graveyard search asked through a card chooser (only graveyard targeting was seen), and the pacing of a long opponent turn, which was not judged.

