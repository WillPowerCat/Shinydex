import '@fontsource-variable/figtree/wght.css';
import './style.css';
import { render } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { applyScan, empty, merge, saveName, trainerId, trainers } from './collection';
import { Menu, SAMPLES } from './menu';
import { MonPage } from './mon';
import { AddPage, FindPage, Hand, HuntPage, MapPage, NewHunt, NewSave, plain, PlacePage, SavePage, SavesPage, TrainerPage, TrainersPage, ViewPage } from './pages';
import { get, load, set } from './store';
import { sync, type SyncSettings } from './sync';
import type { Data, Entry, Hunt, Region, Save, View } from './types';
import { App as Shared, byDex, cat, close, type Ctx, fullName, go, Icon, setup, soft, swap, Tile, useRoute } from './ui';

const REGIONS: [string, number][] = [['Kanto', 151], ['Johto', 251], ['Hoenn', 386], ['Sinnoh', 493], ['Unova', 649], ['Kalos', 721], ['Alola', 809], ['Galar and Hisui', 905], ['Paldea', 1025], ['New discoveries', 1e9]];

function App({ first, settings, firstView }: { first: Data; settings?: SyncSettings; firstView?: View }) {
  const [data, setData] = useState(first), [view, setView] = useState<View>({ ...plain, ...firstView }), path = useRoute(), [maps, setMaps] = useState<Region[]>();
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null), [busy, setBusy] = useState(''), [reading, setReading] = useState(false), [over, setOver] = useState(false);
  const [cfg, setCfg] = useState(settings), [syncing, setSyncing] = useState('');
  const now = useRef(data), picker = useRef<HTMLInputElement>(null), timer = useRef(0), chan = useRef<BroadcastChannel>(), tried = useRef(false);

  const keep = (d: Data, local = true) => {
    now.current = d; setData(d);
    set('data', d).catch(() => setToast({ text: 'This browser refused to save. Download a backup from the menu.' }));
    if (local) { chan.current?.postMessage(d); navigator.storage?.persist?.(); if (cfg) { clearTimeout(timer.current); timer.current = window.setTimeout(() => runSync(), 4000); } }
  };
  const put = <K extends 'entries' | 'saves' | 'hunts'>(k: K, id: (x: Data[K][number]) => string) => (x: Partial<Data[K][number]>) => { const l = now.current[k] as Data[K][number][], key = id(x as Data[K][number]), was = l.find(o => id(o) === key), n = { ...was, ...x, updated: Date.now() } as Data[K][number]; keep({ ...now.current, [k]: was ? l.map(o => o === was ? n : o) : [...l, n] }); };
  const putEntry = put('entries', e => (e as Entry).key), edit = (key: string, p: Partial<Entry>) => { const e = now.current.entries.find(x => x.key === key); if (e) putEntry({ ...e, ...p }); };
  const changeView = (v: View) => { setView(v); set('view', v).catch(() => { }); };
  const runSync = async (s = cfg) => {
    if (!s || !navigator.onLine) return; setSyncing('Syncing');
    try { const joined = await sync(s, () => now.current); keep(merge(joined, now.current), false); setSyncing(`Synced at ${new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`); return true; }
    catch (e) { setSyncing((e as Error).message); }
  };
  useEffect(() => {
    chan.current = new BroadcastChannel('shinydex'); chan.current.onmessage = e => { now.current = merge(now.current, { ...empty, ...e.data }); setData(now.current); };
    const wake = () => { if (document.visibilityState === 'visible') runSync(); }; runSync();
    addEventListener('online', wake); document.addEventListener('visibilitychange', wake);
    return () => { chan.current?.close(); removeEventListener('online', wake); document.removeEventListener('visibilitychange', wake); };
  }, [cfg]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 9000); return () => clearTimeout(t); }, [toast]);

  /** Shinies stored by an older version, or an older PKHeX, are read again from their kept bytes when one is opened. */
  const old = (e: Entry) => !!e.mon.raw && !e.deleted && (e.core !== cat.reader || !e.mon.detail);
  const refresh = async () => {
    const list = now.current.entries.filter(old); if (!list.length || tried.current) return; tried.current = true; setReading(true);
    try {
      const { parse } = await import('./engine'), r = await parse(list.map(e => e.mon)), fresh = new Map(list.map((e, i) => [e.key, r.mons![i]]));
      keep({ ...now.current, entries: now.current.entries.map(e => { const m = fresh.get(e.key), s = now.current.saves.find(x => x.id === e.save); return !m || m.species !== e.mon.species ? e : { ...e, core: r.core, mon: { ...m, key: e.key, mine: e.mon.mine, where: e.mon.where, ...(m.gen <= 2 ? { game: s?.game ?? e.mon.game, gameId: s?.gameId ?? e.mon.gameId } : {}) } }; }) }, false);
    } catch (e) { console.warn(e); tried.current = false; }
    setReading(false);
  };
  useEffect(() => { if (path[0] === 'p' && data.entries.some(e => String(e.mon.species) === path[1] && old(e))) refresh(); if (!maps && /^(p|map|place)$/.test(path[0] ?? '')) fetch('maps.json').then(r => r.json()).then(setMaps).catch(() => { }); }, [path, data]);

  const undoTo = (was: Data) => () => {
    const t = Date.now(), turn = <T extends { updated: number; deleted?: boolean }>(a: T[], b: T[], id: (x: T) => string) => { const m = new Map(a.map(x => [id(x), x])); return b.map(x => m.get(id(x)) === x ? x : { ...(m.get(id(x)) ?? { ...x, deleted: true }), updated: t }); };
    keep({ entries: turn(was.entries, now.current.entries, e => e.key), saves: turn(was.saves, now.current.saves, s => s.id), hunts: turn(was.hunts, now.current.hunts, h => h.id) }); setToast(null);
  };
  const open = async (files: { name: string; bytes: () => Promise<ArrayBuffer> }[], sample = false) => {
    const stay = /^saves?$/.test(path[0] ?? ''); if (path.length && !stay) close(); setToast(null); const was = now.current, msgs: string[] = []; let last = '', new_ = 0, reg = 0;
    for (const f of files) {
      setBusy(`Reading ${f.name}`);
      try {
        const bytes = await f.bytes(); if (bytes.byteLength > 20e6) { msgs.push(`${f.name} is too large to be a save.`); continue; }
        const { scan } = await import('./engine'), r = await scan(bytes);
        if (!r.scan) { msgs.push(`${f.name} is not a save PKHeX recognises.`); continue; }
        const c = applyScan(now.current, r.scan, r.core, cat.family, Date.now(), sample); keep(c.data); last = r.scan.id; new_ += c.added; reg++;
        msgs.push(`${r.scan.game}: ${r.scan.shinies.length ? [c.added && `${c.added} new`, c.known && `${c.known} already here`].filter(Boolean).join(', ') : 'no shinies in this save'}${c.left ? `, ${c.left} no longer in it` : ''}.${c.finished.map(h => ` Your ${cat.names[h.species - 1]} hunt is complete.`).join('')}`);
      } catch (e) { console.error(e); msgs.push(navigator.onLine ? `${f.name} could not be read.` : 'The save reader has not been downloaded yet. Connect once, then it works offline.'); }
    }
    setBusy(''); setToast({ text: files.length > 2 && reg ? `${reg} saves registered, ${new_} shinies added.` : msgs.join(' '), undo: reg ? undoTo(was) : undefined });
    if (stay && reg === 1) path[0] === 'save' ? swap('save', last) : go('save', last);
  };
  const fromInput = (l: FileList | null | undefined) => { const a = [...l ?? []]; if (a.length) open(a.map(f => ({ name: f.name, bytes: () => f.arrayBuffer() }))); };
  const samples = (list: string[]) => open(list.map(n => ({ name: SAMPLES.find(s => s[0] === n)![1], bytes: async () => { const r = await fetch(`samples/${n}.sav`); if (!r.ok) throw new Error('missing'); return r.arrayBuffer(); } })), true);

  const people = useMemo(() => trainers(data), [data]), any = data.entries.some(e => !e.deleted), total = cat.names.length;
  const g = cat.games.find(x => x.name === view.game), save = data.saves.find(s => s.id === view.save && !s.deleted), person = people.get(view.trainer);
  const list = useMemo(() => { const names = g?.name.split(', '); return data.entries.filter(e => !e.deleted && (!g || g.ids.includes(e.mon.gameId) || e.mon.game === g.name || e.mon.game.split('/').some(x => names!.includes(x))) && (!save || e.save === save.id) && (!person || trainerId(e.mon) === person.id)); }, [data, view]);
  const mine = useMemo(() => { const m = new Map<number, Entry[]>(); for (const e of list) (m.get(e.mon.species) ?? m.set(e.mon.species, []).get(e.mon.species)!).push(e); return m; }, [list]);
  const hunts = data.hunts.filter(h => !h.deleted && !h.ended && (!save || h.save === save.id)), narrowed = !!(g || save || person);
  const shown = useMemo(() => { const out: number[] = []; for (let i = 1; i <= total; i++) if (mine.has(i) || (view.shadows && (!g || +g.shiny[i - 1] > 1))) out.push(i); return out; }, [mine, view]);
  const line = useMemo(() => { if (view.sort === 'dex') return []; const k = (e: Entry) => view.sort === 'caught' ? e.mon.met ?? '' : e.added; return [...list].sort((a, b) => k(a) < k(b) ? 1 : k(a) > k(b) ? -1 : byDex(a, b)); }, [list, view]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (path[0] !== 'p' || !/^Arrow(Left|Right)$/.test(e.key) || (e.target as Element).closest('input,textarea,[role=tablist]')) return; const j = shown[shown.indexOf(+path[1]) + (e.key === 'ArrowRight' ? 1 : -1)]; if (j) swap('p', j); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [path, shown]);
  useEffect(() => { document.body.dataset.busy = path.length || busy || reading ? '1' : ''; }, [path, busy, reading]);

  // An open page covers everything else, so it shows the message itself.
  const note = (busy || toast) && <div class="toast" role="status">{busy ? <><i class="spin" />{busy}</> : <><span>{toast!.text}</span>{toast!.undo && <button onClick={toast!.undo}>Undo</button>}</>}</div>;
  const ctx: Ctx = { toast: note, data, people, maps, busy: reading, edit, putEntry, putSave: put('saves', s => (s as Save).id), putHunt: put('hunts', h => (h as Hunt).id), pick: () => picker.current!.click(), say: text => setToast({ text }) };
  const tile = (i: number) => { const e = mine.get(i); return <Tile key={i} sp={i} e={e?.[0]} n={e?.length} to={e && (narrowed || e.length === 1) ? ['p', i, e[0].key] : ['p', i]} />; };
  const words = [view.shadows ? 'With shadows' : view.sort === 'caught' ? 'Newest catch first' : view.sort === 'added' ? 'Last added first' : hunts.length ? 'Caught and hunting' : 'Caught', g?.name, save && saveName(save), person?.name].filter(Boolean).join(' · ');
  const [page, a, b] = path; let from = 0;
  return <Shared.Provider value={ctx}><div onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={e => { if (!e.relatedTarget) setOver(false); }} onDrop={e => { e.preventDefault(); setOver(false); fromInput(e.dataTransfer?.files); }}>
    <header><h1>Shinydex</h1>
      <button class="ic" aria-label="Find" onClick={() => go('find')}><Icon d="M16.5 16.5L21 21M18 10.5a7.5 7.5 0 11-15 0 7.5 7.5 0 0115 0z" /></button>
      <button class="ic" aria-label="Add" onClick={() => go('add')}><Icon d="M12 4v16M4 12h16" /></button>
      <button class="ic" aria-label="Menu" onClick={() => go('menu')}><Icon d="M4 8h16M4 16h16" /></button></header>
    <main>
      {!any && !hunts.length && !view.shadows ? <section class="hello"><img src="icon.svg" alt="" width="88" height="88" /><h2>Your shinies will live here</h2><p class="dim">Open a save file and they appear.</p>
        <button class="go" onClick={ctx.pick}>Open a save file</button><button class="quiet" onClick={() => samples(['crystal', 'firered', 'black', 'sun'])}>Look around with samples</button><button class="quiet" onClick={() => soft(() => changeView({ ...plain, shadows: true }))}>Browse every Pokémon</button></section>
      : <><div class="top"><p class="num">{(view.shadows ? mine.size : list.length).toLocaleString()}</p><p class="dim">{view.shadows ? `of ${(g ? shown.length : total).toLocaleString()} species` : list.length === 1 ? 'shiny' : 'shinies'}</p><button class="view" aria-label={`View: ${words}`} onClick={() => go('view')}>{words}<Icon d="M7 10l5 5 5-5" /></button></div>
        {hunts.length > 0 && <section class="hunts"><h2>Hunting</h2><div class="grid">{hunts.map(h => <Tile key={h.id} sp={h.species} hunt={h} to={['hunt', h.id]} />)}</div></section>}
        {view.sort !== 'dex' ? <div class="grid">{line.map(e => <Tile key={e.key} sp={e.mon.species} e={e} to={['p', e.mon.species, e.key]} name={fullName(e.mon)} />)}</div>
        : view.shadows ? REGIONS.map(([n, to]) => { const l = shown.filter(i => i > from && i <= to); from = to; return l.length ? <section class="region" key={n} style={{ containIntrinsicSize: `auto ${Math.ceil(l.length / 6) * 130}px` }}><h2>{n}<small>{l.filter(i => mine.has(i)).length} of {l.length}</small></h2><div class="grid">{l.map(tile)}</div></section> : null; })
        : <div class="grid">{shown.map(tile)}</div>}
        {!list.length && !view.shadows && !hunts.length && <p class="center dim">{narrowed ? 'Nothing here matches this view.' : 'No shinies yet.'}</p>}</>}
    </main>
    <input ref={picker} id="file" type="file" multiple hidden onChange={e => { fromInput(e.currentTarget.files); e.currentTarget.value = ''; }} />
    {over && <div class="over">Drop to read the save</div>}
    {!path.length && note}

    {page === 'p' && <MonPage key="p" species={+a} id={b} />}
    {page === 'saves' && <SavesPage key="saves" />}{page === 'save' && <SavePage key={`save${a}`} id={a} />}{page === 'newsave' && <NewSave key="newsave" />}
    {page === 'trainers' && <TrainersPage key="trainers" />}{page === 'trainer' && <TrainerPage key={`t${a}`} id={a} />}
    {page === 'map' && <MapPage key="map" at={a ? +a : undefined} />}{page === 'place' && <PlacePage key={`pl${a}`} name={a} />}
    {page === 'newhunt' && <NewHunt key="newhunt" sp={+a || undefined} />}{page === 'hunt' && <HuntPage key={`h${a}`} id={a} />}
    {page === 'hand' && <Hand key="hand" sp={+a || undefined} hunt={b} />}{page === 'edit' && <Hand key={`e${a}`} entry={a} />}
    {page === 'add' && <AddPage key="add" />}{page === 'find' && <FindPage key="find" />}{page === 'view' && <ViewPage key="view" view={view} set={changeView} />}
    {page === 'menu' && <Menu key="menu" keep={keep} current={() => now.current} samples={samples} cfg={cfg} status={syncing} setCfg={async s => { if (!s) { setCfg(undefined); await set('sync', undefined); setSyncing(''); return; } if (await runSync(s)) { await set('sync', s); setCfg(s); } }} />}
  </div></Shared.Provider>;
}

(async () => {
  const root = document.getElementById('app')!;
  try {
    const json = (f: string) => fetch(f).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
    const [c, t, d, s, v] = await Promise.all([json('catalogue.json'), json('art.json'), load().catch(() => empty), get<SyncSettings>('sync').catch(() => undefined), get<View>('view').catch(() => undefined)]);
    setup(c, t); render(<App first={d} settings={s} firstView={v} />, root);
  } catch (e) { console.error(e); root.innerHTML = '<main><p class="center">Shinydex could not load. Check your connection and reload the page.</p></main>'; }
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) return; const t = setInterval(() => { if (!document.body.dataset.busy) { clearInterval(t); location.reload(); } }, 1000); });
  }
})();
