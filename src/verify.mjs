// Offline regression tests. No network or hardware access.
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
process.chdir(fileURLToPath(new URL('../docs/',import.meta.url)));
const html=await readFile('index.html','utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
new Script(script);
const specs=JSON.parse(script.match(/const models=(\[.+\]);/)[1]);
assert.equal(specs.length,3);
assert(!html.includes('Cubiio 1'));
assert.equal(html.match(/class="st-model">([^<]+)/g).length,3);
assert(!html.includes('Cubiio2Device={'));
const worker=await readFile('sw.js','utf8');
new Script(worker);
assert(!worker.includes('.gz'));
const manifest=JSON.parse(await readFile('manifest.webmanifest','utf8'));
assert.deepEqual(manifest.shortcuts.map(v=>v.name),['Cubiio','Cubiio 2','Cubiio 3']);
const saved=new Map();
const cache={
  match:async url=>saved.get(url.href)?.clone(),
  put:async (url,r)=>saved.set(url.href,r),
  keys:async()=>Array.from(saved.keys(),url=>new Request(url)),
  delete:async url=>saved.delete(url.href)
};
let requests=0,offline=false;
const fetchFile=async url=>{
  assert(!offline,'offline cache miss');
  requests++;
  return new Response(await readFile(url.pathname.split('/').pop()));
};
const source=script.slice(script.indexOf('async function loadModel'),script.indexOf('function mount('));
const load=new Function('window','location','fetch',source+';return loadModel')({caches:{open:async()=>cache}},{href:'https://example.invalid/Cubiio-Studio/'},fetchFile);
for(const [i,spec] of specs.entries()){
  const parts=await load(spec);
  assert.equal(parts.length,2);
  assert.equal(requests,i+1);
  assert.equal(saved.size,i+1);
  const [head,body]=parts;
  assert(!head.includes('rel="manifest"'));
  assert(body.includes('studioLocked:'));
  assert(!body.includes('serviceWorker.register'));
  for(const route of ['device','project','guide','maintenance'])assert(body.includes('data-page="'+route+'"'));
  for(const m of (head+body).matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new Script(m[1]);
  offline=true;
  assert.deepEqual(await load(spec),parts);
  offline=false;
  console.log(manifest.shortcuts[i].name,'OK');
}
assert.equal(requests,3);
const key=saved.keys().next().value;
saved.set(key,new Response('bad data'));
await assert.rejects(load(specs[0]),/checksum/);
assert(!saved.has(key));
console.log('Independent downloads, cached reads and rejection of invalid data OK');
