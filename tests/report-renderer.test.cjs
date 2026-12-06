const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require('../map/report-renderer.js');
const photos=Array.from({length:18},(_,i)=>({id:'p'+(i+1),point:i===2?null:[134,34]}));
test('all mode includes every photo, including photos without a location',()=>{
  const result=R.choose(photos,'all');assert.equal(result.length,18);assert.equal(result[2].point,null);assert.equal(result[14].number,15);
});
test('selected mode keeps daily order and original numbers, without a selection limit',()=>{
  const result=R.choose(photos,'selected',['p15','p3','p18','p1','p5','p5']);
  assert.deepEqual(result.map(p=>p.number),[1,3,5,15,18]);
  assert.throws(()=>R.choose(photos,'selected',[]));assert.equal(R.choose(photos,'selected',['p1','p2','p3','p4','p5','p6']).length,6);
  assert.equal(R.choose(photos,'selected',photos.map(p=>p.id)).length,18);
  const many=Array.from({length:500},(_,i)=>({id:'many'+i}));assert.equal(R.choose(many,'selected',many.map(p=>p.id)).length,500);
});
test('long all-photo images fit mobile canvas bounds without dropping cards',()=>{
  for(const count of [0,1,5,18,100,500,2000]){
    const l=R.layout(count);assert.ok(l.pixelHeight<=16000);assert.ok(l.pixelWidth*l.pixelHeight<=12000000);
    if(count)assert.ok(l.gridY+Math.floor((count-1)/2)*(l.cardH+l.gap)+l.cardH<l.height);
  }
});
test('render includes all selected photos and labels only supplied daily distance',async()=>{
  const texts=[],decoded=[];let released=0;
  const ctx=new Proxy({measureText:s=>({width:s.length*10}),fillText:s=>texts.push(s)},{get:(o,k)=>k in o?o[k]:()=>{}});
  const input={date:'2026-10-10',mode:'all',photos:R.choose(photos,'all').map(p=>({...p,blob:p.id,capturedAt:'2026-10-10T01:00:00Z'})),totalPhotos:18,mapCanvas:null,pins:[],hasRoute:false,distanceLabel:'未確定',routeNote:'ルート未保存'};
  await R.render(input,{createCanvas:()=>({getContext:()=>ctx}),decodeImage:async id=>{decoded.push(id);return {width:100,height:100};},releaseImage:()=>released++});
  assert.equal(decoded.length,18);assert.equal(released,18);assert.ok(texts.includes('未確定'));assert.ok(texts.some(s=>s.startsWith('写真 15')));assert.ok(texts.some(s=>s.includes('地点未設定')));
  assert.ok(texts.includes('撮影地点が未設定のため、地図はありません。'));
});

 test('map-free reports omit the map and its placeholder, keep distance and every selected photo, and compact the layout',async()=>{
  const texts=[],drawn=[],mapCanvas={tag:'map'};let released=0;
  const ctx=new Proxy({measureText:s=>({width:s.length*10}),fillText:s=>texts.push(s),drawImage:img=>drawn.push(img)},{get:(o,k)=>k in o?o[k]:()=>{}});
  const selected=R.choose(photos,'selected',['p3','p15']).map(p=>({...p,blob:p.id,capturedAt:'2026-10-10T01:00:00Z'}));
  const input={date:'2026-10-10',mode:'selected',photos:selected,totalPhotos:18,includeMap:false,mapCanvas,pins:[],hasRoute:true,distanceLabel:'5.2 km',routeNote:'保存済みルート'};
  let dimensions;await R.render(input,{createCanvas:(w,h)=>{dimensions=[w,h];return {getContext:()=>ctx};},decodeImage:async id=>({id,width:100,height:100}),releaseImage:()=>released++});
  assert.equal(drawn.length,2);assert.equal(released,2);assert.ok(!drawn.includes(mapCanvas));assert.ok(!texts.some(s=>s.includes('OpenStreetMap')||s.includes('地図はありません')));assert.ok(texts.includes('5.2 km'));assert.ok(texts.some(s=>s.startsWith('写真 15')));
  assert.ok(dimensions[1]<R.layout(2).pixelHeight);assert.equal(R.layout(2,false).mapH,0);
  for(const n of [0,1,18,500,2000]){const l=R.layout(n,false);assert.ok(l.pixelHeight<=16000&&l.pixelWidth*l.pixelHeight<=12000000);if(n)assert.ok(l.gridY+Math.floor((n-1)/2)*(l.cardH+l.gap)+l.cardH<l.height);}
});

test('raw map is color-corrected in the final output before pins and photos, once at actual pixel scale',async()=>{
  for(const count of [1,59]){
    const calls=[],mapCanvas={id:'map'},raw=[100,200,70,255],pixel=new Uint8ClampedArray(raw);
    const ctx=new Proxy({measureText:s=>({width:s.length*10}),drawImage(img){calls.push(['draw',img.id]);},getImageData(x,y,w,h){calls.push(['read',x,y,w,h]);return {data:pixel};},putImageData(p,x,y){calls.push(['write',x,y,[...p.data]]);},fillText(s){if(s==='7')calls.push(['pin']);}},{get:(o,k)=>k in o?o[k]:()=>{}});
    const photos=Array.from({length:count},(_,i)=>({id:'photo'+i,number:i+1,capturedAt:'2026-12-04T01:00Z'})),l=R.layout(count);
    await R.render({date:'2026-12-04',mode:'all',photos,totalPhotos:count,mapCanvas,pins:[{number:7,x:.5,y:.5}],distanceLabel:'未確定',routeNote:''},{createCanvas:()=>({getContext:()=>ctx}),decodeImage:async(_,p)=>({id:p.id,width:100,height:100})});
    const x=Math.floor(48*l.scale),y=Math.floor(l.mapY*l.scale);
    assert.deepEqual(calls.slice(0,4),[['draw','map'],['read',x,y,Math.ceil(1032*l.scale)-x,Math.ceil((l.mapY+l.mapH)*l.scale)-y],['write',x,y,[172,181,148,255]],['pin']]);
    assert.equal(calls.filter(c=>c[0]==='write').length,1);assert.equal(calls.filter(c=>c[0]==='draw'&&c[1].startsWith('photo')).length,count);
  }
});
test('map correction failure rejects output instead of returning a bright map',async()=>{
  const ctx=new Proxy({measureText:s=>({width:s.length*10}),getImageData(){throw Error('read failed');}},{get:(o,k)=>k in o?o[k]:()=>{}});
  let failed=false;try{await R.render({date:'2026-12-04',mode:'all',photos:[],mapCanvas:{},pins:[],distanceLabel:'未確定',routeNote:''},{createCanvas:()=>({getContext:()=>ctx})});}catch(e){failed=e.message==='read failed';}assert.ok(failed);
});
