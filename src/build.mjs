import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const read = file => readFile(file, 'utf8');
const version = '0.9.0';
const sources = JSON.parse(await read('sources.json'));
const output = resolve('../docs');
await mkdir(output, {recursive:true});
const hash = (bytes, alg='sha256') => createHash(alg).update(bytes).digest('hex');
const save = (name, data) => writeFile(resolve(output, name), data);
const guards = [
  'busy || uploadRunning || firmwareActivity || ble.info?.work || bleReady() || usb.port',
  'busy || wifiBusy || uploadRunning || fileTransferActivity || firmwareActivity || machineJobs.active() || wifi.active || usb.link?.running || parkedUsb?.running',
  'busy || wifiBusy || uploadRunning || firmwareActivity || usbReady() || wifi.link || activeSnapshot()?.working'
];
function once(s, pattern, replacement) {
  assert.equal(s.match(new RegExp(pattern, 'g'))?.length, 1, 'Review upstream change: '+pattern);
  return s.replace(pattern, () => replacement);
}
async function input(n, spec) {
  let data;
  if (process.argv.includes('--local')) {
    data = await readFile('../input/'+n+'.html');
  } else {
    const response = await fetch('https://raw.githubusercontent.com/'+spec.repo+'/'+spec.ref+'/index.html');
    if (!response.ok) throw new Error(spec.repo+' '+response.status);
    data = Buffer.from(await response.arrayBuffer());
  }
  assert.equal(hash(Buffer.concat([Buffer.from('blob '+data.length+'\0'),data]),'sha1'), spec.blob);
  const html = data.toString('utf8');
  assert(html.includes('name="application-version" content="'+spec.version+'"'));
  return html;
}
function adapt(html,n) {
  // Only the selected template is instantiated. Leave device code and its worker intact.
  let [,head,body]=html.match(/<head>([\s\S]*?)<\/head>\s*<body>([\s\S]*)<\/body>/i);
  head=head.replace(/<link\b[^>]*>|<title\b[^>]*>[^<]*<\/title>|<meta (?:charset|name="(?:application-version|viewport|apple-mobile-web-app-title|mobile-web-app-capable|apple-mobile-web-app-capable)")([^>]*)>/gi,'');
  if(n===1) body=once(body,/<script id="cubiio-pwa-register">[\s\S]*?<\/script>/,'');
  if(n===3) body=once(body,/<span>WebApp<\/span><strong>v3\.0\.4<\/strong>/,'<span>Cubiio Studio</span><strong>v'+version+'</strong>');
  if(n===3) body=once(body,/navigator\.serviceWorker\.register\("\.\/sw\.js",\{scope:"\.\/"\}\)\.catch\(\(\)=>\{\}\);/,'');
  body=once(body,/window\.Cubiio2Device\s*=\s*\{/,'window.Cubiio2Device={studioLocked:()=>Boolean('+guards[n-1]+'),');
  // Shared appearance. Other settings, preview DBs and drafts keep their separate model keys.
  const prefs = s=>s.replaceAll('"cubiio'+n+'-lang"','"cubiio-studio-lang"')
                     .replaceAll('"cubiio'+n+'-theme"','"cubiio-studio-theme"');
  head=prefs(head); body=prefs(body);
  if(n===2) body=body.replaceAll('"cubiio2-canvas-draft"','"cubiio-studio-2-canvas-draft"');
  assert(!/serviceWorker\.register|<script[^>]*\bsrc=/.test(head+body));
  for (const m of (head+body).matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)) new Script(m[1]);
  assert(!(head+body).includes('\0'));
  return head+'\0'+body;

}
const pages = await Promise.all(sources.map((s,i)=>input(i+1,s)));
const models=await Promise.all(pages.map(async(p,i)=>{
  const source=adapt(p,i+1);
  const bytes=gzipSync(source,{level:9});
  assert.equal(gunzipSync(bytes).toString(),source);
  const sha=hash(source);
  const file='model-'+(i+1)+'.gz';
  await save(file,bytes);
  console.log(file,bytes.length);
  return {file,sha};
}));
const logo=pages[1].match(/<svg id="app-logo"[\s\S]*?<\/svg>/)[0]
  .replace(/<svg .*?viewBox/,'<svg xmlns="http://www.w3.org/2000/svg" viewBox')
  .replace('class="app-logo-tile"','fill="#151a1c"').replace('class="app-logo-mark"','fill="white"');
const ui=await read('studio.js');
new Script(ui);
const readCss=await read('studio.css'), notices=await read('NOTICE.txt');
const html=(await read('shell.html'))
  .replaceAll('__VERSION__',version)
  .replace('/*STYLES*/',()=>readCss)
  .replace('<!--BRAND-->',()=>logo)
  .replace('/*STUDIO*/',()=>ui.replace('/*MODELS*/null',JSON.stringify(models)))
  .replace('<!--NOTICES-->',()=>'<template id="studio-notices"><pre>'+notices.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></template>');
const manifest=await read('manifest.webmanifest');
JSON.parse(manifest);
const worker=await read('sw.js');
const revision=version+'-'+hash(html+manifest+logo+worker).slice(0,20);
await Promise.all([save('index.html',html),save('manifest.webmanifest',manifest),save('icon.svg',logo),
  save('sw.js',worker.replace('__REV__',revision)),save('.nojekyll','')]);
for (const size of [192,512]) {
  const file='icon-'+size+'.png';
  await save(file,await readFile(file));
}
console.log('Cubiio Studio',version,revision,Buffer.byteLength(html),'bytes');
