// The order book of one moment as a picture to post. It is drawn from the frozen copy
// that book112 hands out, on a canvas of its own, so the page goes on underneath and the
// picture is light at night as well. The table counts the way the instant page does. A
// market that was left out, or that only an older snapshot stands for, is named, because
// a missing market must not look like an empty one.
const shot116=(()=>{
const W=1600,LEFT=48,RIGHT=W-48,SPLIT=905,STEP=500,HALF=5,BLOCK=3,EACH=5,FONT='"Segoe UI","Microsoft YaHei","PingFang SC","Noto Sans CJK SC",Arial,sans-serif';
const ink='#132743',muted='#566681',line='#dce4ed',amber='#944a00',tone={buy:'#007761',sell:'#bf1851'},middle={edge:'#6051b7',text:'#4738a5',back:'#eceefc'};
const formats=[],num=(x,d=0)=>(formats[d]??=new Intl.NumberFormat('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})).format(x);
const wan=x=>x>=1e8?num(x/1e8,2)+' 亿':num(x/1e4,2)+' 万',price=x=>num(x,Number.isInteger(x)?0:2),band=r=>'$'+num(r.lo)+'–'+num(r.hi);
const when=t=>new Date(t+28800000).toISOString().slice(0,19).replace('T',' ');
const place=o=>[o.key,o.side,o.price].join(' '),sides=['sell','buy'],said={buy:'买单',sell:'卖单'},group={spot:'现货',perp:'合约'};
// The largest of either side, those the summary speaks of first, in the order of their price.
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
// Of either side the three neighbouring rows with the most in them, around its largest
// row and clear of the one the price is in. The five-second chart picks its blocks so.
function block(rows,side,mid){
 const all=rows.filter(r=>r[side]!==null&&(side==='buy'?r.p+STEP<=mid:r.p>=mid)).sort((a,b)=>a.p-b.p),top=all.reduce((a,b)=>b[side]>(a?.[side]??0)?b:a,null);
 if(!top)return null;
 const n=Math.min(BLOCK,all.length),at=all.indexOf(top);let best=null;
 for(let i=Math.max(0,at-n+1);i<=Math.min(at,all.length-n);i++){
  const part=all.slice(i,i+n),usd=part.reduce((s,r)=>s+r[side],0);
  if(!best||usd>best.usd)best={lo:part[0].p,hi:part.at(-1).p+STEP,usd,partial:part.some(r=>r.partial)};
 }
 return best;
}
// The table of a moment: rows of 500 dollars, how much more or less there is than a
// minute before, how strong either side is within one percent, and the two blocks. A book
// with a time of its own is a snapshot, and has no say in what the price is now.
function board(s){
 const list=s.books;
 if(!list.length)return null;
 const live=list.filter(b=>!b.at),mids=(live.length?live:list).map(b=>b.x.mid).sort((a,b)=>a-b),n=mids.length,mid=(mids[n-1>>1]+mids[n>>1])/2,lo=Math.max(...list.map(b=>b.x.from)),hi=Math.min(...list.map(b=>b.x.to));
 const old=new Map(s.before?.books.map(b=>[b.key,b.x])),matched=new Set(),rows=[];
 for(let i=HALF;i>=-HALF;i--){
  const p=(Math.floor(mid/STEP)+i)*STEP,end=p+STEP,sum=[0,0],more=[0,0];let seen=false,both=false,part=false;
  for(const {key,x} of list){
   if(x.from<end&&x.to>p){seen=true;past116.between(x,p,end).forEach((v,k)=>sum[k]+=v)}
   // Only prices that this market showed both times can be compared.
   const y=old.get(key),a=y&&Math.max(p,x.from,y.from),b=y&&Math.min(end,x.to,y.to);
   const was=a<b?past116.between(y,a,b):null,is=was&&past116.between(x,a,b);
   if(is){both=true;matched.add(key);is.forEach((v,k)=>more[k]+=v-was[k])}
   if(!is||a!==p||b!==end)part=true;
  }
  rows.push({p,buy:seen?sum[0]:null,sell:seen?sum[1]:null,partial:p<lo||end>hi,change:both?{buy:more[0],sell:more[1],partial:part}:null});
 }
 const reach=Math.min(.01,...list.map(({x})=>Math.min(x.mid-x.from,x.to-x.mid)/x.mid)),near=[0,0];
 // Of a published minute the totals are known at one percent and at half of that.
 const span=list.some(b=>b.x.bins)?[.01,.005].find(v=>v<=reach+1e-8)??0:reach;let ok=span>0;
 for(const {x} of list){
  const v=ok&&past116.around(x,span);
  if(v)v.forEach((v,k)=>near[k]+=v);else ok=false;
 }
 const [buy,sell]=near,score=ok&&buy+sell>0?100*buy/(buy+sell):null;
 return {mid,rows,buy,sell,span,score,lean:score===null?null:score>=50.05?'buy':score<=49.95?'sell':'even',names:list.map(b=>b.name),kind:list[0].key.slice(0,4),
  ago:s.before?Math.round((s.at-s.before.at)/1000):null,apart:s.before?list.filter(b=>!matched.has(b.key)).map(b=>b.name):[],blocks:{sell:block(rows,'sell',mid),buy:block(rows,'buy',mid)}};
}
// How much was added or taken away in the whole table.
function turned(b){
 const rows=b.rows.map(r=>r.change).filter(Boolean),sum=k=>rows.reduce((s,r)=>s+r[k],0);
 return rows.length?{buy:sum('buy'),sell:sum('sell')}:null;
}
const leans={buy:'买单较多',sell:'卖单较多',even:'买卖均衡'};
// The figures of a moment in one line of text.
const words=b=>[b.score===null?null:'强弱指数 '+num(b.score,1)+'，'+leans[b.lean],...sides.map(k=>b.blocks[k]&&said[k]+'集中在 '+num(b.blocks[k].lo)+'–'+num(b.blocks[k].hi)+' 美元，'+(b.blocks[k].partial?'可见':'共')+' '+wan(b.blocks[k].usd))].filter(Boolean).join('。')+'。';
// Where the parts of the picture lie, one under the other. All but the first and the last
// line can be left out.
const TOP=264,ROW=36,LINE=34,FOOT=TOP+ROW*(2*HALF+1),LIST=FOOT+46,UNDER=LIST+2*EACH*LINE+6,END=44;
const pieces=[['score','买卖盘强弱指数',80,194],['table','挂单分布和增减',194,FOOT+2],['orders','挂着的大单和买卖力量',FOOT+2,UNDER]].map(([id,name,from,to])=>({id,name,from,to}));
function trim(canvas,chosen){
 const k=canvas.width/W,H=canvas.height/k,end=H-END,rows=[[0,80],...pieces.filter(p=>chosen.has(p.id)).map(p=>[p.from,p.to]),...chosen.has('report')&&end>UNDER?[[UNDER,end]]:[],[end,H]];
 const tall=rows.reduce((s,[a,b])=>s+b-a,0);
 if(tall===H)return canvas;
 const out=document.createElement('canvas'),g=out.getContext('2d');out.width=canvas.width;out.height=tall*k;
 let y=0;for(const [a,b] of rows){g.drawImage(canvas,0,a*k,out.width,(b-a)*k,0,y*k,out.width,(b-a)*k);y+=b-a}
 // The name stands beside the index, so it moves to the last line without it.
 if(!chosen.has('score')){g.scale(k,k);g.font='700 20px '+FONT;g.textAlign='right';g.fillStyle='#2867db';g.fillText('@PhyrexNi',RIGHT,tall-15)}
 return out;
}
// report: null, or {parts, tag, cited}. A part is {text, side?, bold?}.
function draw(s,report=null,canvas=document.createElement('canvas'),scale=2){
 const g=canvas.getContext('2d'),font=(size,weight)=>g.font=weight+' '+size+'px '+FONT;
 const write=(x,y,text,size,color=ink,weight=700,align='left')=>{font(size,weight);g.fillStyle=color;g.textAlign=align;g.textBaseline='alphabetic';g.fillText(text,x,y)};
 const wide=(text,size,weight=700)=>{font(size,weight);return g.measureText(text).width};
 const box=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
 const rule=(x,y,x2,y2,color=line,size=1.5)=>{g.beginPath();g.strokeStyle=color;g.lineWidth=size;g.moveTo(x,y);g.lineTo(x2,y2);g.stroke()};
 const b=board(s),cited=report?.cited??new Set(),kind=b.kind;
 const top=TOP,foot=FOOT,list=LIST,under=UNDER,H=under+(report?82:0)+END;
 canvas.width=W*scale;canvas.height=H*scale;g.scale(scale,scale);box(0,0,W,H,'#fff');

 write(LEFT,58,'BTC 订单簿与大单',38);write(RIGHT,56,when(s.at)+' GMT+8',25,ink,600,'right');
 const gone=k=>s.venues.filter(v=>v.group===k&&!v.used).map(v=>v.name).join('、');
 let x=LEFT+wide('BTC 订单簿与大单',38)+32;
 const names=b.names.join(' · ');write(x,56,names,20,muted,400);x+=wide(names,20,400)+20;
 // Markets that had not answered yet are in the table as they were last recorded.
 const old=s.books.filter(b=>b.at),stale=old.length?old.map(b=>b.name).join('、')+' 用 '+when(Math.min(...old.map(b=>b.at))).slice(11,old.some(b=>b.x.bins)?16:19)+' 的快照':'';
 write(x,56,[gone(kind)&&'没算入：'+gone(kind),stale].filter(Boolean).join('　'),20,amber,600);
 rule(LEFT,78,RIGHT,78);

 // How strong either side is close to the price.
 const colour=tone[b.lean]??ink,score=b.score===null?'—':num(b.score,1);
 write(LEFT,110,'买卖盘强弱指数',20,ink,600);write(LEFT-2,172,score,62,colour);
 const after=LEFT+wide(score,62)+22;write(after,146,b.lean?leans[b.lean]:'深度不足',26,colour);write(after,172,'50 为均衡',18,muted,400);
 const from=420,end=1120;
 write(from,116,'买单 '+wan(b.buy)+'美元',25,tone.buy);write(end,116,'卖单 '+wan(b.sell)+'美元',25,tone.sell,700,'right');
 if(b.score!==null){const at=from+(end-from)*b.score/100;box(from,130,at-from,14,tone.buy);box(at,130,end-at,14,tone.sell);box((from+end)/2-1.5,126,3,22,'#fff')}
 write(from,172,'各所中间价上下 '+num(b.span*100,2)+'% 以内',18,muted,400);
 rule(1160,96,1160,174);write(1190,110,group[kind]+'中间价',20,muted,400);write(1190,166,'$'+num(b.mid,2),44);
 write(RIGHT,110,'@PhyrexNi',25,'#2867db',700,'right');
 rule(LEFT,192,RIGHT,192);

 // The table: bids to the left of their prices, offers to the right, then the change.
 const mid=490,LAST=1300,rail=LAST+14,most=Math.max(1,...b.rows.flatMap(r=>[r.buy??0,r.sell??0])),swing=Math.max(1,...b.rows.flatMap(r=>[Math.abs(r.change?.buy??0),Math.abs(r.change?.sell??0)]));
 write(LEFT,222,['','一','两','三','四','五','六'][b.names.length]+'所'+group[kind]+'挂单，每档 '+STEP+' 美元',21);write(880,222,'单位 万美元',18,muted,400,'right');
 write(930,222,'挂单增减',21);write(LAST,222,b.ago===null?'前一分钟的快照没读到，这次没法比':'和 '+(s.before.books.some(b=>b.x.bins)?when(s.before.at).slice(11,16)+' 的快照':(b.ago>=50?'1 分钟':b.ago+' 秒')+'前')+'比'+(b.apart.length?'，不含 '+b.apart.join('、'):''),18,muted,400,'right');
 write(LEFT,252,'买单',18,tone.buy);write(mid,252,'价格区间',18,muted,400,'center');write(880,252,'卖单',18,tone.sell,700,'right');write(930,252,'买单',18,tone.buy);write(1122,252,'卖单',18,tone.sell);
 b.rows.forEach((r,i)=>{
  const y=top+i*ROW,at=y+ROW/2+7,here=r.p<=b.mid&&b.mid<r.p+STEP;
  if(here||i%2===0&&!sides.some(k=>b.blocks[k]?.lo<=r.p&&r.p<b.blocks[k].hi))box(LEFT-14,y,LAST-LEFT+14,ROW-1,here?middle.back:'#f5f8fb');
  if(here)box(LEFT-14,y,4,ROW-1,middle.edge);
  write(mid,at,num(r.p)+'–'+num(r.p+STEP)+(r.partial?' *':''),20,here?middle.text:ink,here?700:600,'center');
  for(const k of sides){
   const buy=k==='buy',usd=r[k],turn=r.change&&(Math.abs(r.change[k])<500?0:r.change[k]),mine=here||(buy?r.p<b.mid:r.p>b.mid);
   if(usd){const w=Math.max(2,196*usd/most);box(buy?mid-112-w:mid+112,y+ROW*.2,w,ROW*.6,tone[k])}
   if(usd||mine)write(buy?LEFT:880,at,usd===null?'—':num(usd/1e4,usd<1e6?1:0),20,usd===null?muted:tone[k],700,buy?'left':'right');
   if(!mine&&!turn)continue;
   const left=buy?930:1122,axis=left+126;
   write(left,at,turn==null?'—':(turn>0?'+':turn<0?'−':'')+num(Math.abs(turn)/1e4,Math.abs(turn)<1e6&&turn?1:0),19,turn==null?muted:tone[k],600);
   if(turn!=null){rule(axis,y+3,axis,y+ROW-4,'#9daabe',1);const w=44*turn/swing;box(Math.min(axis,axis+w),y+ROW*.28,Math.abs(w),ROW*.44,tone[k])}
  }
 });
 rule(SPLIT,206,SPLIT,foot);rule(LEFT-14,foot,LAST,foot);

 // Brackets and boxes, as on the five-second chart.
 const y=p=>top+(b.rows[0].p+STEP-p)*ROW/STEP,marks=sides.map((k,i)=>{const z=b.blocks[k];return z&&{a:y(z.hi),b:y(z.lo),at:(y(z.hi)+y(z.lo))/2,rank:2*i,color:tone[k],half:43,label:said[k]+(z.partial?'可见':'合计'),big:wan(z.usd),small:band(z)}}).filter(Boolean);
 marks.push({at:y(b.mid),rank:1,color:ink,half:34,label:'中间价',big:'$'+num(b.mid,2)});
 marks.sort((a,b)=>a.rank-b.rank);
 let next=top;
 for(const m of marks){m.pos=Math.max(next+m.half,m.at);next=m.pos+m.half+10}
 next=foot;
 for(const m of marks.toReversed()){m.pos=Math.min(next-m.half,m.pos);next=m.pos-m.half-10}
 for(const m of marks){
  const card=1360,wideCard=RIGHT-card,center=card+wideCard/2;
  if(m.a!=null){
   box(LEFT-14,m.a,rail-LEFT+14,m.b-m.a,m.color+'10');
   rule(rail,m.a,rail,m.b,m.color,2.5);for(const v of [m.a+1,m.b-1])rule(rail-8,v,rail+1,v,m.color,2.5);
  }else{g.setLineDash([6,4]);rule(LAST,m.at,rail+12,m.at,m.color,1.6);g.setLineDash([])}
  rule(m.a!=null?rail:rail+12,m.at,rail+18,m.at,m.color,1.6);rule(rail+18,m.at,card,m.pos,m.color,1.6);
  box(card,m.pos-m.half,wideCard,2*m.half,'#fff');box(card,m.pos-m.half,wideCard,2*m.half,m.color+'10');
  write(center,m.pos-(m.small?15:7),m.label,18,m.color,700,'center');write(center,m.pos+(m.small?14:22),m.big,26,m.color,700,'center');
  if(m.small)write(center,m.pos+35,m.small,16,muted,400,'center');
 }

 // The largest single orders, futures among them: offers rest on the line, bids hang from it.
 const strip=foot+32,cross=kind==='spot'?'perp':'spot',lost=gone(cross),shown=sides.map(side=>pick(s.orders,side,cited)),big=Math.max(1,...shown.flat().map(o=>o.usd)),edge=880;
 let to=LEFT;
 for(const [text,size,color,weight] of [['挂着的大单，现货加合约',21,ink,700],['不含机器单，性质是规则推断',18,muted,400],[lost&&group[cross]+'没连上：'+lost,18,amber,600]])if(text){write(to,strip,text,size,color,weight);to+=wide(text,size,weight)+18}
 shown.forEach((rows,k)=>{
  const side=sides[k],from=list+k*(EACH*LINE+6);
  if(!rows.length)return write(LEFT,from+(k?0:EACH-1)*LINE+24,(k?'下方':'上方')+'没有机器单以外的大单',20,muted,400);
  rows.forEach((o,i)=>{
   const y=from+(k?i:EACH-rows.length+i)*LINE,at=y+24;
   box(LEFT-14,y,Math.max(4,360*o.usd/big),LINE-3,tone[side]+'1c');
   write(LEFT,at,(k?'买 ':'卖 ')+price(o.price),21,tone[side]);write(LEFT+326,at,num(o.usd/1e4)+' 万美元',21,ink,700,'right');write(LEFT+350,at,o.venue,19,ink,400);
   const off=(k?-1:1)*o.bps/100;write(LEFT+624,at,(off<0?'−':'+')+num(Math.abs(off),2)+'%',19,ink,400,'right');write(edge,at,o.tag+' · '+o.age,17,muted,400,'right');
  });
 });
 rule(LEFT-14,list+EACH*LINE+1,edge,list+EACH*LINE+1,ink,2);rule(SPLIT,foot+14,SPLIT,under-6);

 // The figures beside the page's order book, in its own words.
 write(930,strip,'买卖力量，现货加合约',21);
 if(s.aside)write(RIGHT,strip,s.aside,17,muted,400,'right');
 s.stats.forEach(([name,value],i)=>{
  const cell=(RIGHT-930+16)/2,x=930+(i%2)*cell,room=cell-16,y=list+Math.floor(i/2)*117,[,title,note]=/^([^（]+)(?:（(.+)）)?$/.exec(name)??[,name],said=value.replace(/^-/,'−');
  const large=/^[多买]/.test(said)?26:34,size=Math.min(large,large*room/wide(said,large));
  rule(x,y,x+room,y);write(x,y+34,title,20,muted,400);write(x,y+80,said,size,/^\+/.test(said)?tone.buy:/^−/.test(said)?tone.sell:ink);
  if(!note)return;
  const after=x+wide(said,size)+12,long=wide(note,17,400);
  if(after+long<=x+room)write(after,y+79,note,17,muted,400);else write(x,y+104,note,Math.min(17,17*room/long),muted,400);
 });
 if(report){
  const top=under+26,all=lines([{text:'AI 总结　',bold:true},...report.parts],RIGHT-LEFT,(t,p)=>wide(t,24,p.side||p.bold?700:400));
  all.slice(0,2).forEach((l,i)=>{let at=LEFT;for(const w of l){write(at,top+20+i*33-(all.length>1?4:-10),w.text,24,w.part.side?tone[w.part.side]:ink,w.part.side||w.part.bold?700:400);at+=w.wide}});
 }
 write(LEFT,H-16,'* 有交易所看不到这么远，只算看得到的。框里是图内最集中的 '+BLOCK+' 档。挂单随时能撤，减少不等于成交。1 USDT 按 1 美元算。'+(report?.tag??''),16,muted,400);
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
return {board,turned,words,draw,pieces,trim,save,file,when,place,lines};
})();
