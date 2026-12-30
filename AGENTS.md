# For maintainers and AI agents

## Rules

- `engine/Reader.cs` is the only file that may use PKHeX in the app. It reads saves and must never write one.
- Never list games in the web code. Games come from the core through `catalogue.json`.
- Never edit `samples/expected.json` just to make a test pass. Re-record it (`check ... --write`) only when the new answer is verified as more correct, and say why in the commit.
- Stored collections must keep loading. Do not rename fields in `web/src/types.ts` or change `Key()` in `Reader.cs` without a migration.
- No third-party scripts, fonts or images at run time. The content security policy in `web/index.html` enforces this.

## Update the PKHeX core

1. Change the version in `PKHeX.props`, or put `PKHeX.Core.dll` in `core/`.
2. Run `./build.sh`, then `node tests/e2e.cjs`.
3. If it does not compile, fix `engine/Reader.cs`, `engine/Crypto.cs` or `tools/data/Program.cs`. If it targets a newer .NET, raise `TargetFramework` in both `.csproj` files and `dotnet-version` in both workflows.
4. If new species appeared, run `cd tools/art && npm ci && node build.mjs`. It only fetches missing artwork. Update `PIN` first if the art is newer than the pinned commit.
5. For a new game, add a public sample save to `samples/` with its source.

## Traps

- Browser .NET has no AES or MD5. `Crypto.cs` supplies them.
- In a worker, do not set `self.onmessage`: .NET then mistakes the page's worker for one of its own threads and hangs.
- GitHub Pages gzips WebAssembly itself but only allows 10 minutes of caching. `web/src/sw.js` provides the long-term cache.
