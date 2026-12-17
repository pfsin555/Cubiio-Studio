import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';
import assert from 'node:assert/strict';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const controller=await readFile('c2-controller.js','utf8');
const prepare=await readFile('c2-fw-prepare.js','utf8');
const state={fresh:true,busy:false,uploadRunning:false,job:false,locked:false,net:true,upload:true,supported:true,epoch:0,commands:[],transfers:[]};
const machine=()=>({uid:'device',locked:state.locked,net:{setup_network:state.net},sys:{sd_update:{upload:state.upload,supported:state.supported}}});
const textHex=s=>Buffer.from(s,'utf8').toString('hex');
const req=async command=>{
  state.commands.push(command);
  if(command==='WF_SCAN')return {};
  if(command==='STATUS')return {net:{busy:false,count:2}};
  if(command==='WF_ITEM 0')return {net:{item:{ssid:textHex('Test Wi-Fi')}}};
  if(command==='WF_ITEM 1')return {net:{item:{ssid:textHex('網路')}}};
  return {ok:true};
};
const ctx={TextEncoder,encoder:new TextEncoder(),Uint8Array,performance,Error,window:{C2StudioPrepareFirmware:async()=>({bytes:new Uint8Array([1,2]),path:'/_fw/Cubiio2_2.2.1_ABCD.bin'})},
  maintenanceSession:()=>{if(state.busy||state.uploadRunning||!state.fresh||state.job||state.locked)throw Error('JOB_BUSY_OR_DISCONNECTED');return req},
  info:machine,fresh:()=>state.fresh,c2JobActive:()=>state.job,renderDevice:()=>{},delay:async()=>{},
  textHex,hexText:s=>Buffer.from(s,'hex').toString('utf8'),selectedTransport:()=> 'usb',uploadTarget:()=>{const epoch=state.epoch;return ()=>{if(epoch!==state.epoch)throw Error('LINK_CHANGED')}},
  transferFile:async(bytes,name,via,progress,target,destination)=>{target();state.transfers.push({name,via,destination,size:bytes.length});progress(2,2)}};
Object.defineProperties(ctx,{busy:{get:()=>state.busy,set:v=>state.busy=v},uploadRunning:{get:()=>state.uploadRunning,set:v=>state.uploadRunning=v},
  uploadCancelled:{get:()=>false,set:()=>{}}});
const api=runInNewContext(controller+';({studioNetworkScan,studioNetworkJoin,studioFirmwareUpload,studioFirmwareInstall})',ctx);
assert.deepEqual([...await api.studioNetworkScan()],['Test Wi-Fi','網路']);
await api.studioNetworkJoin('網路','secret');
assert(state.commands.includes('WF_JOIN '+textHex('網路')+' '+textHex('secret')));
await assert.rejects(api.studioNetworkJoin('','secret'),/WIFI_INPUT_INVALID/);
state.net=false;await assert.rejects(api.studioNetworkScan(),/WIFI_SETUP_UNSUPPORTED/);state.net=true;
let pct=0;assert.equal(await api.studioFirmwareUpload({},(n,d)=>pct=n/d),'/_fw/Cubiio2_2.2.1_ABCD.bin');
assert.equal(pct,1);assert.equal(state.transfers[0].destination,'/_fw/Cubiio2_2.2.1_ABCD.bin');
assert.equal(state.uploadRunning,false);
const originalPrepare=ctx.window.C2StudioPrepareFirmware;
ctx.window.C2StudioPrepareFirmware=async()=>{state.epoch++;return {bytes:new Uint8Array([1]),path:'/_fw/Cubiio2_2.2.1_ABCD.bin'}};
await assert.rejects(api.studioFirmwareUpload({},()=>{}),/LINK_CHANGED/);assert.equal(state.transfers.length,1);
ctx.window.C2StudioPrepareFirmware=originalPrepare;
await api.studioFirmwareInstall('/_fw/Cubiio2_2.2.1_ABCD.bin');
assert(state.commands.includes('SDUPDATE @'+textHex('/_fw/Cubiio2_2.2.1_ABCD.bin')));
await assert.rejects(api.studioFirmwareInstall('/other/file.bin'),/FIRMWARE_UPDATE_UNAVAILABLE/);
state.job=true;await assert.rejects(api.studioNetworkScan(),/JOB_BUSY_OR_DISCONNECTED/);
await assert.rejects(api.studioFirmwareUpload({},()=>{}),/FIRMWARE_UPLOAD_UNAVAILABLE/);state.job=false;
state.supported=false;await assert.rejects(api.studioFirmwareInstall('/_fw/Cubiio2_2.2.1_ABCD.bin'),/FIRMWARE_UPDATE_UNAVAILABLE/);state.supported=true;
const scope={window:{Cubiio2Core:{crc32:()=>0x1234}},crypto:webcrypto,TextEncoder,TextDecoder,Uint8Array,DataView,Array,Math,Error};
runInNewContext(prepare,scope);
await assert.rejects(scope.window.C2StudioPrepareFirmware({name:'bad.bin',size:3,arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer}),/FIRMWARE_IMAGE_SIZE/);
const image=new Uint8Array(288),view=new DataView(image.buffer);image[0]=0xe9;image[1]=1;
view.setUint32(24,0x3f400000,true);view.setUint32(28,240,true);
image.set(new TextEncoder().encode('C2PROTO_2.2.1'),32);
let checksum=0xef;for(let i=32;i<272;i++)checksum^=image[i];image[287]=checksum;
const valid=await scope.window.C2StudioPrepareFirmware({name:'firmware.bin',size:image.length,arrayBuffer:async()=>image.buffer});
assert.equal(valid.meta.version,'2.2.1');assert.match(valid.path,/^\/_fw\/Cubiio2_2\.2\.1_/);
image[287]^=1;
await assert.rejects(scope.window.C2StudioPrepareFirmware({name:'bad.bin',size:image.length,arrayBuffer:async()=>image.buffer}),/FIRMWARE_APP_BIN_REQUIRED/);
console.log('Cubiio 2 network and firmware checks passed');
