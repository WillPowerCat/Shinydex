import { empty, localDate, merge, real } from './collection';
import type { Data, Entry, Hunt, Save } from './types';
let dbp: Promise<IDBDatabase> | undefined;
const db = () => dbp ??= new Promise((ok, no) => { const r = indexedDB.open('shinydex', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function get<T>(k: string): Promise<T | undefined> { const d = await db(); return new Promise((ok, no) => { const r = d.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
export async function set(k: string, v: unknown) { const d = await db(); return new Promise<void>((ok, no) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); }); }
export const load = async (): Promise<Data> => ({ ...empty, ...await get<Data>('data') });

// Details can be read again from the kept bytes, so files stay small.
const slim = ({ core: _, ...e }: Entry): Entry => ({ ...e, mon: { ...e.mon, detail: undefined } });
export function toFile(d: Data) { return JSON.stringify({ app: 'shinydex', version: 2, ...merge({ ...real(d), entries: real(d).entries.map(slim) }, empty) }, null, 1); }
export function fromFile(text: string): Data {
  const j = JSON.parse(text); if (j?.app !== 'shinydex' || !Array.isArray(j.entries) || !Array.isArray(j.saves)) throw new Error('That is not a Shinydex backup.');
  if (j.version > 2) throw new Error('This backup is from a newer version of Shinydex. Reload the page and try again.');
  return { entries: (j.entries as Entry[]).filter(e => e?.key && e.mon?.species), saves: (j.saves as Save[]).filter(s => s?.id), hunts: ((j.hunts ?? []) as Hunt[]).filter(h => h?.id) };
}
export function download(d: Data) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toFile(d)], { type: 'application/json' })); a.download = `shinydex-${localDate()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); }
