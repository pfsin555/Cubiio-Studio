import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const read = file => readFile(file, 'utf8');
const version = '0.9.1';
const projectManager = await read('projects.js');
const japanese=JSON.parse(await read('ja.json'));
const sources = JSON.parse(await read('sources.json'));
const output = resolve('../docs');
await mkdir(output, {recursive:true});
const hash = (bytes, alg='sha256') => createHash(alg).update(bytes).digest('hex');
const save = (name, data) => writeFile(resolve(output, name), data);
const links = [
  {busy:'busy || uploadRunning || firmwareActivity || ble.info?.work',
   usb:'usb.port || usbConnected()', ble:'ble.link?.connected',wifi:'false'},
  {busy:'busy || wifiBusy || uploadRunning || fileTransferActivity || firmwareActivity || machineJobs.active() || info()?.io?.busy',
   usb:'usb.link?.running || parkedUsb?.running',ble:'false',wifi:'wifi.active'},
  {busy:'busy || wifiBusy || uploadRunning || firmwareActivity || usb.info?.working || wifi.info?.working || usb.info?.linear_homing || wifi.info?.linear_homing',
   usb:'usbReady()',ble:'false',wifi:'wifi.link'}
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
  const {busy,usb,ble,wifi}=links[n-1];
  const hooks='studioState:()=>({busy:Boolean('+busy+'),usb:Boolean('+usb+'),ble:Boolean('+ble+'),wifi:Boolean('+wifi+')}),';
  const wifiClose=n===3?'studioCloseWifi:async()=>{if(wifi.link){setTransport("wifi");await disconnect()}},':'';
  body=once(body,/window\.Cubiio2Device\s*=\s*\{/,'window.Cubiio2Device={'+hooks+wifiClose);
  if(n===2){
    // Keep legacy compound-file headers readable. Use current ranges for new work and uploads.
    const sizes=s=>s.replaceAll('width:297','width:300').replaceAll('height:297','height:300')
      .replaceAll('297/210','300/210').replaceAll('297 × 210','300 × 210')
      .replaceAll('machine.width===297','machine.width===300').replaceAll('machine.height===297','machine.height===300');
    head=sizes(head);body=sizes(body);
  }else{
    // Extend the two bilingual dictionaries without changing firmware strings or error keys.
    const terms=Object.fromEntries(Object.entries(japanese).filter(([zh])=>html.includes(JSON.stringify(zh))));
    head=once(head,/const isEnglish\s*=\s*\(\)\s*=>\s*\(forced\s*\|\|\s*document.documentElement.lang\)\s*===\s*"en";/,
      'const ja='+JSON.stringify(terms)+';const language=()=>forced||document.documentElement.lang;'+
      'const isEnglish=()=>language()==="en";const translate=a=>language()==="ja"?(ja[a[0]]??a[1]):a[isEnglish()?1:0];');
    head=head.replace(/(entry|dictionary\[(?:element\.dataset\.i18n|key)\])\[isEnglish\(\)\s*\?\s*1\s*:\s*0\]/g,'translate($1)')
      .replace(/return isEnglish\(\)\s*\?\s*en\s*:\s*zh;/,'return language()==="ja"?(ja[zh]??en):isEnglish()?en:zh;')
      .replace(/lang\s*===\s*"en"\s*\?\s*"en"\s*:\s*"zh-Hant"/,'["en","ja"].includes(lang)?lang:"zh-Hant"');
    body=once(body,/safeStorage.get\(STORAGE.lang\)\s*===\s*"en"\s*\?\s*"en"\s*:\s*"zh-Hant"/,
      '["en","ja"].includes(safeStorage.get(STORAGE.lang))?safeStorage.get(STORAGE.lang):"zh-Hant"');
    body=once(body,/state.lang\s*=\s*state.lang\s*===\s*"zh-Hant"\s*\?\s*"en"\s*:\s*"zh-Hant";/,
      'state.lang=({"zh-Hant":"en",en:"ja",ja:"zh-Hant"})[state.lang];');
    const guide='<article class="guide-doc" data-guide-lang="ja" hidden>'+
      '<div class="guide-callout warn"><strong>レーザー安全上の注意</strong> 保護カバーなどの安全対策を確認し、対応波長のレーザー保護眼鏡を着用してください。レーザー光を直視せず、加工中は機器から離れないでください。クラス 4 の使用前にレーザー安全管理者（LSO）の訓練マニュアルを読み、安全コードを適切に管理してください。</div>'+
      '<h2>表示と接続</h2><p>左上の機種名から機種変更と切断ができます。右上の歯車から言語と外観を変更できます。接続ボタンで機器を選択してください。</p><p>'+
      (n===1?'通常の制御は BLE 接続を使用します。USB は SD への高速転送とファームウェア更新に対応します。キャンバスは中心原点の 100 × 100 mm（各軸 ±50 mm）です。':
      '機器のアクセスポイント、同じ Wi-Fi ネットワーク、または USB で接続します。キャンバスでは標準・直動軸・回転軸を選択できます。回転軸では円柱の直径を mm で指定します。')+
      '</p><h2>加工の流れ</h2><ol><li>ファイルをアップロードするか、キャンバスで図案を作成し「出力」を選択します。</li><li>機器内のファイルを選択し、プレビューで範囲を確認します。</li><li>出力、速度、回数を設定します。外枠プレビューで位置と安全を確認してから加工を開始します。</li></ol>'+
      '<h2>キャンバスとプロジェクト</h2><p>SVG、JPG、BMP、PNG を読み込めます。文字ツールの「＋」でフォントを追加できます。上部の新規、開く、保存ボタンで .c'+n+'pj プロジェクトを管理します。下書きはこのブラウザーに保存されます。別の端末では保存したファイルを開いてください。</p>'+
      '<h2>設定</h2><p>機器設定、ファイル管理、補正、安全コード、ファームウェア更新は設定から開けます。</p></article>';
    body=once(body,/<article class="guide-doc" data-guide-lang="en" hidden>/,guide+'<article class="guide-doc" data-guide-lang="en" hidden>')
      .replace('<strong>深淺色主題</strong>、<strong>語言切換</strong>與<strong>設定（齒輪圖示）</strong>','<strong>設定（齒輪圖示，可切換語言與明暗主題）</strong>')
      .replace('<strong>Theme</strong>, <strong>Language</strong>, and <strong>Settings (gear icon)</strong>','<strong>Settings (gear icon, including language and theme)</strong>');
    if(n===3){
      const localize=s=>s.replaceAll('core.isEnglish()?out.enName:out.name','core.pair(out.name,out.enName)')
        .replaceAll('core.isEnglish()?preset.enName:preset.name','core.pair(preset.name,preset.enName)')
        .replaceAll('core.isEnglish()?m.en:m.zh','core.pair(m.zh,m.en)')
        .replaceAll('core.isEnglish()?en:zh','core.pair(zh,en)')
        .replace('const name=core.isEnglish()?', 'const name=document.documentElement.lang==="ja"?(down?"回転軸 2a・下向き":"回転軸 2b・右傾斜"):core.isEnglish()?')
        .replace('axes?(core.isEnglish()?', 'axes?(document.documentElement.lang==="ja"?(down?"（X ガルバノ／Y モーター）":"（X モーター／Y ガルバノ）"):core.isEnglish()?')
        .replace('const linearLabel=core.isEnglish()?', 'const linearLabel=document.documentElement.lang==="ja"?"直動軸・下向きのみ（X モーター／Y ガルバノ）":core.isEnglish()?');
      head=localize(head);body=localize(body);
    }
    const toolbar=pages[1].match(/<button id="project-new"[\s\S]*?(?=<button id="photo-open")/)[0]
      .replace(/ data-i18n-[\w-]+="[^"]+"/g,'');
    body=once(body,/<div class="project-top-actions">/,'<div class="project-top-actions">'+toolbar+
      '<input hidden type="file" id="project-file-picker" accept=".c'+n+'pj"><span class="studio-file-note" id="studio-file-note" role="status"></span>');
    // Keep original image/font bytes outside the layer graph used by the exporters.
    body=once(body,/const image\s*=\s*await loadImageUrl\(url\);/,'const image=await loadImageUrl(url);studioImages.set(image,blob);');
    body=once(body,/importedFontFaces\.set\(family,\s*face\);/,'importedFontFaces.set(family,face);studioFonts.set(family,file);');
    body=once(body,/function installProjectHistory\(\)\s*\{/,'const studioImages=new WeakMap(),studioFonts=new Map();\nfunction installProjectHistory(){');
    body=once(body,/reset\(\)\s*\{\s*undo.length\s*=\s*redo.length\s*=\s*0;\s*baseline\s*=\s*snapshot\(\);\s*update\(\);\s*\}/,
      'snapshots(){return {undo:undo.slice(-5),redo:redo.slice(-5)}},reset(saved){undo.length=redo.length=0;if(saved){undo.push(...saved.undo);redo.push(...saved.redo)}baseline=snapshot();update()}');
    body=once(body,/push\(baseline\);\s*baseline\s*=\s*next;/,'push(baseline);baseline=next;studioDraftChanged();');
    body=once(body,/restore\(from\.pop\(\)\);/,'restore(from.pop());studioDraftChanged();');
    body=once(body,/historyController\s*=\s*installProjectHistory\(\);/,'historyController=installProjectHistory();\n'+projectManager.replaceAll('__MODEL__',String(n))+'\n');
  }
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
const models=pages.map((p,i)=>{
  const source=adapt(p,i+1);
  const bytes=gzipSync(source,{level:9});
  assert.equal(gunzipSync(bytes).toString(),source);
  return bytes.toString('base64');
});
const logo=pages[1].match(/<svg id="app-logo"[\s\S]*?<\/svg>/)[0]
  .replace(/<svg .*?viewBox/,'<svg xmlns="http://www.w3.org/2000/svg" viewBox')
  .replace('class="app-logo-tile"','fill="#151a1c"').replace('class="app-logo-mark"','fill="white"');
const ui=await read('studio.js');
new Script(ui);
const readCss=await read('studio.css'), notices=await read('NOTICE.txt');
const html=(await read('shell.html'))
  .replaceAll('__VERSION__',version)
  .replace('__ICON__',encodeURIComponent(logo))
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
