// Pure rules for the collection. No browser or PKHeX code here.
import type { Data, Entry, Hunt, Mon, Region, Spot, Save, Scan } from './types';

export interface Change { data: Data; added: number; left: number; known: number; finished: Hunt[] }
export const empty: Data = { entries: [], saves: [], hunts: [] };

/** Folds a scan into the collection. Nothing is ever deleted: a shiny missing from the save is only marked. */
export function applyScan(d: Data, s: Scan, core: string, family: number[], now = Date.now(), sample = false): Change {
  const today = localDate(now), manual = sample ? undefined : d.saves.find(x => x.manual && !x.deleted && x.trainer === s.trainer && +x.trainerId === +s.trainerId && s.game.split('/').includes(x.game));
  if (manual) d = { entries: d.entries.map(e => e.save === manual.id ? { ...e, save: s.id, updated: now } : e), hunts: d.hunts.map(h => h.save === manual.id ? { ...h, save: s.id, updated: now } : h), saves: d.saves.map(x => x === manual ? { ...x, deleted: true, updated: now } : x) };
  const before = d.saves.find(x => x.id === s.id && !x.deleted), byKey = new Map(d.entries.map(e => [e.key, e])), hunts = new Map(d.hunts.map(h => [h.id, h])), seen = new Set<string>(), finished: Hunt[] = [];
  let added = 0, left = 0, known = 0;
  for (const mon of s.shinies) {
    const old = byKey.get(mon.key); seen.add(mon.key);
    if (old && !old.deleted) {
      known++;
      const same = old.mon.raw === mon.raw && old.where === mon.where && old.save === s.id && !old.left && old.core === core;
      if (!same) byKey.set(mon.key, { ...old, mon: old.save === s.id ? mon : { ...mon, mine: old.mon.mine || mon.mine }, core, where: mon.where, save: s.id, left: false, sample: old.sample && sample, updated: now });
      continue;
    }
    added++;
    const fam = family[mon.species - 1], kin = (sp: number) => family[sp - 1] === fam;
    let entry: Entry = { key: mon.key, mon, core, save: s.id, where: mon.where, added: today, play: s.playMinutes, playBefore: before?.play, sample, updated: now };
    if (mon.mine && !sample) {
      // Already logged by hand while waiting for this save: keep what was written, and use the real one.
      const hand = [...byKey.values()].find(e => !e.mon.raw && !e.deleted && kin(e.mon.species) && e.save === s.id && (!mon.met || !e.mon.met || mon.met === e.mon.met));
      // A hunt ends with a catch made since it began. Old games keep no date, so there it must be new since the last read.
      const hunt = !hand && [...hunts.values()].find(h => !h.ended && !h.deleted && kin(h.species) && (!h.save || h.save === s.id) && (mon.met ? mon.met >= h.started : !!before));
      if (hand) { entry = { ...entry, encounters: hand.encounters, hunt: hand.hunt, huntFrom: hand.huntFrom, note: hand.note, added: hand.added }; byKey.set(hand.key, { ...hand, deleted: true, updated: now }); for (const h of hunts.values()) if (h.entry === hand.key) hunts.set(h.id, { ...h, entry: mon.key, updated: now }); }
      if (hunt) { const done = { ...hunt, ended: mon.met ?? today, entry: mon.key, updated: now }; hunts.set(hunt.id, done); finished.push(done); entry = { ...entry, ...fromHunt(hunt) }; }
    }
    byKey.set(mon.key, entry);
  }
  for (const e of byKey.values()) if (e.save === s.id && e.mon.raw && !seen.has(e.key) && !e.left && !e.deleted) { left++; byKey.set(e.key, { ...e, left: true, updated: now }); }
  const keep = before ?? manual, save: Save = { id: s.id, game: s.game, gameId: s.gameId, trainer: s.trainer, trainerId: s.trainerId, play: s.playMinutes, started: s.started, facts: s.facts, scanned: today, count: s.shinies.length, label: keep?.label, note: keep?.note, sample: sample && (keep?.sample ?? true), updated: now };
  return { data: { entries: [...byKey.values()], saves: [...d.saves.filter(x => x.id !== s.id), save], hunts: [...hunts.values()] }, added, left, known, finished };
}
export const fromHunt = (h: Hunt): Partial<Entry> => ({ encounters: h.count || undefined, huntFrom: h.started, note: h.note });

/** Joins two copies record by record. The newer edit wins; ties are broken the same way on every device. */
export function merge(a: Data, b: Data): Data {
  const join = <T extends { updated: number; core?: string }>(x: T[] = [], y: T[] = [], id: (t: T) => string, carry = (w: T, _l: T) => w) => {
    const m = new Map(x.map(t => [id(t), t]));
    for (const t of y) {
      const o = m.get(id(t)); if (!o) { m.set(id(t), t); continue; }
      const c = t.updated - o.updated || (t.core ?? '').localeCompare(o.core ?? '', 'en', { numeric: true }) || (JSON.stringify(t) > JSON.stringify(o) ? 1 : 0);
      m.set(id(t), c > 0 ? carry(t, o) : carry(o, t));
    }
    return [...m.values()].sort((p, q) => id(p) < id(q) ? -1 : 1);
  };
  return {
    entries: join<Entry>(a.entries, b.entries, e => e.key, (w, l) => !w.mon.detail && l.mon.detail && w.mon.raw === l.mon.raw ? { ...w, core: l.core, mon: { ...w.mon, detail: l.mon.detail } } : w),
    saves: join<Save>(a.saves, b.saves, s => s.id), hunts: join<Hunt>(a.hunts, b.hunts, h => h.id),
  };
}
export const real = (d: Data): Data => ({ entries: d.entries.filter(e => !e.sample), saves: d.saves.filter(s => !s.sample), hunts: d.hunts });

// Trainers are not stored: they are whoever the saves and shinies name.
export interface Trainer { id: string; name: string; number: string; saves: Save[]; entries: Entry[] }
export const trainerId = (t: { trainer: string; trainerId: string }) => t.trainer ? `${t.trainer}~${t.trainerId}` : '';
export function trainers(d: Data): Map<string, Trainer> {
  const m = new Map<string, Trainer>(), at = (t: { trainer: string; trainerId: string }) => { const id = trainerId(t); let x = m.get(id); if (!x) m.set(id, x = { id, name: t.trainer, number: t.trainerId, saves: [], entries: [] }); return x; };
  for (const s of d.saves) if (!s.deleted && s.trainer) at(s).saves.push(s);
  for (const e of d.entries) if (!e.deleted && e.mon.trainer) at(e.mon).entries.push(e);
  return m;
}
export const saveName = (s: Save) => s.label || s.game;

export const norm = (s: string) => s.normalize('NFD').toLowerCase().replace(/\((\w|\d+|-|npc|egg)\)|\[\d+\]/g, '').replace(/[^a-z0-9]/g, ''); // the same as in tools/maps/build.mjs
/** Finds the map and squares for where a Pokémon was met. `off` says why a known place has no spot on the map. */
export function locate(maps: Region[] | undefined, m: Pick<Mon, 'game' | 'place' | 'origin'>): Spot | undefined {
  if (!maps || !m.place || m.origin) return;
  const games = m.game.split('/').map(norm), name = m.place, parts = name.match(/^(.*?) \((.{4,}|\d+|\w)\)/), keys = [...new Set([name, parts?.[2], parts?.[1], name.replace(/ \(.*/, '')].filter(Boolean).map(s => norm(s!)))];
  const mine = maps.filter(r => r.games.some(g => games.includes(norm(g)) || norm(g) === norm(m.game))), found = (k: string) => mine.flatMap(region => region.places[k] ? [{ region, cells: region.places[k], rough: region.rough?.includes(k) }] : []);
  // Names like "Route 9 (Circhester Bay)" hold two places. The smaller one says more.
  const hit = found(keys[0])[0] ?? keys.flatMap(found).sort((a, b) => a.cells.length - b.cells.length)[0]; if (hit) return hit;
  for (const region of mine) for (const k of [...keys, '']) if (region.off?.[k]) return { region, cells: [], off: region.off[k] };
}

export const live = <T extends { deleted?: boolean }>(l: T[]) => l.filter(x => !x.deleted);
export function localDate(t = Date.now()) { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;
export const hours = (m: number) => `${Math.floor(m / 60).toLocaleString()}h ${String(m % 60).padStart(2, '0')}m`;
/** What the save can tell us about when in the adventure it was caught. */
export function timing(e: Entry, s?: Save): [string, string][] {
  const out: [string, string][] = [], met = e.mon.met;
  if (e.mon.mine && met && s?.started && met >= s.started) out.push(['Into the adventure', `Day ${days(s.started, met).toLocaleString()}`]);
  if (e.mon.mine && e.play != null) out.push(['Play time when caught', e.playBefore != null && e.playBefore < e.play ? `${hours(e.playBefore)} to ${hours(e.play)}` : `Before ${hours(e.play)}`]);
  return out;
}
