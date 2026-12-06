(() => {
  'use strict';
  const $=id=>document.getElementById(id),S=AlbumStore,R=AlbumRenderer,el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const japanDate=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  let all=[],days=new Map(),selected=new Set(),used=new Set(),urls=[],resultBlob,resultUrl,renderedIds=[],loading=true,busy=false,version=0,writes=Promise.resolve(),color='white';
  const date=()=>$('date').value,daily=()=>all.filter(p=>p.date===date()).sort((a,b)=>(a.capturedAt||'').localeCompare(b.capturedAt||'')||a.id.localeCompare(b.id));
  const chosen=()=>[...selected].map(id=>all.find(p=>p.id===id&&p.date===date())).filter(Boolean);
  const status=s=>$('status').textContent=s;
  function enqueue(fn){const p=writes.then(fn);writes=p.catch(e=>status('保存に失敗しました。'+(e.message||'')));return p;}
  function invalidate(){version++;if(resultUrl)URL.revokeObjectURL(resultUrl);resultUrl=null;resultBlob=null;renderedIds=[];$('result').hidden=true;$('preview').removeAttribute('src');$('save').disabled=true;}
  function controls(){
    const locked=loading||busy,remaining=R.MAX-selected.size;
    $('count').textContent=selected.size+' / '+R.MAX+'枚選択中';
    $('subtitleCount').textContent=$('subtitle').value.length+' / 24文字';
    const weatherSelected=Object.hasOwn(R.WEATHER,$('weather').value);
    $('weatherComments').hidden=!weatherSelected;
    for(const id of ['weatherComment1','weatherComment2'])$(id).disabled=locked||!weatherSelected;
    $('pick').textContent=remaining>0?'端末から写真を選択（あと'+remaining+'枚）':'10枚選択済み';
    $('limit').textContent=remaining===0?'上限10枚です。追加するには選択を解除するか、次のアルバムを作成してください。':'';
    $('create').disabled=locked||!selected.size||!date()||!$('place').value.trim();
    $('save').disabled=locked||!resultBlob;
    for(const id of ['date','place','subtitle','weather','first','clear','colorToggle'])$(id).disabled=locked;
    $('files').disabled=$('pick').disabled=locked||remaining<=0||!date();
    $('colors').querySelectorAll('button').forEach(n=>n.disabled=locked);
    $('photos').querySelectorAll('input,button').forEach(n=>n.disabled=locked);
    $('photos').querySelectorAll('textarea').forEach(n=>n.disabled=locked||!selected.has(n.dataset.photoId));
    $('next').hidden=!resultBlob||!daily().some(p=>!used.has(p.id)&&!renderedIds.includes(p.id));
    $('next').disabled=locked;
  }
  function renderDays(){const list=$('days');list.replaceChildren();for(const d of [...new Set([...all.map(p=>p.date),...days.keys()])].sort().reverse()){const b=el('button',d);b.type='button';b.onclick=()=>{if(loading||busy)return;$('date').value=d;changeDay();};list.append(b);}}
  function renderPhotos(){
    urls.forEach(u=>URL.revokeObjectURL(u));urls=[];const list=$('photos');list.replaceChildren();
    const active=chosen(),rest=daily().filter(p=>!selected.has(p.id));
    if(!active.length&&!rest.length)list.append(el('p','まだ写真がありません。上のボタンから追加してください。'));
    if(active.length)list.append(el('h3','掲載する写真'));
    for(const [i,p] of [...active,...rest].entries()){
      if(i===active.length&&rest.length)list.append(el('h3','この日のほかの写真'));
      const row=el('article');row.className='photo';const img=el('img');img.alt='写真 '+(i+1);img.loading='lazy';if(p.thumb){img.src=URL.createObjectURL(p.thumb);urls.push(img.src);}
      const body=el('div'),label=el('label'),check=el('input');check.type='checkbox';check.checked=selected.has(p.id);
      check.onchange=()=>{if(check.checked&&selected.size>=R.MAX){check.checked=false;$('limit').textContent='最大10枚です。別の写真の選択を解除してください。';return;}if(check.checked)selected.add(p.id);else selected.delete(p.id);invalidate();renderPhotos();};
      label.append(check,document.createTextNode('写真 '+(i+1)+(used.has(p.id)?'（作成済み）':'')));
      const memo=el('textarea');memo.maxLength=20;memo.placeholder='メモ（任意・20文字）';memo.value=p.memo||'';memo.dataset.photoId=p.id;memo.setAttribute('aria-label','写真 '+(i+1)+' のメモ');
      const meter=el('small',(p.memo||'').length+' / 20文字');meter.className='memo-meter';
      memo.oninput=()=>{const value=memo.value.slice(0,20);p.memo=value;meter.textContent=value.length+' / 20文字';invalidate();enqueue(()=>S.patch(p.id,{memo:value}));controls();};
      const del=el('button','アルバムから削除');del.type='button';del.className='delete';del.onclick=async()=>{if(!confirm('アルバムからこの写真を削除しますか？端末や地図の写真は残ります。'))return;loading=true;controls();try{await writes;await S.remove(p.id);all=all.filter(x=>x.id!==p.id);selected.delete(p.id);used.delete(p.id);invalidate();renderDays();renderPhotos();}catch(e){status(e.message);}finally{loading=false;controls();}};
      body.append(label,memo,meter,del);row.append(img,body);list.append(row);
    }controls();
  }
  function renderColors(){
    const list=$('colors');list.replaceChildren();
    for(const [key,palette] of Object.entries(R.COLORS)){const b=el('button');b.type='button';b.className='color-option';b.setAttribute('aria-pressed',String(key===color));const sw=el('span');sw.className='swatch';sw.style.background=palette.bg;b.append(sw,el('span',palette.label));b.onclick=()=>{color=key;saveSettings();renderColors();controls();};list.append(b);}
    $('currentSwatch').style.background=R.COLORS[color].bg;$('currentColor').textContent=R.COLORS[color].label;
  }
  function saveSettings(){
    const d=date();if(!d)return;
    const settings={...days.get(d),date:d,place:$('place').value.trim(),subtitle:$('subtitle').value.trim(),weather:$('weather').value,weatherComments:[$('weatherComment1').value.trim(),$('weatherComment2').value.trim()],color};
    days.set(d,settings);invalidate();enqueue(()=>S.saveDay(settings));controls();
  }
  function changeDay(){
    invalidate();used=new Set();const settings=days.get(date())||{};
    $('subtitle').value=String(settings.subtitle||'').slice(0,24);$('weather').value=Object.hasOwn(R.WEATHER,settings.weather)?settings.weather:'';
    const comments=Array.isArray(settings.weatherComments)?settings.weatherComments:[];
    $('weatherComment1').value=String(comments[0]||'').slice(0,18);$('weatherComment2').value=String(comments[1]||'').slice(0,18);
    $('place').value=String(settings.place||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean).join('／');
    color=Object.hasOwn(R.COLORS,settings.color)?settings.color:'white';selected=new Set(daily().slice(0,R.MAX).map(p=>p.id));$('importStatus').textContent='';status('');renderColors();renderPhotos();
  }
  $('date').onchange=changeDay;$('place').oninput=saveSettings;$('subtitle').oninput=saveSettings;$('weather').onchange=saveSettings;$('weatherComment1').oninput=saveSettings;$('weatherComment2').oninput=saveSettings;
  $('colorToggle').onclick=()=>{const expanded=$('colors').hidden;$('colors').hidden=!expanded;$('colorToggle').setAttribute('aria-expanded',String(expanded));};
  $('first').onclick=()=>{selected=new Set(daily().slice(0,R.MAX).map(p=>p.id));invalidate();renderPhotos();};
  $('clear').onclick=()=>{selected.clear();invalidate();renderPhotos();};
  $('pick').onclick=()=>{if(!loading&&!busy&&selected.size<R.MAX)$('files').click();};
  $('files').onchange=async()=>{
    const files=Array.from($('files').files||[]),d=date();if(!files.length)return;
    $('files').value='';
    if(loading||busy)return;if(!d){$('importStatus').textContent='日付を選択してください。';return;}
    const remaining=R.MAX-selected.size;if(files.length>remaining){$('importStatus').textContent='あと'+remaining+'枚まで追加できます。枚数を減らして選び直してください。';return;}
    loading=true;invalidate();controls();let ok=0;const failed=[];
    try{
      for(const [i,file] of files.entries()){
        $('importStatus').textContent='写真を追加中 '+(i+1)+' / '+files.length;
        try{
          if(file.size>25*1024*1024)throw Error('25MBを超えています');
          let md={};try{md=await PhotoMetadata.read(file)||{};}catch(_){}
          const id=crypto.randomUUID(),photo={id,date:d,capturedAt:md.capturedAt||null,point:md.point||null,memo:'',source:'import'};
          const saved=await S.add(photo,file);all.push(saved);selected.add(id);ok++;
          renderPhotos();
        }catch(e){failed.push(file.name+'（'+(e.message||'読み込み失敗')+'）');}
      }
      renderDays();
      $('importStatus').textContent=ok+'枚を追加・選択しました。'+(failed.length?' 追加できなかった写真：'+failed.join('、'):'');
    }catch(e){$('importStatus').textContent='写真の追加中にエラーが発生しました。'+(e.message||'');}
    finally{loading=false;renderPhotos();}
  };
  $('create').onclick=async()=>{
    if(loading||busy||$('create').disabled)return;
    invalidate();const token=version,photos=chosen(),d=date(),place=$('place').value.trim();busy=true;controls();status('プレビューを作成しています…');let canvas;
    try{await writes;canvas=await R.render({date:d,place,subtitle:$('subtitle').value.trim(),weather:$('weather').value,weatherComments:[$('weatherComment1').value.trim(),$('weatherComment2').value.trim()],color,photos},{canvas:(w,h)=>{const c=el('canvas');c.width=w;c.height=h;return c;},image:async p=>S.decode(await S.blob(p.id)),release:S.release});
      const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('画像を作成できませんでした。')),'image/png'));
      if(token!==version)return;resultBlob=blob;resultUrl=URL.createObjectURL(blob);renderedIds=photos.map(p=>p.id);$('preview').src=resultUrl;$('result').hidden=false;status('プレビューができました。確認して下の保存ボタンを押してください。');$('result').scrollIntoView({behavior:'smooth'});
    }catch(e){status(e.message||'画像の作成に失敗しました。');}finally{if(canvas)canvas.width=canvas.height=1;busy=false;controls();}
  };
  $('save').onclick=async()=>{if(!resultBlob||busy)return;const ids=[...renderedIds],file=new File([resultBlob],'旅のしるし-アルバム-'+date()+'-'+Date.now()+'.png',{type:'image/png'});try{if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'旅のしるし アルバム'});ids.forEach(id=>used.add(id));return;}}catch(e){if(e.name==='AbortError')return;}const a=el('a');a.href=resultUrl;a.download=file.name;document.body.append(a);a.click();a.remove();ids.forEach(id=>used.add(id));};
  $('next').onclick=()=>{if(!confirm('現在の画像を端末に保存しましたか？次の写真を選択します。'))return;renderedIds.forEach(id=>used.add(id));selected=new Set(daily().filter(p=>!used.has(p.id)).slice(0,R.MAX).map(p=>p.id));invalidate();renderPhotos();status('次の写真を選択しました。プレビューを作成してください。');$('photos').scrollIntoView({behavior:'smooth'});};
  (async()=>{try{$('date').value=japanDate();controls();all=await S.list();days=new Map((await S.days()).map(x=>[x.date,x]));renderDays();changeDay();}catch(e){status('アルバムを開けませんでした。'+(e.message||''));}finally{loading=false;controls();}})();
})();