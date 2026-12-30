import '@fontsource-variable/figtree/wght.css';
import './style.css';
import { render } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentChildren, JSX } from 'preact';
import { applyScan, localDate, merge, real, timing } from './collection';
import { download, empty, fromFile, get, load, set } from './store';
import { sync, type SyncSettings } from './sync';
import type { Catalogue, Data, Entry, Mon, Save } from './types';

const REGIONS: [string, number][] = [['Kanto', 151], ['Johto', 251], ['Hoenn', 386], ['Sinnoh', 493], ['Unova', 649], ['Kalos', 721], ['Alola', 809], ['Galar and Hisui', 905], ['Paldea', 1025], ['New discoveries', 1e9]];
const SAMPLES: [string, string][] = [['crystal', 'Crystal'], ['firered', 'FireRed'], ['black', 'Black'], ['sun', 'Sun'], ['legends-arceus', 'Legends: Arceus'], ['scarlet', 'Scarlet'], ['legends-za', 'Legends: Z-A']];
type Panel = { kind: 'mon'; species: number; i: number } | { kind: 'add' } | { kind: 'hand'; species?: number } | { kind: 'menu' } | { kind: 'find' } | null;

let cat: Catalogue, tint: Record<string, string>;
const artKey = (sp: number, m?: Mon) => { const f = m?.form ? `${sp}-${m.form}` : m?.gender === 1 ? `${sp}f` : ''; return f && tint[f] ? f : `${sp}`; };
const style = (sp: number, m?: Mon) => ({ '--c': tint[artKey(sp, m)] ?? '#8a8a99' }) as unknown as JSX.CSSProperties;
const Art = ({ sp, m, big }: { sp: number; m?: Mon; big?: boolean }) => <img src={`art/${big ? 'l' : 's'}/${artKey(sp, m)}.webp`} alt="" loading={big ? 'eager' : 'lazy'} decoding="async" draggable={false} width={big ? 420 : 168} height={big ? 420 : 168} />;
const nice = (d?: string) => d ? new Date(d + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const fullName = (m: Mon) => m.formName ? `${m.name} (${m.formName.replace(/-/g, ' ')})` : m.name;
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Runs a change with a soft transition where the browser and the person allow it. */
function soft(f: () => void) {
  const d = document as Document & { startViewTransition?: (f: () => Promise<void>) => unknown };
  if (!d.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return f();
  d.startViewTransition(async () => { f(); await wait(30); });
}

function Sheet({ children, close, label, cls = '', css }: { children: ComponentChildren; close: () => void; label: string; cls?: string; css?: JSX.CSSProperties }) {
  const r = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = r.current!; d.showModal(); return () => d.close(); }, []);
  return <dialog ref={r} class={cls} style={css} aria-label={label} onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === r.current) close(); }}>
    <div class="in"><button class="ic x" aria-label="Close" onClick={close}><Icon d="M6 6l12 12M18 6L6 18" /></button>{children}</div>
  </dialog>;
}
const Row = ({ k, children }: { k: string; children?: ComponentChildren }) => children ? <div class="row"><dt>{k}</dt><dd>{children}</dd></div> : null;

function App({ first, settings }: { first: Data; settings?: SyncSettings }) {
  const [data, setData] = useState(first), [all, setAll] = useState(false), [game, setGame] = useState(-1), [q, setQ] = useState('');
  const [panel, setPanel] = useState<Panel>(null), [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null), [busy, setBusy] = useState(''), [over, setOver] = useState(false);
  const [cfg, setCfg] = useState(settings), [syncing, setSyncing] = useState('');
  const now = useRef(data), picker = useRef<HTMLInputElement>(null), timer = useRef(0), chan = useRef<BroadcastChannel>();

  const keep = (d: Data, local = true) => {
    now.current = d; setData(d);
    set('data', d).catch(() => setToast({ text: 'This browser refused to save. Download a backup from the menu.' }));
    if (local) { chan.current?.postMessage(d); navigator.storage?.persist?.(); if (cfg) { clearTimeout(timer.current); timer.current = window.setTimeout(() => runSync(), 4000); } }
  };
  const runSync = async (s = cfg) => {
    if (!s || !navigator.onLine) return; setSyncing('Syncing');
    try { const joined = await sync(s, () => now.current); keep(merge(joined, now.current), false); setSyncing(`Synced at ${new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`); return true; }
    catch (e) { setSyncing((e as Error).message); }
  };
  useEffect(() => {
    chan.current = new BroadcastChannel('shinydex'); chan.current.onmessage = e => { now.current = merge(now.current, e.data); setData(now.current); };
    const wake = () => { if (document.visibilityState === 'visible') runSync(); }; runSync();
    addEventListener('online', wake); document.addEventListener('visibilitychange', wake);
    return () => { chan.current?.close(); removeEventListener('online', wake); document.removeEventListener('visibilitychange', wake); };
  }, [cfg]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 9000); return () => clearTimeout(t); }, [toast]);

  const undoTo = (old: Data) => () => {
    const t = Date.now(), prev = new Map(old.entries.map(e => [e.key, e])), ps = new Map(old.saves.map(s => [s.id, s]));
    keep({ entries: now.current.entries.map(e => prev.get(e.key) === e ? e : { ...(prev.get(e.key) ?? { ...e, deleted: true }), updated: t }), saves: now.current.saves.map(s => ps.get(s.id) === s ? s : { ...(ps.get(s.id) ?? { ...s, deleted: true }), updated: t }) }); setToast(null);
  };
  const open = async (files: { name: string; bytes: () => Promise<ArrayBuffer> }[], sample = false) => {
    setPanel(null); setToast(null); const old = now.current, msgs: string[] = []; let changed = false;
    for (const f of files) {
      setBusy(`Reading ${f.name}`);
      try {
        const bytes = await f.bytes(); if (bytes.byteLength > 20e6) { msgs.push(`${f.name} is too large to be a save.`); continue; }
        const { scan } = await import('./engine'), r = await scan(bytes);
        if (!r.scan) { msgs.push(`${f.name} is not a save PKHeX recognises.`); continue; }
        const c = applyScan(now.current, r.scan, r.core, Date.now(), sample); keep(c.data); changed = true;
        msgs.push(`${r.scan.game}: ${r.scan.shinies.length ? [c.added && `${c.added} new`, c.known && `${c.known} already here`].filter(Boolean).join(', ') : 'no shinies in this save'}${c.left ? `, ${c.left} no longer in it` : ''}.`);
      } catch (e) { console.error(e); msgs.push(navigator.onLine ? `${f.name} could not be read.` : 'The save reader has not been downloaded yet. Connect once, then it works offline.'); }
    }
    setBusy(''); setToast({ text: files.length > 2 && changed ? `${now.current.entries.length - old.entries.length} shinies added.` : msgs.join(' '), undo: changed ? undoTo(old) : undefined });
  };
  const fromInput = (l: FileList | null | undefined) => { const a = [...l ?? []]; if (a.length) open(a.map(f => ({ name: f.name, bytes: () => f.arrayBuffer() }))); };
  const samples = (list: string[]) => open(list.map(n => ({ name: SAMPLES.find(s => s[0] === n)![1], bytes: async () => { const r = await fetch(`samples/${n}.sav`); if (!r.ok) throw new Error('missing'); return r.arrayBuffer(); } })), true);

  const mine = useMemo(() => { const m = new Map<number, Entry[]>(); for (const e of data.entries) if (!e.deleted) (m.get(e.mon.species) ?? m.set(e.mon.species, []).get(e.mon.species)!).push(e); return m; }, [data]);
  const count = [...mine.values()].reduce((a, b) => a + b.length, 0), total = cat.names.length, g = cat.games[game];
  const shown = useMemo(() => { const s = q.trim().toLowerCase(), out: number[] = [];
    for (let i = 1; i <= total; i++) if ((all || mine.has(i)) && (!s || cat.names[i - 1].toLowerCase().includes(s) || String(i) === s) && (!g || (all ? +g.shiny[i - 1] > 1 : mine.get(i)!.some(e => g.ids.includes(e.mon.gameId))))) out.push(i); return out; }, [all, mine, q, game]);
  const show = (species: number) => soft(() => setPanel({ kind: 'mon', species, i: 0 })), close = () => soft(() => setPanel(null));
  const edit = (key: string, p: Partial<Entry>) => keep({ ...now.current, entries: now.current.entries.map(e => e.key === key ? { ...e, ...p, updated: Date.now() } : e) });
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (panel?.kind !== 'mon' || !/^Arrow(Left|Right)$/.test(e.key) || (e.target as Element).closest('input,textarea')) return; const j = shown[shown.indexOf(panel.species) + (e.key === 'ArrowRight' ? 1 : -1)]; if (j) setPanel({ kind: 'mon', species: j, i: 0 }); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [panel, shown]);
  useEffect(() => { document.body.dataset.busy = panel || busy ? '1' : ''; }, [panel, busy]);

  const tile = (i: number) => { const e = mine.get(i), n = cat.names[i - 1]; return <button key={i} class={e ? 'tile' : 'tile no'} style={style(i, e?.[0].mon)} aria-label={e ? `${n}, ${e.length} found` : `${n}, not found yet`} onClick={() => show(i)}><Art sp={i} m={e?.[0].mon} />{e && e.length > 1 && <b>{e.length}</b>}<span>{n}</span></button>; };
  let from = 0;
  return <div onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={e => { if (!e.relatedTarget) setOver(false); }} onDrop={e => { e.preventDefault(); setOver(false); fromInput(e.dataTransfer?.files); }}>
    <header><h1>Shinydex</h1>
      <button class="ic" aria-label="Find" onClick={() => setPanel({ kind: 'find' })}><Icon d="M16.5 16.5L21 21M18 10.5a7.5 7.5 0 11-15 0 7.5 7.5 0 0115 0z" /></button>
      <button class="ic" aria-label="Add" onClick={() => setPanel({ kind: 'add' })}><Icon d="M12 4v16M4 12h16" /></button>
      <button class="ic" aria-label="Menu" onClick={() => setPanel({ kind: 'menu' })}><Icon d="M4 8h16M4 16h16" /></button></header>
    <main>
      {count > 0 && <div class="top"><p class="num">{all ? mine.size.toLocaleString() : count.toLocaleString()}</p><p class="dim">{all ? `of ${total.toLocaleString()} species` : count === 1 ? 'shiny' : 'shinies'}</p></div>}
      {(count > 0 || all) && <div class="seg" role="group" aria-label="Show"><button aria-pressed={!all} onClick={() => soft(() => setAll(false))}>Mine</button><button aria-pressed={all} onClick={() => soft(() => setAll(true))}>All</button></div>}
      {(q || g) && <p class="center"><button class="pill" onClick={() => { setQ(''); setGame(-1); }}>{[q && `“${q}”`, g?.name].filter(Boolean).join(' in ')} <Icon d="M7 7l10 10M17 7L7 17" /></button></p>}
      {!count && !all ? <section class="hello"><img src="icon.svg" alt="" width="88" height="88" /><h2>Your shinies will live here</h2><p class="dim">Open a save file and they appear.</p>
        <button class="go" onClick={() => picker.current!.click()}>Open a save file</button><button class="quiet" onClick={() => samples(['crystal', 'firered', 'black', 'sun'])}>Look around with samples</button><button class="quiet" onClick={() => setAll(true)}>Browse every Pokémon</button></section>
      : all ? REGIONS.map(([n, to]) => { const l = shown.filter(i => i > from && i <= to), a = from; from = to; return l.length ? <section class="region" key={n} style={{ containIntrinsicSize: `auto ${Math.ceil(l.length / 6) * 130}px` }}><h2>{n}<small>{l.filter(i => mine.has(i)).length} of {q || g ? l.length : Math.min(to, total) - a}</small></h2><div class="grid">{l.map(tile)}</div></section> : null; })
      : <div class="grid">{shown.map(tile)}</div>}
      {!shown.length && (count > 0 || all) && <p class="center dim">Nothing here matches.</p>}
    </main>
    <input ref={picker} id="file" type="file" multiple hidden onChange={e => { fromInput(e.currentTarget.files); e.currentTarget.value = ''; }} />
    {over && <div class="over">Drop to read the save</div>}
    {(busy || toast) && <div class="toast" role="status">{busy ? <><i class="spin" />{busy}</> : <><span>{toast!.text}</span>{toast!.undo && <button onClick={toast!.undo}>Undo</button>}</>}</div>}

    {panel?.kind === 'mon' && <MonSheet key="mon" p={panel} list={mine.get(panel.species)} saves={data.saves} pick={i => setPanel({ ...panel, i })} close={close} edit={edit} add={() => setPanel({ kind: 'hand', species: panel.species })} />}
    {panel?.kind === 'add' && <Sheet key="add" label="Add" close={close} cls="small"><h2>Add shinies</h2><button class="choice" onClick={() => picker.current!.click()}><b>Open a save file</b><span>Finds every shiny in it. Your save is never changed.</span></button><button class="choice" onClick={() => setPanel({ kind: 'hand' })}><b>Add by hand</b><span>For HOME, GO, or a game without a save file.</span></button></Sheet>}
    {panel?.kind === 'hand' && <Hand key="hand" species={panel.species} close={close} save={e => { keep({ ...now.current, entries: [...now.current.entries, e] }); soft(() => setPanel({ kind: 'mon', species: e.mon.species, i: mine.get(e.mon.species)?.length ?? 0 })); }} />}
    {panel?.kind === 'find' && <Sheet key="find" label="Find" close={close} cls="small"><h2>Find</h2><form onSubmit={e => { e.preventDefault(); close(); }}><label for="q">Name or number</label><input id="q" type="search" value={q} onInput={e => setQ(e.currentTarget.value)} autoFocus autocomplete="off" />
      <label for="gm">Game</label><select id="gm" value={game} onChange={e => setGame(+e.currentTarget.value)}><option value={-1}>Any game</option>{cat.games.map((x, i) => <option value={i}>{x.name}</option>)}</select><button class="go">Show {shown.length.toLocaleString()}</button></form></Sheet>}
    {panel?.kind === 'menu' && <Menu key="menu" data={data} close={close} keep={keep} current={() => now.current} say={text => setToast({ text })} samples={samples} cfg={cfg} status={syncing} setCfg={async s => { if (!s) { setCfg(undefined); await set('sync', undefined); setSyncing(''); return; } if (await runSync(s)) { await set('sync', s); setCfg(s); } }} />}
  </div>;
}

function MonSheet({ p, list, saves, pick, close, edit, add }: { p: { species: number; i: number }; list?: Entry[]; saves: Save[]; pick: (i: number) => void; close: () => void; edit: (k: string, p: Partial<Entry>) => void; add: () => void }) {
  const e = list?.[Math.min(p.i, list.length - 1)], m = e?.mon, s = e && saves.find(x => x.id === e.save), name = m ? fullName(m) : cat.names[p.species - 1];
  const can = (n: string) => cat.games.filter(g => g.shiny[p.species - 1] === n).map(g => g.name);
  return <Sheet label={name} close={close} cls="mon" css={style(p.species, m)}><div class={m ? 'art' : 'art no'}><Art sp={p.species} m={m} big /></div>
    <div class="txt"><h2>{name}</h2>
      {list && list.length > 1 && <div class="picks" role="group" aria-label={`${list.length} found`}>{list.map((_, i) => <button aria-pressed={i === p.i} aria-label={`Number ${i + 1}`} onClick={() => pick(i)}>{i + 1}</button>)}</div>}
      {e && m ? <><p class="dim">{[m.nickname && `“${m.nickname}”`, m.egg ? 'Egg' : m.level ? `Level ${m.level}` : ''].filter(Boolean).join(', ')}</p>
        <dl><Row k="Caught">{m.met ? nice(m.met) : m.raw ? 'This game does not record dates' : 'No date'}</Row><Row k="Trainer">{m.trainer && <>{m.trainer} <small>ID {m.trainerId}</small></>}</Row><Row k="From">{s ? <>{s.game} <small>{s.trainer}’s save{e.left ? ', no longer in it' : ''}</small></> : m.game}</Row></dl>
        <details><summary>More</summary><dl>{timing(e, s).map(([k, v]) => <Row k={k}>{v}</Row>)}<Row k="Met at">{m.place && `${m.place}${m.metLevel ? `, level ${m.metLevel}` : ''}`}</Row><Row k="Caught in">{s && m.game !== s.game && m.game}</Row><Row k="Now in">{!e.left && e.where}</Row><Row k="Ball">{m.ball}</Row><Row k="Nature">{m.nature}</Row><Row k="Ability">{m.ability}</Row><Row k="Shiny type">{m.mark}</Row><Row k="Language">{m.language}</Row><Row k="Added">{nice(e.added)}</Row></dl></details>
        <details key={e.key}><summary>My hunt</summary><div class="form"><label for="en">Encounters</label><input id="en" type="number" min="0" inputMode="numeric" value={e.encounters ?? ''} onChange={x => edit(e.key, { encounters: x.currentTarget.value ? +x.currentTarget.value : undefined })} /><label for="hu">Time spent</label><input id="hu" value={e.hunt ?? ''} placeholder="3 hours" onChange={x => edit(e.key, { hunt: x.currentTarget.value })} /><label for="no">Notes</label><textarea id="no" rows={3} value={e.note ?? ''} onChange={x => edit(e.key, { note: x.currentTarget.value })} />
          <button class="quiet" onClick={() => { edit(e.key, { deleted: true }); close(); }}>Remove from my collection</button></div></details></>
      : <><p class="dim">Not found yet</p><button class="go" onClick={add}>I have this one</button><details><summary>Where it can be shiny</summary>{can('3').length + can('2').length ? <ul>{can('3').map(n => <li>{n}</li>)}{can('2').map(n => <li>{n} <small>gift or event</small></li>)}</ul> : <p class="dim">PKHeX lists no shiny for it in these games. Pokémon GO is not included.</p>}</details></>}
    </div></Sheet>;
}

function Hand({ species, close, save }: { species?: number; close: () => void; save: (e: Entry) => void }) {
  const [err, setErr] = useState('');
  return <Sheet label="Add by hand" close={close} cls="small"><h2>Add by hand</h2><form onSubmit={x => { x.preventDefault(); const f = new FormData(x.currentTarget), v = (k: string) => String(f.get(k) ?? '').trim(), sp = cat.names.findIndex(n => n.toLowerCase() === v('mon').toLowerCase()) + 1; if (!sp) return setErr('Choose a Pokémon from the list.');
    const key = `hand-${crypto.randomUUID()}`; save({ key, added: localDate(), updated: Date.now(), note: v('note') || undefined, mon: { key, species: sp, form: 0, gender: 2, name: cat.names[sp - 1], level: 0, game: v('game'), gameId: cat.games.find(g => g.name === v('game'))?.ids[0] ?? 0, gen: 0, trainer: '', trainerId: '', mine: true, met: v('date') || undefined, metLevel: 0, egg: false, where: '', raw: '', context: '' } }); }}>
    <label for="mon">Pokémon</label><input id="mon" name="mon" list="names" required autocomplete="off" value={species ? cat.names[species - 1] : ''} /><datalist id="names">{cat.names.map(n => <option value={n} />)}</datalist>{err && <p role="alert">{err}</p>}
    <label for="game">Game</label><select id="game" name="game"><option>Pokémon HOME</option><option>Pokémon GO</option>{[...cat.games].reverse().map(g => <option>{g.name}</option>)}</select><label for="date">Date caught</label><input id="date" name="date" type="date" max={localDate()} /><label for="note">Notes</label><input id="note" name="note" autocomplete="off" /><button class="go">Add</button></form></Sheet>;
}

function Menu({ data, close, keep, current, say, samples, cfg, setCfg, status }: { data: Data; close: () => void; keep: (d: Data) => void; current: () => Data; say: (t: string) => void; samples: (l: string[]) => void; cfg?: SyncSettings; setCfg: (s?: SyncSettings) => void; status: string }) {
  const saves = data.saves.filter(s => !s.deleted).sort((a, b) => a.scanned < b.scanned ? 1 : -1), restore = useRef<HTMLInputElement>(null), hasSample = data.saves.some(s => s.sample) || data.entries.some(e => e.sample);
  return <Sheet label="Menu" close={close} cls="small"><h2>Menu</h2>
    <details open={saves.length > 0 && saves.length < 6}><summary>My saves</summary>{saves.length ? <dl>{saves.map(s => <Row k={s.game}>{s.count} {s.count === 1 ? 'shiny' : 'shinies'}<small>{s.trainer}, read {nice(s.scanned)}{s.sample ? ', sample' : ''}</small></Row>)}</dl> : <p class="dim">No saves opened yet.</p>}</details>
    <details><summary>Backup</summary><p class="dim">One file with your whole collection.</p><button class="choice" onClick={() => download(current())}><b>Download a backup</b></button><button class="choice" onClick={() => restore.current!.click()}><b>Restore from a backup</b></button><input ref={restore} id="restore" type="file" accept="application/json,.json" hidden onChange={async e => { const f = e.currentTarget.files?.[0]; if (!f) return; try { const d = fromFile(await f.text()); keep(merge(current(), d)); say(`Backup restored: ${d.entries.filter(x => !x.deleted).length} shinies.`); } catch (x) { say(x instanceof SyntaxError ? 'That is not a Shinydex backup.' : (x as Error).message); } close(); }} /></details>
    <details><summary>Use on more than one device</summary>{cfg ? <><p class="dim" role="status">{status || 'On'}. Stored in {cfg.repo}.</p><button class="quiet" onClick={() => setCfg()}>Turn off on this device</button></> : <form onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); setCfg({ repo: String(f.get('repo')).trim().replace(/^https:\/\/github\.com\/|\/$|\.git$/g, ''), token: String(f.get('token')).trim() }); }}><p class="dim">Keeps a copy in a private GitHub repository that only you can open.</p><label for="repo">Private repository</label><input id="repo" name="repo" required pattern="(https://github\.com/)?[\w.\-]+/[\w.\-]+/?" placeholder="name/shinydex-data" autocomplete="off" autocapitalize="off" /><label for="token">Access token</label><input id="token" name="token" type="password" required autocomplete="off" /><button class="go">Turn on</button>{status && <p role="status">{status}</p>}</form>}</details>
    <details><summary>Sample saves</summary><p class="dim">Other people’s public saves, to try things out. They stay out of your backups.</p>{hasSample && <button class="choice" onClick={() => { keep(real(current())); close(); }}><b>Remove all samples</b></button>}{SAMPLES.map(([f, n]) => <button class="choice" onClick={() => samples([f])}><b>{n}</b></button>)}</details>
    <details><summary>About</summary><p class="dim">Saves are read on this device by PKHeX {cat.core} and are never uploaded or changed.</p><p class="dim">Free software under GPL 3.0. <a href="https://github.com/WillPowerCat/Shinydex" rel="noreferrer">Source code</a>. Pokémon and its artwork belong to Nintendo, Creatures and GAME FREAK. This is an unofficial fan project.</p></details></Sheet>;
}

(async () => {
  const root = document.getElementById('app')!;
  try {
    const json = (f: string) => fetch(f).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
    const [c, t, d, s] = await Promise.all([json('catalogue.json'), json('art.json'), load().catch(() => empty), get<SyncSettings>('sync').catch(() => undefined)]);
    cat = c; tint = t; render(<App first={d} settings={s} />, root);
  } catch (e) { console.error(e); root.innerHTML = '<main><p class="center">Shinydex could not load. Check your connection and reload the page.</p></main>'; }
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) return; const t = setInterval(() => { if (!document.body.dataset.busy) { clearInterval(t); location.reload(); } }, 1000); });
  }
})();
