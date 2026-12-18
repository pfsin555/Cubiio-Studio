// Exercise the compiled search code with pending requests and no real network.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const html=readFileSync(new URL('../docs/index.html',import.meta.url),'utf8');
const pages=JSON.parse(html.match(/const models=(\[.+?\]);/)[1]).map(m=>gunzipSync(Buffer.from(m,'base64')).toString());
const ble=pages[0];
const choose=ble.slice(ble.indexOf('blePicker=this;'),ble.indexOf('this.device = device;',ble.indexOf('blePicker=this;')));
const cancel=ble.slice(ble.indexOf('let blePicker=null;'),ble.indexOf('async function connectBle()'));
let finish;
const picker={navigator:{bluetooth:{requestDevice:()=>new Promise(resolve=>{finish=resolve})}},busy:true,BLE_SERVICES:[],renderDevice(){}};
runInNewContext(cancel+';async function choose(){'+choose+'return device}',picker);
const pending=picker.choose();
picker.cancelStudioSearch();assert.equal(picker.busy,false);
finish({});await assert.rejects(pending,/Cancelled/);
console.log('Cubiio late BLE selection ignored');
for(const n of [2,3]){
  const page=pages[n-1];
  const slice=(a,b)=>page.slice(page.indexOf(a),page.indexOf(b,page.indexOf(a)+a.length));
  const code=n===2?slice('async function localFetch(','function lanApi(')+slice('async function resolveLanDevice(','async function wifiRequest('):
    slice('async function fetchJsonWithTimeout(','function upsertDiscoveredDevice(')+slice('let studioSearch=null;','function formatLanErrorHint(');
  const requests=[],btn={value:''},noop=()=>{};
  const ctx={AbortController,setTimeout,clearTimeout,busy:false,uploadRunning:false,renderDevice:noop,
    setUiText:noop,byId:()=>btn,lanDevices:{},hostedLanEndpoint:'',LAN_DISCOVERY_HOSTS:[],window:{},
    LAN_FALLBACK_SUBNETS:['192.168.1'],lanApi:x=>x,makeUiError:()=>Error(),setMessage:()=>assert.fail('stale message'),
    lanScanSeq:0,renderLanDeviceList:noop,wifiReady:()=>false,lastConnectedWifiHost:'',lastKnownDeviceId:'',
    verInfo:null,location:{protocol:'http:',hostname:'localhost'},normalizeHost:x=>x,loadKnownHosts:()=>[],
    AP_HOST:'192.168.4.1',isCubiio3VerPayload:()=>false,
    fetch:(url,{signal})=>new Promise((_,reject)=>{requests.push(signal);signal.addEventListener('abort',()=>reject(Error('cancelled')))})};
  assert(page.includes('window.Cubiio2Device={cancelStudioSearch,'));
  runInNewContext(code,ctx);
  const first=ctx.refreshLanDevices();
  await new Promise(setImmediate);
  const count=requests.length;
  assert.equal(count,n===2?56:2);
  ctx.cancelStudioSearch();
  assert(requests.every(s=>s.aborted));assert.equal(ctx.busy,false);
  const second=ctx.refreshLanDevices();
  await first;
  await new Promise(setImmediate);
  assert.equal(requests.length,count*2);
  assert(requests.slice(count).every(s=>!s.aborted));
  if(n===2)assert(ctx.busy);
  ctx.cancelStudioSearch();await second;
  assert(requests.every(s=>s.aborted));
  ctx.busy=true;ctx.cancelStudioSearch();assert(ctx.busy,'must preserve unrelated work');
  console.log('Cubiio '+n+' cancellation and immediate restart passed');
}
