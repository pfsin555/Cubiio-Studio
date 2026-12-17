function customizeStudio(){
  const menu=id('maintenance-menu');
  const find=s=>menu.querySelector(s);
  const ordered=[find('#maintenance-setup, [data-maintenance-flow="device-setup"], [data-maintenance-flow="firmware"]'),
    find('[data-maintenance-flow="engineering"]'),find('[data-maintenance-flow="files"]'),
    find('[data-maintenance-flow="security"],[data-maintenance-flow="class4pin"]'),find('#guide-link')];
  for(const node of ordered)if(node)menu.append(node);
  const network=find('#maintenance-setup, [data-maintenance-flow="device-setup"]');
  const networkTitle=network?.querySelector('strong');
  if(networkTitle)networkTitle.removeAttribute('data-i18n');
  const title=id('maintenance-title');
  let firmware=id('maintenance-firmware-version'),label;
  if(!firmware){
    const row=document.createElement('p');
    row.className='studio-firmware-version';
    label=document.createElement('span');
    firmware=document.createElement('output');
    firmware.id='maintenance-firmware-version';
    row.append(label,document.createTextNode(' '),firmware);
    menu.before(row);
  }
  const update=()=>{
    if(networkTitle)networkTitle.textContent=tr('網路與韌體','Network & firmware','ネットワークとファームウェア');
    if(label)label.textContent=tr('韌體版本','Firmware version','ファームウェアのバージョン');
    if(active!=='2'){
      const device=window.Cubiio2Device;
      const connected=device?.status?.()?.connected;
      const info=active==='3'?device?.verInfo?.():device?.snapshot?.();
      let value=active==='3'?(info?.fw_version||info?.version):(info?.firmware);
      firmware.textContent=connected&&value?String(value):'—';
    }
  };
  document.addEventListener('cubiio2-device-status',update);
  document.addEventListener('cubiio2-language-change',update);
  setInterval(()=>{if(!title.closest('[data-page]')?.hidden)update()},1200);
  update();
  if(active==='2')return;
  const guide=document.querySelector('[data-page="guide"]');
  const icons=['.workflow-source button[data-route="project"]','#c2-refresh-sd','#c2-start'];
  const fallback=['M4 4h16v16H4z M8 14l3-3 3 3 2-2 4 4','M4 12a8 8 0 1 0 2-5M4 4v5h5','M8 5v14l11-7z'];
  const textByLang={
    'zh-Hant':{
      heading:'操作流程',
      intro:'依照下列步驟準備、確認位置並開始加工。',
      steps:['準備加工檔',active==='1'?'選取 SD 卡檔案':'選取機器內檔案','設定參數與加工'],
      detail:[active==='1'?'上傳檔案，或使用畫布設計後送到 SD 卡。':'上傳檔案，或使用畫布設計後送至機台。',
        active==='1'?'選取 SD 卡中的檔案，確認範圍與位置。':'選取機台中的檔案，確認範圍與位置。',
        '設定加工參數，預覽外框並確認安全後開始加工。'],
      fig:'畫布工具示意',cap:'可新增、開啟及儲存專案，並從輸出選擇加工格式。',
      features:active==='1'?'加工範圍 100 × 100 mm，中心為原點。':'支援標準、旋轉軸與直線軸模式。'
    },
    en:{
      heading:'Workflow',intro:'Prepare the job, check its position, then start machining.',
      steps:['Prepare a job file',active==='1'?'Select SD card file':'Select device file','Set parameters and run'],
      detail:[active==='1'?'Upload a file or design on the canvas and send it to the SD card.':'Upload a file or design on the canvas and send it to the device.',
        'Select the saved file and check its position and bounds.','Set the job parameters, preview the frame and check safety before starting.'],
      fig:'Canvas tools',cap:'Create, open and save projects. Choose a machining format under Output.',
      features:active==='1'?'100 × 100 mm workspace with a centered origin.':'Supports standard, rotary and linear modes.'
    },
    ja:{
      heading:'加工の流れ',intro:'ファイルを準備し、位置を確認してから加工を開始します。',
      steps:['加工ファイルの準備',active==='1'?'SD カードのファイルを選択':'機器内のファイルを選択','加工条件の設定と加工'],
      detail:[active==='1'?'ファイルをアップロードするか、キャンバスで作成して SD カードに送ります。':'ファイルをアップロードするか、キャンバスで作成して機器に送ります。',
        '保存したファイルを選び、位置と範囲を確認します。','加工条件を設定し、外枠と安全を確認してから開始します。'],
      fig:'キャンバスツール',cap:'プロジェクトを新規作成、開く、保存できます。出力で加工形式を選択します。',
      features:active==='1'?'加工範囲は 100 × 100 mm、原点は中央です。':'標準、回転軸、直動軸モードに対応します。'
    }
  };
  for(const article of guide.querySelectorAll('article[data-guide-lang]')){
    const t=textByLang[article.dataset.guideLang];if(!t)continue;
    const visual=document.createElement('section');visual.className='studio-guide-visual';
    const h=document.createElement('h2');h.textContent=t.heading;
    const intro=document.createElement('p');intro.textContent=t.intro;
    const cards=document.createElement('div');cards.className='studio-guide-cards';
    for(let i=0;i<3;i++){
      const card=document.createElement('div');card.className='studio-guide-card';
      const row=document.createElement('div');row.className='studio-guide-card-head';
      const badge=document.createElement('b');badge.className='studio-guide-badge';badge.textContent=i+1;
      let icon=document.querySelector(icons[i]+' svg')?.cloneNode(true);
      if(!icon){icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');const p=document.createElementNS(icon.namespaceURI,'path');p.setAttribute('d',fallback[i]);icon.append(p)}
      icon.classList.add('studio-guide-icon');icon.setAttribute('aria-hidden','true');
      const strong=document.createElement('strong');strong.textContent=t.steps[i];row.append(badge,icon,strong);
      const p=document.createElement('p');p.textContent=t.detail[i];card.append(row,p);cards.append(card);
    }
    const fig=document.createElement('figure');fig.className='studio-guide-figure';
    const symbols=document.createElement('div');symbols.className='studio-guide-toolbar';
    for(const key of ['project-new','project-file-open','project-file-save','project-output-toggle']){
      const original=id(key),icon=original?.querySelector('svg')?.cloneNode(true);
      if(icon){const item=document.createElement('span');item.append(icon);symbols.append(item)}
    }
    const caption=document.createElement('figcaption');
    const strong=document.createElement('strong');strong.textContent=t.fig;
    const p=document.createElement('p');p.textContent=t.cap+' '+t.features;
    caption.append(strong,p);fig.append(symbols,caption);
    visual.append(h,intro,cards,fig);
    const notice=article.querySelector('.guide-callout');if(notice)notice.after(visual);else article.prepend(visual);
    const modes={
      'zh-Hant':['加工方式示意','點陣雕刻','以黑白點的疏密表現圖像深淺。','向量路徑','依路徑雕刻線條，也可依參數進行切割。','圖示為效果示意，實際結果會因材料與參數而異。'],
      en:['Machining examples','Bitmap engraving','Black dots represent image tones.','Vector paths','Follow paths to engrave lines or cut with suitable settings.','Illustrations show examples. Results depend on the material and settings.'],
      ja:['加工例','画像彫刻','白黒の点の密度で濃淡を表現します。','ベクトルパス','パスに沿って線を彫刻し、条件に応じて切断できます。','図はイメージです。結果は材料や設定によって異なります。']
    }[article.dataset.guideLang];
    const section=document.createElement('section');section.className='studio-guide-visual';
    const heading=document.createElement('h2');heading.textContent=modes[0];section.append(heading);
    const grid=document.createElement('div');grid.className='studio-guide-examples';
    const graphics=[
      '<svg viewBox="0 0 180 110" aria-hidden="true"><defs><pattern id="dots-'+article.dataset.guideLang+'" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="1.35" fill="currentColor"/></pattern></defs><rect x="25" y="12" width="130" height="86" rx="8"/><circle cx="90" cy="55" r="31" fill="url(#dots-'+article.dataset.guideLang+')" stroke="currentColor"/></svg>',
      '<svg viewBox="0 0 180 110" aria-hidden="true"><rect x="25" y="12" width="130" height="86" rx="8"/><path d="M55 77 C60 24 120 24 125 77 Z M70 76 C73 45 107 45 110 76" fill="none" stroke="currentColor" stroke-width="2"/><path d="M48 88H132" stroke="currentColor" stroke-dasharray="4 3"/></svg>'
    ];
    for(let i=0;i<2;i++){
      const card=document.createElement('div');card.className='studio-guide-example';
      const drawing=document.createElement('div');drawing.className='studio-guide-example-art';drawing.innerHTML=graphics[i];
      const title=document.createElement('strong');title.textContent=modes[1+i*2];
      const description=document.createElement('p');description.textContent=modes[2+i*2];
      card.append(drawing,title,description);grid.append(card);
    }
    const note=document.createElement('p');note.textContent=modes[5];section.append(grid,note);visual.after(section);
  }
}
