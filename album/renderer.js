(function(root){
  'use strict';
  const MAX=10,WIDTH=1080,HEIGHT=1920,TOP=348,BOTTOM=1804;
  const COLORS={pink:{label:'薄紅色',bg:'#f4dce2',card:'#fff8fa',border:'#d6aab7',mat:'#efcdd6',ink:'#63434d'},purple:{label:'藤色',bg:'#e6def3',card:'#fcfaff',border:'#c5b5db',mat:'#e0d5ee',ink:'#514464'},teal:{label:'浅葱色',bg:'#d1e9eb',card:'#f7fdfd',border:'#a2c9cc',mat:'#c5e1e4',ink:'#315960'},orange:{label:'橙色',bg:'#f7e0c5',card:'#fffaf4',border:'#e1b88f',mat:'#f2d2ae',ink:'#704b30'},white:{label:'白色',bg:'#ffffff',card:'#ffffff',border:'#d9d9d9',mat:'#f2f2f2',ink:'#414141'}};
  function slots(n){
    if(!Number.isInteger(n)||n<1||n>MAX)throw Error('写真は1〜10枚選択してください。');
    const cols=n<=2?1:2,rows=Math.ceil(n/cols),gap=20,w=cols===1?976:478,h=Math.floor((BOTTOM-TOP-(rows-1)*gap)/rows);
    return Array.from({length:n},(_,i)=>({x:52+(i%cols)*(w+gap),y:TOP+Math.floor(i/cols)*(h+gap),w,h}));
  }
  function lines(ctx,text,width){
    const result=[];let line='';
    for(const ch of String(text||'').replace(/\s+/g,' ')){if(line&&ctx.measureText(line+ch).width>width){result.push(line);line=ch;}else line+=ch;}
    if(line)result.push(line);return result;
  }
  function fit(ctx,s,size,min,width,font='sans-serif'){while(size>min){ctx.font=size+'px '+font;if(ctx.measureText(s).width<=width)break;size--;}return size;}
  async function render(data,env){
    const layout=slots(data.photos.length),canvas=env.canvas(WIDTH,HEIGHT),ctx=canvas.getContext('2d'),p=Object.hasOwn(COLORS,data.color)?COLORS[data.color]:COLORS.pink;
    const text=(s,x,y,size,color=p.ink,font='sans-serif',maxWidth)=>{ctx.fillStyle=color;ctx.font=size+'px '+font;if(maxWidth)ctx.fillText(s,x,y,maxWidth);else ctx.fillText(s,x,y);};
    try{
      ctx.fillStyle=p.bg;ctx.fillRect(0,0,WIDTH,HEIGHT);
      text('KYOTO · TRAVEL ALBUM',52,62,24);ctx.textAlign='right';text(data.date.replaceAll('-',' / '),1028,62,29);ctx.textAlign='left';
      const title=String(data.title||'旅のしるし').slice(0,24);text(title,52,136,fit(ctx,title,62,24,976,'serif'),p.ink,'serif',976);
      const places=String(data.place||'').split(/\r?\n/).filter(Boolean).slice(0,3);
      places.forEach((s,i)=>text(s,52,192+i*44,fit(ctx,s,36,22,976),p.ink,'sans-serif',976));
      for(let i=0;i<layout.length;i++){
        const photo=data.photos[i],{x,y,w,h}=layout[i],compact=layout.length>4,pad=compact?10:16;
        const memo=String(photo.memo||'').trim(),maxLines=compact?2:4,captionH=memo?(compact?68:156):0,iw=w-pad*2,ih=h-captionH-pad*2;
        ctx.fillStyle=p.card;ctx.fillRect(x,y,w,h);ctx.strokeStyle=p.border;ctx.lineWidth=2;ctx.strokeRect(x,y,w,h);
        const img=await env.image(photo);
        try{const a=img.naturalWidth||img.width,b=img.naturalHeight||img.height;if(!a||!b)throw Error('写真を読み込めませんでした。');const k=Math.min(iw/a,ih/b);ctx.fillStyle=p.mat;ctx.fillRect(x+pad,y+pad,iw,ih);ctx.drawImage(img,x+pad+(iw-a*k)/2,y+pad+(ih-b*k)/2,a*k,b*k);}finally{env.release?.(img);}
        if(memo){let size=compact?23:30;ctx.font=size+'px sans-serif';let memoLines=lines(ctx,memo,w-32);while(memoLines.length>maxLines&&size>12){size--;ctx.font=size+'px sans-serif';memoLines=lines(ctx,memo,w-32);}if(memoLines.length>maxLines){memoLines=memoLines.slice(0,maxLines);memoLines[maxLines-1]+='…';}memoLines.forEach((s,j)=>text(s,x+16,y+h-captionH+(compact?25:35)+j*(compact?26:34),size,p.ink,'sans-serif',w-32));}
      }
      text('旅のしるし · TRAVEL MEMORIES',52,1870,23);ctx.textAlign='right';text(data.photos.length+' PHOTOS',1028,1870,23);ctx.textAlign='left';return canvas;
    }catch(e){canvas.width=canvas.height=1;throw e;}
  }
  root.AlbumRenderer={MAX,WIDTH,HEIGHT,COLORS,slots,lines,render};
  if(typeof module!=='undefined')module.exports=root.AlbumRenderer;
})(typeof globalThis!=='undefined'?globalThis:window);