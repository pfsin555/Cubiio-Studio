function installC2NetworkPanel(){
  const menu=id('maintenance-menu'),entry=id('maintenance-setup'),device=()=>window.Cubiio2Device;
  const panel=document.createElement('section');
  panel.id='studio-c2-setup';panel.className='maintenance-flow studio-c2-setup';panel.hidden=true;
  panel.innerHTML=`
    <div class="maintenance-flow-head"><button type="button" class="icon-button" id="s2-back" aria-label="返回">←</button><h2 id="s2-title"></h2><span id="s2-link" class="maintenance-connection"></span></div>
    <div class="studio-c2-content">
      <section class="studio-c2-group"><h3 id="s2-network-title"></h3>
        <p class="field-help" id="s2-network-help"></p><p class="field-help" id="s2-net-status" role="status"></p>
        <button type="button" class="action-button" id="s2-scan"></button>
        <label class="field-label" for="s2-networks" id="s2-networks-label"></label>
        <select class="form-control" id="s2-networks" size="3"></select>
        <label class="field-label" for="s2-ssid" id="s2-ssid-label"></label><input class="form-control" id="s2-ssid" maxlength="32" autocomplete="off">
        <label class="field-label" for="s2-password" id="s2-password-label"></label><input class="form-control" id="s2-password" type="password" autocomplete="new-password">
        <div class="button-row"><button type="button" class="action-button primary" id="s2-join"></button></div>
      </section>
      <section class="studio-c2-group"><h3 id="s2-firmware-title"></h3><p class="field-help" id="s2-firmware-help"></p>
        <label class="field-label" for="s2-file" id="s2-file-label"></label><input class="form-control" id="s2-file" type="file" accept=".bin">
        <div class="button-row"><button type="button" class="action-button" id="s2-upload"></button><button type="button" class="action-button" id="s2-list"></button></div>
        <label class="field-label" for="s2-fw-list" id="s2-fw-label"></label><select class="form-control" id="s2-fw-list" size="3"></select>
        <div class="button-row"><button type="button" class="action-button primary" id="s2-install"></button></div>
        <p class="field-help" id="s2-fw-status" role="status"></p><progress id="s2-progress" max="100" value="0" hidden></progress>
      </section>
      <section class="studio-c2-group"><h3 id="s2-original-title"></h3><p class="field-help" id="s2-original-help"></p><a class="action-button" id="s2-original" target="_blank" rel="noopener noreferrer"></a></section>
    </div>`;
  menu.after(panel);
  let running=false;
  const texts={
    's2-title':['網路與韌體','Network & firmware','ネットワークとファームウェア'],
    's2-network-title':['機器 Wi-Fi 設定','Machine Wi-Fi settings','機器の Wi-Fi 設定'],
    's2-network-help':['先連接機器，再掃描或輸入 2.4 GHz Wi-Fi 名稱。','Connect the machine, then scan or enter a 2.4 GHz network.','機器に接続し、2.4 GHz Wi-Fi を検索するか名前を入力してください。'],
    's2-scan':['掃描 2.4 GHz Wi-Fi','Scan 2.4 GHz Wi-Fi','2.4 GHz Wi-Fi を検索'],
    's2-networks-label':['可用網路','Available networks','利用可能なネットワーク'],
    's2-ssid-label':['Wi-Fi 名稱','Wi-Fi name','Wi-Fi 名'],
    's2-password-label':['密碼（開放網路留白）','Password (blank for open networks)','パスワード（オープンネットワークは空欄）'],
    's2-join':['連線並儲存','Connect and save','接続して保存'],
    's2-firmware-title':['系統版本與韌體更新 (.bin)','System version & firmware update (.bin)','システムバージョンとファームウェア更新（.bin）'],
    's2-firmware-help':['先上傳韌體到 SD 卡，再選擇檔案開始更新。','Upload firmware to the SD card, select it, then start the update.','ファームウェアを SD カードにアップロードし、ファイルを選んで更新します。'],
    's2-file-label':['選擇韌體檔案','Choose firmware','ファームウェアを選択'],
    's2-upload':['上傳韌體','Upload firmware','ファームウェアをアップロード'],
    's2-list':['重新整理清單','Refresh list','一覧を更新'],
    's2-fw-label':['機台韌體檔案','Firmware on device','機器内のファームウェア'],
    's2-install':['開始更新韌體','Start firmware update','ファームウェアの更新を開始'],
    's2-original-title':['機台設定網頁','Machine setup page','機器の設定ページ'],
    's2-original-help':['原廠設定頁將在新分頁開啟；完成後切回 Cubiio Studio 分頁即可。','The machine setup page opens in a new tab. Switch back to the Cubiio Studio tab when finished.','機器の設定ページは新しいタブで開きます。完了後、Cubiio Studio のタブに戻ってください。'],
    's2-original':['開啟機台設定網頁','Open machine setup','機器の設定ページを開く']
  };
  const phrase=(zh,en,ja)=>tr(zh,en,ja);
  function refresh(){
    for(const [key,value] of Object.entries(texts))id(key).textContent=phrase(...value);
    id('s2-back').setAttribute('aria-label',phrase('返回設定','Back to settings','設定に戻る'));
    const d=device(),st=d?.status?.()||{},snap=d?.snapshot?.(),work=!!d?.studioState?.()?.busy,ready=!!st.connected&&!!st.ready&&!work&&!running;
    id('s2-link').textContent=st.connected?(st.usb?'USB':'Wi-Fi'):phrase('未連線','Disconnected','未接続');
    const wifi=ready&&snap?.net?.setup_network===true;
    for(const key of ['s2-scan','s2-networks','s2-ssid','s2-password','s2-join'])id(key).disabled=!wifi;
    const update=snap?.sys?.sd_update;
    id('s2-file').disabled=!ready||update?.upload!==true;
    id('s2-upload').disabled=!ready||update?.upload!==true||!id('s2-file').files.length;
    id('s2-list').disabled=!ready;
    id('s2-fw-list').disabled=!ready;
    id('s2-install').disabled=!ready||update?.supported!==true||!id('s2-fw-list').value;
    id('s2-back').disabled=running;
    const url=d?.setupUrl?.();const original=id('s2-original');original.hidden=!url;
    if(url)original.href=url+'?from=app&lang='+encodeURIComponent(document.documentElement.lang);
    if(!running&&!wifi)id('s2-net-status').textContent=st.connected?
      phrase('目前韌體或連線方式不支援此設定。','Network setup is unavailable on this connection or firmware.','この接続またはファームウェアではネットワーク設定を利用できません。'):
      phrase('請先連線機器。','Connect the machine first.','先に機器に接続してください。');
  }
  function open(){menu.hidden=true;panel.hidden=false;id('setup-entry-help').hidden=true;refresh();id('s2-title').focus?.()}
  function close(){if(running)return;panel.hidden=true;menu.hidden=false;entry.focus()}
  entry.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();open()},true);
  id('s2-back').onclick=close;
  document.addEventListener('cubiio2-back',e=>{if(!panel.hidden){e.preventDefault();close()}});
  document.addEventListener('cubiio2-settings-open',()=>{if(!panel.hidden&&!running)close()});
  document.addEventListener('cubiio2-device-status',()=>{if(!panel.hidden)refresh()});
  document.addEventListener('cubiio2-language-change',()=>{if(!panel.hidden)refresh()});
  async function run(status,action){
    if(running)return;running=true;refresh();
    try{await action()}
    catch(error){id(status).textContent=phrase('操作失敗：','Operation failed: ','操作に失敗しました：')+(device()?.errorText?.(error)||error?.message||String(error))}
    finally{running=false;refresh()}
  }
  id('s2-networks').onchange=e=>{id('s2-ssid').value=e.target.value};
  id('s2-scan').onclick=()=>run('s2-net-status',async()=>{
    id('s2-net-status').textContent=phrase('正在掃描…','Scanning…','検索中…');
    const networks=await device().studioNetworkScan();id('s2-networks').replaceChildren(...networks.map(v=>new Option(v,v)));
    id('s2-net-status').textContent=networks.length?phrase('請選擇網路。','Choose a network.','ネットワークを選択してください。'):phrase('找不到可用的 Wi-Fi。','No Wi-Fi networks found.','Wi-Fi が見つかりません。');
    if(networks.length)id('s2-ssid').value=networks[0];
  });
  id('s2-join').onclick=()=>run('s2-net-status',async()=>{
    const ssid=id('s2-ssid').value.trim(),password=id('s2-password').value;
    if(!ssid)throw Error(phrase('請輸入網路名稱。','Enter a network name.','ネットワーク名を入力してください。'));
    try{await device().studioNetworkJoin(ssid,password)}finally{id('s2-password').value=''}
    id('s2-net-status').textContent=phrase('設定已送出。機器切換網路後，請重新連線。','Settings sent. Reconnect after the machine switches networks.','設定を送信しました。機器がネットワークを切り替えた後に再接続してください。');
  });
  async function list(preferred){
    const rows=await device().listFiles('/_fw'),select=id('s2-fw-list');
    select.replaceChildren(...rows.filter(x=>!x.dir&&/^\/_fw\/[^/]+\.bin$/i.test(x.path)).map(x=>new Option(x.path.split('/').pop(),x.path)));
    if(preferred&&[...select.options].some(x=>x.value===preferred))select.value=preferred;
    id('s2-fw-status').textContent=select.options.length?phrase('選擇機台內的韌體。','Select firmware on the device.','機器内のファームウェアを選択してください。'):phrase('沒有韌體檔案。','No firmware files found.','ファームウェアがありません。');
  }
  id('s2-file').onchange=refresh;id('s2-fw-list').onchange=refresh;
  id('s2-list').onclick=()=>run('s2-fw-status',()=>list());
  id('s2-upload').onclick=()=>run('s2-fw-status',async()=>{
    const file=id('s2-file').files[0];if(!file)return;
    const bar=id('s2-progress');bar.hidden=false;bar.value=0;
    try{const path=await device().studioFirmwareUpload(file,(done,total)=>{bar.value=Math.floor(done/total*100)});
      id('s2-file').value='';await list(path);
      id('s2-fw-status').textContent=phrase('上傳並驗證完成，請確認後開始更新。','Upload verified. Confirm and start the update.','アップロードを検証しました。確認して更新を開始してください。');
    }finally{bar.hidden=true}
  });
  id('s2-install').onclick=()=>{
    const path=id('s2-fw-list').value;if(!path)return;
    if(!window.confirm(phrase('確定更新機器韌體？更新期間請保持供電。','Update the machine firmware? Keep it powered during the update.','ファームウェアを更新しますか？更新中は電源を切らないでください。')))return;
    run('s2-fw-status',async()=>{await device().studioFirmwareInstall(path);id('s2-fw-status').textContent=phrase('已開始更新，請保持供電並等待機器重新啟動。','Update started. Keep power connected and wait for the machine to restart.','更新を開始しました。電源を保ち、機器の再起動をお待ちください。')});
  };
}
