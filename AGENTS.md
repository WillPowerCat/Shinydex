# For maintainers and AI agents

## Rules

- `engine/Reader.cs` (which shinies are in a save) and `engine/Details.cs` (what each one holds) are the only app code that may use PKHeX. They read saves and must never write one.
- Never list games in the web code. Games come from the core through `catalogue.json`.
- Never edit `samples/expected.json` just to make a test pass. Re-record it (`check ... --write`) only when the new answer is verified as more correct, and say why in the commit.
- Stored collections must keep loading. Do not rename fields in `web/src/types.ts` or change `Key()` in `Reader.cs` without a migration.
- Trainers are never stored. They are worked out from saves and shinies, so links cannot go stale.
- Every form field that is not driven by state sits inside `<Fixed>`. Otherwise any update to the page wipes what is being typed.
- No third-party scripts, fonts or images at run time. The content security policy in `web/index.html` enforces this.

## Update the PKHeX core

1. Change the version in `PKHeX.props`, or put `PKHeX.Core.dll` in `core/`.
2. Run `./build.sh`, then `node tests/e2e.cjs`.
3. If it does not compile, fix `engine/Reader.cs`, `engine/Crypto.cs` or `tools/data/Program.cs`. If it targets a newer .NET, raise `TargetFramework` in both `.csproj` files and `dotnet-version` in both workflows.
4. If new species appeared, run `cd tools/art && npm ci && node build.mjs`. It only fetches missing artwork. Update `PIN` first if the art is newer than the pinned commit.
5. If the check lists features without a friendly label, they already show under "Also recorded". Add them to `Known` in `Details.cs` for a better name, or as `null` to hide them, then raise `Revision` in `Reader.cs`.
6. For a new game, add a public sample save to `samples/` with its source.

## How new PKHeX features reach the page

PKHeX describes extras such as Tera types or Dynamax levels as interfaces. `Details.cs` reads every interface a Pokémon has and sends titled lists. The page prints those lists as they come, so a new feature needs no page change.

The original bytes of each shiny are stored. When the core version or `Revision` changes, details are read again from those bytes the next time a shiny is opened.

## Maps

`node tools/maps/build.mjs` rebuilds `web/public/maps.json` from pinned pret projects. It takes positions and names only, never artwork. A region added there appears by itself. Regions after Sinnoh are in `tools/maps/later.mjs`.

- `rough` places light up a whole area. `off` says why a place has no spot. `hand` marks what was placed by eye rather than from data.
- Coverage: `dotnet tools/data/bin/Release/net10.0/Data.dll places | node tools/maps/check.mjs`. It takes every catch location from the core, so run it after a new core to see which places are missing.
- `Reader.Origin` decides whether a met location is a real place or an event, trade, transfer and so on. The matching text is in `Came` in `web/src/mon.tsx`. Raise `Reader.Revision` when what the reader emits changes.

## Traps

- PKHeX must not be trimmed (`TrimmerRootAssembly` in `Engine.csproj`). Trimming silently removes the features `Details.cs` looks up.

- Browser .NET has no AES or MD5. `Crypto.cs` supplies them.
- In a worker, do not set `self.onmessage`: .NET then mistakes the page's worker for one of its own threads and hangs.
- GitHub Pages gzips WebAssembly itself but only allows 10 minutes of caching. `web/src/sw.js` provides the long-term cache.
