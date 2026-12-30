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
  const { id, bytes } = e.data ?? {}; if (!id) return;
  try { const b = await boot(); const s = b.Scan(new Uint8Array(bytes)); postMessage({ id, scan: s && JSON.parse(s), core: JSON.parse(b.Info()).core }); }
  catch (x) { ready = undefined; postMessage({ id, error: String(x).slice(0, 300) }); }
});
