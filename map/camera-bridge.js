(function(){
  'use strict';
  let latest, busy=false;
  const button=document.getElementById('recordOnMap');
  const status=document.getElementById('mapRecordStatus'),album=document.getElementById('recordOnAlbum');
  function begin(){
    const shot={id:crypto.randomUUID(),capturedAt:new Date().toISOString()};
    // One fresh location request per shutter press; no background tracking.
    shot.position=new Promise(resolve=>{
      if(!navigator.geolocation){resolve(null);return;}
      navigator.geolocation.getCurrentPosition(p=>{
        const point=[p.coords.longitude,p.coords.latitude];
        resolve(TravelCore.validPoint(point)?{point,accuracy:p.coords.accuracy,positionAt:new Date(p.timestamp).toISOString()}:null);
      },()=>resolve(null),{enableHighAccuracy:true,maximumAge:0,timeout:12000});
    });
    return shot;
  }
  function ready(blob,shot){latest={blob,shot};button.disabled=false;button.textContent='地図で記録する';status.textContent='';if(album){album.disabled=false;album.textContent='アルバムに追加（地図なし）';}}
  button.addEventListener('click',async()=>{
    if(!latest || busy)return;
    busy=true;button.disabled=true;status.textContent='撮影地点を確認しています…';
    const snapshot=latest;
    try{
      const loc=await snapshot.shot.position;
      await TravelStore.addPhoto({id:snapshot.shot.id,blob:snapshot.blob,capturedAt:snapshot.shot.capturedAt,point:loc?.point || null,accuracy:loc?.accuracy || null,positionAt:loc?.positionAt || null,title:'',source:'ar-camera',createdAt:new Date().toISOString()});
      const url=new URL('./map/',location.href);url.searchParams.set('photo',snapshot.shot.id);
      location.assign(url.href);
    }catch(e){status.textContent='保存できませんでした。空き容量とブラウザの保存設定をご確認ください。写真は「保存・共有」から保存できます。';button.disabled=false;}
    finally{busy=false;}
  });
  album?.addEventListener('click',async()=>{
    if(!latest||busy)return;
    const snapshot=latest;busy=true;album.disabled=true;button.disabled=true;status.textContent='アルバムに保存しています…';
    try{
      const loc=await snapshot.shot.position;
      await AlbumStore.add({id:snapshot.shot.id,date:TravelCore.day(snapshot.shot.capturedAt),capturedAt:snapshot.shot.capturedAt,point:loc?.point||null,memo:'',source:'ar-camera'},snapshot.blob);
      if(latest===snapshot){album.textContent='アルバムに追加済み';status.textContent='地図には登録せず、アルバムに保存しました。撮影を続けられます。';}
    }catch(e){if(latest===snapshot){album.disabled=false;status.textContent='アルバムに保存できませんでした。空き容量を確認してください。';}}
    finally{busy=false;button.disabled=false;if(latest!==snapshot)album.disabled=false;}
  });
  window.TravelCapture={begin,ready};
})();
