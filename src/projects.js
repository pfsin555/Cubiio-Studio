// Injected inside the native canvas closure. A project is a JSON header and original asset blobs.
// The two editors keep their own units, coordinate conventions and conversion pipeline.
const studioDraftChanged=(()=>{
  const model=__MODEL__, suffix='.c'+model+'pj', signature='Cubiio Studio '+model;
  const t=(zh,en,ja)=>document.documentElement.lang==='ja'?ja:document.documentElement.lang==='en'?en:zh;
  const note=$('studio-file-note'),picker=$('project-file-picker');
  const actions=['project-new','project-file-open','project-file-save'].map($);
  const output=$(model===1?'project-filename':'project-output-name');
  const reference=$('project-position-reference'),dpi=$('project-bmp-dpi');
  const message=(...words)=>{note.textContent=t(...words)};
  const invalid=()=>{throw Error('Invalid project')};
  function labels(){
    const names=[t('新增專案','New project','新規プロジェクト'),t('開啟專案','Open project','プロジェクトを開く'),t('儲存專案','Save project','プロジェクトを保存')];
    actions.forEach((node,i)=>{node.title=names[i];node.setAttribute('aria-label',names[i])});
  }
  labels();
  document.addEventListener('cubiio2-language-change',labels);
  function capture(draft){
    const entries=[],map=new Map();
    function store(blob,font=false){
      if(!blob?.size)invalid();
      if(!map.has(blob)){
        map.set(blob,entries.length);
        entries.push({blob,name:blob.name||'',font});
      }
      return map.get(blob);
    }
    function layerData({image,...layer}){
      if(layer.paths)layer.closedPaths=layer.paths.map(p=>!!p.closed);
      if(layer.type==='image'&&layer.nativeVector!=='svg')layer.asset=store(studioImages.get(image));
      if(layer.type==='text'&&studioFonts.has(layer.font))layer.asset=store(studioFonts.get(layer.font),true);
      return layer;
    }
    const frame=v=>({layers:v.layers.map(layerData),selectedId:v.selectedId,nextId:v.nextId});
    const history=draft?historyController.snapshots():{undo:[],redo:[]};
    const data={signature,version:1,mode:project.machine.id||'standard',diameter:project.machine.diameter,
      filename:model===3&&!exportNameEdited?'':output?.value||'',reference:reference?.value||'center',dpi:dpi?.value,
      state:frame(project),undo:history.undo.map(frame),redo:history.redo.map(frame),
      assets:entries.map(({blob,name,font})=>({name,font,size:blob.size,type:blob.type}))};
    const json=new TextEncoder().encode(JSON.stringify(data));
    const header=new DataView(new ArrayBuffer(4));
    header.setUint32(0,json.length,true);
    return new Blob([header.buffer,json,...entries.map(e=>e.blob)],{type:'application/octet-stream'});
  }
  async function decode(file){
    const length=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0,true);
    let pos=4+length;
    if(pos>file.size)invalid();
    const data=JSON.parse(await file.slice(4,pos).text());
    if(data.signature!==signature||data.version!==1||!['standard','linear','rotary'].includes(data.mode)||
        (model===1&&data.mode!=='standard')||typeof data.filename!=='string'||
        !Array.isArray(data.assets)||!Array.isArray(data.undo)||!Array.isArray(data.redo))invalid();
    if(data.mode==='rotary'&&data.diameter!==undefined&&!(Number.isFinite(data.diameter)&&data.diameter>7&&data.diameter<100))invalid();
    const assets=data.assets.map(({name,font,size,type})=>{
      if(typeof name!=='string'||typeof type!=='string'||!Number.isSafeInteger(size)||size<1||pos+size>file.size)invalid();
      const blob=file.slice(pos,pos+size,type);
      pos+=size;
      return {blob,name,font};
    });
    if(pos!==file.size)invalid();
    const fonts=new Map(),images=new Map();
    async function imageFrom(blob){
      const url=URL.createObjectURL(blob);
      try{
        const image=await loadImageUrl(url);
        if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth>12000||image.naturalHeight>12000)invalid();
        studioImages.set(image,blob);
        return image;
      }finally{URL.revokeObjectURL(url)}
    }
    function points(values){
      if(!Array.isArray(values)||values.length<2)invalid();
      return values.map(({x,y})=>{
        if(!Number.isFinite(x)||!Number.isFinite(y))invalid();
        return {x,y};
      });
    }
    async function frame(record){
      const ids=new Set(),layers=[];
      if(!Array.isArray(record.layers)||!Number.isSafeInteger(record.nextId)||record.nextId<1)invalid();
      for(const v of record.layers){
        const {id,type,name,x,y,width,height,rotation}=v;
        if(!Number.isSafeInteger(id)||id<1||ids.has(id)||id>=record.nextId||typeof name!=='string'||
           ![x,y,width,height,rotation].every(Number.isFinite)||width<=0||height<=0)invalid();
        ids.add(id);
        const l={id,type,name,x,y,width,height,rotation};
        if(type==='text'||(type==='drawing'&&model===3)){
          if(![v.baseWidth,v.baseHeight].every(n=>Number.isFinite(n)&&n>0))invalid();
          l.baseWidth=v.baseWidth;l.baseHeight=v.baseHeight;
        }
        const a=Number.isInteger(v.asset)?assets[v.asset]:null;
        if(type==='text'){
          if(typeof v.text!=='string'||typeof v.font!=='string'||!Number.isFinite(v.fontSize)||v.fontSize<=0)invalid();
          l.text=v.text;l.fontSize=v.fontSize;l.font=v.font;
          if(v.asset!==undefined){
            if(!a?.font)invalid();
            if(!fonts.has(a)){
              const family='Cubiio Imported Font '+ ++importedFontCount;
              const face=await new FontFace(family,await a.blob.arrayBuffer()).load();
              fonts.set(a,{family,face});
            }
            l.font=fonts.get(a).family;
          }
        }else if(type==='drawing'){
          l.nativeVector='drawing';
          if(model===1){if(!Array.isArray(v.paths)||!v.paths.length)invalid();l.paths=v.paths.map((p,i)=>Object.assign(points(p),{closed:!!v.closedPaths?.[i]}))}
          else{l.points=points(v.points);l.closed=!!v.closed}
        }else if(type==='image'){
          l.sourceName=typeof v.sourceName==='string'?v.sourceName:name;
          if(v.nativeVector==='svg'){
            if(typeof v.svgSource!=='string')invalid();
            l.nativeVector='svg';l.svgSource=sanitizeSvg(v.svgSource);
            l.image=await imageFrom(new Blob([l.svgSource],{type:'image/svg+xml'}));
          }else{
            if(!a||a.font||!/^image\/(png|jpeg|bmp|x-ms-bmp)$|^$/.test(a.blob.type))invalid();
            if(!images.has(a))images.set(a,await imageFrom(a.blob));
            l.image=images.get(a);l.nativeVector=null;l.svgSource=null;
          }
        }else invalid();
        layers.push(l);
      }
      return {layers,nextId:record.nextId,selectedId:ids.has(record.selectedId)?record.selectedId:null,machine:project.machine.name};
    }
    data.state=await frame(data.state);
    for(const key of ['undo','redo']){
      const list=[];
      for(const item of data[key].slice(-5))list.push(await frame(item));
      data[key]=list;
    }
    return {data,fonts};
  }
  function apply({data,fonts}){
    if(model===3){
      const core=window.Cubiio2Core;
      if(window.Cubiio2Device?.status()?.connected){
        if(data.mode!==core.workspace().id)throw Error('mode');
        if(data.mode==='rotary')core.setRotaryDiameter(data.diameter||0);
      }else core.setManualWorkspace(data.mode,data.mode==='rotary'?(data.diameter||0):undefined);
      syncProjectMachine();
      finishBrush(true);
    }else setBrushMode(false);
    for(const [a,{family,face}] of fonts){
      document.fonts.add(face);importedFontFaces.set(family,face);
      studioFonts.set(family,new File([a.blob],a.name,{type:a.blob.type}));
      $('project-font').append(new Option(a.name,family));
    }
    clearTimeout(conversionTimer);
    Object.assign(project,data.state,{machine:project.machine,brushActive:false});
    if(reference)reference.value=data.reference==='lower-left'?'lower-left':'center';
    if(model===1)project.positionReference=reference?.value||'center';
    if(output)output.value=data.filename;
    if(model===3)exportNameEdited=!!data.filename;
    if(dpi)dpi.value=data.dpi==='508'?'508':'254';
    for(const f of [...data.undo,...data.redo])f.machine=project.machine.name;
    invalidateConversion();setProjectTab(null);resetProjectView();updateOutputOptions();
    if(model===3)updateExportName();else updateOutputSuffix();
    updateLayerControls(true);historyController.reset(data);renderProject();
    if(project.activeTab==='output'&&project.layers.length)scheduleConversion();
  }
  let db,revision=0,timer,dirty=false,locked=false;
  const failed=()=>message('草稿未儲存，請另存專案。','Draft unavailable. Save a project file.','下書きを保存できません。プロジェクトを別途保存してください。');
  function flush(){
    clearTimeout(timer);
    if(!db||!dirty)return;
    try{
      const blob=capture(true);
      const tx=db.transaction('drafts','readwrite');
      tx.onabort=failed;tx.objectStore('drafts').put(blob,'last');tx.commit?.();dirty=false;
    }catch{failed()}
  }
  function changed(){
    ++revision;dirty=true;clearTimeout(timer);timer=setTimeout(flush,150);
  }
  for(const input of [reference,dpi,output])input?.addEventListener('change',changed);
  document.addEventListener('cubiio2-machine-change',()=>{if(project.layers.length)changed()});
  window.addEventListener('pagehide',flush);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()});
  (async()=>{
    try{
      db=await new Promise((resolve,reject)=>{
        const r=indexedDB.open('cubiio-studio-'+model+'-canvas-draft',1);
        r.onupgradeneeded=()=>r.result.createObjectStore('drafts');
        r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
      });
      const blob=await new Promise((resolve,reject)=>{
        const r=db.transaction('drafts').objectStore('drafts').get('last');
        r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
      });
      if(!blob||revision)return;
      const result=await decode(blob);
      if(revision||project.layers.length||interaction||locked)return;
      apply(result);
      if(project.layers.length)message('已還原草稿','Draft restored','下書きを復元しました');
    }catch{failed()}finally{if(dirty)flush()}
  })();
  function busy(on){
    window.studioFileBusy=locked=on;for(const a of actions)a.disabled=on;
  }
  const replace=()=>!project.layers.length||window.confirm(t('取代目前畫布？請先另存需要保留的內容。','Replace this canvas? Save a copy first if needed.','キャンバスを置き換えますか？必要な内容は先に保存してください。'));
  actions[0].onclick=()=>{
    if(!replace())return;
    apply({data:{mode:project.machine.id||'standard',diameter:project.machine.diameter,filename:model===1?'WORK':'',
      state:{layers:[],selectedId:null,nextId:1},undo:[],redo:[]},fonts:new Map()});
    changed();message('已新增專案','New project','新規プロジェクトを作成しました');
  };
  actions[1].onclick=()=>picker.click();
  picker.onchange=async()=>{
    const file=picker.files[0];picker.value='';if(!file)return;
    const current=++revision;busy(true);
    try{
      const decoded=await decode(file);
      if(current!==revision||!replace())return;
      apply(decoded);changed();message('已開啟 '+file.name,'Opened '+file.name,'開きました：'+file.name);
    }catch(e){
      if(e.message==='mode')message('專案與目前機台的軸模式不同。','Workspace mode does not match the device.','機器とプロジェクトの軸モードが異なります。');
      else message('請選擇有效的 '+suffix+' 專案。','Choose a valid '+suffix+' project.','有効なプロジェクトを選択してください：'+suffix);
    }finally{busy(false)}
  };
  actions[2].onclick=async()=>{
    busy(true);
    try{
      const name=(output?.value.trim().replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_')||'Cubiio')+suffix;
      const blob=capture(false);
      if(navigator.share&&navigator.canShare&&/iPad|iPhone|iPod/i.test(navigator.userAgent)){
        const files=[new File([blob],name,{type:blob.type})];
        if(navigator.canShare({files})){await navigator.share({files});return}
      }
      const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      message('已匯出 '+name,'Exported '+name,'保存しました：'+name);
    }catch(e){if(e.name!=='AbortError')message('專案儲存失敗','Unable to save project','プロジェクトを保存できません')}
    finally{busy(false)}
  };
  return changed;
})();
