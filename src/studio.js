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
      if(location.protocol!=='file:')history.replaceState(null,'',next);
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
  // GitHub Pages installation extras. Local copies are fully self-contained.
  if(location.hostname.endsWith('.github.io') && isSecureContext){
    for(const [rel,file] of [['manifest','manifest.webmanifest'],['apple-touch-icon','icon-192.png']]){
      const link=document.createElement('link');
      link.rel=rel;
      link.href='./'+file;
      document.head.append(link);
    }
    if('serviceWorker' in navigator)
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
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const parts=(await new Response(stream).text()).split('\0');
    if(parts.length!==2)throw Error('Invalid Studio module');
    return parts;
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
      hint.textContent=(!window.DecompressionStream)
        ?tr('瀏覽器不支援解壓縮，請更新瀏覽器。','Update your browser to support decompression.','ブラウザを更新してください。')
        :tr('無法讀取內嵌機型，請重新下載完整的 index.html。','Download the complete index.html again.','index.html を再ダウンロードしてください。');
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
