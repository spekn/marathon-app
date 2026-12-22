import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {createPagesRuntime} from '../pages-runtime.js';import {DEFAULTS} from '../core.js';
const source=JSON.parse(fs.readFileSync('plan-source.json'));
class MemoryStorage{constructor(){this.map=new Map()}getItem(k){return this.map.get(k)??null}setItem(k,v){this.map.set(k,String(v))}removeItem(k){this.map.delete(k)}}
const blank=()=>({settings:DEFAULTS,edits:{},logs:{},activities:[],links:{},strydActivities:[],strydLinks:{}});
test('GitHub Pages paths stay inside a project subdirectory and never require Sites',()=>{
  const files=fs.readdirSync('dist/pages',{recursive:true}).map(f=>f.replaceAll('\\','/')).filter(f=>fs.statSync('dist/pages/'+f).isFile());
  for(const file of files){
    const text=fs.readFileSync('dist/pages/'+file,'utf8');
    assert.ok(!text.includes('.chatgpt.site'),file);
    assert.ok(!text.includes('oai-authenticated-user-id'),file);
    assert.doesNotMatch(text,/(?:src|href)="\/|from '\/|fetch\('\//,file);
    for(const [,target] of text.matchAll(/from '(\.[^']+)'/g))assert.ok(files.includes(path.posix.join(path.posix.dirname(file),target)),file+' imports '+target);
  }
  const cached=JSON.parse(/FILES=(\[.*?\])/.exec(fs.readFileSync('dist/pages/sw.js','utf8'))[1]);
  for(const file of files.filter(f=>!['sw.js','.nojekyll'].includes(f)))assert.ok(cached.includes('./'+file),file+' is cached for offline use');
  const manifest=JSON.parse(fs.readFileSync('dist/pages/manifest.webmanifest','utf8'));
  assert.equal(manifest.start_url,'./');assert.equal(manifest.scope,'./');
  assert.ok(!fs.existsSync('dist/pages/.openai'));assert.ok(!fs.existsSync('dist/pages/worker'));
});
test('local mode persists across instances and rejects stale saves',async()=>{const storage=new MemoryStorage(),session=new MemoryStorage(),runtime=createPagesRuntime({source,lock:null,storage,session});let data=await runtime.request('/api/state');assert.equal(data.connection.mode,'local');assert.equal(data.state,null);const s=blank();s.logs.p1={status:'completed',meters:14484,seconds:3600};data=await runtime.request('/api/state',{state:s,revision:null},'PUT');const fresh=createPagesRuntime({source,lock:null,storage,session});assert.equal((await fresh.request('/api/state')).state.logs.p1.meters,14484);await assert.rejects(()=>fresh.request('/api/state',{state:blank(),revision:null},'PUT'),/another tab/);await assert.rejects(()=>fresh.request('/api/stryd/connect',{token:'not-a-real-token'}),/standalone backend/);});
test('weekly apply, switch, undo and drag work without any server',async()=>{const r=createPagesRuntime({source,lock:null,storage:new MemoryStorage(),session:new MemoryStorage()});let d=await r.request('/api/planner/apply',{week:0,option:'mon-speed',revision:null});assert.equal(d.state.weekChoices[0].option,'mon-speed');d=await r.request('/api/planner/undo',{week:0,revision:d.revision});assert.deepEqual(d.state.edits,{});d=await r.request('/api/planner/move',{workoutId:'p1',date:'2026-11-18',mode:'swap',revision:d.revision});assert.equal(d.state.edits.p1.date,'2026-11-18');assert.equal(d.state.edits.p2.date,'2026-11-17');});
test('backend keys stay in session storage; an invalid URL cannot send training data',async()=>{const storage=new MemoryStorage(),session=new MemoryStorage(),calls=[],r=createPagesRuntime({source,lock:null,storage,session,fetcher:async(url,options)=>{calls.push({url,options});return Response.json({state:null,revision:null,connection:{personal:true,training:false}})}});await assert.rejects(()=>r.connect('https://old.chatgpt.site','x'.repeat(32)),/standalone/);assert.equal(calls.length,0);await r.connect('https://own-api.example','x'.repeat(32));assert.ok(!JSON.stringify([...storage.map]).includes('x'.repeat(32)));assert.ok(JSON.stringify([...session.map]).includes('x'.repeat(32)));const data=await r.request('/api/state');assert.equal(data.connection.mode,'backend');assert.equal(data.connection.backendUrl,'https://own-api.example');r.disconnect();assert.equal((await r.request('/api/state')).connection.mode,'local');});
