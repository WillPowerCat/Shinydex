// Optional sync through a private GitHub repository. Off until a repository and token are entered.
import { merge, real } from './collection';
import { fromFile, toFile } from './store';
import type { Data } from './types';
export interface SyncSettings { repo: string; token: string }
const FILE = 'shinydex.json';
const b64 = (s: string) => { let o = ''; const b = new TextEncoder().encode(s); for (let i = 0; i < b.length; i += 32768) o += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(o); };
export async function sync(s: SyncSettings, latest: () => Data): Promise<Data> {
  const url = `https://api.github.com/repos/${s.repo}/contents/${FILE}`;
  const call = (init: RequestInit = {}, accept = 'application/vnd.github+json') => fetch(url, { ...init, cache: 'no-store', headers: { Authorization: `Bearer ${s.token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28' } });
  for (let i = 0; i < 4; i++) {
    const info = await fetch(`https://api.github.com/repos/${s.repo}`, { cache: 'no-store', headers: { Authorization: `Bearer ${s.token}` } });
    if (info.status === 401) throw new Error('GitHub did not accept that token. It may have expired.');
    if (!info.ok) throw new Error('GitHub could not find that repository with this token.');
    if (!(await info.json()).private) throw new Error('That repository is public. Choose a private one, so your collection stays yours.');
    const r = await call({}, 'application/vnd.github.object+json'); let sha: string | undefined, remote: Data = { entries: [], saves: [] }, text = '';
    if (r.ok) { sha = (await r.json()).sha; text = await (await call({}, 'application/vnd.github.raw+json')).text(); remote = fromFile(text); }
    else if (r.status !== 404) throw new Error(`GitHub answered with an error (${r.status}).`);
    const joined = merge(real(latest()), remote), next = toFile(joined);
    if (next === text) return joined;
    const w = await call({ method: 'PUT', body: JSON.stringify({ message: 'Update collection', content: b64(next), sha }) });
    if (w.ok) return joined;
    if (w.status === 403 || w.status === 404) throw new Error('This token can read the repository but not write to it.');
    if (w.status !== 409 && w.status !== 422) throw new Error(`GitHub did not save the change (${w.status}).`);
  }
  throw new Error('Another device keeps saving at the same time. Try again in a moment.');
}
