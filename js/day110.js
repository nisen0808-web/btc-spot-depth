import {SLOT,HOUR,num,usd,date,hour,local,sampling} from './format.js?v=125';
import {strength,pressureZone} from './metrics.js?v=125';
import {fetchBatch,fetchDay,mergeBatch} from './data.js?v=125';

// A fixed look at the latest 24 hours for first-time readers. It ignores the
// replayed period and the chosen comparison, and leaves out what it can't show.
// The latest figures are minute snapshots. Ten-minute means are enough for the
// day behind them, and both come in short: only the latest minute has its book.
const FONT='Arial,"Microsoft YaHei","PingFang SC",sans-serif';
const DAY=24*HOUR,SLACK=600,EXPECTED=36,RADIUS=.01;
const median=a=>{const s=[...a].sort((x,y)=>x-y),k=s.length>>1;return s.length%2?s[k]:(s[k-1]+s[k])/2};

const near=r=>r.near??strength(r),short=r=>({t:r.t,mid:r.mid,near:near(r)});

function change(from,to){return {from,to,delta:to-from,pct:100*(to-from)/from}}

function price(rows,past=rows){
 const last=rows.at(-1),first=past.find(r=>r.t>=last.t-DAY)??last;
 return first.t<=last.t-DAY+SLACK?change(first.mid,last.mid):null;
}
// The first readable minute may sit a little after the exact reference.
function interest(minutes,end){
 const pick=(from,to,step)=>{
  for(let t=from;t!==to;t+=step){const v=minutes.get(t*1000)?.btc;if(v>0)return {t,v}}
 };
 const now=pick(end-60,end-60-SLACK,-60);
 const ref=now&&pick(now.t-DAY,now.t-DAY+SLACK+60,60);
 return ref?change(ref.v,now.v):null;
}
function liquidations(minutes,end){
 let long=0,short=0,covered=0,n=0;
 for(const r of minutes.values()){
  const t=r.t/1000;
  if(t<end-DAY||t>=end)continue;
  covered+=r.force.covered;n+=r.force.n;
  long+=Math.round((r.force.long||0)*100);short+=Math.round((r.force.short||0)*100);
 }
 const share=covered/(EXPECTED*DAY/60);
 return share<.5?null:{long:long/100,short:short/100,n,share};
}
// One minute swings too much, so compare the last hour with the whole day.
// Shares over a narrower band aren't comparable, so only full 1% minutes count.
function balance(rows,end,step,past=rows,wide=step){
 const scores=(list,from)=>list.filter(r=>r.t>=from&&r.t<end).map(near).filter(s=>s.score!=null&&Math.abs(s.span-RADIUS)<=1e-8).map(s=>s.score);
 const day=scores(past,end-DAY),recent=scores(rows,end-HOUR);
 if(day.length<DAY/wide/2||recent.length<HOUR/step/2)return null;
 return {now:median(recent),day:median(day)};
}
export function dayModel({rows,lows,minutes,failed,past}){
 const step=past?60:SLOT,last=rows.at(-1),end=last.t+step;
 const wall=side=>pressureZone(last,side,1,lows);
 const loading=!minutes?.size&&!failed;
 return {end,step,mixed:!!past,loading,price:price(rows,past),
  rows:[...(past??[]).filter(r=>r.t<rows[0].t),...rows].filter(r=>r.t>=last.t-DAY),
  oi:loading?null:interest(minutes,end),force:loading?null:liquidations(minutes,end),
  balance:balance(rows,end,step,past,past&&600),bid:wall(0),ask:wall(2)};
}

const money=v=>v>=1e8?num(v/1e8)+' 亿美元':v>=1e4?usd(v/1e4)+' 万美元':usd(v)+' 美元';
const pct=v=>Math.abs(v).toFixed(1)+'%';
const flat=c=>Math.abs(c.pct)<.05;
const until=m=>date(m.end)+' '+hour(m.end);
export function daySentences(m){
 const out=[],{price:p,oi,force:f,balance:b}=m;
 out.push(!p?'现货记录还不满 24 小时，暂时没法和前一天比。':
  flat(p)?'近 24 小时 BTC 基本没变，现在 '+usd(p.to)+' 美元。':
  '近 24 小时 BTC 从 '+usd(p.from)+' 美元'+(p.delta>0?'涨':'跌')+'到 '+usd(p.to)+' 美元，'+(p.delta>0?'涨 ':'跌 ')+pct(p.pct)+'。');
 if(m.loading)out.push('持仓和强平正在读取。');
 else{
  out.push(!oi?'六所永续持仓数据不齐，暂时不比较。':flat(oi)?'六所永续持仓基本没变。':
   '六所永续持仓'+(oi.delta>0?'增加 ':'减少 ')+usd(Math.abs(oi.delta))+' BTC（'+pct(oi.pct)+'）。');
  const low=f&&f.share<.95&&'推送只覆盖了 '+Math.floor(f.share*100)+'% 的时间';
  const sides=f&&[['空单',f.short],['多单',f.long]].sort((x,y)=>y[1]-x[1]).map(([k,v])=>v?k+'约 '+money(v):'没有收到'+k);
  out.push(!f?'强平推送缺得太多，暂时不比较多空。':!f.n?'三所没有收到强平样本'+(low?'，但'+low+'，可能有漏掉的。':'。'):
   '三所已收到的强平样本里，'+sides.join('，')+
   (low?'，'+low+'，金额会偏低。':'。'));
 }
 if(b){
  const gap=b.now-b.day;
  out.push('近 1 小时近价买单占比中位数 '+b.now.toFixed(1)+'%，'+(Math.abs(gap)<2?'和近 24 小时的 '+b.day.toFixed(1)+'% 差不多。':
   (gap>0?'高于':'低于')+'近 24 小时的 '+b.day.toFixed(1)+'%。'));
 }
 return out;
}

// Sized for a phone timeline, where 1,600 pixels shrink to about a quarter.
export function drawTweet(canvas,m){
 const W=canvas.width=1600,H=canvas.height=900,g=canvas.getContext('2d');
 const ink='#121f39',muted='#50617b',buy='#00775e',sell='#bf1b55';
 const write=(x,y,s,size,color=ink,weight=700,align='left')=>{
  g.font=weight+' '+size+'px '+FONT;
  g.fillStyle=color;g.textAlign=align;g.textBaseline='alphabetic';g.fillText(s,x,y);
 };
 const signed=(c,s)=>(flat(c)?'':c.delta>0?'+':'−')+s;
 const tone=c=>flat(c)?ink:c.delta>0?buy:sell;
 g.fillStyle='#fff';g.fillRect(0,0,W,H);
 write(60,112,'BTC '+usd(m.price.to)+' 美元',80);
 write(W-60,112,signed(m.price,pct(m.price.pct)),92,tone(m.price),700,'right');
 write(60,172,'近 24 小时 · 截至 '+until(m)+' GMT+8'+(m.step===600?' · 10 分钟均值':''),36,muted,400);

 const left=60,right=W-60,top=250,bottom=520,start=m.end-m.step-DAY;
 const mids=m.rows.map(r=>r.mid),lo=Math.min(...mids),hi=Math.max(...mids);
 const x=t=>left+(right-left)*(t-start)/DAY,y=v=>hi===lo?(top+bottom)/2:bottom-(bottom-top)*(v-lo)/(hi-lo);
 g.strokeStyle='#dce3ed';g.lineWidth=2;
 for(const v of [lo,hi]){g.beginPath();g.moveTo(left,y(v));g.lineTo(right,y(v));g.stroke()}
 g.beginPath();
 m.rows.forEach((r,i)=>{
  const prior=m.rows[i-1];
  if(!prior||r.t-prior.t>SLACK)g.moveTo(x(r.t),y(r.mid));else g.lineTo(x(r.t),y(r.mid));
 });
 g.strokeStyle='#2867db';g.lineWidth=6;g.lineJoin=g.lineCap='round';g.stroke();
 g.beginPath();g.arc(right,y(m.price.to),12,0,Math.PI*2);g.fillStyle='#2867db';g.fill();
 write(left,top-14,'最高 '+usd(hi),34,muted,400);
 write(left,bottom+42,'最低 '+usd(lo),34,muted,400);

 const {oi,force:f}=m,band=z=>z?usd(z.lo)+'–'+usd(z.hi):'—';
 const worth=z=>z?(z.partial?'可见至少 ':'')+money(z.amount):'暂无可见挂单';
 const blocks=[
  ['六所永续持仓',oi?signed(oi,usd(Math.abs(oi.delta))+' BTC'):'数据不齐',oi?signed(oi,pct(oi.pct)):'',oi?tone(oi):muted],
  ['三所强平样本',f?'空 '+(f.short?money(f.short):'未收到'):'推送缺得太多',f?'多 '+(f.long?money(f.long):'未收到')+(f.share<.95?' · 不全':''):'',f?ink:muted],
  ['最大买档 / 美元',band(m.bid),worth(m.bid),buy],['最大卖档 / 美元',band(m.ask),worth(m.ask),sell]];
 blocks.forEach(([name,value,note,color],i)=>{
  const at=left+i*380;
  g.fillStyle='#dce3ed';g.fillRect(at,610,340,3);
  write(at,662,name,34,muted,400);
  let size=44;
  const fits=()=>{g.font='700 '+size+'px '+FONT;return g.measureText(value).width<=345};
  while(size>30&&!fits())size-=2;
  write(at,722,value,size,color);
  write(at,772,note,34,i===0&&oi?color:muted,400);
 });
 write(60,858,'六所现货直采，挂单可撤，强平只计已收到的样本',30,muted,400);
 write(W-60,858,'@PhyrexNi',40,ink,700,'right');
 g.save();g.translate(W/2,400);g.rotate(-.078);
 g.globalAlpha=.045;g.textBaseline='middle';
 g.font='bold 260px Arial,sans-serif';g.textAlign='center';g.fillStyle='#162f57';g.fillText('@PhyrexNi',0,0);
 g.restore();
}

function saveTweet(m,button,note){
 const done=text=>{button.disabled=false;note.textContent=text};
 button.disabled=true;note.textContent='正在生成推文图…';
 try{
  const sheet=document.createElement('canvas');
  drawTweet(sheet,m);
  sheet.toBlob(blob=>{
   if(blob?.type!=='image/png')return done('图片生成失败，请重试。');
   const url=URL.createObjectURL(blob),link=document.createElement('a');
   setTimeout(()=>URL.revokeObjectURL(url),60000);
   link.href=url;link.download='BTC-24h-'+local(m.end).replace(/[-: ]/g,'')+'-GMT+8.png';
   document.body.appendChild(link);link.click();link.remove();
   done('已生成截至 '+until(m)+' 的推文图。');
  },'image/png');
 }catch{done('图片生成失败，请重试。')}
}
export function renderDay(cfg){
 const get=id=>document.getElementById(id),root=get('day110');
 if(!root)return;
 const m=dayModel(cfg),[lead,...rest]=daySentences(m),button=get('saveTweet');
 root.hidden=false;
 get('dayLead').textContent=get('dayBrief').textContent=lead;get('dayRest').textContent=rest.join('');
 get('dayTime').textContent='截至 '+until(m)+' GMT+8 · '+(m.mixed?'六所现货，当时价格取 10 分钟均值':sampling())+' · 含 Deribit 延迟持仓';
 button.disabled=!m.price||m.loading;
 button.onclick=()=>saveTweet(m,button,get('dayMsg'));
}

// Runs by itself, so that the page's first lines need none of the big charts.
// The first sentence only takes prices. The futures minutes for the rest are handed
// over once somebody opens that tab.
export function startDay(){
 const note=document.getElementById('dayTime');
 let day=null,perps=null,timer,busy=false;
 function draw(){
  if(day)renderDay({rows:day.rows,lows:day.lows,past:day.past,minutes:perps?.minutes,failed:perps?.failed});
 }
 // Minutes that follow. The last of them is the one that is shown in full.
 function add(rows,batch){
  if(!batch.rows.length)return {};
  const {rows:next,lows}=mergeBatch(null,batch),from=next[0].t;
  return {rows:[...rows.filter(r=>r.t<from).map(short),...next.slice(0,-1).map(short),next.at(-1)],lows};
 }
 async function read(){
  if(document.hidden||busy)return;
  clearTimeout(timer);busy=true;
  let wait=30000;
  try{
   const now=Date.now()/1000;
   if(!day||now-day.end>=3600||now-day.pastEnd>=600+45){
    const {last,...next}=await fetchDay();
    if(!(next.end<day?.end))day={...next,...add(next.rows,last)};
   }else if(now-day.end>=60){
    const batch=await fetchBatch(60,'?after='+day.end*1000);
    if(batch.end>day.end)day={...day,end:batch.end,...add(day.rows,batch)};
   }
   draw();
   wait=Math.max(15000,(day.end+64)*1000-Date.now());
  }catch{if(!day)note.textContent='近 24 小时概况暂时读不到，稍后自动重试。'}
  busy=false;timer=setTimeout(read,wait);
 }
 read();
 document.addEventListener('visibilitychange',read);
 return {perps(store){perps=store;store.subscribe(draw)}};
}
