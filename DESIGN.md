# Shinydex design

## The idea

Your shinies on a quiet page. Tap one to learn about it. Everything else stays out of sight.

## Interface

| Principle | In practice |
|---|---|
| The Pokémon are the colour | A neutral page. Each tile and detail view takes its tint from that shiny |
| One thing at a time | The main page shows a number and pictures only |
| Details on request | Tap for the essentials, **More** for the rest, **My hunt** for your notes |

## How it works

```
Save file -> Web Worker (PKHeX as WebAssembly) -> list of shinies
                                                       |
                                     collection stored on the device
                                                       |
                                optional: private GitHub repository
```

- **No server.** GitHub Pages only delivers files.
- **Read only.** The app has no code that writes a save.
- **Original bytes are kept** for each shiny, so a later PKHeX can read more from them.

## What is recorded

| From the save | Worked out by the app | Added by you |
|---|---|---|
| Save, trainer, trainer ID | Day of the adventure | Encounters |
| Date, place and level met | Play-time window of the catch | Time spent |
| Ball, nature, ability, form | Whether it has left the save | Notes |

**Limits of the games.** No save stores how long a hunt took. Saves hold total play time only, so the app notes it at each read: a shiny that is new since the last read was caught between the two. Generations 1 to 3 store no catch date.

## Recognising the same Pokémon

- **Generation 3 onward:** full trainer ID plus the Pokémon's own random number. This survives evolution, box moves and transfers.
- **Generations 1 and 2:** no such number exists, so trainer, hidden values and evolution family are used. Two alike are kept as separate entries.
- **Missing from a later save:** marked, never deleted.

## Made for GitHub Pages

| Pages behaviour | Response |
|---|---|
| Files cached for 10 minutes only | A service worker keeps the app until a new version is published |
| Compresses WebAssembly itself | Duplicate compressed copies are left out |
| Lives under `/Shinydex/` | Every address is relative |
| Static files only | Species and game data are generated when the site is built |

PKHeX, about 6 MB, downloads only when the first save is opened. Pictures load as they scroll into view.

## Sync (optional, off by default)

- Every change saves on the device first, then as a commit in a private repository.
- If two devices change different things, both are kept. If they change the same Pokémon, the newer edit wins.
- The app refuses a public repository.
- The access token is stored on that device only.

## Known gaps

- Pokémon GO is not in the shiny-availability lists.
- Some minor forms, such as Vivillon patterns, use the standard picture.
- Fan-made game versions are not supported.
