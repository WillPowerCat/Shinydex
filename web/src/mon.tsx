// One Pokémon: caught or not yet.
import { useState } from 'preact/hooks';
import { days, live, locate, saveName, timing, trainerId } from './collection';
import type { Detail, Entry, Mon, Spot } from './types';
import { Art, cat, close, color, Fixed, fullName, go, Item, Link, many, nice, place, Row, saveOf, Sheet, SpotMap, swap, TrainerLink, useApp } from './ui';

const TYPES: Record<string, string> = { Normal: '#9099a1', Fighting: '#ce4069', Flying: '#8fa8dd', Poison: '#ab6ac8', Ground: '#d97746', Rock: '#c7b78b', Bug: '#90c12c', Ghost: '#5269ac', Steel: '#5a8ea1', Fire: '#ff9c54', Water: '#4d90d5', Grass: '#63bb5b', Electric: '#f3d23b', Psychic: '#f97176', Ice: '#74cec0', Dragon: '#0a6dc4', Dark: '#5a5366', Fairy: '#ec8fe6', Stellar: '#40b5a5' };
const Type = ({ t }: { t: string }) => <span class="type"><i style={{ background: TYPES[t] ?? '#999' }} />{t}</span>;
const value = (v: string) => /^\d{4}-\d\d-\d\d$/.test(v) ? nice(v) : v;

export function MonPage({ species, id }: { species: number; id?: string }) {
  const { data, maps, edit, busy } = useApp(), [tab, setTab] = useState('About');
  const list = data.entries.filter(e => !e.deleted && e.mon.species === species), e = list.find(x => x.key === id) ?? list[0], m = e?.mon;
  if (!cat.names[species - 1]) return <Sheet label="Not found" cls="small"><h2>There is no such Pokémon</h2></Sheet>;
  if (!e || !m) return <Missing species={species} />;
  const s = saveOf(data, e.save), d = m.detail, name = fullName(m), spot = locate(maps, m), story = d?.sections.find(x => x.title === 'Its story');
  const tabs = ['About', ...(m.raw ? ['Stats', 'Moves'] : []), 'Journey', 'Hunt'], show = tabs.includes(tab) ? tab : 'About';
  const holder = d?.handler, known = holder && s?.trainer === holder ? s : undefined, own = m.mine || !m.trainer || live(data.saves).some(x => trainerId(x) === trainerId(m));
  return <Sheet label={name} cls="mon" css={color(species, m)}><div class="art"><Art sp={species} m={m} big /></div>
    <div class="txt"><h2>{name}{m.gender < 2 && <small class="sex" aria-label={m.gender ? 'female' : 'male'}>{m.gender ? '♀' : '♂'}</small>}</h2>
      <p class="dim line">{[m.nickname && `“${m.nickname}”`, m.egg ? 'Egg' : m.level ? `Level ${m.level}` : ''].filter(Boolean).join(', ')}{d?.types.map(t => <Type t={t} />)}</p>
      {list.length > 1 && <div class="picks" role="group" aria-label={`${list.length} found`}>{list.map((x, i) => <button aria-pressed={x === e} aria-label={`Number ${i + 1}`} onClick={() => swap('p', species, x.key)}>{i + 1}</button>)}</div>}
      <div class="tabs" role="tablist">{tabs.map(t => <button role="tab" id={`tab-${t}`} aria-controls="pane" aria-selected={t === show} onClick={() => setTab(t)}>{t}</button>)}</div>
      <div class="pane" id="pane" role="tabpanel" aria-labelledby={`tab-${show}`} key={show + e.key}>
        {show === 'About' && <><dl class="two">
          <Row k="Caught">{m.met ? nice(m.met) : m.raw ? 'This game does not record dates' : 'No date'}</Row>
          <Row k="Trainer">{m.trainer && <><TrainerLink t={m} /> <small>ID {m.trainerId}</small></>}</Row>
          <Row k="From">{s ? <><Link to={['save', s.id]}>{saveName(s)}</Link>{e.left && <small>No longer in this save</small>}{!s.game.split('/').includes(m.game) && m.game && m.raw && <small>Caught in {m.game}</small>}</> : m.game}</Row>
          {d && m.gen > 1 && <Row k="Held item">{d.item ?? 'Nothing'}</Row>}<Row k="Nature">{m.nature}</Row><Row k="Ability">{m.ability}</Row><Row k="Ball">{m.ball}</Row></dl>
          {m.raw ? (d ? d.sections.filter(x => x !== story).map(x => <details><summary>{x.title}</summary>{x.rows.every(r => r[1] === '✓') ? <ul class="chips">{x.rows.map(r => <li>{r[0]}</li>)}</ul> : <dl class="two">{x.title === 'In this game' && <Row k="Shiny type">{m.mark}</Row>}{x.rows.map(([k, v]) => <Row k={k}>{value(v)}</Row>)}</dl>}</details>) : <p class="dim">{busy ? 'Reading details' : 'Details could not be read.'}</p>)
          : <button class="quiet" onClick={() => go('edit', e.key)}>Edit these details</button>}</>}
        {show === 'Stats' && (d ? <Stats d={d} /> : <p class="dim">Reading details</p>)}
        {show === 'Moves' && (d ? <ul class="moves">{d.moves.map(x => <li><b>{x.name}</b><Type t={x.type} /><small>{x.pp} PP</small></li>)}</ul> : <p class="dim">Reading details</p>)}
        {show === 'Journey' && <><Came m={m} own={own} spot={spot} /><dl>
          <Row k={m.origin ? 'Recorded as' : 'Met at'}>{m.place && <>{m.origin ? place(m.place) : <Link to={['place', m.place]}>{place(m.place)}</Link>}{m.metLevel > 0 && <small>at level {m.metLevel}</small>}</>}</Row>
          {timing(e, s).map(([k, v]) => <Row k={k}>{v}</Row>)}{story?.rows.map(([k, v]) => <Row k={k}>{value(v)}</Row>)}
          <Row k="Traded to">{holder && (known ? <Link to={['trainer', trainerId(known)]}>{holder}</Link> : holder)}</Row><Row k="Now in">{!e.left && e.where && s && <>{e.where} <small>{saveName(s)}</small></>}</Row><Row k="Language">{m.language}</Row><Row k="Added here">{nice(e.added)}</Row></dl></>}
        {show === 'Hunt' && <HuntNotes e={e} edit={edit} />}
      </div></div></Sheet>;
}

/** Where it came from: a map for a place in your game, or who or what it came from when there is no place to show. */
function Came({ m, own, spot }: { m: Mon; own: boolean; spot?: Spot }) {
  const quote = m.place && `“${place(m.place)}”`, kinds: Record<string, [string, string]> = {
    event: ['From an event', `${quote ?? 'This'} is what games record for Pokémon given out at events. It didn’t come from a spot in the game, so there is nothing to mark on a map.`],
    npc: ['An in-game trade', `A character in ${m.game} traded it, so it has no spot of its own.`],
    trade: ['From a link trade', 'It arrived from another player, and the game kept no place for it.'],
    old: [`Brought forward from ${m.game}`, 'When a Pokémon moves to a newer generation, the game keeps only where it came from in general, not the exact spot.'],
    home: ['Moved through Pokémon HOME', 'This game cannot name the place it was first met.'],
    go: ['Caught in Pokémon GO', 'GO does not pass on the spot where it was caught.'],
    pelago: ['Found on Poké Pelago', 'These islands are not part of the Alola map.'],
    link: ['A download gift', `${quote ?? 'This'} is a delivery service, not a place in the game.`],
    raid: ['Caught in a Tera Raid', 'The game records the crystal cavern, but not where its entrance was.'],
    egg: ['From an Egg or a gift', `${m.place ? `The game records ${quote} as the source` : 'The game records no place'}, so there is no spot to show.`],
    unknown: ['No place recorded', 'The game did not keep where it was met.'],
  };
  const about = m.origin ? kinds[m.origin] ?? kinds.unknown : own ? undefined : ['Came from another trainer', `${m.trainer} met it in their own ${m.game} game.`];
  if (!about) return spot ? <SpotMap spot={spot} name={m.place!} /> : m.place ? <p class="dim">This place is not on a map yet.</p> : null;
  return <><div class="came"><span class="who" aria-hidden="true">{own ? '✦' : [...m.trainer][0]}</span><div><b>{about[0]}</b>{!own && <p>Original trainer <TrainerLink t={m} /></p>}<p class="dim">{about[1]}</p></div></div>
    {!m.origin && spot && <details><summary>Where they met it</summary><SpotMap spot={spot} name={m.place!} /></details>}</>;
}

function Stats({ d }: { d: Detail }) {
  const top = Math.max(...d.stats.map(s => s.value), 1), total = (k: 'iv' | 'ev') => d.stats.reduce((a, s) => a + s[k], 0), perfect = d.stats.filter(s => s.iv === d.ivMax).length;
  return <><table class="stats"><thead><tr><th scope="col">Stat</th><th scope="col"><span class="sr">Value</span></th><th scope="col" /><th scope="col">{d.ivName}</th><th scope="col">{d.evName}</th></tr></thead><tbody>
    {d.stats.map((s, i) => <tr><th scope="row">{s.name}{i === d.up && <em class="up" title="Raised by nature">▲<span class="sr"> raised by nature</span></em>}{i === d.down && <em class="down" title="Lowered by nature">▼<span class="sr"> lowered by nature</span></em>}</th><td>{s.value}</td><td class="meter"><i style={{ width: `${s.value / top * 100}%` }} /></td><td class={s.iv === d.ivMax ? 'best' : ''}>{s.iv}{s.trained && <sup title="Hyper Trained">H</sup>}</td><td class={s.ev ? '' : 'zero'}>{s.ev.toLocaleString()}</td></tr>)}
  </tbody></table><p class="dim">{[perfect ? `${perfect} of ${d.stats.length} ${d.ivName}s are perfect` : `No perfect ${d.ivName}s`, `${d.ivName} total ${total('iv')}`, d.stats.some(s => s.trained) && 'H marks Hyper Training'].filter(Boolean).join('. ')}.</p></>;
}

function HuntNotes({ e, edit }: { e: Entry; edit: (k: string, p: Partial<Entry>) => void }) {
  const end = e.mon.met ?? e.added;
  return <div class="form">{e.huntFrom && <p class="dim">Hunted from {nice(e.huntFrom)}{end >= e.huntFrom ? `, found on day ${days(e.huntFrom, end)}` : ''}.</p>}
    <Fixed key={e.key}><label for="en">Encounters</label><input id="en" type="number" min="0" inputMode="numeric" value={e.encounters ?? ''} onChange={x => edit(e.key, { encounters: x.currentTarget.value ? +x.currentTarget.value : undefined })} />
    <label for="hu">Time spent</label><input id="hu" value={e.hunt ?? ''} placeholder="3 hours" onChange={x => edit(e.key, { hunt: x.currentTarget.value })} />
    <label for="no">Notes</label><textarea id="no" rows={3} value={e.note ?? ''} onChange={x => edit(e.key, { note: x.currentTarget.value })} /></Fixed>
    <p class="acts"><button class="quiet" onClick={() => go('newhunt', e.mon.species)}>Hunt another</button><button class="quiet" onClick={() => { edit(e.key, { deleted: true }); close(); }}>Remove from my collection</button></p></div>;
}

function Missing({ species }: { species: number }) {
  const { data } = useApp(), can = (n: string) => cat.games.filter(g => g.shiny[species - 1] === n).map(g => g.name), hunt = data.hunts.find(h => h.species === species && !h.ended && !h.deleted);
  return <Sheet label={cat.names[species - 1]} cls="mon" css={color(species)}><div class="art no"><Art sp={species} big /></div><div class="txt"><h2>{cat.names[species - 1]}</h2><p class="dim">Not found yet</p>
    {hunt ? <Item to={['hunt', hunt.id]} title="Your hunt" sub={many(hunt.count, 'encounter')} /> : <button class="go" onClick={() => go('newhunt', species)}>Start a hunt</button>}
    <button class="quiet" onClick={() => go('hand', species)}>I have this one</button>
    <details><summary>Where it can be shiny</summary>{can('3').length + can('2').length ? <ul>{can('3').map(n => <li>{n}</li>)}{can('2').map(n => <li>{n} <small>gift or event</small></li>)}</ul> : <p class="dim">PKHeX lists no shiny for it in these games. Pokémon GO is not included.</p>}</details></div></Sheet>;
}
