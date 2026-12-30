// Pure rules for the collection. No browser or PKHeX code here.
import type { Data, Entry, Save, Scan } from './types';

export interface Change { data: Data; added: number; left: number; known: number }

/** Folds a scan into the collection. Nothing is ever deleted: a shiny missing from the save is only marked. */
export function applyScan(d: Data, s: Scan, core: string, now = Date.now(), sample = false): Change {
  const before = d.saves.find(x => x.id === s.id && !x.deleted), byKey = new Map(d.entries.map(e => [e.key, e])), seen = new Set<string>(), today = localDate(now);
  let added = 0, left = 0, known = 0;
  for (const mon of s.shinies) {
    const old = byKey.get(mon.key); seen.add(mon.key);
    if (old && !old.deleted) {
      known++;
      const same = old.mon.raw === mon.raw && old.where === mon.where && old.save === s.id && !old.left;
      if (!same) byKey.set(mon.key, { ...old, mon: old.save === s.id ? mon : { ...mon, mine: old.mon.mine || mon.mine }, core, where: mon.where, save: s.id, left: false, sample: old.sample && sample, updated: now });
    } else {
      added++;
      byKey.set(mon.key, { key: mon.key, mon, core, save: s.id, where: mon.where, added: today, play: s.playMinutes, playBefore: before?.play, sample, updated: now });
    }
  }
  for (const e of byKey.values()) if (e.save === s.id && !seen.has(e.key) && !e.left && !e.deleted) { left++; byKey.set(e.key, { ...e, left: true, updated: now }); }
  const save: Save = { id: s.id, game: s.game, trainer: s.trainer, trainerId: s.trainerId, play: s.playMinutes, started: s.started, scanned: today, count: s.shinies.length, sample: sample && (before?.sample ?? true), updated: now };
  return { data: { entries: [...byKey.values()], saves: [...d.saves.filter(x => x.id !== s.id), save] }, added, left, known };
}

/** Joins two copies record by record. The newer edit wins; ties are broken the same way on every device. */
export function merge(a: Data, b: Data): Data {
  const join = <T extends { updated: number }>(x: T[], y: T[], id: (t: T) => string) => {
    const m = new Map(x.map(t => [id(t), t]));
    for (const t of y) { const o = m.get(id(t)); if (!o || t.updated > o.updated || (t.updated === o.updated && JSON.stringify(t) > JSON.stringify(o))) m.set(id(t), t); }
    return [...m.values()].sort((p, q) => id(p) < id(q) ? -1 : 1);
  };
  return { entries: join<Entry>(a.entries, b.entries, e => e.key), saves: join<Save>(a.saves, b.saves, s => s.id) };
}
export const real = (d: Data): Data => ({ entries: d.entries.filter(e => !e.sample), saves: d.saves.filter(s => !s.sample) });

export function localDate(t = Date.now()) { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export const hours = (m: number) => `${Math.floor(m / 60).toLocaleString()}h ${String(m % 60).padStart(2, '0')}m`;
/** What the save can tell us about when in the adventure it was caught. */
export function timing(e: Entry, s?: Save): [string, string][] {
  const out: [string, string][] = [], met = e.mon.met;
  if (e.mon.mine && met && s?.started && met >= s.started) out.push(['Into the adventure', `Day ${(Math.round((Date.parse(met) - Date.parse(s.started)) / 864e5) + 1).toLocaleString()}`]);
  if (e.mon.mine && e.play != null) out.push(['Play time when caught', e.playBefore != null && e.playBefore < e.play ? `${hours(e.playBefore)} to ${hours(e.play)}` : `Before ${hours(e.play)}`]);
  return out;
}
