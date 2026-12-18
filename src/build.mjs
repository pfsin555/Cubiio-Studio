import {cancellableDiscovery} from './discovery.mjs';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const read = file => readFile(file, 'utf8');
const version = '0.9.12';
const projectManager = await read('projects.js');
const customization=await read('customize.js');
const c2Controller=await read('c2-controller.js');
const c2Firmware=await read('c2-fw-prepare.js');
const c2Panel=await read('c2-panel.js');
const japanese={...JSON.parse(await read('ja.json')),...JSON.parse(await read('ja-settings.json'))};
const dynamicJapanese=JSON.parse(await read('ja-dynamic.json'));
const sources = JSON.parse(await read('sources.json'));
const output = resolve('../docs');
await mkdir(output, {recursive:true});
await mkdir(resolve(output, 'home'), {recursive:true});
await writeFile(resolve(output, 'home/index.html'), await read('home/index.html'));
await writeFile(resolve(output, 'home/firmware-list.php'), await read('home/firmware-list.php'));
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
  const canonicalSource=pages[1].slice(pages[1].indexOf('const dictionary'),pages[1].indexOf('const bindings',pages[1].indexOf('const dictionary')));
  const canonical=new Script(canonicalSource+';dictionary').runInNewContext();
  const ownSource=html.slice(html.indexOf('const dictionary'),html.indexOf('const bindings',html.indexOf('const dictionary')));
  const own=new Script(ownSource+';dictionary').runInNewContext();
  canonical.guide=['使用指南','User guide','使用ガイド'];
  canonical['機台設定']=['網路與韌體','Network & firmware','ネットワークとファームウェア'];
  canonical['機台設置']=canonical['機台設定'];
  canonical['Class4 安全碼']=['Class 4 安全密碼','Class 4 security code','クラス 4 安全コード'];
  canonical.securityKey=canonical['Class4 安全碼'];
  canonical['選取 SD 卡內檔案']=['選取 SD 卡檔案','Select SD card file','SD カードのファイルを選択'];
  if(n===1){
    body=once(body,/<section class="engineering-group">\s*<h3>\$\{text\("系統維護指令"[\s\S]*?<\/section>/,'');
    body=body.replace('硬體感測器狀態（ATmega2560）','硬體感測器狀態').replace('Hardware telemetry (ATmega2560)','Hardware telemetry');
    body=once(body,/(function engineeringStep\(\) \{[\s\S]*?<div class="maintenance-step engineering-step">)/,body.match(/(function engineeringStep\(\) \{[\s\S]*?<div class="maintenance-step engineering-step">)/)[1]+'<section class="engineering-group"><button type="button" class="action-button" data-action="studio-zero">\u0024{text("校正零點","Zero calibration")}</button></section>');
    body=once(body,/switch \(action\) \{\s*case "zero-start":/,'switch (action) { case "studio-zero": studioZeroParent=true; openFlow("zero"); return; case "zero-start":');
    body=once(body,/function closeFlow\(\) \{\s*const stopZero/,'let studioZeroParent=false; function closeFlow() { const returnEngineering=studioZeroParent&&state.flow==="zero"; studioZeroParent=false; const stopZero');
    body=once(body,/if \(stopZero\) safeZeroStop\(\);/,'if (stopZero) safeZeroStop(); if(returnEngineering)openFlow("engineering");');
    body=once(body,/return \{\s*temp,\s*limit,\s*stateBits,/,'return { firmware: kv.fw_version ?? kv.fw ?? kv.version ?? prev?.firmware ?? "", temp, limit, stateBits,');
    // Keep security-code fields mounted during frequent machine status updates.
    body=once(body,/if \(\(state.flow === "engineering" \|\| state.flow === "class4pin"\) && !state.busy\) \{\s*renderStepPreservingInputs\(\);/,
      'if (state.flow === "class4pin" && !state.busy) { refreshClass4Controls(); } else if (state.flow === "engineering" && !state.busy) { renderStepPreservingInputs();');
    body=once(body,/function renderStepPreservingInputs\(\) \{/,
      `function refreshClass4Controls() {
        const ready=deviceStatus().ble && !state.busy && !window.Cubiio2Device?.snapshot?.()?.work;
        const area=byId("maintenance-step-body"),ack=byId("c2-mnt-c4-ack");
        for(const el of area.querySelectorAll(".pin-input,#c2-mnt-c4-ack,[data-action='c4-reset']"))el.disabled=!ready;
        const save=area.querySelector("[data-action='c4-change']");
        if(save)save.disabled=!ready||!ack?.checked;
      }
      function renderStepPreservingInputs() {`);
    body=once(body,/if \(typeof item.checked === "boolean"\) el.checked = item.checked;\s*}\s*}\s*document.addEventListener\("cubiio2-language-change"/,
      'if (typeof item.checked === "boolean") el.checked = item.checked; } if(state.flow==="class4pin")refreshClass4Controls(); } document.addEventListener("cubiio2-language-change"');
    body=once(body,/(<div class="maintenance-actions">\s*<button class="action-button primary" type="button" data-action="c4-change")/,
      '<label class="bmp-check mt-2.5"><input id="c2-mnt-c4-ack" type="checkbox" ${ready ? "" : "disabled"}><span>${document.documentElement.lang==="ja"?"使用前にレーザー安全管理者マニュアルをよくお読みください":text("請詳細閱讀雷射安全官手冊再開始使用","Please carefully read the Laser Safety Officer (LSO) Manual before use")}</span></label>$1'.replace('$1',body.match(/(<div class="maintenance-actions">\s*<button class="action-button primary" type="button" data-action="c4-change")/)[1]));
    body=once(body,/data-action="c4-change" \$\{ready \? "" : "disabled"\}/,'data-action="c4-change" disabled');
    body=once(body,/if \(action === "c4-change"\) \{\s*oldPin =/,'if (action === "c4-change") { if(!byId("c2-mnt-c4-ack")?.checked){setStatus(()=>text("請先勾選雷射安全官手冊確認。","Please acknowledge the Laser Safety Officer Manual first."));return;} oldPin =');
    body=once(body,/byId\("maintenance-step-body"\)\.addEventListener\("change", async event => \{/,
      'byId("maintenance-step-body").addEventListener("change", async event => { if(event.target.id==="c2-mnt-c4-ack"){refreshClass4Controls();return;}');
    body=body.replace(/async function class4PinAction\(action\) \{[\s\S]*?(?=\/\/ --- USB Firmware Update)/,part=>part
      .replace('state.busy = true;\n          renderStepPreservingInputs();','let successful=false; state.busy = true;\n          renderStepPreservingInputs();')
      .replace('await deviceCommand(`C4_SETPW ${oldPin} ${newPin}`, 15000);','await deviceCommand(`C4_SETPW ${oldPin} ${newPin}`, 15000); successful=true;')
      .replace('await deviceCommand("C4_RESETPW", 15000);','await deviceCommand("C4_RESETPW", 15000); successful=true;')
      .replace('state.busy = false;\n            renderStep();','state.busy = false;\n            if(successful)renderStep();else renderStepPreservingInputs();'));
    body=body.replace(/<button class="maintenance-entry" type="button" data-maintenance-flow="zero">[\s\S]*?<\/button>/,'');
  }
  head=head.replace(/<link\b[^>]*>|<title\b[^>]*>[^<]*<\/title>|<meta (?:charset|name="(?:application-version|viewport|apple-mobile-web-app-title|mobile-web-app-capable|apple-mobile-web-app-capable)")([^>]*)>/gi,'');
  if(n===1) body=once(body,/<script id="cubiio-pwa-register">[\s\S]*?<\/script>/,'');
  if(n===3) body=once(body,/<span>WebApp<\/span><strong>v3\.0\.4<\/strong>/,'<span>Cubiio Studio</span><strong>v'+version+'</strong>');
  if(n===3) body=once(body,/navigator\.serviceWorker\.register\("\.\/sw\.js",\{scope:"\.\/"\}\)\.catch\(\(\)=>\{\}\);/,'');
  if(n===3){
    // Preserve the Studio page and its connection when the machine hosts setup.
    body=once(body,/window\.location\.href=`http:\/\/\$\{st\.host\}\/setup`;/,
      'window.open(`http://${st.host}/setup`,"_blank","noopener,noreferrer");');
    body=once(body,/window\.location\.href=target;/,
      'window.open(target,"_blank","noopener,noreferrer");');
  }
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
    body=once(body,/if\(!safeSdName\(name\)&&!\/\^\\\/sys2\\\/preview\\\/\[0-9a-f\]\{8\}/,
      'if(!safeSdName(name)&&!(destination==="/_fw/"+name&&/^Cubiio2_[A-Za-z0-9_.-]+\\.bin$/i.test(name)&&encoder.encode(name).length<=64)&&!/^\\/sys2\\/preview\\/[0-9a-f]{8}');
    head+='<script>'+c2Firmware+'<\/script>';
    body=once(body,/window\.Cubiio2Device=\{/,
      c2Controller+'\nwindow.Cubiio2Device={studioNetworkScan,studioNetworkJoin,studioFirmwareUpload,studioFirmwareInstall,');
    body=once(body,/frame\.srcdoc=("(?:\\.|[^"\\])*");/,(()=>{
      const found=body.match(/frame\.srcdoc=("(?:\\.|[^"\\])*");/);
      const guide=JSON.parse(found[1]).replaceAll('機台設置','網路與韌體')
        .replaceAll('Machine setup','Network & firmware').replaceAll('Machine Setup','Network & firmware')
        .replaceAll('機器設定','ネットワークとファームウェア');
      return 'frame.srcdoc='+JSON.stringify(guide).replaceAll('<','\\u003c')+';';
    })());
  }else{
    // Extend the two bilingual dictionaries without changing firmware strings or error keys.
    const terms=Object.fromEntries(Object.entries(japanese).filter(([zh])=>(html+head+body).includes(JSON.stringify(zh))));
    for(const [key,value] of Object.entries(canonical))if(value[2]&&html.includes(JSON.stringify(key)))terms[value[0]]=value[2];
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
    body=body.replace(/(<section data-page="guide"[\s\S]*?<\/section>)/,section=>section
      .replaceAll('機台設置','網路與韌體').replaceAll('機台設定','網路與韌體')
      .replaceAll('Device Setup','Network &amp; firmware').replaceAll('Machine Setup','Network &amp; firmware')
      .replaceAll('機器設定','ネットワークとファームウェア')
      .replaceAll('包含校正零點、工程設定','包含工程設定（含校正零點）')
      .replaceAll('ATmega2560 韌體更新','韌體更新'));
    if(n===3){
      const localize=s=>s.replaceAll('core.isEnglish()?out.enName:out.name','core.pair(out.name,out.enName)')
        .replaceAll('core.isEnglish()?preset.enName:preset.name','core.pair(preset.name,preset.enName)')
        .replaceAll('core.isEnglish()?m.en:m.zh','core.pair(m.zh,m.en)')
        .replaceAll('core.isEnglish()?en:zh','core.pair(zh,en)')
        .replace('const name=core.isEnglish()?', 'const name=document.documentElement.lang==="ja"?(down?"回転軸 2a・下向き":"回転軸 2b・右傾斜"):core.isEnglish()?')
        .replace('axes?(core.isEnglish()?', 'axes?(document.documentElement.lang==="ja"?(down?"（X ガルバノ／Y モーター）":"（X モーター／Y ガルバノ）"):core.isEnglish()?')
        .replace('const linearLabel=core.isEnglish()?', 'const linearLabel=document.documentElement.lang==="ja"?"直動軸・下向きのみ（X モーター／Y ガルバノ）":core.isEnglish()?');
      head=localize(head);body=localize(body);
      body=body.replaceAll('<span>Scale X</span>','<span>${document.documentElement.lang==="ja"?"倍率 X":"Scale X"}</span>')
        .replaceAll('<span>Scale Y</span>','<span>${document.documentElement.lang==="ja"?"倍率 Y":"Scale Y"}</span>')
        .replaceAll('title="X offset (mm)"','title="${document.documentElement.lang===\'ja\'?\'X オフセット (mm)\':\'X offset (mm)\'}"')
        .replaceAll('title="Y offset (mm)"','title="${document.documentElement.lang===\'ja\'?\'Y オフセット (mm)\':\'Y offset (mm)\'}"')
        .replaceAll('aria-label="X offset"','aria-label="${document.documentElement.lang===\'ja\'?\'X オフセット\':\'X offset\'}"')
        .replaceAll('aria-label="Y offset"','aria-label="${document.documentElement.lang===\'ja\'?\'Y オフセット\':\'Y offset\'}"');
    }
    body=body.replace(/\b(?:text|pair)\(\s*`([^`]+)`\s*,\s*`([^`]+)`\s*\)/g,(original,zh)=>{
      const ja=dynamicJapanese[zh];
      return ja?'(document.documentElement.lang==="ja"?`'+ja+'`:'+original+')':original;
    });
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
  const forcedKeys=['guide','機台設置','機台設定','Class4 安全碼','securityKey','選取 SD 卡內檔案'];
  const common=Object.fromEntries(Object.entries(canonical).filter(([key,value])=>own[key]&&value.length>=2&&
    (forcedKeys.includes(key)||(own[key][0]===value[0]&&own[key][1]!==value[1]))));
  head=once(head,/const bindings\s*=\s*new Map(?:\(\))?;/,
    'for(const [key,value] of Object.entries('+JSON.stringify(common)+')){if(dictionary[key]&&(dictionary[key][0]===value[0]||["guide","機台設置","機台設定","Class4 安全碼","securityKey","選取 SD 卡內檔案"].includes(key)))dictionary[key]=value;}const bindings=new Map;');
  // Shared appearance. Other settings, preview DBs and drafts keep their separate model keys.
  const prefs = s=>s.replaceAll('"cubiio'+n+'-lang"','"cubiio-studio-lang"')
                     .replaceAll('"cubiio'+n+'-theme"','"cubiio-studio-theme"');
  head=prefs(head); body=prefs(body);
  if(n===2) body=body.replaceAll('"cubiio2-canvas-draft"','"cubiio-studio-2-canvas-draft"');
  assert(!/serviceWorker\.register|<script[^>]*\bsrc=/.test(head+body));
  body=cancellableDiscovery(body,n);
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
  const ui=(await read('studio.js')).replace('/*CUSTOMIZATION*/',customization+'\n'+c2Panel);
new Script(ui);
const inflater=await read('vendor/fflate-0.8.2.min.js');
new Script(inflater);
const readCss=await read('studio.css'), notices=await read('NOTICE.txt');
const html=(await read('shell.html'))
  .replaceAll('__VERSION__',version)
  .replace('__ICON__',encodeURIComponent(logo))
  .replace('/*STYLES*/',()=>readCss)
  .replace('<!--BRAND-->',()=>logo.replace(/<rect[^>]*\/>/,'').replace('fill="white"','fill="currentColor"'))
  .replace('/*STUDIO*/',()=>inflater+'\n'+ui.replace('/*MODELS*/null',JSON.stringify(models)))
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
