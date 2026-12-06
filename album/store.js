(() => {
  'use strict';
  let dbPromise;const imageUrls=new WeakMap();
  function open(){
    if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
      const r=indexedDB.open('kyoto-independent-album-v1',1);
      r.onupgradeneeded=()=>{const db=r.result;db.createObjectStore('photos',{keyPath:'id'});db.createObjectStore('images',{keyPath:'id'});db.createObjectStore('days',{keyPath:'date'});};
      r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
    }).catch(e=>{dbPromise=null;throw e;});
    return dbPromise;
  }
  async function tx(names,mode,run){
    const db=await open();
    return new Promise((resolve,reject)=>{
      const t=db.transaction(names,mode);let result;
      t.oncomplete=()=>resolve(result);t.onerror=()=>reject(t.error||new Error('保存に失敗しました。'));t.onabort=()=>reject(t.error||new Error('保存が中断されました。'));
      try{run(t,v=>result=v);}catch(e){t.abort();reject(e);}
    });
  }
  function get(store,id){return tx([store],'readonly',(t,set)=>{const r=t.objectStore(store).get(id);r.onsuccess=()=>set(r.result);});}
  function all(store){return tx([store],'readonly',(t,set)=>{const r=t.objectStore(store).getAll();r.onsuccess=()=>set(r.result);});}
  async function decode(blob){
    if(typeof createImageBitmap==='function'){try{return await createImageBitmap(blob);}catch(_){}}
    if(!blob)throw Error('写真データが見つかりません。');
    const url=URL.createObjectURL(blob),img=new Image();
    try{await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('画像を表示できません。JPEGまたはPNG形式でお試しください。'));img.src=url;});imageUrls.set(img,url);return img;}catch(e){URL.revokeObjectURL(url);throw e;}
  }
  function release(img){if(img.close)img.close();else{img.removeAttribute('src');const url=imageUrls.get(img);if(url){URL.revokeObjectURL(url);imageUrls.delete(img);}}}
  async function thumbnail(blob){
    const img=await decode(blob),canvas=document.createElement('canvas');
    try{const w=img.width||img.naturalWidth,h=img.height||img.naturalHeight,k=Math.min(1,240/Math.max(w,h));canvas.width=Math.max(1,Math.round(w*k));canvas.height=Math.max(1,Math.round(h*k));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);return await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('写真を読み込めませんでした。')),'image/jpeg',.8));}
    finally{release(img);canvas.width=canvas.height=1;}
  }
  async function add(photo,blob){
    const existing=await get('photos',photo.id);if(existing)return existing;
    const thumb=await thumbnail(blob),record={...photo,thumb};
    return tx(['photos','images'],'readwrite',(t,set)=>{const p=t.objectStore('photos'),r=p.get(photo.id);r.onsuccess=()=>{if(!r.result){p.add(record);t.objectStore('images').add({id:photo.id,blob});set(record);}else set(r.result);};});
  }
  function patch(id,fields){return tx(['photos'],'readwrite',t=>{const s=t.objectStore('photos'),r=s.get(id);r.onsuccess=()=>{if(r.result)s.put({...r.result,...fields});};});}
  function remove(id){return tx(['photos','images'],'readwrite',t=>{t.objectStore('photos').delete(id);t.objectStore('images').delete(id);});}
  function place(date,value){return tx(['days'],'readwrite',t=>t.objectStore('days').put({date,place:value}));}
  function saveDay(settings){return tx(['days'],'readwrite',t=>t.objectStore('days').put(settings));}
  window.AlbumStore={open,add,patch,remove,place,saveDay,list:()=>all('photos'),days:()=>all('days'),blob:async id=>(await get('images',id))?.blob,decode,release};
})();