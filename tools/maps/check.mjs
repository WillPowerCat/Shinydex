// Lists places a Pokémon can be caught in that no map covers. Usage: dotnet <Data.dll> places | node tools/maps/check.mjs [part of a game's name]
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const web = path.resolve(import.meta.dirname, '../../web'), esbuild = createRequire(`${web}/package.json`)('esbuild'), js = esbuild.buildSync({ entryPoints: [`${web}/src/collection.ts`], bundle: true, format: 'esm', write: false }).outputFiles[0].text;
const { locate, norm } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`), maps = JSON.parse(fs.readFileSync(`${web}/public/maps.json`, 'utf8')); let all = 0, on = 0, why = 0;
for (const [game, list] of Object.entries(JSON.parse(fs.readFileSync(0, 'utf8')))) {
  const names = [...new Map(list.map(n => [norm(n), n])).values()], spots = names.map(place => [place, locate(maps, { game, place })]), miss = spots.filter(s => !s[1]).map(s => s[0]), off = spots.filter(s => s[1]?.off).length;
  all += names.length; why += off; on += names.length - off - miss.length; if (!process.argv[2] || game.includes(process.argv[2])) console.log(`${game}: ${names.length - off - miss.length} of ${names.length} on a map${off ? `, ${off} explained` : ''}${miss.length ? `. Missing: ${miss.join(', ')}` : ''}`);
}
console.log(`Total: ${on} of ${all} on a map (${(on / all * 100).toFixed(1)}%), ${why} explained, ${all - on - why} missing`);
