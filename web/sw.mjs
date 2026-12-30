// Writes the service worker with this build's file list, so a new build replaces the old cache cleanly.
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto';
const dist = path.resolve(import.meta.dirname, 'dist'), all = fs.readdirSync(dist, { recursive: true }).map(f => f.replaceAll('\\', '/')).filter(f => fs.statSync(path.join(dist, f)).isFile());
const shell = all.filter(f => !/^(art\/|samples\/|engine\/|sw\.js|.*\.map$)/.test(f)), engine = all.filter(f => f.startsWith('engine/') && !f.endsWith('.map'));
const hash = fs => createHash('sha256').update(fs.map(f => f + createHash('sha256').update(readFile(f)).digest('hex')).join()).digest('hex').slice(0, 12);
function readFile(f) { return fs.readFileSync(path.join(dist, f)); }
fs.writeFileSync(path.join(dist, 'sw.js'), fs.readFileSync(path.join(import.meta.dirname, 'src/sw.js'), 'utf8').replace('__SHELL__', JSON.stringify(['./', ...shell])).replace('__SHELL_V__', hash(shell)).replace('__ENGINE_V__', hash(engine)));
console.log(`Service worker: ${shell.length} shell files, ${engine.length} engine files`);
