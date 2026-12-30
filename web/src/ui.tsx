// Shared pieces: links between pages, sheets, pictures and small helpers.
import { Component, createContext } from 'preact';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren, JSX } from 'preact';
import type { Trainer } from './collection';
import { trainerId } from './collection';
import type { Catalogue, Data, Entry, Hunt, Mon, Region, Save, Spot } from './types';

export let cat: Catalogue, tint: Record<string, string>;
export const setup = (c: Catalogue, t: Record<string, string>) => { cat = c; tint = t; };

/** What every page can use. */
export interface Ctx {
  data: Data; people: Map<string, Trainer>; maps?: Region[]; busy: boolean; toast: ComponentChildren;
  edit: (key: string, p: Partial<Entry>) => void; /** Each of these changes only the given fields, or adds a new record. */
  putEntry: (e: Entry) => void; putSave: (s: Partial<Save> & { id: string }) => void; putHunt: (h: Partial<Hunt> & { id: string }) => void;
  pick: () => void; say: (t: string) => void;
}
export const App = createContext<Ctx>(null!);
export const useApp = () => useContext(App);
export const saveOf = (d: Data, id?: string) => d.saves.find(s => s.id === id && !s.deleted);

// ---- Pages live in the address, so the back button works and a page can be bookmarked.
export type Path = string[];
export const read = (): Path => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(p => { try { return decodeURIComponent(p); } catch { return ''; } });
export const href = (...p: (string | number)[]) => '#/' + p.map(encodeURIComponent).join('/');
let listen: (p: Path) => void = () => { };
const depth = (): number => history.state?.depth ?? 0;
export const canBack = () => depth() > 1;
/** Runs a change with a soft transition where the browser and the person allow it. */
export function soft(f: () => void) {
  const d = document as Document & { startViewTransition?: (f: () => Promise<void>) => { finished: Promise<void>; ready: Promise<void> } };
  if (!d.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return f();
  const t = d.startViewTransition(async () => { f(); await new Promise(r => setTimeout(r, 30)); });
  t.ready.catch(() => { }); t.finished.catch(() => { }); // a newer change simply takes over
}
export const go = (...p: (string | number)[]) => { history.pushState({ depth: depth() + 1 }, '', href(...p)); listen(read()); };
export const swap = (...p: (string | number)[]) => { history.replaceState(history.state, '', href(...p)); listen(read()); };
export const back = () => history.back();
export const close = () => { if (depth()) history.go(-depth()); else { history.replaceState(null, '', location.pathname + location.search); listen([]); } };
export function useRoute() {
  const [p, set] = useState(read);
  useEffect(() => { listen = n => soft(() => set(n)); const f = () => listen(read()); addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
  return p;
}
export function Link({ to, children, cls = 'link', label, style }: { to: (string | number)[]; children: ComponentChildren; cls?: string; label?: string; style?: JSX.CSSProperties }) {
  return <a class={cls} href={href(...to)} aria-label={label} style={style} onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(...to); }}>{children}</a>;
}

// ---- Words
export const nice = (d?: string) => d ? new Date(d.slice(0, 10) + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
export const fullName = (m: Mon) => m.formName ? `${m.name} (${m.formName.replace(/-/g, ' ')})` : m.name;
export const many = (n: number, one: string, more = one + 's') => `${n.toLocaleString()} ${n === 1 ? one : more}`;
const caps = /^[^a-z]*[A-Z]{2}[^a-z]*$/;
/** The oldest games shout their place names. */
/** Tidies a recorded place: drops map numbers, and capitals from the oldest games. */
export const place = (s: string) => { s = s.replace(/ ?(\[\d+\]|\((\d+|-|C|XD|NPC|Egg)\))/g, ''); return caps.test(s) ? s.toLowerCase().replace(/(^|[\s.(-])\w/g, c => c.toUpperCase()) : s; };

// ---- Pictures
export const artKey = (sp: number, m?: Mon) => { const f = m?.form ? `${sp}-${m.form}` : m?.gender === 1 ? `${sp}f` : ''; return f && tint[f] ? f : `${sp}`; };
export const color = (sp: number, m?: Mon) => ({ '--c': tint[artKey(sp, m)] ?? '#8a8a99' }) as unknown as JSX.CSSProperties;
export const Art = ({ sp, m, big }: { sp: number; m?: Mon; big?: boolean }) => <img src={`art/${big ? 'l' : 's'}/${artKey(sp, m)}.webp`} alt="" loading={big ? 'eager' : 'lazy'} decoding="async" draggable={false} width={big ? 420 : 168} height={big ? 420 : 168} />;
export const Icon = ({ d }: { d: string }) => <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
export const Tile = ({ sp, e, n, hunt, to, name = cat.names[sp - 1] }: { sp: number; e?: Entry; n?: number; hunt?: Hunt; to: (string | number)[]; name?: string }) =>
  <Link to={to} cls={`tile${e || hunt ? '' : ' no'}${hunt ? ' hunt' : ''}`} style={color(sp, e?.mon)} label={hunt ? `Hunting ${name}, ${many(hunt.count, 'encounter')}` : e ? `${name}${n && n > 1 ? `, ${n} found` : ', found'}` : `${name}, not found yet`}><Art sp={sp} m={e?.mon} />{(hunt || (n ?? 0) > 1) && <b>{hunt ? hunt.count.toLocaleString() : n}</b>}<span>{name}</span></Link>;
export const byDex = (a: Entry, b: Entry) => a.mon.species - b.mon.species;
export const Tiles = ({ list }: { list: Entry[] }) => <div class="grid">{[...list].sort(byDex).map(e => <Tile key={e.key} sp={e.mon.species} e={e} to={['p', e.mon.species, e.key]} name={fullName(e.mon)} />)}</div>;

// ---- Layout
const scrolls = new Map<string, number>();
export function Sheet({ children, label, cls = '', css }: { children: ComponentChildren; label: string; cls?: string; css?: JSX.CSSProperties }) {
  const r = useRef<HTMLDialogElement>(null), up = canBack(), { toast } = useApp();
  useEffect(() => { const d = r.current!, at = location.hash; d.showModal(); d.scrollTop = scrolls.get(at) ?? 0; const f = () => scrolls.set(at, d.scrollTop); d.addEventListener('scroll', f, { passive: true }); return () => { d.removeEventListener('scroll', f); d.close(); }; }, []);
  return <dialog ref={r} class={cls} style={css} aria-label={label} onCancel={e => { e.preventDefault(); up ? back() : close(); }} onClick={e => { if (e.target === r.current) close(); }}>
    <div class="in"><div class="bar">{up && <button class="ic" aria-label="Back" onClick={back}><Icon d="M14.5 5.5L8 12l6.5 6.5" /></button>}<button class="ic x" aria-label="Close" onClick={close}><Icon d="M6 6l12 12M18 6L6 18" /></button></div>{children}</div>{toast}
  </dialog>;
}
/** Draws once. Without this, any update to the page would put the old value back while someone is typing. */
export class Fixed extends Component<{ children: ComponentChildren }> { shouldComponentUpdate() { return false; } render() { return this.props.children; } }
export const Row = ({ k, children }: { k: string; children?: ComponentChildren }) => children ? <div class="row"><dt>{k}</dt><dd>{children}</dd></div> : null;
export const Item = ({ to, title, sub, art }: { to: (string | number)[]; title: string; sub?: ComponentChildren; art?: ComponentChildren }) => <Link to={to} cls="choice item">{art}<span><b>{title}</b>{sub && <small>{sub}</small>}</span></Link>;
export const TrainerLink = ({ t }: { t: { trainer: string; trainerId: string } }) => t.trainer ? <Link to={['trainer', trainerId(t)]}>{t.trainer}</Link> : null;

// ---- Maps are drawn from the games' own coordinates. Only the pages that need them load the file.
export function SpotMap({ spot, name }: { spot: Spot; name: string }) {
  if (spot.off) return <p class="dim">{spot.off}</p>;
  return <figure class="spot"><MapView region={spot.region} here={spot.cells} rough={spot.rough} label={`Map of ${spot.region.name}, ${place(name)} marked`} /><figcaption class="dim">{spot.rough ? `Somewhere in the lit part of ${spot.region.name}` : spot.region.name}{(spot.region.hand === 'all' || spot.region.hand === (spot.rough ? 'areas' : 'spots')) && '. Drawn by hand, so approximate'}</figcaption></figure>;
}
export function MapView({ region, here, dots, label, rough }: { region: Region; rough?: boolean; here?: number[]; dots?: { cell: number; name: string; n: number }[]; label: string }) {
  const at = (i: number) => [i % region.w, Math.floor(i / region.w)];
  return <svg class={`map${rough ? ' rough' : ''}${region.h > region.w * 1.4 ? ' high' : ''}`} viewBox={`-.5 -.5 ${region.w + 1} ${region.h + 1}`} role={dots ? 'group' : 'img'} aria-label={label}>
    {region.land.flatMap((row, y) => [...row].map((c, x) => c === '.' ? null : <rect key={`${x},${y}`} class={c} x={x + .06} y={y + .06} width=".88" height=".88" rx=".24" />))}
    {here?.map(i => { const [x, y] = at(i); return <rect class="here" x={x} y={y} width="1" height="1" rx=".3" />; })}
    {here && !rough && (() => { const p = here.map(at), x = p.reduce((a, b) => a + b[0], 0) / p.length + .5, y = p.reduce((a, b) => a + b[1], 0) / p.length + .5; const near = p.reduce((a, b) => Math.hypot(b[0] + .5 - x, b[1] + .5 - y) < Math.hypot(a[0] + .5 - x, a[1] + .5 - y) ? b : a); return <circle class="ping" cx={near[0] + .5} cy={near[1] + .5} r={Math.max(.9, region.w / 32)} />; })()}
    {dots?.map(d => { const [x, y] = at(d.cell); return <a href={href('place', d.name)} aria-label={`${place(d.name)}, ${d.n}`} onClick={e => { e.preventDefault(); go('place', d.name); }}><circle class="hit" cx={x + .5} cy={y + .5} r={Math.max(1.1, region.w / 22)} /><circle class="dot" cx={x + .5} cy={y + .5} r={Math.min(.95, .5 + d.n * .08) * Math.max(1, region.w / 30)} /><title>{`${place(d.name)}: ${d.n}`}</title></a>; })}
  </svg>;
}
