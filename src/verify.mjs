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
const home=await readFile('home/index.html','utf8');
for(const page of [home,html]){
  const styles=page.match(/\.product-logo\{[^}]+\}/g);
  assert(styles.some(rule=>rule.includes('background:transparent')));
  assert(styles.every(rule=>! /background(?:-color)?:(?!transparent)/.test(rule)));
  assert.deepEqual([...page.matchAll(/class="product-logo"[^>]+aria-label="([^"]+)"/g)].map(m=>m[1]),['Cubiio','Cubiio 2','Cubiio 3']);
}
assert(home.includes('name="color-scheme" content="dark"'));
assert(!/class="st-(desc|link)"|data-model="3"\]\{grid-template-columns/.test(html));
assert(html.includes('cancelStudioSearch?.()'));
assert(!home.match(/<svg class="mark"[\s\S]*?<\/svg>/)[0].includes('<rect'));
assert(!html.match(/<div class="st-bar">[\s\S]*?<\/svg>/)[0].includes('<rect'));
assert(script.includes("querySelector('.product-logo').cloneNode(true)"));
const worker=await readFile('sw.js','utf8');
new Script(worker);
const manifest=JSON.parse(await readFile('manifest.webmanifest','utf8'));
assert.deepEqual(manifest.shortcuts.map(v=>v.name),['Cubiio','Cubiio 2','Cubiio 3']);
// Install metadata works on custom HTTP/HTTPS hosts; workers only register in secure contexts.
const installCode=script.slice(script.indexOf('// Optional installation files'),script.indexOf('  if(!active){',script.indexOf('// Optional installation files')));
for(const [protocol,secure,linksExpected,workerExpected] of [['http:',false,2,0],['https:',true,2,1],['file:',true,0,0]]){
  const links=[],workers=[];
  const sandbox={location:{protocol},window:{isSecureContext:secure},document:{createElement:()=>({}),head:{append:el=>links.push(el)}},navigator:{serviceWorker:{register:(...args)=>{workers.push(args);return Promise.resolve()}}},console};
  new Script(installCode).runInNewContext(sandbox);
  assert.equal(links.length,linksExpected,protocol);
  assert.equal(workers.length,workerExpected,protocol);
  if(linksExpected)assert.deepEqual(links.map(x=>[x.rel,x.href]),[['manifest','./manifest.webmanifest'],['apple-touch-icon','./icon-192.png']]);
}
const source=script.slice(script.indexOf('async function loadModel'),script.indexOf('function mount('));
const inflate=(await import('../src/vendor/fflate-0.8.2.min.js')).default;
const load=new Function('fflate',source+';return loadModel')(inflate);
const loadFallback=new Function('fflate','DecompressionStream',source+';return loadModel')(inflate,undefined);
for(const [i,data] of specs.entries()){
  const parts=await load(data);
  assert.deepEqual(await loadFallback(data),parts,'old browser gzip fallback');
  assert.equal(parts.length,2);
  assert.equal(parts.join('\0'),gunzipSync(Buffer.from(data,'base64')).toString());
  const [head,body]=parts;
  assert(!head.includes('rel="manifest"'));
  assert(body.includes('studioState:'));
  assert(!body.includes('serviceWorker.register'));
  assert((head+body).includes('"ja"'));
  if(i===1){
    for(const m of ['width:300,height:210','width:420,height:300',
      'width:300,bedWidth:300,bedHeight:230,height:210','width:420,bedWidth:420,bedHeight:310,height:300'])
      assert(head.includes(m),m);
    assert(!/width:297|height:297|297\/210|297 × 210/.test(head+body));
    const at=head.indexOf('root.C2UploadValidation=');
    const check=head.slice(head.lastIndexOf('(function(root)',at),head.indexOf('globalThis:window);',at)+19);
    const root={C2Gcode:{analyze:async()=>({})}};
    new Function('window',check)(root);
    const {bounds,validate}=root.C2UploadValidation;
    for(const machine of [{width:300,height:210},{width:420,height:300}]){
      await assert.rejects(validate([],'x.invalid',machine),/UPLOAD_FILE_TYPE/);
      for(const pitch of [4,8,16]){
        const bitmap={width:machine.width*80/pitch,height:machine.height*80/pitch};
        bounds(bitmap,machine,{x:0,y:0,pitch});
        for(const [x,y] of [[0.01,0],[0,0.01],[-0.01,0],[0,-0.01]])
          assert.throws(()=>bounds(bitmap,machine,{x,y,pitch}),/UPLOAD_BMP_BOUNDS/);
      }
    }
    for(const [width,height] of [[297,210],[420,297],[210,300],[300,220]])
      await assert.rejects(validate([],'x.invalid',{width,height}),/UPLOAD_MACHINE_UNKNOWN/);
  }else{
    assert(body.includes('id="project-file-picker" accept=".c'+(i+1)+'pj"'));
    assert(!body.includes('id="photo-open"'));
    assert(body.includes('studioDraftChanged()'));
  }
  for(const route of ['device','project','guide','maintenance'])assert(body.includes('data-page="'+route+'"'));
  for(const m of (head+body).matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new Script(m[1]);
  console.log(manifest.shortcuts[i].name,'OK');
}
await assert.rejects(load(specs[0].slice(0,100)));
await assert.rejects(loadFallback(specs[0].slice(0,100)));
console.log('All three embedded modules verified');
