(() => {
  'use strict';
  const $=id=>document.getElementById(id),S=AlbumStore,R=AlbumRenderer,el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const japanDate=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  let all=[],dayPlaces=new Map(),selected=new Set(),used=new Set(),urls=[],resultBlob,resultUrl,loading=false,busy=false,locationBusy=false,locationLast=0,version=0,writes=Promise.resolve();
  const date=()=>$('date').value,daily=()=>all.filter(p=>p.date===date()).sort((a,b)=>(a.capturedAt||'').localeCompare(b.capturedAt||'')||a.id.localeCompare(b.id));
  const status=s=>$('status').textContent=s;
  function enqueue(fn){const p=writes.then(fn);writes=p.catch(e=>status('保存に失敗しました。'+(e.message||'')));return p;}
  function invalidate(){version++;if(resultUrl)URL.revokeObjectURL(resultUrl);resultUrl=null;resultBlob=null;$('result').hidden=true;$('preview').removeAttribute('src');}
  function controls(){
    $('count').textContent=selected.size+' / '+R.MAX+'枚選択中';
    const rest=daily().filter(p=>!used.has(p.id)&&!selected.has(p.id)).length;
    $('limit').textContent=selected.size===R.MAX&&rest>0?'上限'+R.MAX+'枚です。残り'+rest+'枚は保存後、次のアルバム画像を作成してください。':'';
    $('create').disabled=busy||loading||!selected.size||!date()||!$('place').value.trim();
    $('files').disabled=loading||busy;$('date').disabled=loading||busy;$('first').disabled=loading||busy;$('clear').disabled=loading||busy;$('place').disabled=busy;
    $('photoLocation').disabled=busy||locationBusy;$('currentLocation').disabled=busy||locationBusy;
    $('photos').querySelectorAll('input,textarea,button').forEach(n=>{n.disabled=loading||busy;});
    $('next').hidden=!daily().some(p=>!used.has(p.id)&&!selected.has(p.id));
  }
  function renderDays(){const list=$('days');list.replaceChildren();for(const d of [...new Set(all.map(p=>p.date))].sort().reverse()){const b=el('button',d);b.type='button';b.onclick=()=>{if(loading||busy)return;$('date').value=d;changeDay();};list.append(b);}}
  function renderPhotos(){
    urls.forEach(u=>URL.revokeObjectURL(u));urls=[];const list=$('photos');list.replaceChildren();
    const photos=daily();if(!photos.length)list.append(el('p','この日の写真はまだありません。'));
    for(const [i,p] of photos.entries()){
      const row=el('article');row.className='photo';const img=el('img');img.alt='写真 '+(i+1);img.loading='lazy';if(p.thumb){img.src=URL.createObjectURL(p.thumb);urls.push(img.src);}
      const body=el('div'),label=el('label'),check=el('input');check.type='checkbox';check.checked=selected.has(p.id);
      check.onchange=()=>{if(check.checked&&selected.size>=R.MAX){check.checked=false;$('limit').textContent='最大'+R.MAX+'枚です。残りは2枚目以降を作成してください。';return;}if(check.checked)selected.add(p.id);else selected.delete(p.id);invalidate();controls();};
      label.append(check,document.createTextNode('写真 '+(i+1)+(used.has(p.id)?'（作成済み）':'')));
      const memo=el('textarea');memo.maxLength=48;memo.placeholder='メモ（任意）';memo.value=p.memo||'';memo.setAttribute('aria-label','写真 '+(i+1)+' のメモ');
      memo.oninput=()=>{p.memo=memo.value;invalidate();enqueue(()=>S.patch(p.id,{memo:p.memo}));};
      const del=el('button','アルバムから削除');del.type='button';del.className='delete';del.onclick=async()=>{if(!confirm('アルバムからこの写真を削除しますか？端末や地図の写真は残ります。'))return;try{await writes;await S.remove(p.id);all=all.filter(x=>x.id!==p.id);selected.delete(p.id);used.delete(p.id);invalidate();renderDays();renderPhotos();}catch(e){status(e.message);}};
      body.append(label,memo,del);row.append(img,body);list.append(row);
    }controls();
  }
  function changeDay(){invalidate();selected=new Set();used=new Set();$('place').value=dayPlaces.get(date())||'';renderPhotos();status('');}
  function setPlace(value){const d=date(),v=value.slice(0,36);$('place').value=v;dayPlaces.set(d,v);invalidate();enqueue(()=>S.place(d,v));controls();}
  $('date').onchange=changeDay;$('place').oninput=()=>setPlace($('place').value);
  $('first').onclick=()=>{selected=new Set(daily().slice(0,R.MAX).map(p=>p.id));invalidate();renderPhotos();};
  $('clear').onclick=()=>{selected.clear();invalidate();renderPhotos();};
  $('files').onchange=async()=>{
    const files=[...$('files').files],fallback=date();if(!files.length)return;if(!fallback){$('importStatus').textContent='日付を選択してください。';$('files').value='';return;}
    if(files.length>5){$('importStatus').textContent='一度に追加できる写真は最大5枚です。5枚以下を選び直し、残りは次回追加してください。';$('files').value='';return;}
    loading=true;invalidate();controls();let ok=0,failed=[];
    try{
      for(const [i,file] of files.entries()){
        $('importStatus').textContent='読み取り・保存中 '+(i+1)+' / '+files.length;
        try{if(file.size>25*1024*1024)throw Error('25MB超');let md;try{md=await PhotoMetadata.read(file);}catch(_){md={};}const day=md.capturedAt?PhotoMetadata.japanInput(md.capturedAt).slice(0,10):fallback;
          await S.add({id:crypto.randomUUID(),date:day,capturedAt:md.capturedAt||null,point:md.point||null,memo:'',source:'import'},file);ok++;
        }catch(e){failed.push(file.name);}
      }
      all=await S.list();renderDays();renderPhotos();
      $('importStatus').textContent=ok+'枚を追加しました。'+(failed.length?'追加できなかった写真：'+failed.join('、'):'');
    }finally{loading=false;$('files').value='';controls();}
  };
  async function lookup(point,d){
    if(!point||!Array.isArray(point))throw Error('位置情報がありません。旅行場所を手動で入力してください。');
    if(Date.now()-locationLast<1100)throw Error('少し間隔を空けて再試行してください。');locationLast=Date.now();
    const url=new URL('https://nominatim.openstreetmap.org/reverse');url.search=new URLSearchParams({format:'jsonv2',lat:String(point[1]),lon:String(point[0]),zoom:'14','accept-language':'ja'});
    let name;
    try{const res=await fetch(url,{signal:AbortSignal.timeout(10000)});if(!res.ok)throw Error('lookup');const v=await res.json(),a=v.address||{};name=[a.city||a.town||a.village||a.county||a.state,a.suburb||a.city_district||a.neighbourhood].filter(Boolean).filter((x,i,ar)=>ar.indexOf(x)===i).join('・')||v.name;if(!name)throw Error('lookup');}
    catch(_){throw Error('地名を取得できませんでした。旅行場所を手動で入力してください。');}
    if(date()===d){setPlace(name);status('地名を取得しました（© OpenStreetMap contributors）。必要に応じて修正できます。');}
  }
  async function locate(work){if(locationBusy||busy)return;locationBusy=true;controls();try{await work(date());}catch(e){status(e.message||'位置情報を取得できませんでした。');}finally{locationBusy=false;controls();}}
  $('photoLocation').onclick=()=>locate(async d=>{const p=daily().find(p=>selected.has(p.id)&&p.point)||daily().find(p=>p.point);if(!p)throw Error('この日の写真に位置情報がありません。手動入力または現在地から取得してください。');await lookup(p.point,d);});
  $('currentLocation').onclick=()=>locate(async d=>{const p=await new Promise((resolve,reject)=>{if(!navigator.geolocation)return reject(Error('位置情報を利用できません。'));navigator.geolocation.getCurrentPosition(resolve,()=>reject(Error('現在地を取得できませんでした。手動入力してください。')),{timeout:12000,maximumAge:0});});await lookup([p.coords.longitude,p.coords.latitude],d);});
  $('create').onclick=async()=>{
    if(busy||loading||!selected.size||!$('place').value.trim())return;
    invalidate();const token=version,photos=daily().filter(p=>selected.has(p.id)),d=date(),place=$('place').value.trim();busy=true;controls();status('画像を作成しています…');let canvas;
    try{await writes;canvas=await R.render({date:d,place,photos},{canvas:(w,h)=>{const c=el('canvas');c.width=w;c.height=h;return c;},image:async p=>S.decode(await S.blob(p.id)),release:S.release});
      const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('画像を作成できませんでした。')),'image/png'));
      if(token!==version)return;resultBlob=blob;resultUrl=URL.createObjectURL(blob);$('preview').src=resultUrl;$('result').hidden=false;photos.forEach(p=>used.add(p.id));status('画像ができました。保存・共有から端末に保存してください。');$('result').scrollIntoView({behavior:'smooth'});
    }catch(e){status(e.message||'画像の作成に失敗しました。');}finally{if(canvas)canvas.width=canvas.height=1;busy=false;controls();}
  };
  $('save').onclick=async()=>{if(!resultBlob)return;const file=new File([resultBlob],'旅のしるし-アルバム-'+date()+'-'+Date.now()+'.png',{type:'image/png'});try{if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'旅のしるし アルバム'});return;}}catch(e){if(e.name==='AbortError')return;}const a=el('a');a.href=resultUrl;a.download=file.name;document.body.append(a);a.click();a.remove();};
  $('next').onclick=()=>{if(!confirm('現在の画像を端末に保存しましたか？次の写真を選択します。'))return;selected=new Set(daily().filter(p=>!used.has(p.id)).slice(0,R.MAX).map(p=>p.id));invalidate();renderPhotos();status('次の写真を選択しました。画像を作成してください。');$('photos').scrollIntoView({behavior:'smooth'});};
  (async()=>{try{$('date').value=japanDate();all=await S.list();dayPlaces=new Map((await S.days()).map(x=>[x.date,x.place]));renderDays();changeDay();}catch(e){status('アルバムを開けませんでした。'+(e.message||''));}})();
})();