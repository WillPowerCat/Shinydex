// Draws simple region maps from the games' own coordinates, as documented by the pret projects.
// Regions after Sinnoh are in later.mjs. Only positions and place names are taken, no artwork. Rarely needs running: node tools/maps/build.mjs
import { execFileSync as run } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import later from './later.mjs';
const PIN = { pokefirered: 'ce6406d8c2eaf46d543c8a2606de0c3cb1951982', pokeemerald: 'd2e25d26edb99e4341377c8c42af1c41e452a635', pokeplatinum: 'e57ce1b02786345c7f8f21adde44befb5820a96d', pokeheartgold: '8b64f1e27998b3fd16611f1b8a2c31e0fc5796fa' };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'maps-')), git = (...a) => run('git', a, { stdio: ['ignore', 'pipe', 'inherit'] });
function repo(name, paths) { const d = path.join(tmp, name); git('init', '-q', d); git('-C', d, 'remote', 'add', 'origin', `https://github.com/pret/${name}`); git('-C', d, 'sparse-checkout', 'set', '--no-cone', ...paths); git('-C', d, 'fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', PIN[name]); git('-C', d, 'checkout', '-q', 'FETCH_HEAD'); return f => path.join(d, f); }
const text = f => fs.readFileSync(f, 'utf8'), json = f => JSON.parse(text(f));
const norm = s => s.normalize('NFD').toLowerCase().replace(/\((\w|\d+|-|npc|egg)\)|\[\d+\]/g, '').replace(/[^a-z0-9]/g, ''); // the same as in web/src/collection.ts
const isTown = n => /(town|city|village)$|^(cinnabar|one|two|three|four|five|six|seven)island$|^(fight|survival|resort)area$|^indigoplateau$/.test(n);

const show = r => { console.log(`${r.name} ${r.w}x${r.h}, ${Object.keys(r.places).length} places`); console.log(r.land.map(l => '  ' + l.replaceAll('.', ' ')).join('\n')); };

/** cells: Map "x,y" -> place name. spots: [name, x, y] for caves and buildings, which sit on top of the land. */
function region(name, games, cells, spots) {
  const xy = [...cells.keys()].map(k => k.split(',').map(Number)), x0 = Math.min(...xy.map(p => p[0])), y0 = Math.min(...xy.map(p => p[1])), w = Math.max(...xy.map(p => p[0])) - x0 + 1, h = Math.max(...xy.map(p => p[1])) - y0 + 1;
  const land = Array.from({ length: h }, () => Array(w).fill('.')), places = {};
  for (const [k, n] of cells) { const [x, y] = k.split(',').map(Number); land[y - y0][x - x0] = isTown(norm(n)) ? 't' : 'r'; (places[norm(n)] ??= []).push((y - y0) * w + x - x0); }
  const extra = {}; for (const [n, x, y] of spots) if (!places[norm(n)] && x >= x0 && y >= y0 && x < x0 + w && y < y0 + h) (extra[norm(n)] ??= new Set()).add((y - y0) * w + x - x0);
  for (const [n, s] of Object.entries(extra)) places[n] = [...s];
  const r = { name, games, w, h, land: land.map(r => r.join('')), places }; show(r); return r;
}
const title = s => s.replace(/^MAPSEC_(KANTO_)?/, '').replaceAll('_', ' ').replace(/ POKECENTER$/, '');
const grids = src => [...src.matchAll(/\{\s*((?:\{[^{}]*\},?\s*)+)\}/g)].map(m => [...m[1].matchAll(/\{([^{}]*)\}/g)].map(r => r[1].split(',').map(s => s.trim()).filter(Boolean)));
const out = [];

{ // Kanto and the Sevii Islands, from FireRed
  const f = repo('pokefirered', ['/src/data/region_map/']), dir = 'src/data/region_map/', read = n => grids(text(f(`${dir}region_map_layout_${n}.h`)));
  const add = (g, cells, spots, dx = 0, x0 = 0, y0 = 0) => { g[0].forEach((r, y) => r.forEach((c, x) => c !== 'MAPSEC_NONE' && cells.set(`${x - x0 + dx},${y - y0}`, title(c)))); g[1]?.forEach((r, y) => r.forEach((c, x) => c !== 'MAPSEC_NONE' && spots.push([title(c), x - x0 + dx, y - y0]))); };
  const c = new Map, s = []; add(read('kanto'), c, s); out.push(region('Kanto', ['FireRed', 'LeafGreen', "Let's Go, Pikachu!", "Let's Go, Eevee!"], c, s));
  const sc = new Map, ss = []; let dx = 0;
  for (const n of ['sevii_123', 'sevii_45', 'sevii_67']) { const g = read(n), on = g[0].flatMap((r, y) => r.flatMap((v, x) => v === 'MAPSEC_NONE' ? [] : [[x, y]])), x0 = Math.min(...on.map(p => p[0])), x1 = Math.max(...on.map(p => p[0])), y0 = Math.min(...on.map(p => p[1])); add(g, sc, ss, dx, x0, y0); dx += x1 - x0 + 3; }
  out.push(region('Sevii Islands', ['FireRed', 'LeafGreen'], sc, ss));
}
{ // Hoenn, from Emerald
  const f = repo('pokeemerald', ['/src/data/region_map/']), src = text(f('src/data/region_map/region_map_layout.h')), c = new Map;
  [...src.matchAll(/\{([^{}]*MAPSEC[^{}]*)\}/g)].forEach((r, y) => r[1].split(',').map(s => s.trim()).filter(Boolean).forEach((v, x) => v !== 'MAPSEC_NONE' && c.set(`${x},${y}`, title(v))));
  const secs = json(f('src/data/region_map/region_map_sections.json')).map_sections.filter(s => s.x != null && s.name && !s.name.includes('{') && (s.x || s.y));
  out.push(region('Hoenn', ['Ruby', 'Sapphire', 'Emerald', 'Omega Ruby', 'Alpha Sapphire'], c, secs.map(s => [s.name, s.x, s.y])));
}
{ // Sinnoh, from Platinum: outdoor maps keep world positions, 32 steps to a square. Doors lead to the caves.
  const f = repo('pokeplatinum', ['/res/field/maps/*/events.json', '/res/field/maps/*/header.json', '/res/text/location_names.json']), base = f('res/field/maps/');
  const names = Object.fromEntries(json(f('res/text/location_names.json')).messages.map(m => [m.id, m.en_US])), head = Object.fromEntries(fs.readdirSync(base).filter(d => fs.existsSync(`${base}${d}/header.json`)).map(d => [d, json(`${base}${d}/header.json`)]));
  const count = {}, spots = [];
  for (const [d, h] of Object.entries(head)) {
    if (!/OUTDOORS|TOWN_CITY/.test(h.mapType) || /^(unknown|distortion|amity|great_marsh|trophy|battle_park)/.test(d) || !fs.existsSync(`${base}${d}/events.json`)) continue;
    const ev = json(`${base}${d}/events.json`), at = e => [Math.floor(e.x / 32), Math.floor(e.z / 32)];
    for (const e of Object.values(ev).flat()) if (e?.x != null && e.z != null && !(at(e)[0] < 3 && at(e)[1] < 16)) { const k = at(e).join(), n = names[h.locationName]; (count[k] ??= {})[n] = (count[k][n] ?? 0) + 1; }
    for (const e of ev.warp_events ?? []) { const t = head[e.dest_header_id?.replace('MAP_HEADER_', '').toLowerCase()]; if (t && names[t.locationName] !== names[h.locationName]) spots.push([names[t.locationName], ...at(e)]); }
  }
  const c = new Map(Object.entries(count).map(([k, v]) => [k, Object.entries(v).sort((a, b) => b[1] - a[1])[0][0]]));
  out.push(region('Sinnoh', ['Diamond', 'Pearl', 'Platinum', 'Brilliant Diamond', 'Shining Pearl'], c, spots));
}
{ // Johto and Kanto, from HeartGold: one shared grid of map numbers
  const f = repo('pokeheartgold', ['/files/fielddata/mapmatrix/map_matrix/map_matrix_0000_EVERYWHERE.bin', '/src/data/map_headers.h', '/include/constants/map_sections.h', '/files/msgdata/msg/msg_0279.json']);
  const ids = Object.fromEntries([...text(f('include/constants/map_sections.h')).matchAll(/#define (MAPSEC_\w+)\s+(\d+)/g)].map(m => [m[1], +m[2]])), names = json(f('files/msgdata/msg/msg_0279.json')).messages.map(m => m.en_US);
  const heads = text(f('src/data/map_headers.h')).split('\n    [MAP_').slice(1).map(t => { const g = k => t.match(new RegExp(`\\.${k} = (\\w+)`))?.[1]; return { n: ids[g('mapsec')], x: +g('worldMapX'), y: +g('worldMapY') }; });
  const b = fs.readFileSync(f('files/fielddata/mapmatrix/map_matrix/map_matrix_0000_EVERYWHERE.bin')), w = b[0], h = b[1], c = new Map;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const m = heads[b.readUInt16LE(5 + b[4] + 2 * (y * w + x))]; if (m?.n) c.set(`${x},${y}`, names[m.n]); }
  out.push(region('Johto and Kanto', ['HeartGold', 'SoulSilver', 'Gold', 'Silver', 'Crystal'], c, heads.filter(m => m.n && (m.x || m.y)).map(m => [names[m.n], m.x, m.y])));
}
{ // Places inside other places, and places that have no fixed spot
  const R = n => out.find(r => r.name === n), put = (n, o) => { for (const [k, v] of Object.entries(o)) { const c = R(n).places[norm(v)]; if (!c) throw new Error(`${n}: ${k} is inside unknown ${v}`); R(n).places[norm(k)] ??= c; } }, off = (n, why, l) => { for (const k of l) (R(n).off ??= {})[norm(k)] = why; };
  put('Kanto', { 'S.S. Anne': 'Vermilion City', 'Silph Co.': 'Saffron City' });
  put('Sevii Islands', { 'Trainer Tower (exterior)': 'Trainer Tower', ...Object.fromEntries(['Dilford', 'Liptoo', 'Monean', 'Rixy', 'Scufib', 'Viapois', 'Weepth'].map(n => [`${n} Chamber`, 'Tanoby Ruins'])) });
  put('Hoenn', { 'Battle Tower (RS) / Battle Frontier (E)': 'Battle Frontier', 'Battle Resort': 'Battle Frontier', Hideout: 'Lilycove City', 'Team Aqua Hideout': 'Lilycove City', 'Team Magma Hideout': 'Lilycove City', 'Sea Mauville': 'Route 108' });
  off('Hoenn', 'This place moves around, so it has no fixed spot.', ['Marine Cave', 'Terra Cave', 'Crescent Isle', 'Fabled Cave', 'Gnarled Den', 'Mirage Cave', 'Mirage Forest', 'Mirage Mountain', 'Nameless Cavern', 'Pathless Plain', 'Trackless Forest', 'Secret Islet', 'Secret Shore', 'Secret Meadow']);
  off('Hoenn', 'Met in flight, high above Hoenn.', ['Soaring in the sky']); off('Hoenn', 'An island reached only with an event ticket.', ['Birth Island (E)', 'Faraway Island', 'Navel Rock (E)']);
  put('Sinnoh', { 'Acuity Cavern': 'Lake Acuity', 'Valor Cavern': 'Lake Valor', 'Verity Cavern': 'Lake Verity', 'Great Marsh': 'Pastoria City', 'Old Chateau': 'Eterna Forest', 'Spear Pillar': 'Mt. Coronet', 'Hall of Origin': 'Mt. Coronet', 'Mount Coronet': 'Mt. Coronet', 'Trophy Garden': 'Route 212', 'Turnback Cave': 'Sendoff Spring', 'Iceberg Ruins': 'Mt. Coronet', 'Iron Ruins': 'Iron Island', 'Rock Peak Ruins': 'Route 228', 'Ramanas Park': 'Route 221' });
  off('Sinnoh', 'An island reached only during an event or by boat at night.', ['Newmoon Island', 'Fullmoon Island']); off('Sinnoh', 'The Distortion World is outside the map.', ['Distortion World']);
  { const r = R('Sinnoh'); r.places.grandunderground = r.land.flatMap((l, y) => [...l].flatMap((c, x) => c === '.' ? [] : [y * r.w + x])); r.rough = ['grandunderground']; }
  put('Johto and Kanto', { 'Silver Cave': 'Mt. Silver Cave', 'Tin Tower': 'Bell Tower', 'Safari Zone': 'Safari Zone Gate' }); off('Johto and Kanto', 'Met on a stroll with the Pokéwalker.', ['Pokéwalker']);
}
out.push(...await later(norm, isTown, show));
fs.writeFileSync(path.resolve(import.meta.dirname, '../../web/public/maps.json'), JSON.stringify(out)); fs.rmSync(tmp, { recursive: true });
