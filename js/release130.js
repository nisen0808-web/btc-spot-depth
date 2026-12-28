// US releases on the chart of the walls, and below it what the price, orders, open
// interest and liquidations did before and after each of them. The price comes from the
// candles of Binance, the rest from the minutes that the site's own service recorded.
const figure130=(()=>{
const {MIN,HALF,num,minus,clock,NAMES,KINDS}=events130,F=Number.isFinite;
const INK='#142d49',MUTED='#526987',LINE='#dfe7f0',GROUND='#ffffff',NEAR='#f3f7fb',MARK='#944a00';
// Lighter green and darker red than elsewhere, so that two crossing lines stay apart for
// readers who do not see red and green. The second pair does so once theme115 has turned it.
const TONE={buy:'#009b80',sell:'#b0124a',oi:'#6051b7'},NIGHT={...TONE,buy:'#006655',sell:'#cc1f58'},FONT='"Segoe UI","Microsoft YaHei","PingFang SC","Noto Sans CJK SC",Arial,sans-serif';
const money=x=>x>=1e8?num(x/1e8,2)+' 亿':x>=1e6?num(x/1e4)+' 万':x>0?num(x/1e4,1)+' 万':'0';
const usd=x=>money(x)+(x?'':' ')+'美元',btc=x=>num(x)+' BTC',sign=(x,f)=>(x>0?'+':x<0?'−':'')+f(Math.abs(x)),pc=(x,n=2)=>sign(Math.abs(x)<.5*10**(-n-2)?0:x,y=>num(100*y,n)+'%');
// The series of a record as they are drawn. x is in minutes from the release.
function series(r){
 // Only venues that were there nearly all the time, and only moments with all of them.
 const sum=rows=>{
  const ids=rows[0].map((_,v)=>v).filter(v=>rows.filter(x=>F(x[v])).length>=.6*rows.filter(x=>x.some(F)).length&&rows.some(x=>F(x[v])));
  return rows.map((x,i)=>[i-HALF,ids.length&&ids.every(v=>F(x[v]))?ids.reduce((s,v)=>s+x[v],0):null]);
 };
 const bars=rows=>Array.from({length:rows.length/5},(_,i)=>{const a=rows.slice(5*i,5*i+5).flat().filter(F);return {x:5*i-HALF,v:a.length?a.reduce((s,x)=>s+x,0):null}});
 const oi=sum(r.oi),zero=oi[HALF][1]??oi.findLast(([m,v])=>m<=0&&v!==null)?.[1]??null;
 return {full:r.full,price:r.p.map((p,i)=>[i-HALF,p]),buy:sum(r.buy),sell:sum(r.sell),held:oi,oi:oi.map(([m,v])=>[m,v===null||zero===null?null:v-zero]),long:bars(r.long),short:bars(r.short)};
}
const scale=(lo,hi,n)=>{const raw=(hi-lo)/n,e=10**Math.floor(Math.log10(raw)),unit=[1,2,2.5,5,10].find(k=>k*e>=raw)*e,out=[];for(let v=Math.ceil(lo/unit)*unit;v<=hi+1e-9*unit;v+=unit)out.push(Math.abs(v)<1e-9*unit?0:v);return out};
// The panels over one time axis, only the price where nothing else was recorded. u is the
// size of the letters, spot the minute that is pointed at. Returns the place of the axis.
function plot(g,box,t,s,{span,talk=0,u=13,spot=null,tone=TONE}){
 const {x:X,y:Y,w:W,h:H}=box,right=X+W-5.4*u,foot=1.9*u,gap=.9*u,head=1.75*u;
 const x=m=>X+(m+HALF)/(2*HALF)*(right-X),font=(size=u,weight=500)=>{g.font=weight+' '+size+'px '+FONT};
 const text=(px,py,t,color=MUTED,align='left',weight=500,size=u)=>{font(size,weight);g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';g.fillText(t,px,py)};
 const rows=[
  {part:.34,title:'价格',unit:'美元',lines:[[INK,s.price]],form:v=>num(v)},
  ...s.full?[
   {part:.25,title:'现价上下 1% 内的挂单',unit:'美元',lines:[[tone.buy,s.buy],[tone.sell,s.sell]],key:[['买单',tone.buy],['卖单',tone.sell]],form:money,floor:0},
   {part:.18,title:'合约持仓，和公布时比',unit:'BTC',lines:[[tone.oi,s.oi]],form:v=>sign(v,num)},
   {part:.23,title:'强平',unit:'美元',key:[['空单',tone.sell],['多单',tone.buy]],bars:true,form:v=>money(Math.abs(v))}]:[]];
 const all=(H-foot-(rows.length-1)*gap)/rows.reduce((n,r)=>n+r.part,0);
 g.fillStyle=GROUND;g.fillRect(X,Y,W,H);
 g.fillStyle=NEAR;g.fillRect(x(-span),Y,x(span)-x(-span),H-foot);
 let y=Y;
 for(const row of rows){
  const top=y,bottom=y+row.part*all,from=top+head,label=(v,py)=>text(right+.5*u,py,row.form(v),MUTED,'left',500,.92*u);y=bottom+gap;
  g.strokeStyle=LINE;g.lineWidth=1;
  let at=X+.3*u;text(at,top+.8*u,row.title,INK,'left',650);font(u,650);at+=g.measureText(row.title).width+.8*u;
  for(const [name,color] of row.key??[]){g.fillStyle=color;g.fillRect(at,top+.35*u,.8*u,.8*u);text(at+1.1*u,top+.8*u,name);font();at+=1.1*u+g.measureText(name).width+.9*u}
  text(at,top+.8*u,row.unit,MUTED,'left',500,.92*u);
  if(row.bars){
   const most=Math.max(1,...s.long.map(b=>b.v??0)),up=Math.max(1,...s.short.map(b=>b.v??0)),zero=from+(bottom-from)*Math.max(.18,Math.min(.82,up/(up+most))),k=Math.min((zero-from)/up,(bottom-zero)/most);
   if(!s.long.concat(s.short).some(b=>b.v!==null))text(X+.3*u,(from+bottom)/2,'没有数据');
   for(const [list,way,color] of [[s.short,-1,tone.sell],[s.long,1,tone.buy]])for(const b of list)if(b.v>0){const h=Math.max(1,b.v*k),w=Math.max(1,x(b.x+5)-x(b.x)-2);g.fillStyle=color;g.fillRect(x(b.x)+1,way<0?zero-h:zero,w,h)}
   g.strokeStyle='#9fb0c2';g.beginPath();g.moveTo(X,Math.round(zero)+.5);g.lineTo(right,Math.round(zero)+.5);g.stroke();
   if(up>1e4&&zero-up*k<bottom)label(up,Math.max(from+.4*u,zero-up*k));
   if(most>1e4)label(most,Math.min(bottom-.4*u,zero+most*k));
   if(up*k>1.2*u&&most*k>1.2*u)label(0,zero);
   continue;
  }
  const values=row.lines.flatMap(([,a])=>a.map(p=>p[1]).filter(F));
  if(!values.length){text(X+.3*u,(from+bottom)/2,'没有数据');continue}
  let lo=Math.min(...values),hi=Math.max(...values);const pad=.06*(hi-lo||hi||1);lo=Math.max(row.floor??-Infinity,lo-pad);hi+=pad;
  const py=v=>bottom-(v-lo)/(hi-lo)*(bottom-from);
  for(const v of scale(lo,hi,Math.min(7,Math.max(3,Math.floor((bottom-from)/(2.4*u)))))){g.strokeStyle=LINE;g.beginPath();g.moveTo(X,Math.round(py(v))+.5);g.lineTo(right,Math.round(py(v))+.5);g.stroke();label(v,py(v))}
  for(const [color,a] of row.lines){
   g.strokeStyle=color;g.lineWidth=u/7;g.lineJoin='round';g.beginPath();let on=false;
   for(const [m,v] of a){if(!F(v)){on=false;continue}if(on)g.lineTo(x(m),py(v));else g.moveTo(x(m),py(v));on=true}
   g.stroke();
  }
 }
 // The release itself, and the press conference half an hour later.
 const end=Y+H-foot;
 g.strokeStyle=MARK;g.lineWidth=u/8;g.beginPath();g.moveTo(x(0),Y);g.lineTo(x(0),end);g.stroke();
 if(talk){g.setLineDash([u/3,u/3]);g.beginPath();g.moveTo(x(talk),Y);g.lineTo(x(talk),end);g.stroke();g.setLineDash([])}
 const tick=(m,s,color=MUTED,weight=500)=>text(Math.max(X+1.5*u,x(m)),end+u,s,color,'center',weight,.95*u);
 for(const m of [-120,-60,60,120])tick(m,clock(t+m*MIN,11,16));
 tick(0,clock(t,11,16)+' 公布',MARK,700);
 if(talk&&x(talk)-x(0)>5*u)tick(talk,clock(t+talk*MIN,11,16)+(x(talk)-x(0)>6.2*u?' 记者会':''));
 if(spot!==null){g.strokeStyle=MUTED;g.lineWidth=1;g.beginPath();g.moveTo(x(spot),Y);g.lineTo(x(spot),end);g.stroke()}
 return {left:X,right};
}
// What the panels show at one minute.
function reading(t,s,m){
 const i=m+HALF,from=x=>clock(t+x*MIN,11,16),say=(x,f)=>F(x)?f(x):'没有数据',b=Math.floor(i/5);
 return from(m)+'　价格 '+say(s.price[i][1],x=>num(x,1))+(s.full?'　买单 '+say(s.buy[i][1],money)+'，卖单 '+say(s.sell[i][1],money)+'　持仓 '+say(s.held[i][1],btc)+
  '　'+from(5*b-HALF)+' 起 5 分钟强平：多单 '+say(s.long[b].v,money)+'，空单 '+say(s.short[b].v,money):'');
}
const spans=[[10,'10 分钟'],[30,'30 分钟'],[60,'1 小时'],[120,'2 小时']],spanned=m=>spans.find(x=>x[0]===m)[1];
// The rows of the table: what, before, after, and how the two compare.
function table(c){
 const none='没有数据',both=(x,f)=>x?[f(x.before),f(x.after)]:[none,none],share=x=>x?pc(x.after/x.before-1,1):'';
 const more=x=>!x?'':x.after===x.before?'一样多':(x.after>x.before?'多 ':'少 ')+money(Math.abs(x.after-x.before));
 return [
  ['价格涨跌',c.before===null?none:pc(c.before),c.after===null?none:pc(c.after),c.high===null?'':'公布后最高 '+pc(c.high)+'，最低 '+pc(c.low)],
  ['买单挂单（平均）',...both(c.buy,money),share(c.buy)],
  ['卖单挂单（平均）',...both(c.sell,money),share(c.sell)],
  ['合约持仓增减',...both(c.oi,x=>sign(x,btc)),c.oi?'公布时共 '+btc(c.oi.at):''],
  ['多单强平',...both(c.long,money),more(c.long)],
  ['空单强平',...both(c.short,money),more(c.short)]];
}
const walls=(w,t)=>w.stood?'公布时，离现价 3% 以内有 '+w.stood+' 笔 200 万美元以上的大单挂满了 10 分钟，合计 '+usd(w.usd)+'。之后 '+t+'里撤走或挪开 '+w.pulled+' 笔，被成交吃掉 '+w.eaten+' 笔，'+(w.lost?'后来看不到了 '+w.lost+' 笔，':'')+'还在 '+w.left+' 笔，新挂 '+w.came+' 笔。':'公布时，离现价 3% 以内没有挂满 10 分钟的 200 万美元以上大单。之后 '+t+'里新挂 '+w.came+' 笔。';
// One paragraph of facts.
function sentence(c){
 const t=spanned(c.span),out=[];
 if(c.after!==null)out.push('公布后 '+t+'，BTC 从 '+num(c.price)+' 美元'+(Math.abs(c.after)<.00005?'几乎没动':(c.after>0?'上涨 ':'下跌 ')+num(100*Math.abs(c.after),2)+'%')+(c.high===null?'':'，中间'+(c.high<.00005?'没有高过公布时':'最高到过 '+pc(c.high))+'，'+(c.low>-.00005?'没有低过公布时':'最低到过 '+pc(c.low)))+'。');
 const depth=[['买单',c.buy],['卖单',c.sell]].filter(x=>x[1]).map(([n,x])=>{const r=x.after/x.before-1;return n+(Math.abs(r)<.0005?'几乎没变':(r<0?'少了 ':'多了 ')+num(100*Math.abs(r),1)+'%')});
 if(depth.length)out.push('现价上下 1% 内的挂单，和公布前 '+t+'比，'+depth.join('，')+'。');
 if(c.oi)out.push('合约持仓'+(c.oi.after<0?'减少 ':'增加 ')+btc(Math.abs(c.oi.after))+'。');
 if(c.long&&c.short)out.push('强平多单 '+usd(c.long.after)+'，空单 '+usd(c.short.after)+'。');
 return out.join('');
}
const names=ids=>ids.map(id=>NAMES[id]).join('、');
// Which venues are in the sums.
function source(r,c){
 if(!r.full)return '价格：Binance 现货。';
 const of=(name,x)=>x?name+'：'+names(x.ids)+'。':'';
 const held=c.oi,forced=c.long??c.short,same=held&&forced&&held.ids.join()===forced.ids.join();
 return '价格：Binance 现货。'+of('现货挂单',c.buy??c.sell)+(same?of('合约持仓和强平',held):of('合约持仓',held)+of('强平',forced));
}
// The picture to post: light at any hour, few words.
function picture(e,r,c,canvas=document.createElement('canvas')){
 const W=1600,H=r.full?1180:800,L=48,R=W-48,g=canvas.getContext('2d'),t=spanned(c.span);
 canvas.width=2*W;canvas.height=2*H;g.scale(2,2);g.fillStyle='#fff';g.fillRect(0,0,W,H);
 const write=(x,y,s,size,color=INK,weight=700,align='left')=>{g.font=weight+' '+size+'px '+FONT;g.fillStyle=color;g.textAlign=align;g.textBaseline='alphabetic';g.fillText(s,x,y);return g.measureText(s).width};
 const rule=(x,y,x2,y2)=>{g.strokeStyle='#dce4ed';g.lineWidth=1.5;g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke()};
 write(L,64,KINDS[e.k].full+(e.k==='fomc'?'':' '+ +e.ref.slice(5)+' 月')+'，公布前后 '+t+'的 BTC',38);
 write(R,62,clock(e.t,0,16)+' GMT+8',25,INK,600,'right');
 const said=events130.said(e);if(said)write(L,108,said,25,MARK,650);
 write(R,108,'@PhyrexNi',25,'#2867db',700,'right');
 rule(L,130,R,130);
 const tint=x=>x>0?TONE.buy:x<0?TONE.sell:INK,none='没有数据',rate=(x,name,note)=>[name,x===null?none:pc(x),tint(x),note];
 const cells=r.full?[
  ['价格，公布后 '+t,c.after===null?none:pc(c.after),tint(c.after),c.high===null?'':'最高 '+pc(c.high)+'，最低 '+pc(c.low)],
  ['现价上下 1% 内的挂单',c.buy&&c.sell?'买 '+pc(c.buy.after/c.buy.before-1,1)+'　卖 '+pc(c.sell.after/c.sell.before-1,1):none,INK,c.buy&&c.sell?'公布后均值和公布前比':''],
  ['合约持仓，公布后 '+t,c.oi?sign(c.oi.after,btc):none,INK,c.oi?'公布前 '+t+' '+sign(c.oi.before,btc):''],
  ['强平，公布后 '+t,c.long&&c.short?usd(c.long.after+c.short.after):none,INK,c.long&&c.short?'多单 '+money(c.long.after)+'，空单 '+money(c.short.after):'']]:
  [rate(c.before,'公布前 '+t,''),rate(c.after,'公布后 '+t,'公布时 '+num(c.price)+' 美元'),rate(c.high,'公布后最高',''),rate(c.low,'公布后最低','')];
 const cell=(R-L)/cells.length;
 cells.forEach(([name,value,color,under],i)=>{
  const x=L+i*cell+(i?26:0),room=cell-(i?40:20);if(i)rule(L+i*cell,150,L+i*cell,262);
  write(x,176,name,20,MUTED,500);
  let size=34;g.font='700 34px '+FONT;const w=g.measureText(value).width;if(w>room)size=Math.floor(34*room/w);
  write(x,220,value,size,color);write(x,252,under,19,MUTED,500);
 });
 rule(L,280,R,280);
 plot(g,{x:L,y:300,w:R-L,h:H-300-58},r.t,series(r),{span:c.span,talk:(KINDS[e.k].talk??0)/MIN,u:19});
 const foot=source(r,c)+'浅色底是公布前后各 '+t+'。只是时间上的先后，不代表是数据造成的。';
 g.font='400 17px '+FONT;write(L,H-20,foot,Math.min(17,17*(R-L)/g.measureText(foot).width),MUTED,400);
 return canvas;
}
return {TONE,NIGHT,money,btc,sign,pc,series,plot,reading,spans,spanned,table,walls,sentence,picture,source};
})();

// chart is the one above, once it is there. Nothing is fetched before the part is close to
// being seen.
function initRelease130(el,{chart,every=setInterval,now=Date.now}){
 const E=events130,{MIN,H,DAY,KINDS,SINCE,HALF}=E,D=figure130,root=el('e130'),soon=el('e130Soon');
 const FEW=10,SERVICE='https://btc-spot-minute-sg-0qlf.onrender.com/public-minute/event?t=',CANDLES='https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=240&startTime=',BUREAU='https://api.bls.gov/publicAPI/v1/timeseries/data/';
 const add=(p,t,s,css)=>{const n=document.createElement(t);if(s!=null)n.textContent=s;if(css)n.className=css;p.appendChild(n);return n};
 const button=(p,s,f)=>{const b=add(p,'button',s);b.type='button';b.onclick=f;return b};
 const get=async url=>{const r=await fetch(url,{credentials:'omit',cache:'no-cache',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error(String(r.status));return r.json()};
 const all=E.calendar(dates130.events),out=()=>all.filter(e=>e.t<=now());
 const records=new Map(),candles=new Map(),busy=new Set();
 let seen=false,chosen=out().at(-1)?.id??null,span=60,kind='all',spot=null,shown=null,whole=false;
 try{const x=JSON.parse(localStorage.getItem('events130'));if(D.spans.some(s=>s[0]===x?.span))span=x.span;if(Object.hasOwn(KINDS,x?.kind))kind=x.kind}catch{}
 const keep=()=>{try{localStorage.setItem('events130',JSON.stringify({span,kind}))}catch{}};
 root.replaceChildren();root.classList.add('e130');
 const head=add(root,'div',null,'e130-head');add(head,'h2','经济数据公布前后');add(head,'p','时间都是 GMT+8。日期和公布值来自美国劳工统计局和美联储，'+dates130.checked+' 核对过，以官网为准。');
 const next=add(root,'div',null,'e130-next'),body=add(root,'div');body.hidden=true;
 const bar=add(body,'div',null,'e130-bar'),label=add(bar,'label','看哪一次 '),pick=add(label,'select');
 const tabs=(p,name,list,get,set)=>{
  const box=add(p,'div',null,'o112-tabs');box.setAttribute('role','group');box.setAttribute('aria-label',name);
  const show=()=>{for(const b of box.children)b.setAttribute('aria-pressed',String(b.dataset.v===String(get())))};
  for(const [value,text] of list){const b=button(box,text,()=>{set(value);keep();show();draw()});b.dataset.v=value}
  show();return box;
 };
 tabs(bar,'比较公布前后多久',D.spans.map(([m,t])=>[m,'前后 '+t]),()=>span,x=>{span=x});
 const jump=button(bar,'在 K 线上看',async()=>{
  const e=event();jump.disabled=true;const ok=await chart()?.go(e.t);jump.disabled=false;
  if(ok)el('c119').scrollIntoView({block:'start',behavior:'smooth'});else say('这一次太早，K 线图上翻不到。');
 }),png=button(bar,'生成 PNG',save),told=add(bar,'span','','o112-note');told.setAttribute('role','status');
 const title=add(body,'h3'),result=add(body,'p',null,'e130-said'),lead=add(body,'p',null,'o112-lead');
 const cols=add(body,'div',null,'e130-cols'),left=add(cols,'div'),grid=add(add(left,'div',null,'o112-scroll'),'table'),wall=add(left,'p',null,'e130-wall');
 const right=add(cols,'div',null,'e130-plot'),area=add(right,'div',null,'e130-area'),canvas=add(area,'canvas'),tip=add(right,'p',null,'e130-tip'),from=add(body,'p',null,'o112-note');
 canvas.tabIndex=0;canvas.setAttribute('role','img');canvas.setAttribute('aria-label','公布前后各两小时的走势，左右键逐格查看');
 const past=add(body,'div',null,'e130-past'),top=add(past,'div',null,'o112-head');add(top,'h3','历次对比');
 tabs(top,'筛选哪种数据',[['all','全部'],...Object.entries(KINDS).map(([k,x])=>[k,x.name])],()=>kind,x=>{kind=x});
 const sum=add(past,'p',null,'e130-sum'),scroll=add(past,'div',null,'o112-scroll'),rows=add(scroll,'table'),more=button(past,'',()=>{whole=!whole;draw()}),note=add(body,'p',null,'o112-note');
 more.className='o112-all';
 globalThis.theme115?.pen(canvas);globalThis.theme115?.on(()=>paint());
 const say=s=>{told.textContent=s},event=()=>all.find(e=>e.id===chosen)??null;
 const when=t=>E.clock(t,5,10).replace('-','月').replace(/^0/,'').replace('月0','月')+'日 '+E.week(t)+' '+E.clock(t,11,16);
 const full=e=>KINDS[e.k].full+(e.k==='fomc'?'':' '+ +e.ref.slice(5)+' 月');
 // What there is of a release: the price, and what was recorded around it.
 function record(e){
  const x=records.get(e.id)?.x,k=candles.get(e.id);
  return x||k?E.priced(E.record(e.t,x),k??[]):null;
 }
 const open=e=>now()-e.t<(span+2)*MIN; // too early for as much as was asked for
 // One row of the table below. What is long over stands in dates130.js.
 function brief(e){
  if(e.s)return e.s[span];
  const r=open(e)?null:record(e);
  return r?E.row(E.compare(r,span)):null;
 }
 // The note about a release in this browser: its figures, or how often they were asked for.
 function known(e){
  let x=null;
  try{x=JSON.parse(localStorage.getItem('events130:'+e.id));if(x?.v&&E.said({...e,v:x.v}))e.v=x.v}catch{}
  return x;
 }
 for(const e of out())if(!e.v)known(e);
 // One request at a time for each thing, and after a failure not at once again.
 async function once(key,due,f){
  if(busy.has(key)||!due)return;
  busy.add(key);let wait=0;
  try{await f()}catch{wait=60000}
  setTimeout(()=>busy.delete(key),wait);
  shown=null;draw();
 }
 function load(e){
  const t=now(),k=candles.get(e.id),x=records.get(e.id),end=Math.min(t,e.t+2*H);
  // The last minute counts once it is over, so the candles are read again after that.
  void once(e.id+'k',!k||k.at<e.t+2*H&&t-k.at>MIN,async()=>{
   const v=await get(CANDLES+(e.t-2*H)+'&endTime='+(end-1));
   if(!Array.isArray(v)||!v.length||!v.every((c,i)=>c[0]===e.t-2*H+i*MIN&&[1,2,3,4].every(j=>+c[j]>0)))throw Error('candles');
   candles.set(e.id,Object.assign(v,{at:t}));
  });
  void once(e.id,e.t>=SINCE&&(!x||!x.done&&t-x.at>MIN),async()=>{
   const v=E.read(await get(SERVICE+e.t),e.t);
   records.set(e.id,{x:v,at:now(),done:v.done===true});
  });
  void once(e.id+'v',!e.v&&E.SERIES[e.k]&&t-e.t>MIN&&t-e.t<10*DAY,()=>published(e));
 }
 // What the statistics office published, for a release that dates130.js does not have yet.
 // It answers 25 questions a day from one address, so few are asked and the answer is kept.
 async function published(e){
  const x=known(e),put=v=>{try{localStorage.setItem('events130:'+e.id,JSON.stringify(v))}catch{}};
  if(e.v)return;
  if(x?.n>=8||now()-(x?.at??0)<10*MIN)throw Error('later');
  put({n:(x?.n??0)+1,at:now()});
  const series={};
  for(const id of E.SERIES[e.k]){
   const v=await get(BUREAU+id);
   if(v.status!=='REQUEST_SUCCEEDED')throw Error('bureau');
   series[id]=Object.fromEntries(v.Results.series[0].data.filter(d=>/^M(?:0\d|1[0-2])$/.test(d.period)&&/^-?[\d.]+$/.test(d.value)).map(d=>[d.year+'-'+d.period.slice(1),+d.value]));
   if(!(e.ref in series[id]))throw Error('not out yet');
  }
  const v=E.figures(e,series);
  if(!v)throw Error('figures');
  e.v=v;put({v});chart()?.changed();
 }
 const cell=(tr,s,css,tag='td')=>add(tr,tag,s,css);
 function coming(){
  const t=now(),list=all.filter(e=>e.t>t).slice(0,3);
  soon.hidden=!list.length;
  if(list.length)soon.textContent='下一个：'+E.about(list[0])+'　'+when(list[0].t)+'　还有 '+E.until(list[0].t-t);
  if(!seen)return;
  next.replaceChildren(...list.map((e,i)=>{
   const box=document.createElement('div');if(!i)box.dataset.first='';
   add(box,'b',full(e));add(box,'strong',when(e.t));add(box,'span','还有 '+E.until(e.t-t)+(e.k==='fomc'?'，'+E.clock(e.t+KINDS.fomc.talk,11,16)+' 开记者会':''));
   if(e.was)add(box,'small','改期了，原定 '+when(e.was),'o112-warn');
   return box;
  }));
 }
 function draw(){
  coming();
  body.hidden=!chosen;
  if(!seen||body.hidden)return;
  const list=out(),key=list.map(e=>e.id).join(),e=event(),t=now();
  if(pick.key!==key){pick.key=key;pick.replaceChildren(...list.toReversed().map(e=>{const o=document.createElement('option');o.value=e.id;o.textContent=E.clock(e.t,0,10)+'　'+E.about(e);return o}))}
  pick.value=chosen;load(e);
  title.textContent=full(e)+'　'+when(e.t);
  result.replaceChildren((E.said(e)??'公布值还没更新到这里，请先看官网。')+'　');
  const a=add(result,'a','官方日程');a.href=KINDS[e.k].page;a.target='_blank';a.rel='noopener noreferrer';
  const r=record(e),wait=open(e),c=r&&!wait?E.compare(r,span):null;
  png.disabled=!c;jump.disabled=t-e.t>900*240*MIN;
  lead.textContent=wait?'刚公布 '+E.until(t-e.t)+'，前后 '+D.spanned(span)+'要到 '+E.clock(e.t+(span+2)*MIN,11,16)+' 才齐，可以先看短一点的。':!r?busy.has(e.id+'k')?'正在读取…':'价格暂时读不到，稍后会自动再试。':D.sentence(c)+'这只是时间上的先后，不代表是数据造成的。';
  cols.dataset.full=String(!!r?.full);left.hidden=!c?.walls&&!r?.full;grid.replaceChildren();wall.hidden=!c?.walls;right.hidden=!r;
  if(c&&r.full){
   const h=add(add(grid,'thead'),'tr');for(const s of ['','公布前 '+D.spanned(span),'公布后 '+D.spanned(span),'对比'])cell(h,s,null,'th');
   const b=add(grid,'tbody');for(const x of D.table(c)){const tr=add(b,'tr');x.forEach((s,i)=>cell(tr,s,s==='没有数据'?'e130-none':x[0]==='价格涨跌'&&(i===1||i===2)?s[0]==='+'?'o112-up':'o112-down':null,i?'td':'th'))}
   if(c.walls)wall.textContent=D.walls(c.walls,D.spanned(span));
  }
  from.textContent=(c?D.source(r,c):'')+(r?.full?'挂单只算现价上下 1% 以内，单位是美元。':e.t<SINCE?'挂单、合约持仓和强平从 '+E.clock(SINCE,0,10)+' 的非农开始记录，更早的只有价格。':'这一次的挂单、合约持仓和强平暂时读不到，稍后会自动再试。');
  paint();history(list);
 }
 function paint(){
  const e=event(),r=e&&record(e),W=area.clientWidth,h=area.clientHeight;
  if(!seen||!r||!W||right.hidden)return;
  const dpr=Math.min(3,globalThis.devicePixelRatio||1),g=canvas.getContext('2d'),s=D.series(r);
  canvas.width=Math.round(W*dpr);canvas.height=Math.round(h*dpr);g.setTransform(dpr,0,0,dpr,0,0);
  canvas.axis=D.plot(g,{x:0,y:0,w:W,h},e.t,s,{span,talk:(KINDS[e.k].talk??0)/MIN,spot,tone:globalThis.theme115?.dark?D.NIGHT:D.TONE});
  tip.textContent=spot===null?'浅色底是正在比较的前后 '+D.spanned(span)+'，竖线是公布的时刻'+(e.k==='fomc'?'，虚线是记者会开始':'')+'。鼠标移上去看每一分钟。':D.reading(e.t,s,spot);
 }
 function history(list){
  const some=list.filter(e=>kind==='all'||e.k===kind).toReversed().map(e=>[e,brief(e)]),t=D.spanned(span),got=some.filter(x=>x[1]?.[0]!=null&&x[1][1]!=null);
  const id=JSON.stringify([kind,span,chosen,whole,some.map(x=>[x[0].id,x[0].v,x[1]])]);if(shown===id)return;shown=id;
  const up=got.filter(x=>x[1][0]>0).length,mean=got.reduce((s,x)=>s+x[1][1]-x[1][2],0)/got.length;
  sum.textContent=got.length?(kind==='all'?'':KINDS[kind].name+' ')+'一共 '+got.length+' 次，公布后 '+t+'上涨 '+up+' 次，下跌 '+(got.length-up)+' 次，最高和最低平均相差 '+D.pc(mean).slice(1)+'。次数少，不能用来预测下一次。':'还没有记录。';
  // The columns after the price appear with the first release that has them.
  const wide=some.some(x=>x[1]?.length>3),none='没有数据';
  rows.replaceChildren();
  const h=add(add(rows,'thead'),'tr');for(const s of ['哪一次','公布结果','价格','最高 / 最低',...wide?['买单挂单','卖单挂单','合约持仓','多单强平','空单强平']:[]])cell(h,s,s==='公布结果'?'e130-left':null,'th');
  const b=add(rows,'tbody'),share=(x,n)=>x==null?none:D.pc(x,n);
  more.hidden=some.length<=FEW;more.textContent=whole?'只看最近 '+FEW+' 次':'显示全部 '+some.length+' 次';
  for(const [e,x] of whole?some:some.slice(0,FEW)){
   const tr=add(b,'tr');if(e.id===chosen)tr.dataset.on='';
   button(cell(tr,null),E.clock(e.t,2,10)+'　'+E.about(e),()=>choose(e.id));
   cell(tr,E.brief(e)??'还没更新','e130-left');
   if(!x){cell(tr,open(e)?'还在记录':'点开看','e130-none').colSpan=wide?7:2;continue}
   cell(tr,share(x[0]),x[0]>0?'o112-up':x[0]<0?'o112-down':null);
   cell(tr,x[1]==null?none:D.pc(x[1])+' / '+D.pc(x[2]));
   if(!wide)continue;
   if(x.length<=3){cell(tr,'只有价格','e130-none').colSpan=5;continue}
   for(const i of [3,4])cell(tr,share(x[i],1));
   cell(tr,share(x[5]));
   for(const i of [6,7])cell(tr,x[i]==null?none:D.money(x[i]));
  }
  note.textContent='表里都是公布后 '+t+'。'+(wide?'挂单是现价上下 1% 以内，公布后均值和公布前均值相差多少。Hyperliquid 不推送强平，只算逐单核实到的，会偏少。':'')+'市场预期没有可用的免费来源，所以没有列。';
 }
 function choose(id){chosen=id;spot=null;say('');draw()}
 async function save(){
  const e=event(),r=record(e);
  png.disabled=true;let ok=false;
  try{ok=await shot116.save(D.picture(e,r,E.compare(r,span)),'btc-'+e.id+'-'+span+'m.png')}catch(error){console.error(error)}
  png.disabled=false;say(ok?'PNG 已保存。':'PNG 没有生成，请再点一次。');
 }
 pick.onchange=()=>choose(pick.value);
 const here=()=>root.scrollIntoView({block:'start',behavior:'smooth'});
 soon.onclick=here;
 const point=e=>{const r=canvas.getBoundingClientRect(),a=canvas.axis;if(!a)return;const m=(e.clientX-r.left-a.left)/(a.right-a.left)*2*HALF-HALF;spot=m>=-HALF&&m<=HALF?Math.min(HALF-1,Math.floor(m)):null;paint()};
 canvas.addEventListener('pointermove',point);canvas.addEventListener('pointerdown',point);
 canvas.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch'){spot=null;paint()}});
 canvas.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight','Escape'].includes(e.key))return;
  e.preventDefault();
  spot=e.key==='Escape'?null:Math.max(-HALF,Math.min(HALF-1,(spot??0)+(e.key==='ArrowRight'?5:-5)));paint();
 });
 new ResizeObserver(()=>paint()).observe(area);
 new IntersectionObserver(list=>{seen=list.at(-1).isIntersecting;if(seen)draw()},{rootMargin:'300px'}).observe(root);
 every(()=>{if(!document.hidden)draw()},15000);
 coming();
 return {
  marks:()=>all.map(e=>({id:e.id,t:e.t,name:E.about(e),lines:[full(e),E.clock(e.t,5,16)+' '+E.week(e.t),...(e.t>now()?['还没公布，还有 '+E.until(e.t-now())]:[E.said(e)??'公布值还没更新到这里','点一下看公布前后的对比'])]})),
  picked(id){if(all.find(e=>e.id===id).t<=now())choose(id);here()}
 };
}
