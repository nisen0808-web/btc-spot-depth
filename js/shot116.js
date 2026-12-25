// The order book and the large orders of one moment as a picture to post. It is drawn
// from the frozen copy that book112 hands out, on a canvas of its own, so the page goes
// on underneath and the picture is light at night as well. Every market that was left
// out is named, because a missing market must not look like an empty one.
const shot116=(()=>{
const W=1600,H=900,LEFT=56,RIGHT=W-56,EACH=5,FONT='Arial,"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
const ink='#121f39',muted='#50617b',line='#dce3ed',tone={buy:'#00775e',sell:'#bf1b55'},pale={buy:'#e0f2ec',sell:'#fbe6ec'},bars={buy:['#7cc7b1','#c3e8dd'],sell:['#e795b0','#f6cfdb']};
const formats=[],num=(x,d=0)=>(formats[d]??=new Intl.NumberFormat('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})).format(x);
const wan=x=>num(x/1e4,Math.abs(x)<1e5?1:0)+' 万美元',price=x=>num(x,Number.isInteger(x)?0:2);
const when=t=>new Date(t+28800000).toISOString().slice(0,19).replace('T',' ');
const place=o=>[o.key,o.side,o.price].join(' ');
// The largest of either side, those a report speaks of first, in the order of their price.
function pick(orders,side,cited){
 const all=orders.filter(o=>o.side===side).sort((a,b)=>b.usd-a.usd);
 return [...all.filter(o=>cited.has(place(o))),...all.filter(o=>!cited.has(place(o)))].slice(0,EACH).sort((a,b)=>b.price-a.price);
}
// Lines may break between Chinese characters, never inside a word or a number, never
// before a closing mark and never after an opening one.
function lines(parts,width,measure){
 const words=[];let glue=false;
 for(const part of parts)for(const text of part.text.match(/[\x21-\x7e]+|\s+|[^\x21-\x7e\s]/g)??[]){
  const x={part,text,wide:measure(text,part)};
  if(words.length&&(glue||/^[，。、；：？！）”’…·,.%)]/.test(text)))words.at(-1).push(x);else words.push([x]);
  glue=/[（“‘(]$/.test(text);
 }
 const out=[[]];let at=0;
 for(const w of words){
  const wide=w.reduce((s,x)=>s+x.wide,0);
  if(at&&at+wide>width){out.push([]);at=0}
  if(!at&&!w[0].text.trim())continue;
  out.at(-1).push(...w);at+=wide;
 }
 return out.filter(l=>l.length);
}
// report: null, or {lean:[text,side], tag, head:[parts], rows:[[label,[parts]]], cited}.
// A part is {text, side?, bold?}.
function draw(s,report=null,canvas=document.createElement('canvas'),scale=2){
 const g=canvas.getContext('2d'),font=(size,weight)=>g.font=weight+' '+size+'px '+FONT;
 const write=(x,y,text,size,color=ink,weight=700,align='left')=>{font(size,weight);g.fillStyle=color;g.textAlign=align;g.textBaseline='alphabetic';g.fillText(text,x,y)};
 const wide=(text,size,weight)=>{font(size,weight);return g.measureText(text).width};
 const box=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
 const layout=(parts,width,size,weight)=>lines(parts,width,(text,p)=>wide(text,size,p.side||p.bold?700:weight));
 const text=(all,x,y,size,weight,high)=>all.forEach((l,i)=>{let at=x;for(const w of l){write(at,y+i*high,w.text,size,w.part.side?tone[w.part.side]:ink,w.part.side||w.part.bold?700:weight);at+=w.wide}});
 const head=report&&layout(report.head,RIGHT-LEFT,34,700),rows=report?report.rows.map(([label,parts])=>[label,layout(parts,RIGHT-LEFT-160,28,400)]):[];
 const more=report?122+head.length*48+rows.reduce((n,[,l])=>n+l.length*42+16,0)+20:0;
 canvas.width=W*scale;canvas.height=(H+more)*scale;g.scale(scale,scale);
 box(0,0,W,H+more,'#fff');

 write(LEFT,74,'BTC 订单簿与大单',46);
 write(RIGHT,70,when(s.at)+' GMT+8',30,ink,700,'right');
 write(LEFT,146,'中间价 '+num(s.mid,1)+' 美元',50);
 const after=LEFT+wide('中间价 '+num(s.mid,1)+' 美元',50,700)+28;
 write(after,144,s.spread,24,muted,400);
 write(RIGHT,144,'@PhyrexNi',34,'#2867db',700,'right');
 const names={spot:'现货',perp:'合约'},list=ok=>['spot','perp'].map(k=>[names[k],s.venues.filter(v=>v.group===k&&ok(v.state)).map(v=>v.name).join('、')]).filter(([,n])=>n).map(([k,n])=>k+' '+n).join('　');
 const on=v=>v==='live'||v==='slow',gone=list(v=>!on(v)),slow=list(v=>v==='slow');
 write(LEFT,190,'算入：'+list(on),24,muted,400);
 const said=[gone&&'没连上，没算入：'+gone,slow&&'几秒没更新：'+slow].filter(Boolean).join('　');
 if(said)write(LEFT,222,said,24,'#944a00',700);

 // The ladder: offers above the middle, bids below, the nearest rows only.
 const top=250,ROW=32,edge=700,unit=s.unit==='usd'?'万美元':'BTC',n=s.rows[1].length,most=Math.max(...s.rows.flat().map(r=>[...r.home,...r.cross].reduce((a,b)=>a+b,0)),1e-9);
 write(166,top+20,'价格',21,muted,400,'right');write(300,top+20,'合计 '+unit,21,muted,400,'right');write(324,top+20,'深色现货，浅色合约',21,muted,400);write(edge,top+20,'累计',21,muted,400,'right');
 const ladder=(r,k,y)=>{
  const side=k?'sell':'buy',other=k?'buy':'sell',digits=s.step<1?1:0;let at=324;
  for(const [cells,colors] of [[r.home,bars[side]],[r.cross,bars[other]]])cells.forEach((q,i)=>{const w=250*q/most;if(w>=.5){box(at,y-21,Math.max(1,w-1),ROW-9,colors[i]);at+=w}});
  write(166,y,num(r.price,digits),25,tone[side],700,'right');write(300,y,r.sum,25,ink,400,'right');write(edge,y,r.total,25,muted,400,'right');
 };
 let y=top+30;
 for(let i=n-1;i>=0;i--)ladder(s.rows[1][i],1,y+=ROW);
 box(LEFT,y+9,edge-LEFT,36,'#132d46');write(LEFT+16,y+36,'中间价 '+num(s.mid,1),23,'#fff');write(edge-16,y+35,'每档 '+num(s.step)+' 美元',21,'#cfdbe8',400,'right');
 y+=48;
 for(let i=0;i<n;i++)ladder(s.rows[0][i],0,y+=ROW);
 const crossed=s.rows.flat().some(r=>r.cross.some(q=>q>0));

 // The large orders, in the same direction as the ladder.
 const from=756,cited=report?.cited??new Set(),shown=['sell','buy'].map(side=>pick(s.orders,side,cited)),big=Math.max(...shown.flat().map(o=>o.usd),1);
 write(from,top+20,'挂着的大单',24);write(RIGHT,top+20,'不含机器单，性质是规则推断',21,muted,400,'right');
 shown.forEach((rows,k)=>{
  const side=k?'buy':'sell',way=k?'买':'卖',from0=top+34+k*192;
  if(!rows.length)return write(from,from0+42,(k?'下方':'上方')+'没有机器单以外的大单',24,muted,400);
  // Offers rest on the middle line, bids hang from it.
  rows.forEach((o,i)=>{
   const y=from0+(k?i:EACH-rows.length+i)*36+27;
   box(from,y-24,Math.max(4,310*o.usd/big),32,pale[side]);
   write(from+10,y,way+' '+price(o.price),25,tone[side]);write(from+306,y,wan(o.usd),25,ink,700,'right');write(from+326,y,o.venue,23,ink,400);
   write(from+596,y,(k?'−':'+')+num(o.bps/100,2)+'%',23,ink,400,'right');write(RIGHT,y,o.tag+' · '+o.age,20,muted,400,'right');
  });
 });
 box(from,top+34+186,RIGHT-from,2,'#132d46');

 // The figures beside the ladder, in the page's own words.
 s.stats.forEach(([name,value],i)=>{
  const x=from+(i%3)*(RIGHT-from)/3,y=top+446+Math.floor(i/3)*82,[,title,note]=/^([^（]+)(?:（(.+)）)?$/.exec(name)??[,name];
  box(x,y-22,(RIGHT-from)/3-16,2,line);
  write(x,y+10,title,20,muted,400);const said=value.replace(/^-/,'−');write(x,y+46,said,i===3?24:28,/^\+/.test(said)?tone.buy:/^−/.test(said)?tone.sell:ink);
  if(note)write(x+wide(said,i===3?24:28,700)+10,y+45,note,18,muted,400);
 });
 write(LEFT,H-26,'数据来自各交易所公开推送。挂单随时能撤。'+(crossed?'颜色相反的是各市场价差造成的交叉，只算进累计。':'')+'金额单位美元，单个价位现货 50 万、合约 100 万以上才算大单。',20,muted,400);

 if(report){
  box(0,H,W,more,'#f3f7fb');box(0,H,W,2,line);
  write(LEFT,H+62,'当前总结',34);write(LEFT+wide('当前总结',34,700)+24,H+60,report.lean[0],28,tone[report.lean[1]]??ink);
  write(RIGHT,H+58,report.tag,22,muted,400,'right');
  let y=H+118;text(head,LEFT,y,34,700,48);y+=head.length*48+8;
  for(const [label,all] of rows){write(LEFT,y,label,26,muted,700);text(all,LEFT+160,y,28,400,42);y+=all.length*42+16}
 }
 return canvas;
}
const file=s=>'btc-orderbook-'+when(s.at).slice(0,16).replace(/[-:]/g,'').replace(' ','-')+'.png';
function save(canvas,name){
 return new Promise(done=>canvas.toBlob(blob=>{
  if(!blob)return done(false);
  const a=document.createElement('a'),url=URL.createObjectURL(blob);
  a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);done(true);
 },'image/png'));
}
return {draw,save,file,when,place,lines};
})();
