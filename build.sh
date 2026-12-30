#!/usr/bin/env bash
# Full site build: tests the reader, generates data, compiles PKHeX to WebAssembly, builds the site into web/dist.
set -euo pipefail; cd "$(dirname "$0")"
dotnet build tools/data/Data.csproj -c Release -v q -nologo
data=tools/data/bin/Release/net10.0/Data.dll
dotnet $data check samples samples/expected.json
dotnet $data catalogue web/public/catalogue.json
rm -rf web/public/engine web/public/samples .cache/engine && mkdir -p web/public/samples .cache
dotnet publish engine/Engine.csproj -c Release -o .cache/engine -v q -nologo
mkdir -p web/public/engine && cp -r .cache/engine/wwwroot/_framework web/public/engine/
find web/public/engine \( -name '*.br' -o -name '*.gz' -o -name '*.map' -o -name '*.symbols' \) -delete
cp samples/*.sav web/public/samples/
cd web && { [ -d node_modules ] || npm ci; } && npm run build
