// The alerts, against walls that live and die in bands119 itself. No exchange is contacted.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=(...names)=>names.map(f=>new URL(f,import.meta.url)).flatMap(f=>{try{return [readFileSync(f,'utf8')]}catch{return []}})[0];
globalThis.document={addEventListener(){}};
const {alarm131,bands119}=new Function(['shared/walls112.js','shared/bands119.js','shared/feeds112.js','client/levels129.js','client/alarm131.js'].map(f=>read(f,'../js/'+f.split('/')[1])).join('\n')+'\nreturn {alarm131,bands119}')();
const M=60000,H=60*M,T=1766700000000,SPOT='spot:binance',PERP='perp:binance';
{// What was kept is taken field by field.
 const s=alarm131.settings(null);
 assert.equal(alarm131.active(s),0,'nothing sounds before it was asked for');
 assert.deepEqual([s.least,s.life,s.nearBy,s.goneBy,s.liqBy],[5e6,30*M,.2,1,1]);assert.deepEqual(s.markets,[SPOT,PERP]);
 const kept={...s,near:true,least:2e6,markets:['spot:kraken','<b>'],prices:[{key:SPOT,p:50000,up:true,at:T,hit:null,x:1},{key:'spot:okx',p:50000,up:true,at:T},{key:SPOT,p:'1',up:true,at:T},{key:PERP,p:48000,up:false,at:T,hit:{t:T+1,p:3}}]};
 const back=alarm131.settings(JSON.stringify(kept));
 assert.equal(back.least,2e6);assert.deepEqual(back.markets,['spot:kraken']);
 assert.deepEqual(back.prices,[{key:SPOT,p:50000,up:true,at:T,hit:null},{key:PERP,p:48000,up:false,at:T,hit:{t:T+1}}]);
 assert.equal(alarm131.active(back),2,'a price that was reached is not waiting any more');
 for(const bad of ['{','null','{"v":2,"near":true}',JSON.stringify({v:1,least:3,life:'1',near:1,markets:[],prices:{}})])assert.deepEqual(alarm131.settings(bad),s,bad);
}
for(const [text,want] of [['50,500',50500],[' 50.5k ',50500],['$49 900',null],['49900.25',49900.25],['',null],['-5',null],['1e5',null]])assert.equal(alarm131.read(text),want,text);

const flush=async()=>{for(let i=0;i<10;i++)await new Promise(r=>setImmediate(r))};
const row=(m,k,p,q,f,t)=>({m,k,p,q,f,t:0,y:null,g:0,o:false,n:0,e:0,b:0,a:0,c:null,s:[[f,q,0]],v:[],path:[],to:null,at:t});
const bandsOf=list=>{const v=[];for(let p=30000;p<70000;p+=500)v.push([p,0,0,0,0]);for(const [p,l,s,n] of list){const b=v.find(b=>b[0]===p);b[1]=l;b[2]=s;b[3]=l?n:0;b[4]=s?n:0}return v};
function stage(set,{alive=[],levels=null,candles=async()=>[],fresh=M}={}){
 let now=T;const told=[],feeds={},paths=[],asked=[];
 const feed=(key,hooks,options)=>{
  const f={rows:[new Map(),new Map()],mid:50000,up:0,stopped:false,b:bands119.follow({min:5e5}),hooks,options};
  feeds[key]=f;
  // One price changes at the exchange, after its trades.
  f.level=(k,p,q,sold=0)=>{if(sold)f.b.trade(k,p,sold,now-10);const was=f.rows[k].get(p)??0;q?f.rows[k].set(p,q):f.rows[k].delete(p);f.b.level(k,p,was,q,now,true);f.b.price(f.mid,now)};
  f.open=()=>{f.up=now;f.b.seed(f.rows,f.mid,now)};
  f.move=mid=>{f.mid=mid;f.b.price(mid,now)};
  return {tick(){},heard:()=>f.up,mid:()=>f.up?f.mid:null,bands:()=>[...f.b.walls(),...f.b.hidden(),...f.b.ending()],restore:(r,t)=>f.b.restore(r,t),stop(){f.stopped=true}};
 };
 const watch=alarm131.watch({feed,now:()=>now,defer:f=>f(),Socket:null,took:()=>asked.push('took'),candles,fresh,
  tell:x=>{told.push({...x});const n=told.at(-1);return y=>{Object.assign(n,y,{fixed:true})}},
  ask:async path=>{paths.push(path);if(path.startsWith('walls'))return {version:119,now,since:T-24*H,markets:[SPOT,PERP],rows:[],alive};
   if(levels)return {version:129,at:now,mark:50000,oi:50000,waiting:null,found:{long:1,short:1},safe:{long:0,short:0},past:[],...levels};throw Error()}});
 const s={...alarm131.settings(null),...set};
 const go=async(ms,step=250)=>{for(const end=now+ms;now<end;){now+=step;for(const f of Object.values(feeds))if(f.up)f.b.price(f.mid,now);watch.beat();await flush()}};
 return {watch,told,feeds,paths,asked,s,go,at:()=>now,set:x=>{Object.assign(s,x);watch.set(s)},titles:()=>told.map(x=>x.title)};
}
const only=(x,done)=>{try{done()}finally{x.watch.stop()}};
// The panel and its storage survive a reload. Only the browser and the two
// exchange lines are simulated; a sound counts when a note actually starts.
function panel(store,at){
 const node=()=>({dataset:{},children:[],appendChild(n){this.children.push(n)},replaceChildren(){this.children=[]},addEventListener(){},setAttribute(){},after(){},focus(){}});
 const nodes={},el=id=>nodes[id]??=node(),events={},lines={},queries=[];
 el('alarm131').hidden=true;el('a131Where').value=SPOT;
 let notes=0;
 const ctx={el,Date:class extends Date{static now(){return at}},navigator:{},window:{addEventListener(){}},
  document:{addEventListener(k,f){events[k]=f},createElement:node,hasFocus:()=>true},
  localStorage:{getItem:k=>store[k]??null,setItem(k,v){store[k]=v}},MessageChannel:class{port1={}},
  setInterval:()=>1,clearInterval(){},setTimeout(){},clearTimeout(){},AbortSignal,
  fetch:async url=>{queries.push(url);return {ok:true,json:async()=>at>=T+2*M?[[T+2*M,0,51001,50000]]:[]}},
  feeds112:{venues:{[SPOT]:{name:'Binance'},[PERP]:{name:'Binance'}},feed:(k,h)=>{lines[k]=h;return {tick(){},heard:()=>0,mid:()=>null}}},
  AudioContext:class{
   resume(){return Promise.resolve()}
   createOscillator(){return {frequency:{},connect:()=>({connect(){}}),start(){notes++},stop(){}}}
   createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}}}}
  }};
 for(const k of alarm131.MARKETS)ctx.feeds112.venues[k]??={name:k};
 runInNewContext(read('client/alarm131.js','../js/alarm131.js')+'\ninitAlarm131(el,{})',ctx);
 return {el,queries,notes:()=>notes,click:()=>events.pointerdown(),trade:p=>lines[SPOT].trade(1,p,.1,at)};
}
{// Even the last price sounds once when the settings panel is closed.
 const store={alarm131:JSON.stringify({v:1,sound:2,prices:[{key:SPOT,p:51000,up:true,at:T}]}),'alarm131:seen':String(T)};
 const p=panel(store,T+1000);p.click();await flush();p.trade(51001);await flush();
 assert.equal(p.notes(),4);assert.equal(JSON.parse(store.alarm131).prices[0].hit.t,T+1000);
 p.trade(51002);await flush();assert.equal(p.notes(),4);
}
{// First price saved and page closed before its first 30-second heartbeat.
 const store={},p=panel(store,T);
 p.el('a131Open').onclick();p.trade(50000);p.el('a131Price').value='51000';p.el('a131Form').onsubmit({preventDefault(){}});
 assert.equal(JSON.parse(store.alarm131).prices[0].hit,null);
 const next=panel(store,T+5*M);await flush();
 assert.equal(next.queries.length,1);assert.equal(new URL(next.queries[0]).searchParams.get('startTime'),String(T));
 assert.equal(JSON.parse(store.alarm131).prices[0].hit.t,T+2*M);
}
{// A queued trade from before arming must not ring or roll back a newer quote.
 const x=stage({prices:[{key:SPOT,p:51000,up:true,at:T,hit:null}]});
 try{
  x.watch.set(x.s);const trade=(p,t)=>x.feeds[SPOT].hooks.trade(1,p,.1,t);
  trade(50500,T+2);trade(51001,T-1);
  assert.equal(x.told.length,0);assert.equal(x.watch.last(SPOT),50500);
  trade(51001,T+1);assert.equal(x.told.length,1);assert.equal(x.watch.last(SPOT),50500);
 }finally{x.watch.stop()}
}
{// A price sounds with the trade that reaches it, once, on its own market.
 const x=stage({prices:[{key:SPOT,p:50500,up:true,at:T,hit:null},{key:SPOT,p:49000,up:false,at:T,hit:null},{key:PERP,p:50500,up:true,at:T,hit:null}]});
 x.watch.set(x.s);
 assert.deepEqual(Object.keys(x.feeds).sort(),[PERP,SPOT]);
 const trade=(key,p)=>x.feeds[key].hooks.trade(1,p,.1,x.at());
 trade(SPOT,50000);trade(SPOT,50499.99);assert.equal(x.told.length,0);
 trade(SPOT,50500.01);trade(SPOT,50600);assert.deepEqual(x.titles(),['BTC 涨到 50,500']);assert.equal(x.told[0].kind,'up');
 assert.deepEqual(x.asked,['took']);assert.equal(x.s.prices[0].hit.t,T,'the page keeps what was reached');assert.equal(x.s.prices[2].hit,null);
 trade(SPOT,48999);assert.equal(x.titles()[1],'BTC 跌到 49,000');assert.equal(x.told[1].kind,'down');
 assert.equal(x.watch.last(SPOT),48999);
 // The line to a market nobody waits for any more is given up after a minute.
 await x.go(61000,1000);assert.equal(x.feeds[SPOT].stopped,true);assert.equal(x.feeds[PERP].stopped,false);
 assert.deepEqual(x.paths,[],'a price needs nothing from the collector');
 only(x,()=>{});
}
{// What was reached while the page was closed, never what came before the alert was set.
 const rows=[{t:T-5*M,h:50600,l:49900},{t:T-2*M,h:50100,l:48900}],asked=[];
 const x=stage({prices:[{key:SPOT,p:50500,up:true,at:T-4*M,hit:null},{key:SPOT,p:49000,up:false,at:T-4*M,hit:null}]},{candles:async(...a)=>{asked.push(a);return rows}});
 x.watch.set(x.s);await x.watch.missed(T-10*M);
 assert.deepEqual(asked,[[SPOT,T-10*M]]);assert.deepEqual(x.titles(),['BTC 到过 49,000']);assert.match(x.told[0].body,/没收到行情的时候/);assert.equal(x.s.prices[1].hit.t,T-2*M);
 only(x,()=>{});
 // The same after a computer has slept.
 const y=stage({prices:[{key:SPOT,p:49000,up:false,at:T-M,hit:null}]},{candles:async()=>[{t:T+10*M,h:50000,l:48000}]});
 y.watch.set(y.s);await y.go(1000);assert.equal(y.told.length,0);await y.go(20*M,20*M);assert.deepEqual(y.titles(),['BTC 到过 49,000']);only(y,()=>{});
 // And after the line to the exchange was cut for some seconds.
 const from=[],z=stage({prices:[{key:SPOT,p:49000,up:false,at:T-M,hit:null}]},{candles:async(k,t)=>{from.push(t);return [{t,h:50000,l:48000}]}});
 z.watch.set(z.s);const f=z.feeds[SPOT];f.open();await z.go(500);f.hooks.trade(1,50000,.1,z.at());const heard=z.at();await z.go(3000);assert.deepEqual(from,[]);
 f.up=0;await z.go(10000);f.up=z.at();await z.go(500);assert.deepEqual(from,[heard]);assert.deepEqual(z.titles(),['BTC 到过 49,000']);
 // The first thing that comes in again may be a trade.
 z.set({prices:[{key:SPOT,p:48500,up:false,at:T-M,hit:null}]});f.hooks.trade(1,50000,.1,z.at());const before=z.at();await z.go(3000);
 f.up=0;await z.go(10000);f.up=z.at();f.hooks.trade(1,50000,.1,z.at());await z.go(500);assert.deepEqual(from,[heard,before]);assert.deepEqual(z.titles(),['BTC 到过 49,000','BTC 到过 48,500']);only(z,()=>{});
 // Settings that another window saved while the candles were on their way.
 let lost=true;
 const gap=stage({prices:[{key:SPOT,p:49000,up:false,at:T-M,hit:null}]},{candles:async()=>{if(lost)throw Error('network');return [{t:T,h:50000,l:48000}]}});
 gap.watch.set(gap.s);const pending=gap.watch.missed(T-M);
 assert.equal(gap.watch.safeThrough(T),T-M);
 await pending;assert.equal(gap.watch.safeThrough(T+M),T-M);
 lost=false;await gap.watch.missed(T-M);assert.equal(gap.watch.safeThrough(T+M),T+M);only(gap,()=>{});
 let give;const w=stage({prices:[{key:SPOT,p:49000,up:false,at:T-M,hit:null}]},{candles:()=>new Promise(r=>{give=r})});
 w.watch.set(w.s);const wait=w.watch.missed(T-M);w.set({prices:w.s.prices.map(r=>({...r}))});give([{t:T,h:50000,l:48000}]);await wait;
 assert.deepEqual(w.titles(),['BTC 到过 49,000']);assert.equal(w.s.prices[0].hit.t,T,'on the copy that counts');only(w,()=>{});
}
// Four walls: one large and old, one too small, one too young, one right at the price.
const walls=x=>{const f=x.feeds[PERP];for(const [k,p,q] of [[0,49500,120],[0,49600,60],[0,49700,130],[1,50050,140]])f.rows[k].set(p,q);f.open();x.feeds[SPOT].open()};
const alive=[row(PERP,0,49500,120,T-3*H,T),row(PERP,0,49600,60,T-3*H,T),row(PERP,1,50050,140,T-3*H,T)];
{// Close to a wall: not for what was there before, once each, again after the price has left.
 const x=stage({near:true},{alive});x.watch.set(x.s);walls(x);const f=x.feeds[PERP];
 await x.go(2000);
 assert.deepEqual(x.paths,['walls?min=2000000&last=900000']);
 assert.equal(x.told.length,0,'50,050 stood next to the price all along');
 assert.deepEqual(x.watch.walls().map(w=>[w.k,w.n,w.one?.p]),[[1,1,50050],[0,1,49500]],'the age comes from the collector');
 f.move(49590);await x.go(1000);assert.deepEqual(x.titles(),['价格靠近买墙 49,500']);assert.match(x.told[0].body,/^Binance 合约，594 万美元，挂了 3 小时，离现价 0\.18%$/);
 f.move(49620);await x.go(1000);f.move(49580);await x.go(1000);assert.equal(x.told.length,1);
 f.move(49800);await x.go(1000);f.move(49590);await x.go(1000);assert.equal(x.told.length,2);
 // 49,700 is old enough only after half an hour, and says so by then.
 f.move(49760);await x.go(29*M,5000);assert.equal(x.told.length,2);await x.go(2*M,1000);assert.equal(x.titles()[2],'价格靠近买墙 49,700');assert.match(x.told[2].body,/至少 30 分钟/);
 // Turned on again next to a wall it stays quiet, too.
 x.set({near:false});x.set({near:true});await x.go(1000);assert.equal(x.told.length,3);
 only(x,()=>{});
}
{// Gone: taken away and eaten are two things, and small, young or far ones are none.
 const x=stage({gone:true,eaten:true},{alive});x.watch.set(x.s);walls(x);const f=x.feeds[PERP];await x.go(2000);f.move(49900);
 f.level(0,49600,0);f.level(0,49700,0);await x.go(6000);assert.equal(x.told.length,0);
 f.level(0,49500,0);await x.go(250);
 assert.deepEqual(x.titles(),['买墙撤走了 49,500'],'at once');assert.equal(x.told[0].kind,'gone');assert.match(x.told[0].body,/当时离现价 0\.80%，没有成交$/);
 await x.go(6000);assert.equal(x.told.length,1);assert.equal(x.told[0].fixed,undefined);
 f.level(1,50050,0,140);await x.go(6000);assert.deepEqual(x.titles().slice(1),['卖墙被成交吃掉 50,050']);assert.equal(x.told[1].kind,'eaten');assert.match(x.told[1].body,/100% 能用成交解释/);
 only(x,()=>{});
}
{// Eaten ones only when asked for, those past the distance never.
 const x=stage({gone:true,goneBy:.5},{alive});x.watch.set(x.s);walls(x);const f=x.feeds[PERP];await x.go(2000);
 f.level(1,50050,0,140);f.level(0,49500,0);await x.go(6000);assert.deepEqual(x.titles(),[]);only(x,()=>{});
}
{// Put up again further away: said at once as gone, put right without another alert.
 const x=stage({gone:true},{alive});x.watch.set(x.s);walls(x);const f=x.feeds[PERP];await x.go(2000);f.move(49900);
 f.level(0,49500,0);await x.go(1500);assert.deepEqual(x.titles(),['买墙撤走了 49,500']);
 f.level(0,49400,120);await x.go(5000);assert.equal(x.told.length,1);assert.equal(x.told[0].title,'买墙往下挪了 49,500 → 49,400');assert.equal(x.told[0].fixed,true);
 // Towards the price at the same moment is a program that follows it.
 f.level(1,50050,0);f.level(1,50040,140);await x.go(6000);assert.equal(x.told.length,1);
 only(x,()=>{});
}
{// Back at the same price, and one that melts away slowly.
 const x=stage({gone:true},{alive});x.watch.set(x.s);walls(x);const f=x.feeds[PERP];await x.go(2000);f.move(49900);
 f.level(0,49500,0);await x.go(1000);f.level(0,49500,121);await x.go(5000);assert.deepEqual(x.titles(),['买墙撤走又挂回 49,500']);
 for(const q of [90,75,60,45]){f.level(1,50050,q);await x.go(3*M,3000)}
 f.level(1,50050,0);await x.go(6000);assert.equal(x.told.length,1);
 only(x,()=>{});
}
{// The largest liquidation level near the price, and the largest of all.
 const levels={bands:bandsOf([[51000,0,4e7,9],[61000,0,9e7,3],[34000,1.2e8,0,1],[48000,3e7,0,5]])};
 const x=stage({liq:true},{levels});x.watch.set(x.s);const f=x.feeds[PERP],trade=p=>f.hooks.trade(1,p,.1,x.at());
 trade(50000);await x.go(1000);assert.deepEqual(x.paths,['levels']);
 assert.deepEqual(x.watch.sides().map(s=>[s.k,s.all.map(b=>b.p)]),[[2,[51000,61000]],[1,[48000,34000]]]);
 trade(50450);await x.go(1000);assert.equal(x.told.length,0,'1.09% away');
 trade(50520);await x.go(1000);assert.deepEqual(x.titles(),['快碰到样本内空头近价最大清算位置']);assert.match(x.told[0].body,/^51,000 至 51,500，再涨 0\.95%，4,000 万美元，9 个仓位，是离现价 10% 以内最大的，名单尚未核对/);
 trade(50100);await x.go(1000);trade(50600);await x.go(1000);assert.equal(x.told.length,1,'not twice within ten minutes');
 for(let i=0;i<11;i++){trade(50100);await x.go(M,5000)}trade(50600);await x.go(1000);assert.equal(x.told.length,2);
 trade(48900);await x.go(1000);assert.equal(x.titles()[2],'快碰到样本内多头近价最大清算位置');
 only(x,()=>{});
 // While the collector is still reading its list, the largest is only the largest so far.
 const z=stage({liq:true},{levels:{...levels,waiting:9000}});z.watch.set(z.s);z.feeds[PERP].hooks.trade(1,50000,.1,T);await z.go(1000);
 z.feeds[PERP].hooks.trade(1,50520,.1,z.at());await z.go(1000);assert.match(z.told[0].body,/账户还没读完/);assert.doesNotMatch(x.told[0].body,/还没读完/);only(z,()=>{});
 // The same level a hundred dollars on is not another one. A quarter of an hour later either.
 const top=p=>({long:null,short:[p,4e7,9],near:{long:null,short:[p,4e7,9]}}),live={bands:levels.bands,top:top(51200)},w=stage({liq:true},{levels:live});w.watch.set(w.s);
 const go=p=>w.feeds[PERP].hooks.trade(1,p,.1,w.at());go(50000);await w.go(1000);go(50720);await w.go(1000);
 assert.equal(w.told.length,1);assert.match(w.told[0].body,/^51,200 至 51,700，再涨 0\.95%，4,000 万美元，9 个仓位，名单尚未核对（Hyperliquid）$/);
 live.top=top(51300);for(let i=0;i<30;i++){await w.go(30000,5000);go(50810)}await w.go(1000);assert.equal(w.watch.sides()[0].all[0].p,51300);assert.equal(w.told.length,1);
 live.top=top(51900);await w.go(M,5000);go(51400);await w.go(1000);assert.equal(w.told.length,2);only(w,()=>{});
 // Nothing to go by: nothing is said.
 const y=stage({liq:true});y.watch.set(y.s);y.feeds[PERP].hooks.trade(1,50990,.1,T);await y.go(2000);assert.equal(y.told.length,0);assert.equal(y.watch.unread(),true);only(y,()=>{});
}
{// It asks for its own copy of a book without the far end, which is only for the eye.
 const x=stage({near:true,markets:['spot:okx']});x.watch.set(x.s);
 const f=x.feeds['spot:okx'],r=await f.options.fetch('https://www.okx.com/api/v5/market/books-full?instId=BTC-USDT&sz=5000');assert.equal(r.ok,false);
 assert.equal(f.hooks.change,undefined);only(x,()=>{});
}
{// Often enough, but not again and again while there is no answer.
 const slow=stage({liq:true},{levels:{bands:bandsOf([[51000,0,4e7,9]])},fresh:5*M});slow.watch.set(slow.s);await slow.go(11*M,5000);assert.equal(slow.paths.length,3);only(slow,()=>{});
 const none=stage({liq:true});none.watch.set(none.s);await none.go(16*M,5000);assert.equal(none.paths.length,5,'after 1, 2, 4 and 8 minutes');only(none,()=>{});
}
const page=read('dist/server/index.js','../index.html').replaceAll('\\"','"');
for(const [,id] of read('client/alarm131.js','../js/alarm131.js').matchAll(/el\('(a\w*131\w*)'\)/g))assert.equal(page.split('id="'+id+'"').length,2,id);
console.log('alarm131 ok');
