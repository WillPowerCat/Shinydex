// Builds web/public/art from Pokémon HOME renders in PokeAPI/sprites (pinned). Only fetches what is missing.
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp';
const PIN = '98a4cf94388cbe17071e060640be8a217a1c7a93', root = path.resolve(import.meta.dirname, '../..');
const RAW = `https://raw.githubusercontent.com/PokeAPI/sprites/${PIN}/sprites/pokemon/other/home/shiny/`;
const out = path.join(root, 'web/public/art'), cache = path.join(root, '.cache'), limit = +process.env.LIMIT || Infinity;
for (const d of [out + '/s', out + '/l', cache]) fs.mkdirSync(d, { recursive: true });
const cat = JSON.parse(fs.readFileSync(path.join(root, 'web/public/catalogue.json')));
const csv = await (await fetch('https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon.csv')).text();
const ids = new Map(csv.trim().split('\n').slice(1).map(l => { const [id, name, sp] = l.split(','); return [`${sp}:${name.slice(name.indexOf('-') + 1)}`, id]; }));
const alt = { alola: ['alola', 'alolan'], galar: ['galar'], 'galar-zen': ['darmanitan-galar-zen', 'galar-zen'], hisui: ['hisui'], paldea: ['paldea'], 'alola-totem': ['totem-alola'] };
const jobs = [];
for (let sp = 1; sp <= cat.names.length; sp++) {
  jobs.push([`${sp}`, `${sp}.png`], [`${sp}f`, `female/${sp}.png`]);
  (cat.forms[sp] || []).forEach((name, i) => {
    if (!i || !name) return; const n = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const full = [...ids].filter(([k]) => k.startsWith(sp + ':'));
    const hit = [n, ...(alt[n] || [])].map(x => ids.get(`${sp}:${x}`)).find(Boolean) || full.find(([k]) => k.split(':')[1] === n + '-breed' || k.endsWith('-' + n))?.[1];
    jobs.push([`${sp}-${i}`, hit ? `${hit}.png` : `${sp}-${n}.png`]);
  });
}
const metaFile = path.join(root, 'web/public/art.json'), meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile)) : {}, missing = [];
async function colour(buf) { // most common saturated colour, for the tint behind each Pokémon
  const { data } = await sharp(buf).resize(48, 48).raw().toBuffer({ resolveWithObject: true }); const bins = {};
  for (let i = 0; i < data.length; i += 4) { if (data[i + 3] < 200) continue; const [r, g, b] = [data[i], data[i + 1], data[i + 2]], hi = Math.max(r, g, b), sat = hi ? (hi - Math.min(r, g, b)) / hi : 0;
    const k = [r >> 5, g >> 5, b >> 5].join(), x = bins[k] ||= [0, 0, 0, 0, 0]; x[0] += .08 + sat * hi / 255; x[1] += r; x[2] += g; x[3] += b; x[4]++; }
  const t = Object.values(bins).sort((a, b) => b[0] - a[0])[0]; return '#' + [1, 2, 3].map(i => Math.round(t[i] / t[4]).toString(16).padStart(2, '0')).join('');
}
let k = 0; const todo = jobs.filter(([key]) => !meta[key] || !fs.existsSync(`${out}/s/${key}.webp`)).slice(0, limit);
await Promise.all(Array.from({ length: 24 }, async () => { while (k < todo.length) { const [key, file] = todo[k++], c = path.join(cache, file.replace('/', '_'));
  try { if (!fs.existsSync(c)) { let r; for (let t = 0; t < 3; t++) { r = await fetch(RAW + file).catch(() => null); if (r && (r.ok || r.status === 404)) break; } if (!r?.ok) { if (!key.endsWith('f')) missing.push(`${key} ${file}`); continue; } fs.writeFileSync(c, Buffer.from(await r.arrayBuffer())); }
    const img = await sharp(c).ensureAlpha().trim({ threshold: 5 }).toBuffer(), fit = n => sharp(img).resize(n, n, { fit: 'contain', background: '#0000' });
    await fit(168).webp({ quality: 72, alphaQuality: 80 }).toFile(`${out}/s/${key}.webp`); await fit(420).webp({ quality: 78, alphaQuality: 85 }).toFile(`${out}/l/${key}.webp`); meta[key] = await colour(img);
  } catch (e) { missing.push(`${key} ${file} ${e.message}`); } } }));
fs.writeFileSync(metaFile, JSON.stringify(Object.fromEntries(Object.entries(meta).sort(([a], [b]) => parseInt(a) - parseInt(b) || (a < b ? -1 : 1)))));
console.log(`${Object.keys(meta).length} images. No art for ${missing.length}:`, missing.join('; ').slice(0, 1800));
