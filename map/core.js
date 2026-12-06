(function (root) {
  'use strict';
  const colors = ['#796f53', '#4e7868', '#537c9b', '#8a6190', '#b47532'];
  // The live WebGL map and report map share one cartographic style.
  const MAP_TONE=Object.freeze({sepia:.65,saturate:.5,contrast:.91,brightness:1.01});
  const MAP_FILTER=Object.entries(MAP_TONE).map(([name,value])=>name+'('+value+')').join(' ');
  function mapStyle(){
    return {version:8,sources:{osm:{type:'raster',tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],tileSize:256,maxzoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'}},layers:[{id:'paper-map',type:'raster',source:'osm',paint:{'raster-saturation':-.5,'raster-contrast':-.08}}]};
  }
  function mapRouteLayers(prefix,source){
    return [
      {id:prefix+'-halo',type:'line',source,paint:{'line-color':'#fff9e9','line-width':7,'line-opacity':.85}},
      {id:prefix+'-road',type:'line',source,filter:['==',['get','kind'],'road'],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#466452','line-width':4}},
      {id:prefix+'-manual',type:'line',source,filter:['!=',['get','kind'],'road'],paint:{'line-color':'#a87d3d','line-width':3,'line-dasharray':[2,2]}}
    ];
  }
  // CSS filters affect display, not WebGL canvas pixels. Bake the equivalent
  // sRGB filter matrices into an export snapshot, including on iOS Safari
  // where CanvasRenderingContext2D.filter is not consistently available.
  function applyMapTone(rgba){
    const {sepia:s,saturate:t,contrast:c,brightness:b}=MAP_TONE;
    const clamp=x=>Math.max(0,Math.min(255,x));
    const sr=1-s+s*.393,sg=1-s+s*.686,sb=1-s+s*.131;
    const rr=s*.769,rb=s*.189,gr=s*.349,gb=s*.168,br=s*.272,bg=s*.534;
    for(let i=0;i<rgba.length;i+=4){
      const r=rgba[i],g=rgba[i+1],v=rgba[i+2];
      const x=clamp(sr*r+rr*g+rb*v),y=clamp(gr*r+sg*g+gb*v),z=clamp(br*r+bg*g+sb*v);
      const l=.213*x+.715*y+.072*z;
      rgba[i]=clamp(clamp((l+t*(x-l)-127.5)*c+127.5)*b);
      rgba[i+1]=clamp(clamp((l+t*(y-l)-127.5)*c+127.5)*b);
      rgba[i+2]=clamp(clamp((l+t*(z-l)-127.5)*c+127.5)*b);
    }
    return rgba;
  }
  function day(iso) {
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) throw new Error('撮影日時が正しくありません。');
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  }
  function validPoint(p) { return Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 85; }
  function distance(a, b) {
    if (!validPoint(a) || !validPoint(b)) throw new Error('位置情報が正しくありません。');
    const rad = Math.PI / 180, dlat = (b[1] - a[1]) * rad, dlon = (b[0] - a[0]) * rad;
    const h = Math.sin(dlat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dlon / 2) ** 2;
    return 6371008.8 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
  }
  const length = points => points.slice(1).reduce((s, p, i) => s + distance(points[i], p), 0);
  const dailyPhotos = (photos, date) => photos.filter(p => day(p.capturedAt) === date).sort((a,b) => new Date(a.capturedAt) - new Date(b.capturedAt) || a.id.localeCompare(b.id));
  const totalDistance = routes => routes.filter(r => r.confirmed === true).reduce((sum,r) => sum + r.segments.reduce((s, seg) => s + length(seg.coordinates), 0), 0);
  function pinColor(mode, count, meters) {
    const limits = mode === 'distance' ? [5000, 20000, 50000, 100000] : [5, 15, 30, 60];
    const n = mode === 'distance' ? meters : count;
    return colors[limits.filter(x => n >= x).length];
  }
  const formatDistance = meters => meters < 1000 ? Math.round(meters) + ' m' : (meters / 1000).toFixed(1) + ' km';
  // Initial suggestions only: compare adjacent photo pins, not estimated road travel time.
  function initialMode(a,b) {
    if (!validPoint(a?.point) || !validPoint(b?.point) || !a.capturedAt || !b.capturedAt) return 'car';
    const elapsed = Date.parse(b.capturedAt) - Date.parse(a.capturedAt);
    return Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= 5*60*1000 && distance(a.point,b.point) <= 1000 ? 'foot' : 'car';
  }
  function draftFromPhotos(photos, date, mode) {
    const pinned = dailyPhotos(photos,date).filter(p=>validPoint(p.point));
    const points = pinned.map((p,i)=>({id:p.id,photoId:p.id,point:[...p.point],label:p.title || new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit'}).format(new Date(p.capturedAt)) + ' の写真', mode:mode || initialMode(p,pinned[i+1])}));
    return { date, confirmed:false, updatedAt:new Date().toISOString(), points, segments:[] };
  }
  function straightSegments(points) { return points.slice(1).map((p,i)=>({mode:points[i].mode || 'car',kind:'straight',coordinates:[[...points[i].point],[...p.point]]})); }
  function validateRoute(r) {
    if (!r || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || day(r.date+'T12:00:00+09:00')!==r.date || !Array.isArray(r.points) || r.points.length < 2 || r.points.length > 300 || !Array.isArray(r.segments) || r.segments.length !== r.points.length - 1) throw new Error('ルートの形式が正しくありません。');
    for (const p of r.points) if (!validPoint(p.point) || typeof p.id !== 'string' || typeof p.label !== 'string' || !['foot','car','transit','manual'].includes(p.mode)) throw new Error('経由地点の形式が正しくありません。');
    for (const [i,s] of r.segments.entries()) {
      if (!['road','straight','manual'].includes(s.kind) || !['foot','car','transit','manual'].includes(s.mode) || !Array.isArray(s.coordinates) || s.coordinates.length<2 || s.coordinates.length>100000 || !s.coordinates.every(validPoint)) throw new Error('経路の形式が正しくありません。');
      if(distance(s.coordinates[0],r.points[i].point)>1000 || distance(s.coordinates.at(-1),r.points[i+1].point)>1000) throw new Error('経路と経由地点が一致しません。');
    }
    return r;
  }
  const api = { colors, MAP_TONE, MAP_FILTER, mapStyle, mapRouteLayers, applyMapTone, day, validPoint, distance, length, dailyPhotos, totalDistance, pinColor, formatDistance, initialMode, draftFromPhotos, straightSegments, validateRoute };
  root.TravelCore = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
