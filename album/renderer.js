(function(root){
  'use strict';
  const MAX=10,WIDTH=1080,HEIGHT=1920,TOP=322,BOTTOM=1788,MARGIN=48,GAP=16;
  const MINCHO='"Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP","Noto Serif JP","MS PMincho",serif';
  const GOTHIC='"Hiragino Sans","Yu Gothic","Noto Sans CJK JP",sans-serif';
  const SUBTITLE='"Hiragino Sans W3","Hiragino Sans","Yu Gothic","Noto Sans CJK JP",sans-serif';
  const LATIN='Georgia,"Times New Roman",serif';
  const COLORS={pink:{label:'薄紅色',bg:'#f4dce2',ink:'#59474b',muted:'#826c71',mat:'#ead1d7'},purple:{label:'藤色',bg:'#e6def3',ink:'#4e4659',muted:'#766d82',mat:'#dad1e7'},teal:{label:'浅葱色',bg:'#d1e9eb',ink:'#38565a',muted:'#607f82',mat:'#c4dfe1'},orange:{label:'橙色',bg:'#f7e0c5',ink:'#624e3e',muted:'#876f5d',mat:'#ebd2b9'},white:{label:'白色',bg:'#faf7f0',ink:'#454b38',muted:'#777b6b',mat:'#e9e5dd'}};
  const WEATHER={sunny:'晴れ',partly:'晴れ時々曇り',cloudy:'曇り',rain:'雨',cloudRain:'曇り時々雨',snow:'雪'};
  function weatherIcon(ctx,key,x,y,ink,bg){
    if(!Object.hasOwn(WEATHER,key))return false;
    ctx.save();ctx.translate(x,y);ctx.strokeStyle=ink;ctx.fillStyle=bg;ctx.lineWidth=2;ctx.lineCap='round';ctx.lineJoin='round';
    const line=(x1,y1,x2,y2)=>{ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();};
    const sun=(cx,cy,r)=>{ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.stroke();for(let i=0;i<8;i++){const t=i*Math.PI/4;line(cx+Math.cos(t)*(r+4),cy+Math.sin(t)*(r+4),cx+Math.cos(t)*(r+9),cy+Math.sin(t)*(r+9));}};
    const cloud=(cx,cy)=>{ctx.beginPath();ctx.moveTo(cx-15,cy+7);ctx.bezierCurveTo(cx-26,cy+7,cx-25,cy-8,cx-15,cy-8);ctx.bezierCurveTo(cx-14,cy-23,cx+8,cy-23,cx+10,cy-8);ctx.bezierCurveTo(cx+25,cy-10,cx+27,cy+7,cx+15,cy+7);ctx.closePath();ctx.fill();ctx.stroke();};
    if(key==='sunny')sun(0,0,11);
    if(key==='partly'){sun(-12,-7,8);cloud(7,4);}
    if(key==='cloudy')cloud(0,3);
    if(key==='rain'||key==='cloudRain'){if(key==='cloudRain')cloud(-5,-9);else cloud(0,-9);for(const dx of [-10,0,10])line(dx+2,5,dx-3,15);}
    if(key==='snow'){for(let i=0;i<6;i++){const t=i*Math.PI/3,ux=Math.cos(t),uy=Math.sin(t),vx=-uy,vy=ux;line(0,0,18*ux,18*uy);line(11*ux,11*uy,6*ux+5*vx,6*uy+5*vy);line(11*ux,11*uy,6*ux-5*vx,6*uy-5*vy);}}
    ctx.restore();return true;
  }
  const ROWS={1:[1],2:[1,1],3:[1,2],4:[2,2],5:[2,1,2],6:[2,2,2],7:[2,3,2],8:[2,2,2,2],9:[3,3,3],10:[2,3,3,2]};
  function slots(n){
    if(!Number.isInteger(n)||n<1||n>MAX)throw Error('写真は1〜10枚選択してください。');
    const rows=ROWS[n],inner=WIDTH-2*MARGIN,h=Math.floor((BOTTOM-TOP-(rows.length-1)*GAP)/rows.length);
    return rows.flatMap((count,r)=>Array.from({length:count},(_,i)=>{
      const w=Math.floor((inner-(count-1)*GAP)/count);
      return {x:MARGIN+i*(w+GAP),y:TOP+r*(h+GAP),w,h};
    }));
  }
  function lines(ctx,text,width){
    const out=[];let line='';
    for(const ch of String(text||'').replace(/\s+/g,' ')){if(line&&ctx.measureText(line+ch).width>width){out.push(line);line=ch;}else line+=ch;}
    if(line)out.push(line);return out;
  }
  function fit(ctx,s,size,min,width,font){while(size>min){ctx.font=size+'px '+font;if(ctx.measureText(s).width<=width)break;size--;}return size;}
  function formatDate(s){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));return m?m[1]+'年'+Number(m[2])+'月'+Number(m[3])+'日':String(s||'');}
  async function render(data,env){
    const layout=slots(data.photos.length),canvas=env.canvas(WIDTH,HEIGHT),ctx=canvas.getContext('2d'),p=Object.hasOwn(COLORS,data.color)?COLORS[data.color]:COLORS.white;
    const text=(s,x,y,size,font=MINCHO,color=p.ink,maxWidth)=>{ctx.fillStyle=color;ctx.font=size+'px '+font;if(maxWidth)ctx.fillText(s,x,y,maxWidth);else ctx.fillText(s,x,y);};
    const rule=(x1,y1,x2,y2)=>{ctx.strokeStyle=p.ink;ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();};
    try{
      ctx.fillStyle=p.bg;ctx.fillRect(0,0,WIDTH,HEIGHT);
      ctx.textAlign='left';ctx.textBaseline='alphabetic';
      text('KYOTO · TRAVEL JOURNAL',64,78,25,LATIN,p.ink,475);
      text('旅のしるし',60,204,96,MINCHO,p.ink,510);
      const subtitle=String(data.subtitle||'').replace(/\s+/g,' ').trim().slice(0,24);
      if(subtitle)text(subtitle,64,253,fit(ctx,subtitle,24,15,510,SUBTITLE),SUBTITLE,p.ink,510);
      rule(64,subtitle?286:264,132,subtitle?286:264);rule(606,74,606,272);
      const date=formatDate(data.date),place=String(data.place||'').replace(/\r?\n/g,'／').trim(),metaX=665,metaW=367;
      ctx.strokeStyle=p.ink;ctx.lineWidth=2.4;
      ctx.strokeRect(628,100,25,23);rule(628,107,653,107);rule(634,95,634,103);rule(647,95,647,103);
      text(date,metaX,125,fit(ctx,date,35,20,metaW,MINCHO),MINCHO,p.ink,metaW);
      const hasWeather=weatherIcon(ctx,data.weather,683,171,p.ink,p.bg);
      if(hasWeather){
        const notes=(Array.isArray(data.weatherComments)?data.weatherComments:[]).slice(0,2).map(s=>String(s||'').replace(/\s+/g,' ').trim().slice(0,18));
        const visible=notes.filter(Boolean),size=visible.reduce((v,s)=>Math.min(v,fit(ctx,s,20,13,312,SUBTITLE)),20);
        visible.forEach((s,i)=>text(s,720,visible.length===1?178:166+i*25,size,SUBTITLE,p.muted,312));
      }
      const dy=hasWeather?43:0;
      ctx.beginPath();ctx.moveTo(640.5,217+dy);ctx.bezierCurveTo(634,208+dy,628,201+dy,628,193+dy);ctx.bezierCurveTo(628,176+dy,653,176+dy,653,193+dy);ctx.bezierCurveTo(653,201+dy,647,208+dy,640.5,217+dy);ctx.stroke();ctx.beginPath();ctx.arc(640.5,193+dy,4,0,Math.PI*2);ctx.stroke();
      text(place,metaX,208+dy,fit(ctx,place,34,17,metaW,MINCHO),MINCHO,p.ink,metaW);
      for(let i=0;i<layout.length;i++){
        const photo=data.photos[i],{x,y,w,h}=layout[i],memo=String(photo.memo||'').trim(),captionH=memo?58:0,ih=h-captionH;
        const img=await env.image(photo);
        try{
          const a=img.naturalWidth||img.width,b=img.naturalHeight||img.height;if(!a||!b)throw Error('写真を読み込めませんでした。');
          const k=Math.min(w/a,ih/b);ctx.fillStyle=p.mat;ctx.fillRect(x,y,w,ih);ctx.drawImage(img,x+(w-a*k)/2,y+(ih-b*k)/2,a*k,b*k);
        }finally{env.release?.(img);}
        if(memo){
          let size=23;ctx.font=size+'px '+GOTHIC;let ll=lines(ctx,memo,w-14);
          while(ll.length>2&&size>14){size--;ctx.font=size+'px '+GOTHIC;ll=lines(ctx,memo,w-14);}
          if(ll.length>2){ll=ll.slice(0,2);ll[1]+='…';}
          ctx.textAlign='center';ll.forEach((s,j)=>text(s,x+w/2,y+ih+23+j*25,size,GOTHIC,p.muted,w-14));ctx.textAlign='left';
        }
      }
      rule(52,1856,308,1856);rule(772,1856,1028,1856);ctx.textAlign='center';text('T R A V E L   M E M O R I E S',540,1864,25,LATIN,p.ink,432);ctx.textAlign='left';return canvas;
    }catch(e){canvas.width=canvas.height=1;throw e;}
  }
  root.AlbumRenderer={MAX,WIDTH,HEIGHT,TOP,BOTTOM,COLORS,WEATHER,ROWS,slots,lines,formatDate,weatherIcon,render};
  if(typeof module!=='undefined')module.exports=root.AlbumRenderer;
})(typeof globalThis!=='undefined'?globalThis:window);