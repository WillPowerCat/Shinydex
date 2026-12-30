import type { Scan } from './types';
let w: Worker | undefined, n = 0; const wait = new Map<number, { ok: (v: { scan: Scan | null; core: string }) => void; no: (e: Error) => void }>();
/** Starts PKHeX on first use only, so browsing the collection never downloads it. */
export function scan(bytes: ArrayBuffer) {
  if (!w) {
    w = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = e => { const p = wait.get(e.data.id); wait.delete(e.data.id); e.data.error ? p?.no(new Error(e.data.error)) : p?.ok(e.data); };
    w.onerror = () => { for (const p of wait.values()) p.no(new Error('The save reader could not start.')); wait.clear(); w = undefined; };
  }
  return new Promise<{ scan: Scan | null; core: string }>((ok, no) => { const id = ++n; wait.set(id, { ok, no }); w!.postMessage({ id, bytes }, [bytes]); });
}
