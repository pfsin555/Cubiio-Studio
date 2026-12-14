// Run with Node 22+. No network, dependencies or hardware needed.
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {Script} from 'node:vm';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
process.chdir(fileURLToPath(new URL('../docs/',import.meta.url)));
const html=await readFile('index.html','utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
new Script(script);
const specs=JSON.parse(script.match(/const models=(\[.+\]);/)[1]);
assert.equal(specs.length,3);
assert(!html.includes('Cubiio 1'));
assert(!html.includes('fetch('));
assert(!/<(?:script|link|img)\b[^>]*\b(?:src|href)="(?!data:)/i.test(html));
assert.equal(html.match(/class="st-model">([^<]+)/g).length,3);
const worker=await readFile('sw.js','utf8');
new Script(worker);
const manifest=JSON.parse(await readFile('manifest.webmanifest','utf8'));
assert.deepEqual(manifest.shortcuts.map(v=>v.name),['Cubiio','Cubiio 2','Cubiio 3']);
const source=script.slice(script.indexOf('async function loadModel'),script.indexOf('function mount('));
const load=new Function(source+';return loadModel')();
for(const [i,data] of specs.entries()){
  const parts=await load(data);
  assert.equal(parts.length,2);
  assert.equal(parts.join('\0'),gunzipSync(Buffer.from(data,'base64')).toString());
  const [head,body]=parts;
  assert(!head.includes('rel="manifest"'));
  assert(body.includes('studioLocked:'));
  assert(!body.includes('serviceWorker.register'));
  for(const route of ['device','project','guide','maintenance'])assert(body.includes('data-page="'+route+'"'));
  for(const m of (head+body).matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new Script(m[1]);
  console.log(manifest.shortcuts[i].name,'OK');
}
await assert.rejects(load(specs[0].slice(0,100)));
console.log('All three embedded modules verified');
