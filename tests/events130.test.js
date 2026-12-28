// The releases on the chart and what happened around them. Offline: the page's own files,
// a page of plain objects and answers made up here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=name=>readFileSync(new URL('../js/'+name,import.meta.url),'utf8');
const load=(extra={})=>vm.runInNewContext(['dates130.js','events130.js','release130.js'].map(read).join('\n')+'\n;({E:events130,D:figure130,dates:dates130,init:initRelease130})',{Intl,URL,AbortSignal,console,...extra});
const {E,D,dates}=load(),{MIN,H,DAY,clock}=E,plain=x=>JSON.parse(JSON.stringify(x)),near=(a,b,by=1e-9)=>assert.ok(Math.abs(a-b)<=by,a+' is not '+b);
const all=E.calendar(dates.events),checked=Date.parse(dates.checked);

test('half past eight and two in New York, in the time of the page',()=>{
 const at=(d,t)=>clock(E.newYork(d,t),0,16);
 assert.equal(at('2027-01-08','08:30'),'2027-01-08 21:30');assert.equal(at('2026-12-09','14:00'),'2026-12-10 03:00');
 assert.equal(at('2027-04-02','08:30'),'2027-04-02 20:30');assert.equal(at('2027-03-17','14:00'),'2027-03-18 02:00');
 assert.equal(E.SINCE,all.find(e=>e.id==='nfp-2026-12').t);
});

test('every release is there once, with figures and sums only for what is over',()=>{
 assert.equal(new Set(all.map(e=>e.id)).size,all.length);
 for(const e of all){
  assert.equal(e.id,e.k+'-'+e.ref);assert.ok(new Date(e.t).getUTCDay()%6,e.id);
  if(e.t<checked){
   assert.ok(E.said(e)&&E.brief(e),e.id);assert.deepEqual(Object.keys(e.s),['10','30','60','120'],e.id);
   for(const [n,x] of Object.entries(e.s)){assert.ok([3,8].includes(x.length)&&x.slice(0,3).every(Number.isFinite),e.id+n);assert.ok(x[1]>=0&&x[2]<=0&&x[1]>=x[0]-1e-3&&x[2]<=x[0]+1e-3,e.id+n)}
   // Nothing but the price is known of the time before the records begin.
   if(e.t<E.SINCE)assert.ok(Object.values(e.s).every(x=>x.length===3),e.id);
  }
 }
 for(const [k,n] of [['cpi',12],['nfp',12],['fomc',7]])assert.equal(all.filter(e=>e.k===k&&e.day.startsWith('2027')).length,n,k);
 const fed=all.filter(e=>e.k==='fomc'&&e.v);fed.forEach((e,i)=>i&&near(e.v.lo-fed[i-1].v.lo,e.v.move));
 assert.equal(E.said(fed.find(e=>e.ref==='2026-12')),'加息 0.25 个百分点到 4.00% 至 4.25%');
 const [moved]=E.calendar([{id:'cpi-2027-01',k:'cpi',ref:'2027-01',day:'2027-02-12',was:'2027-02-10'}]);assert.equal(clock(moved.was),'02-10 21:30');assert.equal(clock(moved.t),'02-12 21:30');
});

test('what the statistics office publishes becomes the figures it announces',()=>{
 const [e]=E.calendar([{id:'nfp-2026-12',k:'nfp',ref:'2026-12',day:'2027-01-08'}]);
 const jobs={'2026-12':159100,'2026-11':159050,'2026-10':159056},rate={'2026-12':4.1,'2026-11':4};
 assert.deepEqual(plain(E.figures(e,{CES0000000001:jobs,LNS14000000:rate})),{jobs:50,prev:-6,rate:4.1,rateWas:4});
 assert.equal(E.figures(e,{CES0000000001:jobs}),null);
 const [c]=E.calendar([{id:'cpi-2026-12',k:'cpi',ref:'2026-12',day:'2027-01-13'}]),s={'2026-12':103,'2026-11':102.7,'2025-12':100,'2025-11':100};
 assert.deepEqual(plain(E.figures(c,{CUSR0000SA0:s,CUUR0000SA0:s,CUSR0000SA0L1E:s,CUUR0000SA0L1E:s})),{mom:.3,yoy:3,core:.3,coreYoy:3,was:2.7,coreWas:2.7});
 assert.equal(E.figures(c,{CUSR0000SA0:s,CUUR0000SA0:s}),null,'not before all of them are out');
});

const T=E.SINCE,candle=(i,p)=>[T+(i-120)*MIN,String(p),String(p+5),String(p-5),String(p)],candles=Array.from({length:240},(_,i)=>candle(i,i<120?50000:50000-10*(i-119)));
// Coinbase drops out at the release, Deribit was never there, Kraken's open interest has a gap at the moment itself.
const answer=(edit=x=>x)=>edit({version:130,t:T,done:true,rows:Array.from({length:240},(_,i)=>[50000,[[1e6+(i<120?0:5e5),2e6],i<120?[5e6,5e6]:null,[1e6,1e6],[1e6,1e6],[1e6,1e6]],[1000-(i<120?0:i-120),500,400,300,null,i===120?null:200],[[i===121?7e5:0,0],[0,0],[0,0],[0,0],null,[0,i===100?3e5:0]]]),
 walls:[['spot:binance',0,49000,3e6,T-H,T+20*MIN,'eaten'],['spot:okx',1,51000,2e6,T-H,0,null],['perp:binance',0,49500,4e6,T+5*MIN,0,null]]});

test('a record is taken only in the shape it should have',()=>{
 assert.ok(E.read(answer(),T));
 for(const bad of [x=>({...x,t:T+MIN}),x=>({...x,version:1}),x=>({...x,rows:x.rows.slice(1)}),x=>{x.rows[3]=[1,[],[],[]];return x},x=>{x.rows[3][1][0]=['1',2];return x},x=>{x.rows[3][2][0]=-1;return x},x=>({...x,walls:[[1]]})])assert.throws(()=>E.read(answer(bad),T));
 assert.ok(E.read(answer(x=>{x.rows[3]=null;x.walls=null;return x}),T));
});

test('before and after are compared over the same venues and the same span',()=>{
 const r=E.priced(E.record(T,E.read(answer(),T)),candles),c=E.compare(r,60);
 near(c.after,49390/49990-1,3e-4);near(c.before,-10/50000);
 // A venue that was only there before would look like orders that were taken away.
 assert.deepEqual([...c.buy.ids],['binance','okx','bybit','kraken']);assert.equal(c.buy.before,4e6);assert.equal(c.buy.after,4.5e6);
 assert.deepEqual([...c.oi.ids],['binance','hyperliquid','okx','bybit','kraken']);assert.equal(c.oi.after,-60);assert.equal(c.oi.at,2400);
 assert.equal(c.long.after,7e5);assert.equal(c.short.before,3e5);assert.ok(!c.long.ids.includes('deribit'));
 assert.deepEqual(plain(c.walls),{stood:2,usd:5e6,eaten:1,lost:0,pulled:0,left:1,came:1});
 assert.equal(E.row(c).length,8);
 // Ten minutes in, the hour after is not there yet and is no zero.
 const early=E.compare(E.priced(E.record(T,answer(x=>{x.rows=x.rows.map((v,i)=>i<130?v:null);return x})),candles.slice(0,130)),60);
 assert.deepEqual([early.after,early.high,early.buy,early.oi,early.long].map(x=>x??null),[null,null,null,null,null]);
 // With candles alone there is a price and nothing else.
 const only=E.compare(E.priced(E.record(T),candles),60);assert.equal(E.row(only).length,3);assert.equal(only.after,c.after);
 assert.match(D.sentence(only),/^公布后 1 小时，BTC 从 49,990 美元下跌 1\.\d\d%，中间最高到过 [^。]+。$/);
 assert.match(D.sentence(c),/买单多了 12\.5%，卖单几乎没变。合约持仓减少 60 BTC。强平多单 70\.0 万美元，空单 0 美元。/);
});

// A page of plain objects, enough for the part to build itself.
class Node{
 constructor(tag){Object.assign(this,{tag,children:[],dataset:{},said:{},hidden:false,own:'',className:''});this.classList={add(){},toggle(){}}}
 set textContent(v){this.own=String(v);this.children=[]}
 get textContent(){return this.own+this.children.map(c=>typeof c==='string'?c:c.textContent).join('')}
 appendChild(n){this.children.push(n);return n}
 replaceChildren(...a){this.own='';this.children=a}
 setAttribute(k,v){this.said[k]=v}
 addEventListener(){}
 scrollIntoView(){this.shown=true}
}
const under=n=>[n,...n.children.filter(c=>c instanceof Node).flatMap(under)];
function page(start,answers,kept={}){
 let now=start,look,every,timers=[];const asked=[],nodes={e130:new Node('section'),e130Soon:new Node('button'),c119:new Node('div')};
 const chart={changed(){this.n=(this.n??0)+1},go:async()=>true};
 const {init}=load({document:{hidden:false,createElement:t=>new Node(t)},ResizeObserver:class{observe(){}},IntersectionObserver:class{constructor(f){look=f}observe(){}},
  localStorage:{getItem:k=>kept[k]??null,setItem:(k,v)=>{kept[k]=v}},setTimeout:(f,ms)=>timers.push([now+ms,f]),fetch:async url=>{asked.push(url);const v=answers(url,now);if(v===null)throw Error('net');return {ok:true,json:async()=>v}}});
 const hooks=init(id=>nodes[id],{chart:()=>chart,every:f=>{every=f},now:()=>now});
 const settle=async()=>{for(let i=0;i<60;i++){await null;const due=timers.filter(x=>x[0]<=now);timers=timers.filter(x=>x[0]>now);for(const [,f] of due)f()}};
 return {nodes,asked,kept,chart,hooks,look:async()=>{look([{isIntersecting:true}]);await settle()},later:async ms=>{now+=ms;every();await settle()},text:()=>nodes.e130.textContent,find:t=>under(nodes.e130).find(n=>n.tag==='button'&&n.textContent===t),rows:()=>under(nodes.e130).filter(n=>n.tag==='tr').length};
}
const klines=url=>{const p=new URL(url).searchParams,from=+p.get('startTime'),to=+p.get('endTime');return Array.from({length:Math.ceil((to-from)/MIN)},(_,i)=>[from+i*MIN,'50000','50010','49990','50000'])};

test('before the first record: the countdown, the marks and the price, nothing else',async()=>{
 const p=page(Date.UTC(2026,11,28,7),u=>u.includes('klines')?klines(u):null);
 assert.equal(p.nodes.e130Soon.textContent,'下一个：非农 12 月　1月8日 周五 21:30　还有 11 天 6 小时');
 assert.equal(p.asked.length,0,'nothing is fetched before it is looked at');
 await p.look();
 assert.equal(p.asked.length,1);assert.match(p.asked[0],/^https:\/\/data-api\.binance\.vision\/.*startTime=\d+&endTime=\d+$/);
 assert.match(p.text(),/更早的只有价格/);assert.doesNotMatch(p.text(),/没有数据|买单挂单|Glassnode/);
 assert.match(p.text(),/一共 16 次/);assert.equal(p.rows(),11);p.find('显示全部 16 次').onclick();assert.equal(p.rows(),17);
 const marks=p.hooks.marks();assert.equal(marks.length,all.length);assert.deepEqual([...marks.find(m=>m.id==='fomc-2026-12').lines].slice(2),['加息 0.25 个百分点到 4.00% 至 4.25%','点一下看公布前后的对比']);
 p.hooks.picked('cpi-2026-08');assert.ok(p.nodes.e130.shown);assert.match(p.text(),/美国 CPI 8 月/);
});

test('after a release: the record, the figures of the office, and few questions to it',async()=>{
 let out=false;const bureau=id=>({status:'REQUEST_SUCCEEDED',Results:{series:[{seriesID:id,data:[...out?[['2026','M12',id==='LNS14000000'?'4.1':'159100']]:[],['2026','M11',id==='LNS14000000'?'4.0':'159050'],['2026','M10','159056']].map(([year,period,value])=>({year,period,value}))}]}});
 const answers=u=>u.includes('klines')?klines(u):u.includes('bls.gov')?bureau(u.split('/').at(-1)):u.endsWith('/public-minute/event?t='+T)?answer(x=>({...x,done:false})):null;
 const p=page(T+30000,answers),office=()=>p.asked.filter(u=>u.includes('bls.gov')).length;
 await p.look();assert.equal(office(),0,'not in the first minute');assert.match(p.text(),/刚公布 不到 1 分钟，前后 1 小时要到 22:32 才齐/);assert.match(p.text(),/公布值还没更新到这里，请先看官网/);
 await p.later(2*MIN);assert.equal(office(),1);await p.later(MIN);assert.equal(office(),1,'ten minutes apart');
 out=true;await p.later(10*MIN);assert.equal(office(),3);assert.match(p.text(),/就业增加 5\.0 万人（前值修正为 −0\.6 万），失业率 4\.1%（前值 4\.0%）/);assert.ok(p.chart.n);
 await p.later(H);assert.equal(office(),3);assert.match(p.text(),/合约持仓减少 60 BTC/);assert.match(p.text(),/只有价格/);
 // Another visit has the figures without asking, and a service that does not answer is said to be one.
 const q=page(T+3*H,u=>u.includes('klines')?klines(u):null,p.kept);await q.look();
 assert.equal(q.asked.filter(u=>u.includes('bls.gov')).length,0);assert.match(q.text(),/就业增加 5\.0 万人/);assert.match(q.text(),/暂时读不到，稍后会自动再试/);
 // Weeks later it still has them, although nobody asks the office any more.
 const old=page(T+20*DAY,u=>u.includes('klines')?klines(u):null,p.kept);await old.look();old.hooks.picked('nfp-2026-12');assert.match(old.text(),/就业增加 5\.0 万人/);
});

test('the last candle is read again once its minute is over',async()=>{
 const p=page(T+2*H-20000,u=>u.includes('klines')?klines(u):null),read=()=>p.asked.filter(u=>u.includes('klines')).length;
 await p.look();assert.equal(read(),1);await p.later(30000);assert.equal(read(),1);await p.later(40000);assert.equal(read(),2);await p.later(5*MIN);assert.equal(read(),2,'then it is done');
});
