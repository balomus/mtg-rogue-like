# Content packs

A content pack is one JSON file that adds your own characters, sets, bosses or run settings.
Load it with "Load content pack" on the start screen. It stays in your browser until you remove it.
One pack can be loaded at a time, and loading or removing one abandons the run in progress.

[examples/example-pack.json](../examples/example-pack.json) is a small pack with one of each. The easiest way to make your own is to copy it and change it.

The whole file is checked when you load it, and the start screen lists what is wrong.
A comma after the last item of a list is the usual mistake.

## The file

```json
{
  "name": "My pack",
  "onlyOwn": ["characters"],
  "characters": [],
  "sets": [],
  "bosses": [],
  "run": {}
}
```

`name` is required, and at least one of `characters`, `sets`, `bosses` and `run`. Leave out what you do not need.

What you add joins the built-in content. An entry with the same name as a built-in one replaces it (for sets, the same `code`).
`onlyOwn` is optional: list `"characters"`, `"bosses"` or both to use only yours. Leaving out the built-in characters also leaves out the unlockable ones.

## Characters

```json
{ "name": "Curious Apprentice", "sets": ["TLA", "FIN"] }
```

`sets` holds one or more set codes, built-in ones or yours. The built-in codes are in [content/sets/index.json](../content/sets/index.json).
With several sets, the starting packs are dealt across them in turn, the shop sells all of them, and basic lands start from the first.

## Bosses

```json
{ "match": 4, "name": "The Example Captain", "theme": "White creatures", "set": "FDN", "cards": { "Savannah Lions": 4, "Plains": 36 } }
```

- `match` is a boss match: 4 or 8, unless `run.bosses` says otherwise. With several bosses for a match, each run picks one.
- `cards` gives a number for each card name, at least 40 cards in all. Every card must be in the boss's `set`.

[content/bosses.json](../content/bosses.json) has the built-in ones.

## Run settings

Give only the settings to change, in the shape of [content/run.json](../content/run.json):

```json
{ "lives": 5, "coins": { "win": 150 } }
```

`lives` and `coins.start` are what a run has before unlocks add to them.

A list, such as `bosses` or `opponent.packs`, replaces the built-in list.

The run's map is set here too:

| Setting | What it does |
| --- | --- |
| `map.fewest`, `map.most` | The fewest places a step may have, and how many rows the map has. A boss is always alone |
| `map.stops` | After which matches there is a column of stops. `[]` for none |
| `map.skipChance` | How often a route goes by a column of stops, in percent. Every route keeps at least one stop before each boss |
| `map.rests`, `map.mirrors` | The most rests, and mirrors, any route offers before a boss |
| `map.stopWeights` | How often a stop is a `treasure`, `mystery`, `rest`, `recruit`, `peddler` or `mirror`, against each other. 0 leaves one out |
| `map.hardFrom`, `map.hardChance` | The first match that can be hard, and how often a place from then on is, in percent |
| `map.treasurePacks` | How many packs a treasure offers |
| `map.mystery` | How often a mystery holds a bonus `match`, `coins`, a `pack` or a `life`, against each other |
| `recruit.offered`, `recruit.mythicChance` | How many cards a recruit chooses from, and how often each is a mythic, in percent |
| `peddler.stock`, `peddler.prices` | How many cards of each rarity a peddler has, and what each costs |
| `opponent.hardPacks`, `opponent.bonusPacks` | How many more packs a hard opponent builds from, and how many a bonus one does |
| `coins.hardWin`, `coins.bonusWin`, `coins.treasure`, `coins.mystery` | What those pay |

## Sets

A set has the same form as the files in [content/sets/](../content/sets/):

| Field | What it holds |
| --- | --- |
| `code`, `name` | A short code of your own, and the name shown |
| `basics` | A printing of each of Plains, Island, Swamp, Mountain and Forest |
| `cards` | Each card: `set`, `number`, `name`, `art`, `rarity`, `colors`, `mv`, `cost`, `type` |
| `boosters` | The kinds of pack: a `weight` for how often each comes up, and `contents`, the number of cards from each sheet |
| `sheets` | Each sheet's `cards`, as `[place in "cards" counting from 0, weight]` pairs |
| `pack` | Optional: TCGplayer's product number, for the pack's picture |
| `ranking` | Optional: card names from best to worst, used to build opponents' decks |

Card names must be spelled as the game's rules engine, Forge, knows them. A misspelled one shows as a blank card.
`set` and `number` together must be different for each card in the pack's set. `art` is Scryfall's id of the printing, which picks its picture.

Without a `ranking`, a card on a built-in set's list keeps that place, and any other card is judged by its rarity.

## Saves

"Export save" on the start screen writes your run to a file, and "Import save" reads it back.
A save made with a pack needs that pack loaded first. The pack is known by its `name`.
