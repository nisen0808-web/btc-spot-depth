// The picture saved from the futures page holds everything on it, not only the chart the
// button stands next to. It is the same on both pages. A part says what it shows, as
// {title,said,cards,plot,key,table,total,note}, or is what is left of a drawing of the same
// width, {from,cuts:[[top,end]],marked}, that has its watermark already or gets one here.
const sheet131=(()=>{
const W=1920,L=36,R=W-L,ZOOM=1.4;
const INK='#142d49',MUTED='#526987',LINE='#d9e3ee',SIDE={long:['#007966','#f0f9f6'],short:['#bb164b','#fff5f7']};
// The lines of a card by their kind: size, weight, height.
const KIND={b:[20,700,30],strong:[38,700,52],span:[23,650,36],small:[19,500,30]};
const CARD=560,PLOT=430,ROW=40;
function tools(g){
 const pen=(size,weight)=>{g.font=weight+' '+size+'px "Microsoft YaHei",Arial,sans-serif'};
 const text=(x,y,s,size=20,color=INK,align='left',weight=500,max=R-L)=>{pen(size,weight);g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;g.fillText(s,x,y,max)};
 const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
 const wide=(s,size,weight=500)=>{pen(size,weight);return g.measureText(s).width};
 // Numbers and words stay whole and no line begins with a stop.
 const lines=(s,size,max)=>{
  const out=[];let line='';
  for(const word of s.match(/(?:[\x21-\x7e]+|[^\x21-\x7e])[，。、；：）」]*/gu)??[]){
   if(line&&wide(line+word,size)>max){out.push(line);line=''}
   if(line||word.trim())line+=word;
  }
  return line?[...out,line]:out;
 };
 return {text,rect,wide,lines};
}
function cards(t,list,y,height){
 const each=(height-16*(list.length-1))/list.length;
 list.forEach((card,i)=>{
  const [color,ground]=SIDE[card.side],top=y+i*(each+16);
  t.rect(L,top,CARD,each,ground);t.rect(L,top,6,each,color);
  let at=top+(each-card.lines.reduce((s,[kind])=>s+KIND[kind][2],0))/2;
  for(const [kind,s] of card.lines){
   const [size,weight,tall]=KIND[kind];
   t.text(L+28,at+tall/2,s,size,kind==='b'||kind==='strong'?color:kind==='small'?MUTED:INK,'left',weight,CARD-48);at+=tall;
  }
 });
}
// Columns are as wide as what is in them and share what is left.
function table(t,rows,y,total){
 const [head]=rows,need=head.map((_,i)=>Math.max(...rows.filter(r=>r.length===head.length).map(r=>t.wide(r[i],20,650)))+28);
 const all=need.reduce((a,b)=>a+b),put=need.map(w=>all>R-L?w*(R-L)/all:w+(R-L-all)/need.length);
 rows.forEach((row,j)=>{
  const top=y+j*ROW;let x=L;
  if(!j)t.rect(L,top,R-L,ROW,'#f4f7fb');
  row.forEach((s,i)=>{t.text(x+12,top+ROW/2,s,20,j?INK:MUTED,'left',!j||total&&j===rows.length-1?650:500,row.length===head.length?put[i]-20:R-L-24);x+=put[i]});
  t.rect(L,top+ROW-1,R-L,1,LINE);
 });
 return y+rows.length*ROW;
}
function paint(g,parts,title,at){
 const t=tools(g);let y=0;
 const mark=(a,b,size,alpha)=>{g.save();g.translate(W/2,(a+b)/2);g.rotate(-.066);g.globalAlpha=alpha;t.text(0,0,'@PhyrexNi',size,INK,'center',700);g.restore()};
 t.text(L,48,title,42,INK,'left',700);t.text(R,48,'存图时间 '+at+' GMT+8　·　@PhyrexNi',22,INK,'right',600);
 y=96;
 for(const p of parts){
  const top=y;
  if(p.from){
   for(const [a,b] of p.cuts){g.drawImage(p.from,0,a,W,b-a,0,y,W,b-a);y+=b-a}
   if(!p.marked)mark(top,y,250,.046);
   continue
  }
  t.rect(L,y,R-L,1,LINE);
  t.text(L,y+40,p.title,30,INK,'left',700);t.text(L+t.wide(p.title,30,700)+28,y+42,p.said,20,MUTED,'left',500,R-L-t.wide(p.title,30,700)-28);
  y+=76;
  if(p.cards){
   const height=Math.max(PLOT,p.cards.reduce((s,c)=>s+c.lines.reduce((s,[kind])=>s+KIND[kind][2],36),16*(p.cards.length-1)));
   cards(t,p.cards,y,height);
   g.save();g.translate(L+CARD+32,y);g.scale(ZOOM,ZOOM);p.plot(g,(R-L-CARD-32)/ZOOM,height/ZOOM);g.restore();
   t.text(L+CARD+32,y+height+22,p.key,19,MUTED,'left',500,R-L-CARD-32);y+=height+48;
  }
  if(p.table)y=table(t,p.table,y,p.total)+8;
  for(const line of p.note?t.lines(p.note,19,R-L):[]){t.text(L,y+20,line,19,MUTED);y+=30}
  y+=28;
  mark(top,y,200,.036);
 }
 return y;
}
// Drawn twice: the first time only to learn how tall it is.
function make(parts,title,at){
 const c=document.createElement('canvas'),g=c.getContext('2d');
 c.width=W;c.height=1;const tall=Math.ceil(paint(g,parts,title,at));
 c.height=tall;g.fillStyle='#fff';g.fillRect(0,0,W,tall);paint(g,parts,title,at);
 return c;
}
return {make};
})();
