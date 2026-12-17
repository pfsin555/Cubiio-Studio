// Runs inside the Cubiio 2 device closure so each operation shares its active
// transport, connection guard and upload locking with the existing app.
async function studioNetworkScan(){
  const req=maintenanceSession();
  if(info()?.net?.setup_network!==true)throw Error('WIFI_SETUP_UNSUPPORTED');
  busy=true;renderDevice();
  try{
    await req('WF_SCAN');
    let status,until=performance.now()+20000;
    do{await delay(500);status=await req('STATUS');if(status?.net?.error)throw Error(status.net.error)}while(status?.net?.busy&&performance.now()<until);
    if(status?.net?.busy)throw Error('WIFI_SCAN_TIMEOUT');
    const networks=[];
    for(let i=0;i<Math.min(Number(status?.net?.count)||0,32);i++){
      const item=(await req('WF_ITEM '+i))?.net?.item;
      if(!item||item.end)break;
      if(item.ssid)networks.push(hexText(item.ssid));
    }
    return networks;
  }finally{busy=false;renderDevice()}
}
async function studioNetworkJoin(ssid,password){
  const req=maintenanceSession();
  if(info()?.net?.setup_network!==true)throw Error('WIFI_SETUP_UNSUPPORTED');
  if(!ssid||encoder.encode(ssid).length>32||encoder.encode(password).length>64)throw Error('WIFI_INPUT_INVALID');
  busy=true;renderDevice();
  try{return await req('WF_JOIN '+textHex(ssid)+' '+(password?textHex(password):'-'))}
  finally{busy=false;renderDevice()}
}
async function studioFirmwareUpload(file,progress){
  if(!fresh()||busy||uploadRunning||c2JobActive(info())||info()?.locked||['CHECKING','WRITING','REBOOTING'].includes(info()?.sys?.sd_update?.state)||info()?.sys?.sd_update?.upload!==true)
    throw Error('FIRMWARE_UPLOAD_UNAVAILABLE');
  const via=selectedTransport(),target=uploadTarget(via);
  const prepared=await window.C2StudioPrepareFirmware(file);
  target();
  if(!fresh()||busy||uploadRunning||c2JobActive(info())||info()?.locked||['CHECKING','WRITING','REBOOTING'].includes(info()?.sys?.sd_update?.state)||info()?.sys?.sd_update?.upload!==true)
    throw Error('FIRMWARE_UPLOAD_UNAVAILABLE');
  uploadCancelled=false;uploadRunning=true;renderDevice();
  try{
    const name=prepared.path.split('/').pop();
    await transferFile(prepared.bytes,name,via,progress,target,prepared.path);
    return prepared.path;
  }finally{uploadRunning=false;renderDevice()}
}
async function studioFirmwareInstall(path){
  if(!/^\/_fw\/[^/]+\.bin$/i.test(path)||info()?.sys?.sd_update?.supported!==true)throw Error('FIRMWARE_UPDATE_UNAVAILABLE');
  const req=maintenanceSession();
  busy=true;renderDevice();
  try{return await req('SDUPDATE @'+textHex(path))}
  finally{busy=false;renderDevice()}
}
