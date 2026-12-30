// Saves, trainers, places, hunts, finding and adding.
import { useEffect, useRef, useState } from 'preact/hooks';
import { days, fromHunt, hours, live, localDate, locate, norm, saveName, trainerId } from './collection';
import type { Data, Entry, Hunt, Region, Save, View } from './types';
import { Art, cat, close, color, Fixed, go, Item, Link, many, MapView, nice, place, Row, saveOf, Sheet, SpotMap, swap, Tiles, TrainerLink, useApp } from './ui';

const Gone = ({ what }: { what: string }) => <Sheet label="Not found" cls="small"><h2>That {what} is not here</h2><p class="dim">It may have been removed.</p></Sheet>;

export function SavesPage() {
  const { data, pick } = useApp(), list = live(data.saves).sort((a, b) => a.scanned < b.scanned ? 1 : -1);
  return <Sheet label="Saves" cls="page"><h2>Saves</h2>{!list.length && <p class="dim">Each save you add gets its own page, with its trainer, game and shinies.</p>}
    {list.map(s => <Item to={['save', s.id]} title={saveName(s)} sub={[s.label && s.game, s.trainer, many(live(data.entries).filter(e => e.save === s.id).length, 'shiny', 'shinies'), s.sample && 'sample'].filter(Boolean).join(', ')} />)}
    <button class="go" onClick={pick}>Open a save file</button><button class="quiet" onClick={() => go('newsave')}>I do not have the file</button></Sheet>;
}

export function SavePage({ id }: { id: string }) {
  const { data, pick, putSave } = useApp(), s = saveOf(data, id), [ask, setAsk] = useState(false);
  if (!s) return <Gone what="save" />;
  const mine = live(data.entries).filter(e => e.save === id), hunts = live(data.hunts).filter(h => h.save === id && !h.ended), put = (p: Partial<Save>) => putSave({ id, ...p });
  return <Sheet label={saveName(s)} cls="page"><h2>{saveName(s)}</h2><p class="dim">{s.label ? `${s.game}. ` : ''}{many(mine.length, 'shiny', 'shinies')}</p>
    <dl class="two"><Row k="Trainer">{s.trainer && <><TrainerLink t={s} /> <small>ID {s.trainerId}</small></>}</Row><Row k="Game">{s.game}</Row><Row k="Play time">{s.play > 0 && hours(s.play)}</Row><Row k="Started">{nice(s.started)}</Row>{s.facts?.map(([k, v]) => <Row k={k}>{v}</Row>)}<Row k={s.manual ? 'Added' : 'Last read'}>{nice(s.scanned)}</Row></dl>
    {hunts.map(h => <Item to={['hunt', h.id]} title={`Hunting ${cat.names[h.species - 1]}`} sub={many(h.count, 'encounter')} art={<Art sp={h.species} />} />)}
    {mine.length > 0 && <><h3>Shinies</h3><Tiles list={mine} /></>}
    <details><summary>Update or edit</summary><div class="form"><p class="dim">{s.manual ? 'If you ever get this save as a file, open it. This page fills itself in.' : 'After playing, open the file again. New shinies are added and nothing is lost.'}</p><button class="choice" onClick={pick}><b>Open the file{s.manual ? '' : ' again'}</b></button>
      <Fixed><label for="lab">Your name for it</label><input id="lab" value={s.label ?? ''} placeholder={s.game} onChange={x => put({ label: x.currentTarget.value.trim() || undefined })} /><label for="sn">Notes</label><textarea id="sn" rows={3} value={s.note ?? ''} onChange={x => put({ note: x.currentTarget.value })} /></Fixed>
      {ask ? <p class="acts"><span>Its shinies stay in your collection.</span><button class="quiet" onClick={() => { put({ deleted: true }); close(); }}>Remove it</button><button class="quiet" onClick={() => setAsk(false)}>Keep it</button></p> : <button class="quiet" onClick={() => setAsk(true)}>Remove this save</button>}</div></details></Sheet>;
}

export function NewSave() {
  const { putSave } = useApp();
  return <Sheet label="Register a save" cls="small"><h2>Register a save</h2><p class="dim">For a game you cannot get a file from. If you open the real save later, it takes over.</p><form onSubmit={x => { x.preventDefault(); const f = new FormData(x.currentTarget), v = (k: string) => String(f.get(k) ?? '').trim(), id = `hand-${crypto.randomUUID()}`; putSave({ id, manual: true, game: v('game'), trainer: v('ot'), trainerId: v('tid'), label: v('label') || undefined, play: 0, started: v('start') || undefined, scanned: localDate(), count: 0, updated: 0 }); swap('save', id); }}>
    <label for="g">Game</label><select id="g" name="game">{[...cat.games].reverse().flatMap(g => g.name.split(/, (?=(?!Pikachu|Eevee))/)).map(g => <option>{g}</option>)}</select><label for="ot">Trainer name</label><input id="ot" name="ot" required autocomplete="off" /><label for="tid">Trainer ID</label><input id="tid" name="tid" inputMode="numeric" pattern="\d{1,6}" autocomplete="off" /><label for="start">Date you started</label><input id="start" name="start" type="date" max={localDate()} /><label for="label">Your name for it</label><input id="label" name="label" placeholder="Optional" autocomplete="off" /><button class="go">Register</button></form></Sheet>;
}

export function TrainersPage() {
  const { people } = useApp(), all = [...people.values()].sort((a, b) => b.entries.length - a.entries.length || a.name.localeCompare(b.name)), yours = all.filter(t => t.saves.length), others = all.filter(t => !t.saves.length);
  const list = (l: typeof all) => l.map(t => <Item to={['trainer', t.id]} title={t.name} sub={`ID ${t.number || 'unknown'}, ${many(t.entries.length, 'shiny', 'shinies')}`} />);
  return <Sheet label="Trainers" cls="page"><h2>Trainers</h2>{!all.length && <p class="dim">Trainers appear here once you add a save.</p>}{yours.length > 0 && <><h3>Your saves</h3>{list(yours)}</>}{others.length > 0 && <><h3>From trades and events</h3>{list(others)}</>}</Sheet>;
}

export function TrainerPage({ id }: { id: string }) {
  const { people, data } = useApp(), t = people.get(id); if (!t) return <Gone what="trainer" />;
  const met = t.entries.map(e => e.mon.met).filter(Boolean).sort() as string[], held = [...new Set(t.entries.map(e => e.save))].map(x => saveOf(data, x)).filter((s): s is Save => !!s && !t.saves.includes(s));
  return <Sheet label={t.name} cls="page"><h2>{t.name}</h2><p class="dim">{t.saves.length ? 'One of your trainers' : 'From a trade or event'}</p>
    <dl class="two"><Row k="Trainer ID">{t.number}</Row><Row k="Shinies">{t.entries.length}</Row><Row k="Games">{[...new Set([...t.saves.map(s => s.game), ...t.entries.map(e => e.mon.game)])].filter(Boolean).join(', ')}</Row><Row k="First shiny">{nice(met[0])}</Row>{met.length > 1 && <Row k="Latest shiny">{nice(met.at(-1))}</Row>}</dl>
    {t.saves.map(s => <Item to={['save', s.id]} title={saveName(s)} sub={s.play ? `${hours(s.play)} played` : 'Save'} />)}{held.map(s => <Item to={['save', s.id]} title={saveName(s)} sub={`Held in ${s.trainer}’s save`} />)}
    {t.entries.length > 0 && <><h3>Shinies</h3><Tiles list={t.entries} /></>}</Sheet>;
}

export function MapPage({ at }: { at?: number }) {
  const { data, maps: every } = useApp(), maps = every?.filter(r => r.w); if (!maps) return <Sheet label="Map" cls="page"><h2>Map</h2><p class="dim">Loading</p></Sheet>;
  const count = (r: Region) => live(data.entries).filter(e => locate([r], e.mon)?.cells.length).length, region = (at == null ? [...maps].sort((a, b) => count(b) - count(a))[0] : maps[at]) ?? maps[0], seen = new Map<string, { cell: number; name: string; n: number }>();
  for (const e of live(data.entries)) { const l = locate([region], e.mon); if (!l?.cells.length) continue; const k = norm(e.mon.place!), o = seen.get(k); if (o) o.n++; else seen.set(k, { cell: l.cells[Math.floor(l.cells.length / 2)], name: e.mon.place!, n: 1 }); }
  const dots = [...seen.values()].sort((a, b) => b.n - a.n);
  return <Sheet label="Map" cls="page"><h2>Map</h2><div class="pills" role="group" aria-label="Region">{maps.map((r, i) => <button aria-pressed={r === region} onClick={() => swap('map', i)}>{r.name}</button>)}</div>
    <MapView region={region} dots={dots} label={`${region.name}, places where you found shinies`} />{dots.length ? dots.map(d => <Item to={['place', d.name]} title={place(d.name)} sub={many(d.n, 'shiny', 'shinies')} />) : <p class="dim">None of your shinies were met here yet.</p>}
    {region.note && <p class="dim">{region.note}</p>}</Sheet>;
}

export function PlacePage({ name }: { name: string }) {
  const { data, maps } = useApp(), list = live(data.entries).filter(e => e.mon.place && norm(e.mon.place) === norm(name)), spot = list.map(e => locate(maps, e.mon)).find(Boolean);
  return <Sheet label={place(name)} cls="page"><h2>{place(name)}</h2><p class="dim">{[spot?.region.name, [...new Set(list.map(e => e.mon.game))].join(', ')].filter(Boolean).join(' · ')}</p>{spot && <SpotMap spot={spot} name={name} />}
    {list.length ? <><h3>{many(list.length, 'shiny', 'shinies')} met here</h3><Tiles list={list} /></> : <p class="dim">No shinies from here.</p>}</Sheet>;
}

const SaveSelect = ({ value, data }: { value?: string; data: Data }) => { const l = live(data.saves).filter(s => !s.sample); return l.length ? <><label for="sv">Save</label><select id="sv" name="save" value={value ?? ''}><option value="">Not linked to a save</option>{l.map(s => <option value={s.id}>{saveName(s)} ({s.trainer})</option>)}</select></> : null; };
const MonInput = ({ value }: { value?: string }) => <><label for="mon">Pokémon</label><input id="mon" name="mon" list="names" required autocomplete="off" value={value} onInput={e => e.currentTarget.setCustomValidity('')} /><datalist id="names">{cat.names.map(n => <option value={n} />)}</datalist></>;
const unknown = (f: HTMLFormElement) => { (f.elements.namedItem('mon') as HTMLInputElement).setCustomValidity('Choose a Pokémon from the list.'); f.reportValidity(); };
const species = (n: string) => cat.names.findIndex(x => x.toLowerCase() === n.trim().toLowerCase()) + 1;

export function NewHunt({ sp }: { sp?: number }) {
  const { data, putHunt } = useApp();
  return <Sheet label="Start a hunt" cls="small"><h2>Start a hunt</h2><Fixed><form onSubmit={x => { x.preventDefault(); const f = new FormData(x.currentTarget), n = species(String(f.get('mon'))); if (!n) return unknown(x.currentTarget); const id = crypto.randomUUID(); putHunt({ id, species: n, save: String(f.get('save') ?? '') || undefined, count: +String(f.get('count') || 0), started: String(f.get('start')) || localDate(), updated: 0 }); swap('hunt', id); }}>
    <MonInput value={sp ? cat.names[sp - 1] : ''} /><SaveSelect data={data} /><label for="start">Started</label><input id="start" name="start" type="date" value={localDate()} max={localDate()} /><label for="count">Encounters so far</label><input id="count" name="count" type="number" min="0" inputMode="numeric" placeholder="0" /><button class="go">Start</button></form></Fixed></Sheet>;
}

export function HuntPage({ id }: { id: string }) {
  const { data, putHunt } = useApp(), h = data.hunts.find(x => x.id === id && !x.deleted); if (!h) return <Gone what="hunt" />;
  const name = cat.names[h.species - 1], s = saveOf(data, h.save), done = data.entries.find(e => e.key === h.entry && !e.deleted), put = (p: Partial<Hunt>) => putHunt({ id, ...p }), step = (n: number) => put({ count: Math.max(0, h.count + n) });
  return <Sheet label={`Hunting ${name}`} cls="mon" css={color(h.species)}><div class="art"><Art sp={h.species} m={done?.mon} big /></div><div class="txt"><h2>{name}</h2><p class="dim">{h.ended ? `Found on day ${days(h.started, h.ended)}` : `Day ${days(h.started, localDate()).toLocaleString()} of the hunt`}</p>
    <div class="counter"><button class="ic" aria-label="One fewer" disabled={!h.count || !!h.ended} onClick={() => step(-1)}><svg class="i" viewBox="0 0 24 24"><path d="M5 12h14" /></svg></button><input aria-label="Encounters" type="number" min="0" inputMode="numeric" value={h.count} onInput={e => put({ count: Math.max(0, Math.floor(+e.currentTarget.value || 0)) })} />{!h.ended && <button class="plus" aria-label="One more encounter" onClick={() => step(1)}><svg class="i" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg></button>}</div>
    {done ? <Item to={['p', done.mon.species, done.key]} title="Your shiny" sub={nice(done.mon.met) || 'Open it'} /> : !h.ended && <><button class="go" onClick={() => go('hand', h.species, h.id)}>Found it</button><p class="dim">{s ? 'Opening this save after the catch also ends the hunt.' : 'Opening a save with the new shiny also ends the hunt.'}</p></>}
    <dl><Row k="Save">{s && <Link to={['save', s.id]}>{saveName(s)}</Link>}</Row><Row k="Started">{nice(h.started)}</Row></dl><div class="form"><Fixed><label for="hn">Notes</label><textarea id="hn" rows={2} value={h.note ?? ''} onChange={e => put({ note: e.currentTarget.value })} /></Fixed>{!h.ended && <button class="quiet" onClick={() => { put({ deleted: true }); close(); }}>Give up this hunt</button>}</div></div></Sheet>;
}

/** Adding or editing by hand, optionally as the end of a hunt. */
export function Hand({ sp, hunt, entry }: { sp?: number; hunt?: string; entry?: string }) {
  const { data, putEntry, putHunt } = useApp(), old = data.entries.find(e => e.key === entry), h = data.hunts.find(x => x.id === hunt), m = old?.mon, start = m?.species ?? sp;
  if (entry && !old) return <Gone what="Pokémon" />;
  const games = [...cat.games].reverse().map(g => g.name), other = m?.game && !games.includes(m.game) && !/^Pokémon (HOME|GO)$/.test(m.game) ? m.game : '';
  return <Sheet label={old ? 'Edit' : 'Add by hand'} cls="small"><h2>{old ? 'Edit' : h ? 'You found it' : 'Add by hand'}</h2><Fixed><form onSubmit={x => {
    x.preventDefault(); const f = new FormData(x.currentTarget), v = (k: string) => String(f.get(k) ?? '').trim(), n = species(v('mon')); if (!n) return unknown(x.currentTarget);
    const key = old?.key ?? `hand-${crypto.randomUUID()}`, s = saveOf(data, v('save')), date = v('date') || undefined;
    const e: Entry = { ...(old ?? { added: localDate() }), ...(h ? fromHunt(h) : {}), key, save: s?.id, updated: 0, ...(v('note') ? { note: v('note') } : {}), mon: { key, species: n, form: 0, gender: +v('sex'), name: cat.names[n - 1], nickname: v('nick') || undefined, level: +v('level') || 0, game: s?.game ?? v('game'), gameId: s?.gameId ?? 0, gen: 0, trainer: s?.trainer ?? '', trainerId: s?.trainerId ?? '', mine: true, met: date, place: v('place') || undefined, metLevel: 0, ball: v('ball') || undefined, nature: v('nature') || undefined, egg: false, where: '', raw: '', context: '' } };
    putEntry(e); if (h) putHunt({ ...h, ended: date ?? localDate(), entry: key }); swap('p', n, key); }}>
    <MonInput value={start ? cat.names[start - 1] : ''} /><SaveSelect data={data} value={old?.save ?? h?.save} />
    <label for="game">Game, if not linked to a save</label><select id="game" name="game" value={m?.game}>{other && <option>{other}</option>}<option>Pokémon HOME</option><option>Pokémon GO</option>{games.map(g => <option>{g}</option>)}</select><label for="date">Date caught</label><input id="date" name="date" type="date" max={localDate()} value={m?.met ?? (h ? localDate() : '')} />
    <details open={!!old}><summary>More details</summary><label for="nick">Nickname</label><input id="nick" name="nick" autocomplete="off" value={m?.nickname} /><label for="sex">Gender</label><select id="sex" name="sex" value={m?.gender ?? 2}><option value="2">Not set</option><option value="1">Female</option><option value="0">Male</option></select><label for="level">Level</label><input id="level" name="level" type="number" min="1" max="100" inputMode="numeric" value={m?.level || ''} />
      <label for="nature">Nature</label><select id="nature" name="nature" value={m?.nature ?? ''}><option value="">Not set</option>{[...cat.natures].sort().map(n => <option>{n}</option>)}</select><label for="ball">Ball</label><input id="ball" name="ball" list="balls" autocomplete="off" value={m?.ball} /><datalist id="balls">{cat.balls.map(b => <option value={b} />)}</datalist><label for="place">Place</label><input id="place" name="place" autocomplete="off" value={m?.place} /></details>
    {!old && <><label for="note">Notes</label><input id="note" name="note" autocomplete="off" value={h?.note} /></>}<button class="go">{old ? 'Save' : 'Add'}</button></form></Fixed></Sheet>;
}

export function AddPage() {
  const { pick } = useApp();
  return <Sheet label="Add" cls="small"><h2>Add</h2><button class="choice" onClick={pick}><b>Open a save file</b><small>Registers the save and finds every shiny in it. Your save is never changed.</small></button><Item to={['newhunt']} title="Start a hunt" sub="Count encounters until it shines." /><Item to={['hand']} title="Add a shiny by hand" sub="For HOME, GO, or a game without a save file." /><Item to={['newsave']} title="Register a save by hand" sub="For a game you cannot get a file from." /></Sheet>;
}

export function FindPage() {
  const { data, people } = useApp(), [q, setQ] = useState(''), r = useRef<HTMLInputElement>(null), s = norm(q), hit = (...t: (string | undefined)[]) => t.some(x => x && norm(x).includes(s)); useEffect(() => r.current?.focus(), []);
  const own = live(data.entries), mons = s ? cat.names.map((n, i) => [n, i + 1] as const).filter(([n, i]) => norm(n).includes(s) || String(i) === s).sort((a, b) => +norm(b[0]).startsWith(s) - +norm(a[0]).startsWith(s)).slice(0, 6) : [], nick = s ? own.filter(e => hit(e.mon.nickname)).slice(0, 4) : [];
  const ts = s ? [...people.values()].filter(t => hit(t.name) || t.number === q.trim()).slice(0, 4) : [], ss = s ? live(data.saves).filter(x => hit(x.label, x.game, x.trainer)).slice(0, 4) : [], ps = s ? [...new Set(own.filter(e => !e.mon.origin).map(e => e.mon.place).filter(Boolean) as string[])].filter(p => hit(p)).slice(0, 4) : [];
  const group = (t: string, l: unknown[]) => l.length ? <><h3>{t}</h3>{l}</> : null;
  return <Sheet label="Find" cls="small tall"><h2>Find</h2><form onSubmit={e => { e.preventDefault(); (e.currentTarget.parentElement!.querySelector('a.item') as HTMLElement)?.click(); }}><label for="q">Pokémon, trainer, save or place</label><input id="q" ref={r} type="search" value={q} onInput={e => setQ(e.currentTarget.value)} autocomplete="off" enterkeyhint="search" /></form>
    {group('Pokémon', [...mons.map(([n, i]) => { const l = own.filter(e => e.mon.species === i); return <Item to={['p', i]} title={n} sub={l.length ? `${l.length} found` : 'Not found yet'} art={<Art sp={i} m={l[0]?.mon} />} />; }), ...nick.map(e => <Item to={['p', e.mon.species, e.key]} title={`“${e.mon.nickname}”`} sub={e.mon.name} art={<Art sp={e.mon.species} m={e.mon} />} />)])}
    {group('Trainers', ts.map(t => <Item to={['trainer', t.id]} title={t.name} sub={`ID ${t.number}, ${many(t.entries.length, 'shiny', 'shinies')}`} />))}{group('Saves', ss.map(x => <Item to={['save', x.id]} title={saveName(x)} sub={x.trainer} />))}{group('Places', ps.map(p => <Item to={['place', p]} title={place(p)} />))}
    {s && !mons.length && !nick.length && !ts.length && !ss.length && !ps.length && <p class="dim center">Nothing matches.</p>}</Sheet>;
}

export const plain: View = { shadows: false, game: '', trainer: '', save: '', sort: 'dex' };
export function ViewPage({ view, set }: { view: View; set: (v: View) => void }) {
  const { data, people } = useApp(), put = (p: Partial<View>) => set({ ...view, ...p }), has = new Set(live(data.entries).map(e => trainerId(e.mon)));
  const Pick = ({ k, on, children, f }: { k: string; on: boolean; children: string; f: () => void }) => <label class="opt"><input type="radio" name={k} checked={on} onChange={f} /><span>{children}</span></label>;
  return <Sheet label="View" cls="small"><h2>View</h2><fieldset><legend>Show</legend><Pick k="show" on={!view.shadows} f={() => put({ shadows: false })}>Caught and current hunts</Pick><Pick k="show" on={view.shadows} f={() => put({ shadows: true, sort: 'dex' })}>Also shadows of uncaught Pokémon</Pick></fieldset>
    <fieldset><legend>Order</legend><Pick k="sort" on={view.sort === 'dex'} f={() => put({ sort: 'dex' })}>Pokédex number</Pick><Pick k="sort" on={view.sort === 'caught'} f={() => put({ sort: 'caught', shadows: false })}>Newest catch first</Pick><Pick k="sort" on={view.sort === 'added'} f={() => put({ sort: 'added', shadows: false })}>Last added first</Pick></fieldset>
    <label for="vg">Game</label><select id="vg" value={view.game} onChange={e => put({ game: e.currentTarget.value })}><option value="">Any game</option>{[...cat.games].reverse().map(g => <option>{g.name}</option>)}</select>
    <label for="vs">Save</label><select id="vs" value={view.save} onChange={e => put({ save: e.currentTarget.value })}><option value="">Any save</option>{live(data.saves).map(s => <option value={s.id}>{saveName(s)} ({s.trainer})</option>)}</select>
    <label for="vt">Trainer</label><select id="vt" value={view.trainer} onChange={e => put({ trainer: e.currentTarget.value })}><option value="">Any trainer</option>{[...people.values()].filter(t => has.has(t.id)).sort((a, b) => a.name.localeCompare(b.name)).map(t => <option value={t.id}>{t.name} ({t.number})</option>)}</select>
    <button class="go" onClick={close}>Done</button>{JSON.stringify(view) !== JSON.stringify(plain) && <button class="quiet" onClick={() => set(plain)}>Reset</button>}</Sheet>;
}
