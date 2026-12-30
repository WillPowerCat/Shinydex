import type { Mon, Scan } from './types';
interface Reply { id: number; error?: string; core: string; scan?: Scan | null; mons?: (Mon | null)[] }
let w: Worker | undefined, n = 0; const wait = new Map<number, { ok: (v: Reply) => void; no: (e: Error) => void }>();
/** Starts PKHeX on first use only, so browsing the collection never downloads it. */
function ask(msg: object, move: Transferable[] = []) {
  if (!w) {
    w = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<Reply>) => { const p = wait.get(e.data.id); wait.delete(e.data.id); e.data.error ? p?.no(new Error(e.data.error)) : p?.ok(e.data); };
    w.onerror = () => { for (const p of wait.values()) p.no(new Error('The save reader could not start.')); wait.clear(); w = undefined; };
  }
  return new Promise<Reply>((ok, no) => { const id = ++n; wait.set(id, { ok, no }); w!.postMessage({ id, ...msg }, move); });
}
export const scan = (bytes: ArrayBuffer) => ask({ bytes }, [bytes]);
/** Reads stored Pokémon again from their kept bytes, for details an earlier version could not show. */
export const parse = (mons: Mon[]) => ask({ mons: mons.map(m => ({ raw: m.raw, context: m.context })) });
