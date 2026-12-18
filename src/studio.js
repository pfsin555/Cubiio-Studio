(() => {
  'use strict';
  const models=/*MODELS*/null;
  const root=document.documentElement;
  const id=name=>document.getElementById(name);
  const dialog=id('studio'), close=id('st-close'), hint=id('st-hint');
  const buttons=[...dialog.querySelectorAll('[data-model]')];
  const key='cubiio-studio-';
  const modelName=n=>n==='1'?'Cubiio':'Cubiio '+n;
  function get(k){try{return localStorage.getItem(key+k)}catch{return null}}
  function save(k,v){try{localStorage.setItem(key+k,v)}catch{}}
  const params=new URLSearchParams(location.search);
  const remembered=get('model');
  const choice=remembered?(params.get('model')??remembered):null;
  let active=['1','2','3'].includes(choice) ? choice : null;
  let target=null, trigger=null;
  root.classList.toggle('dark',(get('theme')|| (matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'))==='dark');
  root.lang=['zh-Hant','en','ja'].includes(get('lang')) ? get('lang') : 'zh-Hant';
  const tr=(zh,en,ja)=>root.lang==='en'?en:root.lang==='ja'?ja:zh;
  /*CUSTOMIZATION*/
  const title=()=>tr('選擇機型','Choose a model','機種を選択');
  const switchLabel=()=>tr('切換機型','Switch model','機種を変更');
  const disconnect=id('st-disconnect'),prefs=id('st-prefs');
  const theme=id('st-theme'),language=id('st-language');
  const confirmBox=id('st-confirm'),cancel=id('st-cancel'),accept=id('st-switch');
  let pending=false,last='',timer;
  function state(){
    if(!active)return {busy:false,connected:false};
    try{
      const d=window.Cubiio2Device,s=d.studioState(),status=d.status();
      return {...s,busy:!!(s.busy||status.busy||status.working||window.studioFileBusy),
        connected:!!(s.ble||s.usb||s.wifi||status.connected||status.usb||status.wifi)};
    }catch{return {busy:true,connected:false}}
  }
  function refreshPrefs(){
    language.value=root.lang;
    theme.value=root.classList.contains('dark')?'dark':'light';
    id('st-language-label').textContent=tr('語言','Language','言語');
    id('st-theme-label').textContent=tr('外觀','Appearance','外観');
    theme.options[0].textContent=tr('淺色','Light','ライト');
    theme.options[1].textContent=tr('深色','Dark','ダーク');
  }
  function render(){
    target=null;
    confirmBox.hidden=true;
    close.hidden=!active;
    id('st-title').textContent=active?switchLabel():title();
    close.setAttribute('aria-label',tr('關閉','Close','閉じる'));
    cancel.textContent=tr('取消','Cancel','キャンセル');
    const s=state();
    last=JSON.stringify(s);
    for(const b of buttons){
      b.classList.remove('st-pending');
      b.disabled=pending||(s.busy&&b.dataset.model!==active);
    }
    close.disabled=pending;
    disconnect.hidden=!active||!s.connected;
    disconnect.disabled=pending||s.busy;
    disconnect.textContent=tr('中斷連線','Disconnect','切断');
    hint.textContent=pending?tr('正在中斷連線…','Disconnecting…','切断中…'):
      s.busy?tr('機台忙碌中，請等作業完成再切換。','Wait for the current operation to finish.','作業が終了するまでお待ちください。'):
      s.connected?modelName(active)+tr(' 已連線。切換機型前會先確認斷線。',' is connected. Confirm disconnection to switch.',' に接続中。切り替える前に切断を確認します。'):
      active?tr('選擇其他機型即可切換。','Select another model to switch.','機種を選択して切り替えます。'):
      tr('選好語言與外觀後，點選機型開始使用。','Choose your preferences, then select a model.','言語と外観を設定し、機種を選択してください。');
    if(trigger)trigger.title=trigger.ariaLabel=modelName(active)+' · '+switchLabel();
    refreshPrefs();
  }
  function go(model){
    const s=state();
    if(pending||s.busy||s.connected){render();return}
    const next=new URL(location.href);
    next.search='?model='+model;
    next.hash='';
    if(!active){
      save('lang',language.value);save('theme',theme.value);
      dialog.close();
      if(location.protocol!=='file:')history.replaceState(null,'',next);
      active=model;
      boot();
    }else location.replace(next.href);
  }
  async function release(d,n){
    const check=()=>{const s=state();if(s.busy)throw Error('Busy');return s};
    if(n==='1'&&check().ble)await d.disconnectBle();
    if(check().usb){
      if(n==='3')await d.releaseUsb();else await d.releaseUsbPort();
      if(check().usb)throw Error('USB still connected');
    }
    if(check().wifi){
      if(n==='3')await d.studioCloseWifi();else await d.disconnect();
    }
    if(check().connected)throw Error('Still connected');
  }
  async function confirmRelease(){
    if(pending||!target)return;
    const next=target;
    pending=true;render();
    try{
      await release(window.Cubiio2Device,active);
      pending=false;render();
      if(next!==active)go(next);
      else {hint.textContent=tr('已中斷連線。','Disconnected.','切断しました。');buttons[Number(active)-1].focus()}
    }catch{
      pending=false;render();
      hint.textContent=tr('無法確認斷線，請檢查連線狀態後再試。','Could not verify disconnection. Check the connection and retry.','切断を確認できません。接続状態をご確認ください。');
    }
  }
  function request(model){
    if(pending)return;
    render();
    const s=state();
    if(s.busy)return;
    if(!s.connected){if(model!==active)go(model);return}
    target=model;
    disconnect.hidden=true;
    confirmBox.hidden=false;
    buttons[Number(model)-1].classList.add('st-pending');
    const name=modelName(active);
    hint.textContent=tr('確定要中斷 '+name+' 的連線嗎？','Disconnect '+name+'? ',name+' との接続を切断しますか？');
    accept.textContent=model===active?tr('確認斷線','Disconnect','切断'):
      tr('斷線並切換至 ','Disconnect and switch to ','切断して切替 → ')+modelName(model);
    cancel.focus();
  }
  for(const b of buttons){
    const n=b.dataset.model;
    if(n===active)b.setAttribute('aria-current','true');
    b.onclick=()=>{if(n===active)dialog.close();else request(n)};
  }
  disconnect.onclick=()=>request(active);
  cancel.onclick=()=>{render();disconnect.focus()};
  accept.onclick=confirmRelease;
  close.onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>clearInterval(timer));
  dialog.addEventListener('cancel',e=>{if(!active||pending)e.preventDefault()});
  language.onchange=()=>{
    const value=language.value;
    if(!active){root.lang=value;render();return}
    for(let i=0;i<3&&root.lang!==value;i++)id('lang-toggle').click();
    refreshPrefs();
  };
  theme.onchange=()=>{
    if(!active)root.classList.toggle('dark',theme.value==='dark');
    else if(root.classList.contains('dark')!==(theme.value==='dark'))id('theme-toggle').click();
    refreshPrefs();
  };
  // Optional installation files beside the self-contained page.
  if(location.protocol==='https:' || location.protocol==='http:'){
    for(const [rel,file] of [['manifest','manifest.webmanifest'],['apple-touch-icon','icon-192.png']]){
      const link=document.createElement('link');
      link.rel=rel;
      link.href='./'+file;
      document.head.append(link);
    }
    if(window.isSecureContext && 'serviceWorker' in navigator)
      navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'})
        .catch(err=>console.warn('Studio offline cache unavailable',err));
  }
  if(!active){
    render();dialog.showModal();id('st-title').focus({preventScroll:true});
    return;
  }
  // Base64 payloads are compiled into this file, never fetched. Decode the active one only.
  async function loadModel(data){
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    let decoded;
    if(typeof DecompressionStream==='function'){
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      decoded=await new Response(stream).text();
    }else{
      decoded=new TextDecoder().decode(fflate.gunzipSync(bytes));
    }
    const parts=decoded.split('\0');
    if(parts.length!==2)throw Error('Invalid Studio module');
    return parts;
  }
  function alignWorkflow(){
    if(active==='2')return;
    const panel=id('c2-sd-panel');
    if(active==='1'){
      const row=panel.closest('li'),preview=row.querySelector('.device-thumbnail');
      const section=document.createElement('section');
      section.id=panel.id;section.setAttribute('aria-labelledby','sd-title');
      const heading=document.createElement('div');heading.className='workflow-head';
      heading.append(panel.querySelector('.workflow-number'),id('sd-title'));
      section.append(heading,panel.querySelector('.workflow-disclosure-body'));
      row.classList.add('sd-file-row');row.replaceChildren(section,preview);
    }
    const refresh=id('c2-refresh-sd');
    const old=refresh.parentElement;
    id('c2-sd-panel').querySelector('.workflow-head').append(refresh);
    if(!old.children.length)old.remove();
    const paths=['M8 3h11v18H5V7zM10 5v4m3-4v4m3-4v4','M4 6h3m4 0h9M4 12h9m4 0h3M4 18h3m4 0h9M7 4v4m10 2v4m-6 2v4'];
    ['sd-title','job-title'].forEach((key,i)=>{
      const label=id(key),head=label.parentElement,h=document.createElement('h2');
      const num=head.querySelector('.workflow-number');
      const span=document.createElement('span');
      span.dataset.i18n=label.dataset.i18n;span.textContent=label.textContent;
      const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
      icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
      const path=document.createElementNS(icon.namespaceURI,'path');path.setAttribute('d',paths[i]);icon.append(path);
      h.id=key;h.tabIndex=-1;h.append(num,icon,span);label.replaceWith(h);
    });
  }
  function mount(parent,source){
    const t=document.createElement('template');
    t.innerHTML=source;
    const tree=document.importNode(t.content,true);
    for(const old of tree.querySelectorAll('script')){
      const s=document.createElement('script');
      for(const attr of old.attributes)s.setAttribute(attr.name,attr.value);
      s.textContent=old.textContent;
      old.replaceWith(s);
    }
    parent.append(tree);
  }
  async function boot(){
    const loading=id('st-loading');
    loading.textContent=tr('正在載入 ','Loading ','読み込み中 ')+modelName(active)+'…';
    loading.hidden=false;
    let parts;
    try{parts=await loadModel(models[Number(active)-1])}
    catch(e){
      console.error(e);
      active=null;
      loading.hidden=true;
      render();
      hint.textContent=tr('無法讀取內嵌機型，請重新下載完整的 index.html。','Download the complete index.html again.','index.html を再ダウンロードしてください。');
      dialog.showModal();
      return;
    }
    for(const b of buttons)b.toggleAttribute('aria-current',b.dataset.model===active);
    buttons[Number(active)-1].setAttribute('aria-current','true');
    loading.remove();
    root.classList.add('st-live');
    mount(document.head,parts[0]);
    mount(document.body,parts[1]);
    document.head.append(id('studio-style'));
    const logo=id('app-logo');
    trigger=document.createElement('button');
    trigger.type='button';
    trigger.id='st-model';
    trigger.setAttribute('aria-haspopup','dialog');
    const wordmark=buttons[Number(active)-1].querySelector('.product-logo').cloneNode(true);
    if(active==='1')wordmark.setAttribute('viewBox','0 0 178 52');
    wordmark.setAttribute('aria-hidden','true');
    trigger.setAttribute('aria-label',modelName(active)+' · '+switchLabel());
    trigger.append(wordmark);
    logo.after(trigger);
    const menu=id('maintenance-menu');
    const hidden=document.createElement('div');
    hidden.hidden=true;
    hidden.append(id('lang-toggle'),id('theme-toggle'));
    menu.before(hidden);
    menu.prepend(prefs);
    alignWorkflow();
    customizeStudio();
    id('c2-connection-dialog')?.addEventListener('close',()=>{
      if(active!=='1'&&!id('c2-connection-dialog')?.open)window.Cubiio2Device?.cancelStudioSearch?.();
    });
    trigger.onclick=()=>{
      window.Cubiio2Device?.cancelStudioSearch?.();
      render();dialog.showModal();
      clearInterval(timer);
      timer=setInterval(()=>{if(!pending&&last!==JSON.stringify(state()))render()},400);
    };
    document.addEventListener('cubiio2-language-change',render);
    render();
    if(window.Cubiio2Device?.studioState)save('model',active);
  }
  boot();
})();
