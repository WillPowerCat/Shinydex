# Shinydex

A personal collection of shiny Pokémon. Open a save file and every shiny in it appears.

- Reads saves from every main series game [PKHeX](https://github.com/kwsch/PKHeX) supports, on your own device
- Shows stats, IVs, held item, moves, ribbons and whatever else that game keeps
- Links shinies, saves, trainers and places, with maps from Kanto to Paldea and Lumiose. Events and trades show who they came from instead
- Counts hunts, and ends one by itself when the shiny turns up in a save
- Never changes or uploads a save
- Works offline, on phones and computers

**Site:** https://willpowercat.github.io/Shinydex/

## First-time setup

In this repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.

## Update PKHeX

Every Saturday a check looks for a new version, tests it and opens an issue with a link to merge. To do it yourself, change the version in `PKHeX.props`, or put a `PKHeX.Core.dll` in `core/`.

GitHub pauses scheduled checks after 60 days without repository activity. It can be turned back on in the Actions tab.

## Build

Needs .NET 10 and Node 22.

```sh
./build.sh          # tests the reader, builds the site into web/dist
node tests/e2e.cjs  # drives the built site in a browser
```

See [DESIGN.md](DESIGN.md) for how it works and [AGENTS.md](AGENTS.md) for maintenance rules.

GPL-3.0. Pokémon and its artwork belong to Nintendo, Creatures and GAME FREAK. This is an unofficial fan project.

Map sources are credited in [tools/maps/SOURCES.md](tools/maps/SOURCES.md).
