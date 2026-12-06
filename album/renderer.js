(function(root){
  'use strict';
  const MAX=8,WIDTH=1080,HEIGHT=1920;
  function slots(n){if(!Number.isInteger(n)||n<1||n>MAX)throw Error('写真は1〜8枚選択してください。');
    if(n===1)return [{x:52,y:292,w:976,h:1512}];
    if(n===2)return [0,1].map(i=>({x:52,y:292+i*756,w:976,h:724}));
    if(n<=4)return Array.from({length:n},(_,i)=>({x:52+i%2*500,y:292+Math.floor(i/2)*756,w:476,h:724}));
    const rows=Math.ceil(n/2),gap=20,h=Math.floor((1512-(rows-1)*gap)/rows);
    return Array.from({length:n},(_,i)=>({x:52+i%2*500,y:292+Math.floor(i/2)*(h+gap),w:476,h}));
  }
  function lines(ctx,text,width){
    const result=[];let line='';
    for(const ch of String(text||'').replace(/\s+/g,' ')){if(line&&ctx.measureText(line+ch).width>width){result.push(line);line=ch;}else line+=ch;}
    if(line)result.push(line);return result;
  }
  async function render(data,env){
    const layout=slots(data.photos.length),canvas=env.canvas(WIDTH,HEIGHT),ctx=canvas.getContext('2d');
    const text=(s,x,y,size,color='#3e453b',font='sans-serif')=>{ctx.fillStyle=color;ctx.font=size+'px '+font;ctx.fillText(s,x,y);};
    ctx.fillStyle='#f7f2e7';ctx.fillRect(0,0,WIDTH,HEIGHT);
    text('KYOTO · TRAVEL ALBUM',52,72,25,'#817c69');text('旅のしるし',52,151,58,'#35493f','serif');
    ctx.textAlign='right';text(data.date.replaceAll('-',' / '),1028,145,35);ctx.textAlign='left';
    ctx.font='44px serif';const placeLines=lines(ctx,data.place,976);
    placeLines.slice(0,2).forEach((s,i)=>text(s,52,218+i*47,44,'#35493f','serif'));
    for(let i=0;i<layout.length;i++){
      const p=data.photos[i],{x,y,w,h}=layout[i];
      ctx.fillStyle='#fffdf8';ctx.fillRect(x,y,w,h);ctx.strokeStyle='#d9cfbc';ctx.lineWidth=2;ctx.strokeRect(x,y,w,h);
      const img=await env.image(p),compact=layout.length>4,pad=compact?12:16,captionH=compact?108:184,iw=w-pad*2,ih=h-captionH-pad*2;
      try{const a=img.naturalWidth||img.width,b=img.naturalHeight||img.height;if(!a||!b)throw Error('写真を読み込めませんでした。');const k=Math.min(iw/a,ih/b);ctx.fillStyle='#eee7da';ctx.fillRect(x+pad,y+pad,iw,ih);ctx.drawImage(img,x+pad+(iw-a*k)/2,y+pad+(ih-b*k)/2,a*k,b*k);}finally{env.release?.(img);}
      const maxLines=compact?3:4;let size=compact?24:30;ctx.font=size+'px sans-serif';let memoLines=lines(ctx,p.memo,w-44);
      while(memoLines.length>maxLines&&size>16){size--;ctx.font=size+'px sans-serif';memoLines=lines(ctx,p.memo,w-44);}
      memoLines.slice(0,maxLines).forEach((s,j)=>text(s,x+22,y+h-captionH+(compact?26:43)+j*(compact?26:36),size));
    }
    text('TRAVEL MEMORIES',52,1870,23,'#817c69');ctx.textAlign='right';text(data.photos.length+' PHOTOS',1028,1870,23,'#817c69');ctx.textAlign='left';
    return canvas;
  }
  root.AlbumRenderer={MAX,WIDTH,HEIGHT,slots,lines,render};
  if(typeof module!=='undefined')module.exports=root.AlbumRenderer;
})(typeof globalThis!=='undefined'?globalThis:window);