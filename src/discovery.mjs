// Only discovery owns these abort handles. Control and file transfers are independent.
export function cancellableDiscovery(body,n){
  function edit(start,end,transform){
    const i=body.indexOf(start),j=body.indexOf(end,i+start.length);
    if(i<0||j<0)throw Error('Missing discovery boundary '+start);
    const before=body.slice(i,j),after=transform(before);
    if(before===after)throw Error('Discovery patch not applied '+start);
    body=body.slice(0,i)+after+body.slice(j);
  }
  body=body.replace('window.Cubiio2Device={','window.Cubiio2Device={cancelStudioSearch,');
  if(n===1){
    // A native Bluetooth chooser belongs to the browser. Ignore late selections
    // before attaching GATT and leave established sessions untouched.
    edit('class BleLink','async function connectBle()',s=>s
      .replace('const device = await navigator.bluetooth.requestDevice({','blePicker=this;const device = await navigator.bluetooth.requestDevice({')
      .replace(/(optionalServices: BLE_SERVICES\s*\}\);)/,'$1\n            if(this.pickerCancelled)throw Error("Cancelled");blePicker=null;'));
    edit('async function connectBle()', 'async function disconnectBle()',s=>
      'let blePicker=null;function cancelStudioSearch(){if(blePicker){blePicker.pickerCancelled=true;blePicker=null;busy=false;renderDevice()}}\n'+s
        .replace('if (link) await link.close()', 'if(link?.pickerCancelled)return;if(blePicker===link)blePicker=null;\n            if (link) await link.close()')
        .replace('} finally {','} finally {\n            if(link?.pickerCancelled)return;'));
    return body;
  }
  const helpers='let studioSearch=null;function cancelStudioSearch(){if(studioSearch){const current=studioSearch;studioSearch=null;current.abort();';
  if(n===2){
    edit('async function localFetch(','function lanApi(',s=>s
      .replace('binary=false){','binary=false,scan){if(scan?.aborted)throw Error("Cancelled");')
      .replace('const timer=', 'const stop=()=>controller.abort();scan?.addEventListener("abort",stop);const timer=')
      .replace('finally{clearTimeout(timer)','finally{scan?.removeEventListener("abort",stop);clearTimeout(timer)'));
    edit('async function resolveLanDevice(','async function refreshLanDevices(',s=>s
      .replace('tryDirect=false){','tryDirect=false,scan){')
      .replace('localIpv4Candidates(timeout=1200){','localIpv4Candidates(timeout=1200,scan){if(scan?.aborted)return [];')
      .replace('finished=true;clearTimeout','finished=true;scan?.removeEventListener("abort",finish);clearTimeout')
      .replace('try{peer=new','scan?.addEventListener("abort",finish);try{peer=new')
      .replace('expectedUid=""){','expectedUid="",scan){')
      .replaceAll('"info"),{},timeout);','"info"),{},timeout,false,scan);if(scan?.aborted)throw Error("Cancelled");')
      .replace('concurrency=56){','concurrency=56,scan){')
      .replace('while(!found&&','while(!scan?.aborted&&!found&&')
      .replace('probeLanEndpoint(endpoint,650)','probeLanEndpoint(endpoint,650,"",scan)')
      .replace('discoverFreshLanDevice(){','discoverFreshLanDevice(scan){')
      .replace('probeLanEndpoint(hostname,1400)','probeLanEndpoint(hostname,1400,"",scan)')
      .replace('await localIpv4Candidates();','await localIpv4Candidates(1200,scan);if(scan?.aborted)return null;')
      .replace('return scanLanEndpoints(endpoints)','return scanLanEndpoints(endpoints,56,scan)')
      .replace('discoverLanNeighbors(seed){','discoverLanNeighbors(seed,scan){')
      .replace('"devices"),{},6e3);','"devices"),{},6e3,false,scan);if(scan?.aborted)return 0;')
      .replace('target,1600,item.uid)','target,1600,item.uid,scan)'));
    edit('async function refreshLanDevices(','async function wifiRequest(',s=>
      helpers+'busy=false;renderDevice();}}\n'+s
      .replace('busy=true;', 'studioSearch=new AbortController();const scan=studioSearch.signal;busy=true;')
      .replace('probeLanEndpoint(hostedLanEndpoint,3e3)','probeLanEndpoint(hostedLanEndpoint,3e3,"",scan)')
      .replaceAll('discoverLanNeighbors(seed)','discoverLanNeighbors(seed,scan)')
      .replace('while(cursor<','while(!scan.aborted&&cursor<')
      .replace('resolveLanDevice(device,1200)','resolveLanDevice(device,1200,false,scan)')
      .replace('if(discover){const entered','if(scan.aborted)return false;if(discover){const entered')
      .replace('"info"),{},4e3);','"info"),{},4e3,false,scan);if(scan.aborted)return false;')
      .replace('probeLanEndpoint(location.hostname,3e3)','probeLanEndpoint(location.hostname,3e3,"",scan)')
      .replace('discoverFreshLanDevice()','discoverFreshLanDevice(scan)')
      .replace('renderLanDevices();','if(scan.aborted)return false;renderLanDevices();')
      .replace('catch(error){setMessage','catch(error){if(scan.aborted)return false;setMessage')
      .replace('finally{busy=false;renderDevice()}','finally{if(scan.aborted)return false;studioSearch=null;busy=false;renderDevice()}'));
    body=body.replace('await refreshLanDevices({discover:false});if(byId','if(await refreshLanDevices({discover:false})===false)return;if(byId');
  }else{
    edit('async function fetchJsonWithTimeout(','function upsertDiscoveredDevice(',s=>s
      .replace('timeoutMs=2200){','timeoutMs=2200,scan){if(scan?.aborted)return null;')
      .replace('const tid=', 'const stop=()=>ctrl.abort();scan?.addEventListener("abort",stop);const tid=')
      .replace('return await res.json();','const data=await res.json();return scan?.aborted?null:data;')
      .replace('clearTimeout(tid);','scan?.removeEventListener("abort",stop);clearTimeout(tid);'));
    edit('async function queryDevicesEndpoint(','function formatLanErrorHint(',s=>
      helpers+'++lanScanSeq;const btn=byId("c2-refresh-lan");if(btn)btn.disabled=false;}}\n'+s
      .replace('timeoutMs=3000){','timeoutMs=3000,scan){')
      .replaceAll(',timeoutMs);',',timeoutMs,scan);')
      .replace('const seq=++lanScanSeq;', 'cancelStudioSearch();studioSearch=new AbortController();const scan=studioSearch.signal;const seq=++lanScanSeq;')
      .replace('queryDevicesEndpoint(base,foundList,3500)','queryDevicesEndpoint(base,foundList,3500,scan)')
      .replace('if(!isCubiio3VerPayload(liveVer)&&wifi.link.wsConnected)', 'if(scan.aborted)return;if(!isCubiio3VerPayload(liveVer)&&wifi.link.wsConnected)')
      .replace('if(seq!==lanScanSeq)return;', 'if(seq!==lanScanSeq)return;studioSearch=null;'));
  }
  return body;
}
