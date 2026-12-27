import test from 'node:test';
import assert from 'node:assert/strict';
import {setSlot,VENUES} from '../js/format.js?v=125';
import {dayModel,daySentences} from '../js/day110.js';
import {parseDay} from '../js/data.js?v=125';
import {strength} from '../js/metrics.js?v=125';

const DAY=86400,end=1797980400;
function data({from=45000,to=48600,count=1441,perps=1440,late=0,oi=[250000,244000],long=1e4,short=5e4,covered=36,n=1}={}){
 setSlot(60);
 const rows=Array.from({length:count},(_,i)=>{
  const t=end-(count-i)*60,mid=from+(to-from)*i/(count-1),score=t>=end-3600?40:55;
  return {t,mid,markets:VENUES.map(id=>({id,mid,lo:40000,hi:52000,bins:new Map([[44000,[9e6,0]],[49500,[0,8e6]]]),extra:[null,[.01,score,100-score]]}))};
 });
 const stop=end-late*60;
 const minutes=new Map(Array.from({length:perps},(_,i)=>{
  const t=(stop-(perps-i)*60)*1000;
  return [t,{t,btc:oi[0]+(oi[1]-oi[0])*i/(perps-1),expected:36,force:{n,covered,long:n?long:0,short:n?short:0}}];
 }));
 return {rows,lows:[44000,49500],minutes};
}
const say=cfg=>daySentences(dayModel(cfg));

test('one day of price, open interest, liquidations and balance in plain words',()=>{
 const text=say(data());
 assert.equal(text[0],'近 24 小时 BTC 从 45,000 美元涨到 48,600 美元，涨 8.0%。');
 assert.equal(text[1],'六所永续持仓减少 6,000 BTC（2.4%）。');
 assert.equal(text[2],'三所已收到的强平样本里，空单约 7,200 万美元，多单约 1,440 万美元。');
 assert.equal(text[3],'近 1 小时近价买单占比中位数 40.0%，低于近 24 小时的 55.0%。');
 assert.match(say(data({from:48600,to:45000,oi:[100,110]})).join(''),/跌到 45,000 美元，跌 7\.4%。六所永续持仓增加 10 BTC（10\.0%）/);
 assert.match(say(data({to:45001}))[0],/基本没变/);
 assert.match(say(data({long:2e5}))[2],/多单约 2\.88 亿美元，空单约/);
});
test('short history, gaps and incomplete pushes never read as a full-day conclusion',()=>{
 const brief=dayModel(data({count:1200}));
 assert.equal(brief.price,null);assert.match(daySentences(brief)[0],/不满 24 小时/);
 assert.match(say(data({perps:700}))[1],/暂时不比较/);
 assert.match(say(data({perps:700}))[2],/缺得太多/);
 assert.match(say(data({late:15}))[1],/暂时不比较/);
 assert.match(say(data({covered:30}))[2],/只覆盖了 83% 的时间，金额会偏低/);
 assert.match(say(data({covered:10}))[2],/缺得太多/);
 assert.match(say(data({n:0}))[2],/没有收到强平样本/);
 assert.match(say(data({n:0,covered:24}))[2],/没有收到强平样本，但推送只覆盖了 66% 的时间，可能有漏掉的。/);
 assert.match(say(data({long:0}))[2],/空单约 7,200 万美元，没有收到多单。/);
 const empty={...data(),minutes:new Map()};
 assert.match(say(empty)[1],/正在读取/);
 const failed=say({...empty,failed:true}).join('');
 assert.match(failed,/持仓数据不齐.*缺得太多/);
});
test('reads the newest 24 hours of a week of ten-minute means',()=>{
 const cfg=data();setSlot(600);
 cfg.rows=Array.from({length:1008},(_,i)=>({...cfg.rows[0],t:end-(1008-i)*600,mid:i<864?30000:40000+i-864}));
 const m=dayModel(cfg);
 assert.equal(m.rows.length,145);assert.equal(m.rows[0].t,m.rows.at(-1).t-DAY);
 assert.equal(m.end,end);setSlot(60);
});
test('minutes with a narrower common radius stay out of the buy-share comparison',()=>{
 const narrow=(cfg,when)=>{
  for(const r of cfg.rows.filter(when))for(const m of r.markets)m.extra[1]=[.005,90,10];
  return dayModel(cfg).balance;
 };
 assert.deepEqual(narrow(data(),r=>r.t%300===0),{now:40,day:55});
 assert.equal(narrow(data(),r=>r.t>=end-3600),null);
});
test('the day in short says what the full books say',t=>{
 t.mock.method(Date,'now',()=>(end+5)*1000);
 const full=data(),rows=full.rows.slice(-60),tens=Array.from({length:144},(_,i)=>({...full.rows[i*10+1],t:end-86400+i*600}));
 rows[7].markets[2].extra[1]=[.005,90,10];
 const short=r=>{const near=strength(r);return near.score==null?[r.mid]:[r.mid,near.buy,near.sell]};
 const wire=m=>[m.mid,m.lo,m.hi,[...m.bins].map(([p,v])=>[p,...v]),m.extra.length===2?[null,m.extra[1],null,null]:m.extra];
 const last=rows.at(-1),q={version:1,end:end*1000,minutes:{start:(end-3600)*1000,rows:rows.map(short)},tens:{start:(end-86400)*1000,rows:tens.map(short)},
  last:{version:1,interval:60000,step:500,venues:VENUES,start:(end-60)*1000,end:end*1000,rows:[[last.t*1000,1,null,last.markets.map(wire)]]}};
 q.minutes.rows[3]=null;rows.splice(3,1);
 const got=parseDay(q);
 assert.equal(got.end,end);assert.equal(got.pastEnd,end);assert.equal(got.rows.length,59);
 const cfg={lows:full.lows,minutes:full.minutes},a=dayModel({...cfg,rows,past:tens}),b=dayModel({...cfg,rows:[...got.rows.slice(0,-1),last],past:got.past});
 const mids=m=>({...m,rows:m.rows.map(r=>[r.t,r.mid])});
 assert.deepEqual(mids(b),mids(a));assert.deepEqual(daySentences(b),daySentences(a));
 for(const bad of [{...q,version:2},{...q,end:q.end+120000},{...q,tens:{...q.tens,rows:[[1,2]]}},{...q,minutes:{...q.minutes,rows:Array(61).fill(null)}},{...q,last:null}])assert.throws(()=>parseDay(bad));
});
