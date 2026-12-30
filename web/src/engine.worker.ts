/// <reference lib="webworker" />
const base = new URL(/* @vite-ignore */ '../engine/', self.location.href).href;
let ready: Promise<any> | undefined;
const boot = () => ready ??= (async () => {
  const { dotnet } = await import(/* @vite-ignore */ base + '_framework/dotnet.js');
  const rt = await dotnet.create(); await rt.runMain();
  return (await rt.getAssemblyExports(rt.getConfig().mainAssemblyName)).Bridge;
})();
// Not self.onmessage: .NET checks that property to detect its own threads, and then never starts.
addEventListener('message', async e => {
  const { id, bytes, mons } = e.data ?? {}; if (!id) return;
  try { const b = await boot(), core = JSON.parse(b.Info()).core;
    if (mons) return postMessage({ id, core, mons: mons.map((m: any) => { const r = b.Parse(Uint8Array.from(atob(m.raw), c => c.charCodeAt(0)), m.context); return r && JSON.parse(r); }) });
    const s = b.Scan(new Uint8Array(bytes)); postMessage({ id, scan: s && JSON.parse(s), core }); }
  catch (x) { ready = undefined; postMessage({ id, error: String(x).slice(0, 300) }); }
});
