import fs from 'node:fs';
import crypto from 'node:crypto';
import {buildFrontend} from './frontend.mjs';

const out = 'dist/pages';
const built = buildFrontend({out, runtime: 'pages', extra: ['pages-runtime.js']});
const version = crypto.createHash('sha256').update(built.map(f => fs.readFileSync(`${out}/${f}`, 'utf8')).join('')).digest('hex').slice(0, 12);
const files = ['./', ...built.map(f => './' + f)];

// Network first, so an online visit is always current; the cache only serves offline visits.
fs.writeFileSync(out + '/sw.js', `const CACHE='stride-pages-${version}',FILES=${JSON.stringify(files)};
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('stride-pages-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url),base=new URL(self.registration.scope);if(e.request.method!=='GET'||u.origin!==base.origin||!u.pathname.startsWith(base.pathname))return;if(!FILES.some(f=>new URL(f,base).pathname===u.pathname)&&e.request.mode!=='navigate')return;e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy)).catch(()=>{});}return r}).catch(async()=>await caches.match(e.request)||(e.request.mode==='navigate'?await caches.match(new URL('./index.html',base)):Response.error())))});
`);
fs.writeFileSync(out + '/.nojekyll', '');
console.log('Built independent GitHub Pages app in ' + out);
