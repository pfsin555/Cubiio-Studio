(() => {
  'use strict';
  const models=/*MODELS*/null;
  const root=document.documentElement;
  const id=name=>document.getElementById(name);
  const dialog=id('studio'), close=id('st-close'), lang=id('st-lang'), hint=id('st-hint');
  const buttons=[...dialog.querySelectorAll('[data-model]')];
  const key='cubiio-studio-';
  const modelName=n=>n==='1'?'Cubiio':'Cubiio '+n;
  function get(k){try{return localStorage.getItem(key+k)}catch{return null}}
  function save(k,v){try{localStorage.setItem(key+k,v)}catch{}}
  const params=new URLSearchParams(location.search);
  const choice=params.get('model') ?? get('model');
  let active=['1','2','3'].includes(choice) ? choice : null;
  let target=null, trigger=null;
  root.classList.toggle('dark',(get('theme')|| (matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'))==='dark');
  root.lang=['zh-Hant','en','ja'].includes(get('lang')) ? get('lang') : 'zh-Hant';
  const tr=(zh,en,ja)=>root.lang==='en'?en:root.lang==='ja'?ja:zh;
  const title=()=>tr('選擇機型','Choose a model','機種を選択');
  const switchLabel=()=>tr('切換機型','Switch model','機種を変更');
  const lockMessage=()=>tr('請先等候作業完成並中斷機器連線，再切換機型。','Finish the current operation and disconnect the machine before switching.','作業が完了し、接続を解除してから切り替えてください。');
  const locked=()=>{
    if(!active)return false;
    const device=window.Cubiio2Device;
    try {
      const s=device.status();
      return device.studioLocked() || s.connected || s.busy || s.usb || s.wifi || s.working;
    }catch{return true}
  };
  function render(){
    target=null;
    id('st-confirm').hidden=true;
    close.hidden=!active;
    lang.hidden=!!active;
    lang.textContent=root.lang==='en'?'繁中':'EN';
    id('st-title').textContent=active?switchLabel():title();
    close.setAttribute('aria-label',tr('關閉','Close','閉じる'));
    id('st-cancel').textContent=tr('取消','Cancel','キャンセル');
    buttons[2].querySelector('.st-desc').textContent=tr('標準・旋轉軸・直線軸','Standard · Rotary · Linear','標準・回転軸・直動軸');
    for(const b of buttons)b.classList.remove('st-pending');
    hint.textContent=locked()?lockMessage():tr('下次會自動開啟上次使用的機型。可從主畫面左上角切換。','Studio remembers your model. Switch from the top left of the device screen.','次回は前回の機種で開きます。ホーム画面左上で変更できます。');
    if(trigger) trigger.title=trigger.ariaLabel=modelName(active)+' · '+switchLabel();
  }
  function go(model){
    if(locked()){render();return}
    const next=new URL(location.href);
    next.search='?model='+model;
    next.hash='';
    if(!active){
      dialog.close();
      history.replaceState(null,'',next);
      active=model;
      boot();
    }else location.replace(next.href);
  }
  for(const b of buttons){
    const n=b.dataset.model;
    if(n===active)b.setAttribute('aria-current','true');
    b.onclick=()=>{
      if(!active)return go(n);
      if(n===active)return dialog.close();
      render();
      if(locked())return;
      target=n;
      b.classList.add('st-pending');
      hint.textContent=tr('切換後會重新載入，未儲存的畫布內容將會遺失。','Switching reloads Studio. Unsaved canvas changes will be lost.','切り替えると再読み込みされ、未保存の編集内容は失われます。');
      id('st-confirm').hidden=false;
      id('st-switch').textContent=tr('切換至 ','Switch to ','切替先 ')+modelName(n);
      id('st-cancel').focus();
    };
  }
  id('st-cancel').onclick=()=>{render();buttons[Number(active)-1].focus()};
  id('st-switch').onclick=()=>{if(target)go(target)};
  close.onclick=()=>dialog.close();
  dialog.addEventListener('cancel',e=>{if(!active)e.preventDefault()});
  lang.onclick=()=>{root.lang=root.lang==='en'?'zh-Hant':'en';save('lang',root.lang);render()};
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && isSecureContext) {
    navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'})
      .catch(err=>console.warn('Studio offline cache unavailable',err));
  }
  if(!active){
    render();dialog.showModal();id('st-title').focus({preventScroll:true});
    return;
  }
  // Cache only verified, requested models. No artwork or machine API is cached.
  async function loadModel({file,sha}){
    const url=new URL('./'+file+'?v='+sha,location.href);
    const bucket='studio-models:'+new URL('./',location.href).href;
    const cache=await window.caches?.open(bucket).catch(()=>null);
    const hit=await cache?.match(url).catch(()=>null);
    const response=hit||await fetch(url);
    if(!response.ok)throw Error('HTTP '+response.status);
    const bytes=new Uint8Array(await response.arrayBuffer());
    let raw=bytes;
    if(bytes[0]===31&&bytes[1]===139){
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      raw=new Uint8Array(await new Response(stream).arrayBuffer());
    }
    const digest=await crypto.subtle.digest('SHA-256',raw);
    const hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    if(sha!==hex){
      await cache?.delete(url).catch(()=>{});
      throw Error('Model checksum mismatch');
    }
    if(!hit&&cache){
      try{
        await cache.put(url,new Response(bytes));
        for(const req of await cache.keys()){
          if(new URL(req.url).pathname===url.pathname&&req.url!==url.href)await cache.delete(req);
        }
      }catch(err){console.warn('Offline storage unavailable',err)}
    }
    return new TextDecoder().decode(raw).split('\0');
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
      hint.textContent=(!window.DecompressionStream||!isSecureContext)
        ?tr('請使用新版瀏覽器，透過 HTTPS 開啟 Studio。','Use a current browser over HTTPS.','最新のブラウザで HTTPS を使用してください。')
        :tr('機型載入失敗，請連網後重試，或選擇開啟過的機型。','Connect to the internet and retry, or choose a previously opened model.','ネット接続を確認するか、以前に開いた機種を選択してください。');
      dialog.showModal();
      return;
    }
    for(const b of buttons)b.toggleAttribute('aria-current',b.dataset.model===active);
    buttons[Number(active)-1].setAttribute('aria-current','true');
    loading.remove();
    root.classList.add('st-live');
    mount(document.head,parts[0]);
    mount(document.body,parts[1]);
    const logo=id('app-logo');
    trigger=document.createElement('button');
    trigger.type='button';
    trigger.id='st-model';
    trigger.setAttribute('aria-haspopup','dialog');
    const name=document.createElement('span');
    name.textContent='Cubiio';
    if(active==='1')trigger.append(name);
    else trigger.append(name,active);
    logo.after(trigger);
    trigger.onclick=()=>{render();dialog.showModal()};
    document.addEventListener('cubiio2-language-change',render);
    render();
    if(window.Cubiio2Device?.studioLocked)save('model',active);
  }
  boot();
})();
