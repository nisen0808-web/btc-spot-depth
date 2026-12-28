// The releases that the page marks on the chart and compares before and after: US CPI,
// payrolls and the rate decision. Dates and figures are the ones of the agencies that
// publish them and stand in dates130.js. Everything says only what came before and what
// came after, never why. What was not recorded is null and never a zero.
const events130=(()=>{
const MIN=60000,H=60*MIN,DAY=24*H;
// The service records the minutes around a release from this one on.
const SINCE=Date.UTC(2027,0,8,13,30);
const KINDS={
 cpi:{name:'CPI',full:'美国 CPI',time:'08:30',page:'https://www.bls.gov/schedule/news_release/cpi.htm'},
 nfp:{name:'非农',full:'美国非农就业',time:'08:30',page:'https://www.bls.gov/schedule/news_release/empsit.htm'},
 // The statement comes at two, the press conference half an hour later.
 fomc:{name:'议息',full:'美联储议息会议',time:'14:00',page:'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm',talk:30*MIN}};
const VENUES=['binance','coinbase','okx','bybit','kraken'],PERPS=['binance','hyperliquid','okx','bybit','deribit','kraken'];
const NAMES={binance:'Binance',coinbase:'Coinbase',okx:'OKX',bybit:'Bybit',kraken:'Kraken',hyperliquid:'Hyperliquid',deribit:'Deribit'};
const F=Number.isFinite;
// The moment of a New York wall clock. The time zone data of the machine knows when
// summer time begins and ends there.
let zone;
function newYork(day,time){
 zone??=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
 const want=Date.parse(day+'T'+time+':00Z');
 for(const hours of [4,5]){
  const t=want+hours*H,p=Object.fromEntries(zone.formatToParts(t).map(x=>[x.type,x.value]));
  if(p.year+'-'+p.month+'-'+p.day===day&&p.hour+':'+p.minute===time)return t;
 }
 throw Error('time');
}
const clock=(t,from=5,to=16)=>new Date(t+8*H).toISOString().slice(from,to).replace('T',' ');
const WEEK='日一二三四五六',week=t=>'周'+WEEK[new Date(t+8*H).getUTCDay()];
// was is the day a release was first announced for, if it has been moved.
const calendar=list=>list.map(e=>({...e,v:e.v??null,t:newYork(e.day,KINDS[e.k].time),was:e.was?newYork(e.was,KINDS[e.k].time):null})).sort((a,b)=>a.t-b.t);
const one=x=>Math.round((x+Number.EPSILON*Math.sign(x))*10)/10;
// The series of the statistics office behind a release. The first one shows whether the
// month is out yet.
const SERIES={cpi:['CUSR0000SA0','CUUR0000SA0','CUSR0000SA0L1E','CUUR0000SA0L1E'],nfp:['CES0000000001','LNS14000000']};
// series: {id: {'2026-11': 324.122}} as the statistics office publishes it.
function figures(e,series){
 const back=n=>{const d=new Date(e.ref+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()-n);return d.toISOString().slice(0,7)};
 const at=(id,n=0)=>F(series[id]?.[back(n)])?series[id][back(n)]:null;
 const grown=(id,a,b)=>at(id,a)&&at(id,b)?one(100*(at(id,a)/at(id,b)-1)):null;
 if(e.k==='cpi'){
  const v={mom:grown('CUSR0000SA0',0,1),yoy:grown('CUUR0000SA0',0,12),core:grown('CUSR0000SA0L1E',0,1),coreYoy:grown('CUUR0000SA0L1E',0,12),was:grown('CUUR0000SA0',1,13),coreWas:grown('CUUR0000SA0L1E',1,13)};
  return v.mom===null||v.core===null?null:v;
 }
 const jobs=at('CES0000000001'),last=at('CES0000000001',1),before=at('CES0000000001',2),rate=at('LNS14000000');
 return jobs===null||last===null||rate===null?null:{jobs:jobs-last,prev:before===null?null:last-before,rate,rateWas:at('LNS14000000',1)};
}
const num=(x,n=0)=>x.toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n});
const minus=s=>s.replace('-','−'),pct=(x,n=1)=>minus(num(x,n))+'%',year=x=>x===null?'同比没有公布':'同比 '+pct(x),jobs=x=>minus(num(x/10,1))+' 万';
// What was published, in a line.
function said(e){
 const v=e.v;
 if(!v)return null;
 if(e.k==='cpi')return year(v.yoy)+(v.was===null?'':'（前值 '+pct(v.was)+'）')+'，环比 '+pct(v.mom)+'；核心'+year(v.coreYoy)+(v.coreWas===null?'':'（前值 '+pct(v.coreWas)+'）')+'，环比 '+pct(v.core);
 if(e.k==='nfp')return '就业'+(v.jobs<0?'减少 '+jobs(-v.jobs):'增加 '+jobs(v.jobs))+'人'+(v.prev===null?'':'（前值修正为 '+jobs(v.prev)+'）')+'，失业率 '+pct(v.rate)+(v.rateWas===null?'':'（前值 '+pct(v.rateWas)+'）');
 return (v.move>0?'加息 '+num(v.move,2)+' 个百分点到 ':v.move<0?'降息 '+num(-v.move,2)+' 个百分点到 ':v.move===0?'利率不变，':'利率区间 ')+num(v.lo,2)+'% 至 '+num(v.hi,2)+'%';
}
// The same for a row of a table.
function brief(e){
 const v=e.v;
 if(!v)return null;
 return e.k==='cpi'?year(v.yoy)+'，环比 '+pct(v.mom):e.k==='nfp'?(v.jobs>0?'+':'')+jobs(v.jobs)+'人，失业率 '+pct(v.rate):said(e);
}
const about=e=>KINDS[e.k].name+(e.k==='fomc'?'会议':' '+(+e.ref.slice(5))+' 月');
function until(ms){
 const m=Math.max(0,Math.floor(ms/MIN)),d=Math.floor(m/1440),h=Math.floor(m/60)%24;
 return d?d+' 天 '+h+' 小时':h?h+' 小时 '+m%60+' 分钟':m?m+' 分钟':'不到 1 分钟';
}
// The answer of the service: 240 minutes from two hours before, each null or [price, depth
// by venue, open interest by venue, liquidations by venue], and the large orders.
function read(x,t){
 const N=(v,max=1e13)=>v===null||F(v)&&v>=0&&v<max,pairs=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(p=>p===null||Array.isArray(p)&&p.length===2&&p.every(v=>F(v)&&v>=0&&v<1e13));
 const ok=x?.version===130&&x.t===t&&Array.isArray(x.rows)&&x.rows.length===240&&x.rows.every(r=>r===null||Array.isArray(r)&&r.length===4&&N(r[0],1e7)&&pairs(r[1],VENUES.length)&&Array.isArray(r[2])&&r[2].length===PERPS.length&&r[2].every(v=>N(v,1e7))&&pairs(r[3],PERPS.length))&&
  (x.walls===null||Array.isArray(x.walls)&&x.walls.length<=2000&&x.walls.every(w=>Array.isArray(w)&&w.length===7&&w.slice(2,6).every(v=>N(v))));
 if(!ok)throw Error('record');
 return x;
}
// Interval i of 240 is the minute that begins at t+(i-120) minutes. Prices and open
// interest are those at the edges, one more than there are intervals. Depth is the mean
// within one percent of the price, by venue. Without rows there is only what candles add.
function record(t,x=null){
 const rows=x?.rows??Array(240).fill(null),none=n=>Array(n).fill(null);
 const pick=(i,n)=>rows.map(r=>r?r[i].map(v=>v?v[n]:null):none(i===1?VENUES.length:PERPS.length));
 const mid=rows.map(r=>r?.[0]??null),oi=rows.map(r=>r?r[2]:none(PERPS.length));
 return {t,full:!!x,p:[...mid,null],hi:mid,lo:mid,buy:pick(1,0),sell:pick(1,1),oi:[...oi,none(PERPS.length)],long:pick(3,0),short:pick(3,1),walls:x?.walls??null};
}
const HALF=120;
// One-minute candles of Binance for the same hours. They are exact to the minute.
function priced(r,rows){
 const first=r.t-HALF*MIN,by=new Map(rows.map(x=>[+x[0],x])),at=i=>by.get(first+i*MIN);
 return {...r,p:r.p.map((p,i)=>at(i)?+at(i)[1]:i&&at(i-1)?+at(i-1)[4]:p),hi:r.hi.map((v,i)=>at(i)?+at(i)[2]:v),lo:r.lo.map((v,i)=>at(i)?+at(i)[3]:v)};
}
const ENOUGH=.8;
// The same span before and after, in minutes. A venue counts only if it was there on both
// sides, or one that dropped out would read as orders that were taken away.
function compare(r,span){
 const h=HALF,n=span,sides=[[h-n,h],[h,h+n]],price=i=>r.p[i]??null,change=(a,b)=>a&&b?b/a-1:null;
 const sides2=(ids,rows,f)=>{
  const all=ids.map((id,v)=>{
   const m=sides.map(([a,b])=>{const x=rows.slice(a,b).map(y=>y[v]).filter(F);return x.length>=ENOUGH*n?f(x):null});
   return m.every(F)?{id,m}:null;
  }).filter(Boolean);
  return all.length?{before:all.reduce((s,x)=>s+x.m[0],0),after:all.reduce((s,x)=>s+x.m[1],0),ids:all.map(x=>x.id)}:null;
 };
 const add=x=>x.reduce((s,y)=>s+y,0),depth=rows=>sides2(VENUES,rows,x=>add(x)/x.length),taken=rows=>sides2(PERPS,rows,add);
 // The reading at an edge, or the nearest one within two minutes.
 const near=(i,v)=>{for(let d=0;d<=2;d++)for(const j of [i-d,i+d])if(F(r.oi[j]?.[v]))return r.oi[j][v];return null};
 const held=PERPS.map((id,v)=>({id,at:[h-n,h,h+n].map(i=>near(i,v))})).filter(x=>x.at.every(F)),sum=f=>held.reduce((s,x)=>s+f(x.at),0);
 const oi=held.length?{at:sum(a=>a[1]),before:sum(a=>a[1]-a[0]),after:sum(a=>a[2]-a[1]),ids:held.map(x=>x.id)}:null;
 const high=r.hi.slice(h,h+n).filter(F),low=r.lo.slice(h,h+n).filter(F),full=high.length===n&&price(h);
 return {span,price:price(h),before:change(price(h-n),price(h)),after:change(price(h),price(h+n)),
  high:full?Math.max(...high)/price(h)-1:null,low:full?Math.min(...low)/price(h)-1:null,
  buy:depth(r.buy),sell:depth(r.sell),oi,long:taken(r.long),short:taken(r.short),walls:r.walls?walls(r.walls,r.t,span*MIN):null};
}
// What became of the large orders that stood at the moment itself, and what came after.
// A wall is [market, side, price, dollars, from, to, how it ended].
function walls(list,t,span){
 const stood=list.filter(w=>w[4]<=t&&(!w[5]||w[5]>t)),gone=stood.filter(w=>w[5]&&w[5]<=t+span),count=y=>gone.filter(w=>w[6]===y).length;
 const eaten=count('eaten'),lost=count('lost');
 return {stood:stood.length,usd:stood.reduce((s,w)=>s+w[3],0),eaten,lost,pulled:gone.length-eaten-lost,left:stood.length-gone.length,came:list.filter(w=>w[4]>t&&w[4]<=t+span).length};
}
// One row of the table of all releases: price after, highest, lowest, then bids, asks and
// open interest as shares, then liquidations in dollars. dates130.js holds the same
// numbers for the releases that are long over, rounded.
function row(c){
 const share=x=>x?x.after/x.before-1:null;
 return [c.after,c.high,c.low,...(c.buy||c.sell||c.oi||c.long||c.short?[share(c.buy),share(c.sell),c.oi?c.oi.after/c.oi.at:null,c.long?.after??null,c.short?.after??null]:[])];
}
return {SINCE,HALF,KINDS,VENUES,PERPS,NAMES,SERIES,MIN,H,DAY,newYork,clock,week,calendar,figures,said,brief,about,until,read,record,priced,compare,row,num,minus,pct};
})();
