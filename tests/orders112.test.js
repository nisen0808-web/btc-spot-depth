import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import vm from 'node:vm';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const page=read('index.html'),names=[...page.matchAll(/<script defer src="\.\/(js\/\w+\.js)\?v=\d+"/g)].map(m=>m[1]);
const load=(files,extra={})=>{
 const c=vm.createContext({URL,TextDecoder,AbortController,AbortSignal,setTimeout,clearTimeout,...extra});
 vm.runInContext(files.map(read).join('\n')+'\nglobalThis.out={walls112,feeds112,hedge112,book112,whales112,records113,bands119,chart119,ai121}',c);
 return c.out;
};
const parts=names.slice(0,names.indexOf('js/orders112.js')),{feeds112,hedge112,book112}=load(parts);
const hidden=eval(read('js/orders112.js').match(/const hidden=(\[[^\]]*\])/)[1]);
const service='https://btc-spot-minute-sg-0qlf.onrender.com';

test('the page loads its scripts in the order they need each other',()=>{
 assert.deepEqual(names,['walls112','bands119','feeds112','hedge112','book112','past116','shot116','live115','whales112','owners112','records113','chart119','ai121','pick131','dates130','events130','release130','orders112','minute90','fast86','levels129','liqs129','sheet131','alarm131','start131','here123'].map(n=>'js/'+n+'.js'));
});

test('the page may reach the exchanges it shows, three public routes, the comments and the statistics office',()=>{
 const allowed=page.match(/connect-src ([^;]+);/)[1].split(' ').sort();
 for(const key of hidden)assert.ok(feeds112.venues[key],key);
 const wanted=new Set(['minute','ten','orders'].map(n=>service+'/public-'+n+'/'));
 wanted.add('https://api.github.com/repos/nisen0808-web/btc-spot-depth/issues/1/comments');wanted.add('https://api.bls.gov/publicAPI/v1/timeseries/data/');
 for(const [key,v] of Object.entries(feeds112.venues))if(!hidden.includes(key))
  for(const url of [...v.urls,v.book,v.wide,v.full])if(url){const u=new URL(url);wanted.add(u.protocol+'//'+u.hostname)}
 assert.deepEqual(allowed,[...wanted].sort());
 assert.match(page,/default-src 'none'; script-src 'self'; style-src 'self'; img-src 'none'/);
});

test('no private address, key, owner route or call to an AI is published',()=>{
 const files=['index.html','orders.html','perpetual.html',...['js/','styles/'].flatMap(d=>readdirSync(new URL('../'+d,import.meta.url)).map(n=>d+n))];
 for(const name of files){
  const text=read(name);
  // Addresses only ever arrive as data. None is written into the page.
  for(const bad of [/chatgpt\.site/i,/\/analysis\//,/anthropic|openai/i,/AI_KEY|SPOT_READ|OWNER_EMAIL|authorization|bearer/i,/0x[0-9a-f]{6,}/i])
   assert.doesNotMatch(text,bad,name);
  for(const [url] of text.matchAll(/https:\/\/[\w-]+\.onrender\.com[^\s;'"?`]*/g))
   assert.match(url,/^https:\/\/btc-spot-minute-sg-0qlf\.onrender\.com\/public-(minute|ten|orders)\/(latest|perps|walls|levels|ai|here|day|event)?$/,name);
 }
});

test('every element the scripts look up is on the page, once',()=>{
 const ids=[...page.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length);
 for(const name of ['js/book112.js','js/orders112.js','js/chart119.js','js/ai121.js','js/release130.js','js/page113.js','js/main.js'])
  for(const [,id] of read(name).matchAll(/\bel\('(\w+)'\)/g))assert.ok(ids.includes(id),name+' '+id);
 for(const [,id] of page.matchAll(/href="#([^"]+)"/g))assert.ok(ids.includes(id),'#'+id);
 assert.doesNotMatch(page,/ style="| on\w+="|<style/); // the policy would drop them
});

test('an address opens its tab before the page is drawn',()=>{
 const tag=page.match(/<script src="\.\/(js\/tab113\.js)\?v=\d+"><\/script>/);
 assert.ok(tag.index<page.indexOf('<body'));
 const tab=(search,hash)=>{const root={dataset:{}};vm.runInNewContext(read(tag[1]),{location:{search,hash},URLSearchParams,document:{documentElement:root}});return root.dataset.tab};
 assert.equal(tab('',''),'live');assert.equal(tab('','#live'),'live');
 assert.equal(tab('','#history'),'history');assert.equal(tab('','#futures'),'futures');
 // A link to one minute came from the old home page, which is the second tab now.
 assert.equal(tab('?at=1754304420&step=60',''),'history');
 assert.equal(tab('?at=1754304420&step=60','#futures'),'futures');
 assert.equal(tab('?at=1754304420&step=60','#live'),'live');
 const parts=page.match(/<div id="parts113">([^]*)<\/div>\n<details class="release87"/)[1];
 assert.deepEqual([...page.match(/<nav id="tabs113"[^]*?<\/nav>/)[0].matchAll(/href="#(\w+)"/g)].map(m=>m[1]),['live','history','futures']);
 for(const id of ['live','history','futures'])assert.ok(parts.includes('<section id="'+id+'"'),id);
 assert.ok(!parts.includes('id="comments"'));
});

test('the two old addresses lead to their part and keep the chosen minute',()=>{
 for(const [name,to] of [['orders.html','live'],['perpetual.html','futures']]){
  const html=read(name),tag=html.match(/<script src="\.\/(js\/\w+\.js)\?v=\d+" data-to="(\w+)"/);
  assert.equal(tag[2],to);assert.match(html,/<a href="\.\/#/);
  const went=(search,hash)=>{let x;vm.runInNewContext(read(tag[1]),{location:{search,hash,replace:u=>{x=u}},document:{currentScript:{dataset:{to}}}});return x};
  assert.equal(went('',''),'./#'+to);
  assert.equal(went('?at=1754304420&step=60',''),'./?at=1754304420&step=60#'+to);
  assert.equal(went('','#comments'),'./#comments');
 }
});

const view=(mid,bids,asks,step=0,reach=.1)=>({mid,layers:[{step,book:[new Map(bids),new Map(asks)],lo:mid*(1-reach),hi:mid*(1+reach)}]});
test('markets keep their true price on one axis, and what is out of sight is not zero',()=>{
 const spot=view(50000.5,[[50000,2]],[[50001,1]]),perp=view(49980.5,[[49980,3]],[[49981,4]],0,.0005);
 const r=book112.rungs([spot,perp],10,200);
 assert.equal(r.mid,49990.5);
 // The futures offer at 49,981 lies below the middle: shown, but not added to the bids.
 const [k,i]=r.find(49981),low=r.row(k,i);
 assert.equal(k,0);assert.equal(low.price,49980);assert.deepEqual([...low.wrong],[0,4]);assert.deepEqual([...low.cells],[0,3]);
 const far=r.row(1,150);
 assert.deepEqual([...far.cells],[0,null]);assert.equal(far.part,true);
});

test('a pair of exchanges is named only when it clearly beats coincidence',()=>{
 const f=hedge112.finder(),t0=1.8e12;
 for(let i=0;i<12;i++){
  const t=t0+i*3100,btc=1.2345+i*.0317;
  f.add('trade','perp:binance','buy',50000,btc,t,t);f.add('trade','perp:bybit','buy',50003,btc,t+20,t+30);
 }
 const r=f.read(t0+40000);
 assert.equal(r.pairs.length,12);assert.ok(r.pairs.every(p=>p.kind==='same'&&p.gap===20));
 const few=hedge112.finder();
 few.add('trade','perp:binance','buy',50000,1.2345,t0,t0);few.add('trade','perp:bybit','sell',50003,1.2345,t0+20,t0+30);
 assert.equal(few.read(t0+5000).pairs.length,0);
});

test('a page that was away claims only the time it really watched',()=>{
 const f=hedge112.finder(),t0=1.8e12;let t=t0;
 const pass=(ms,on)=>{for(const to=t+ms;t<to;t+=500)f.read(t,on)};
 pass(600000,true);pass(900000,false);pass(120000,true);
 assert.ok(Math.abs(f.read(t).age-720000)<3000,'ten minutes and two, not twenty-seven');
 // The clock of a sleeping computer jumps. That was not watched either.
 t+=600000;assert.ok(f.read(t).age<=721000);
 pass(1900000,true);assert.ok(Math.abs(f.read(t).age-1800000)<61000);
});

test('the net amount counts every trade, whatever size the list is filtered to',()=>{
 const tape=book112.tape(),t=1.8e12;
 for(let i=0;i<20;i++)tape.trade('spot:okx',1,50000,.01,t+i*100,t+i*100);
 tape.trade('perp:okx',0,50000,4,t+2100,t+2100);tape.trade('spot:okx',0,50000,.1,t-70000,t+2200);
 const all=min=>{const x=tape.read(t+5000,min);return [x.net1,x.net5,x.big.length]};
 assert.deepEqual(all(10000).slice(0,2),all(1000000).slice(0,2));
 assert.ok(Math.abs(all(100000)[0]-(10000-200000-5000))<1e-6);assert.equal(all(100000)[2],1);
 assert.ok(Math.abs(tape.read(t+5000,10000,k=>k==='spot:okx').net5-5000)<1e-6);
 assert.equal(tape.read(t+70000,10000).net1,0);assert.notEqual(tape.read(t+70000,10000).net5,0);
 assert.equal(tape.read(t+310000,10000).net5,0);
});

test('OKX repeating a liquidation after a lost line does not count it twice',()=>{
 const tape=book112.tape(),t=1.8e12;
 for(const later of [0,60000,120000])tape.force('perp:okx','long',50000,2,t,t+later);
 tape.force('perp:okx','long',50000,2,t+1,t+1000);
 for(const x of [0,1])tape.force('perp:bybit','long',50000,2,t,t+x);
 assert.equal(tape.read(t+121000,10000).long,400000);
});

// A feed without a network: messages are handed in, requests answered by the test.
function wire(key,answers={}){
 const heard={trades:[],asked:[]};let now=1.8e12,socket;
 class Socket{constructor(){socket=this;this.readyState=1;this.sent=[]}send(x){this.sent.push(x)}close(){this.readyState=3}}
 const fetch=async url=>{heard.asked.push(url);const v=answers[url.split('?')[0]];return v?Response.json(v):Response.json({},{status:503})};
 const f=feeds112.feed(key,{change(){},event(){},trade:(...a)=>heard.trades.push(a)},{span:.26,clock:()=>now,Socket,fetch});
 const say=x=>socket.onmessage({data:JSON.stringify(x)}),pass=ms=>{now+=ms;f.tick()};
 f.tick();socket.onopen();
 return {f,heard,say,pass,now:()=>now,socket:()=>socket};
}
const settle=()=>new Promise(r=>setImmediate(r));

test('trades that Hyperliquid repeats after connecting are not news',()=>{
 const w=wire('perp:hyperliquid'),fill=px=>({channel:'trades',data:[{coin:'BTC',side:'B',px:String(px),sz:'1',time:w.now()}]});
 w.say(fill(50000));assert.equal(w.heard.trades.length,0);
 w.say(fill(50001));assert.equal(w.heard.trades.length,1);
 // The next line starts with a repetition as well.
 const old=w.socket();old.onclose();assert.equal(w.f.heard(),0);
 w.pass(10000);assert.notEqual(w.socket(),old);
 w.socket().onopen();w.say(fill(50001));assert.equal(w.heard.trades.length,1);
 w.say(fill(50002));assert.equal(w.heard.trades.length,2);
});

test('a line that was lost starts its count anew',()=>{
 const w=wire('spot:okx'),book=(action,prev,seq)=>({arg:{channel:'books'},action,data:[{bids:[['50000','1']],asks:[['50001','1']],ts:String(w.now()),prevSeqId:prev,seqId:seq}]});
 assert.equal(w.f.heard(),0);
 const from=w.now();w.pass(500);w.say(book('snapshot',-1,1));assert.equal(w.f.heard(),from);
 w.pass(1000);w.say(book('update',1,2));assert.equal(w.f.heard(),from);
 w.socket().onclose();assert.equal(w.f.heard(),0);
 w.pass(10000);const back=w.now();w.socket().onopen();w.pass(500);w.say(book('snapshot',-1,9));
 assert.equal(w.f.heard(),back);assert.ok(back>from);
});

test('Bybit shows far prices as incomplete until its whole book has arrived',async()=>{
 const url='https://api.bybit.com/v5/market/full_orderbook',answers={},w=wire('spot:bybit',answers);
 const near=[Array.from({length:3},(_,i)=>[String(50000-i),'1']),Array.from({length:3},(_,i)=>[String(50001+i),'1'])];
 const stream=u=>w.say({topic:'orderbook.1000.BTCUSDT',type:u===5?'snapshot':'delta',cts:w.now(),data:{b:u===5?near[0]:[],a:u===5?near[1]:[],u,seq:u}});
 const far=(u,b,a=[])=>w.say({topic:'orderbook.full.BTCUSDT',data:{b,a,u}});
 stream(5);far(100,[['45000.5','2']]);w.pass(1000);
 let l=w.f.view().layers[0];
 assert.equal(l.book[0].get(45000),2);assert.equal(l.lo,49998);assert.equal(l.loose,true);
 // Refused: what is there stays, and stays marked.
 w.pass(3000);await settle();stream(6);far(101,[['44000','3']]);w.pass(1100);
 l=w.f.view().layers[0];assert.equal(l.lo,49998);assert.equal(l.book[0].get(44000),3);
 answers[url]={result:{u:101,b:[...near[0],['45000.5','2'],['44000','3'],['43000','4']],a:[...near[1],['56000','5']]}};
 for(let i=0;i<70;i++){w.pass(1000);stream(7+i)}
 await settle();w.pass(1100);l=w.f.view().layers[0];
 assert.equal(l.book[0].get(43000),4);assert.equal(l.book[1].get(56000),5);assert.ok(l.lo<43000&&l.hi>56000);
});

test('levels past the end of a list are shown, but never as the whole',()=>{
 const v=view(50000.5,[[50000,2],[49000,7]],[[50001,1]],0,.002);v.layers[0].loose=true;
 const r=book112.rungs([v,null],10,200),[k,i]=r.find(49000),row=r.row(k,i);
 assert.equal(row.cells[0],7);assert.equal(row.thin[0],true);assert.equal(row.part,true);
 const empty=r.row(k,i-1);assert.equal(empty.cells[0],null);assert.equal(empty.thin[0],false);
 const [a,b]=r.find(50000);assert.equal(r.row(a,b).thin[0],false);
});

const A='0x'+'a'.repeat(40),B='0x'+'b'.repeat(40),now=1.8e12;
const none={n:0,usd:0,lo:null,hi:null},day={count:{filled:3,held:2,dodged:1,quote:5,machine:9,left:4,flash:70},tested:{waiting:{held:1,filled:2,dodged:1}},
 events:[{t:now-5000,side:'buy',price:49000.5,verdict:'held',usd:9e5,life:60000,old:false,share:null,bps:-12.5}]};
const record=()=>structuredClone({version:112,now,binance:{spot:day,perp:null},hyperliquid:{at:now,mid:50000,known:900,watched:3,
 book:{lo:48000,hi:52000,buy:5e7,sell:6e7},list:{buy:1e7,sell:2e7,maker:5e6},wallets:[{address:A,name:null,source:null,checked:now,role:'closeSell',position:{btc:120.5,entry:48000,pnl:-1500},
 buy:none,sell:{n:1,usd:2e6,lo:50000,hi:50000},big:[{side:'sell',price:50000,usd:2e6,intent:'close',since:now-9e5}],twin:[B,.8],record:{n:20,wins:12,pnl:5000,from:now-9e7}}]}});
test('the record of the service is taken field by field or not at all',async()=>{
 const {records113}=load(parts),plain=x=>JSON.parse(JSON.stringify(x)),good=plain(records113.clean(record()));
 assert.equal(good.spot.count.held,2);assert.equal(good.perp,null);assert.equal(good.whales.wallets[0].address,A);
 const extra=record();extra.hyperliquid.wallets[0].note='<b>x</b>';extra.binance.spot.events[0].html='x';
 assert.deepEqual(plain(records113.clean(extra)),good);
 for(const spoil of [v=>v.version=113,v=>v.hyperliquid.wallets[0].address='javascript:x',v=>v.hyperliquid.wallets[0].role='sure',v=>v.binance.spot.events[0].usd='1',
  v=>v.binance.spot.events[0].verdict='fake',v=>delete v.binance.spot.count.held,v=>v.hyperliquid.wallets=Array(41).fill(v.hyperliquid.wallets[0])]){
  const v=record();spoil(v);assert.throws(()=>records113.clean(v));
 }
});

test('an entry that did not change comes as its place in the answer before, and the page puts it back',async()=>{
 const asked=[];let clock=now,reply;
 const Clock=class extends Date{static now(){return clock}};
 const {records113}=load(parts,{Date:Clock,fetch:async url=>{asked.push(new URL(url).search);return Response.json(...[reply(asked.at(-1))].flat())}});
 const plain=x=>JSON.parse(JSON.stringify(x)),r=records113.reader(()=>true,()=>{}),go=async f=>{clock+=61000;reply=f;await r.tick();return asked.at(-1)};
 const full=t=>{const v=record();v.now=t;v.binance.spot.events=[1,2,3].map(i=>({...day.events[0],price:49000+i}));return v};
 assert.equal(await go(()=>full(now+60000)),'');
 // One order is new, one is gone, and the address stands where it stood.
 const next=full(now+120000);next.binance.spot.count.held=9;next.binance.spot.events=[{...day.events[0],price:48000},...next.binance.spot.events.slice(0,2)];
 const short=structuredClone(next);short.after=now+60000;short.binance.spot.events=[short.binance.spot.events[0],0,1];short.hyperliquid.wallets=[0];
 assert.equal(await go(()=>short),'?after='+(now+60000));
 assert.equal(r.failed(),false);assert.deepEqual(plain(r.read()),plain(records113.clean(next)));
 assert.deepEqual(plain(r.read()).spot.events.map(e=>e.price),[48000,49001,49002]);
 // A page that was away for long, or a service that has just started: everything.
 assert.equal(await go(()=>full(now+180000)),'?after='+(now+120000));assert.equal(r.read().now,now+180000);
 // Numbers for something this page never had are no answer, and the next question is for all.
 for(const bad of [{after:now+1},{after:now+180000,binance:{spot:{...day,events:[3]},perp:null}},{after:now+180000,binance:{spot:null,perp:{...day,events:[0]}}}]){
  await go(()=>({...full(now+240000),...bad}));assert.equal(r.failed(),true);assert.equal(r.read().now,now+180000);
  assert.equal(await go(()=>full(now+180000)),'');assert.equal(r.failed(),false);
 }
 // Put back to an earlier version it refuses the question and sends everything.
 const before=asked.length;await go(q=>q?[{},{status:400}]:full(now+600000));
 assert.deepEqual(asked.slice(before),['?after='+(now+180000),'']);assert.equal(r.read().now,now+600000);
});

test('without the service the page keeps asking, politely, and only while somebody looks',async()=>{
 const asked=[];let clock=now,reply=()=>Response.json({},{status:503}),look=false,changes=0;
 const Clock=class extends Date{static now(){return clock}};
 const {records113}=load(parts,{Date:Clock,fetch:async(url,o)=>{asked.push(url);assert.equal(o.credentials,'omit');assert.equal(o.referrerPolicy,'no-referrer');return reply()}});
 const r=records113.reader(()=>look,()=>changes++);
 await r.tick();assert.equal(asked.length,0);
 look=true;await r.tick();assert.deepEqual(asked,[service+'/public-orders/latest']);
 assert.equal(r.failed(),true);assert.equal(r.read(),null);assert.equal(changes,1);
 clock+=30000;await r.tick();assert.equal(asked.length,1);
 reply=()=>Response.json(record());clock+=31000;await r.tick();assert.equal(asked.length,2);
 assert.equal(r.failed(),false);assert.equal(r.read().whales.known,900);
 // One failure later the last answer is still there, but it does not live for ever.
 reply=()=>{throw Error('offline')};clock+=31000;await r.tick();
 assert.equal(r.failed(),true);assert.equal(r.read().whales.known,900);
 clock+=600000;assert.equal(r.read(),null);
});

const reading=()=>structuredClone({version:121,state:'ok',answer:{at:now-9000,done:now,lean:'买单更强',side:'buy',summary:[{t:'买单更强，'},{t:'Binance 现货买单 49,800（300 万美元）',o:0},{t:'没撤。'}],sums:'不算机器单，买单合计 600 万美元。',
 orders:[{key:'spot:binance',side:'buy',price:49800,usd:3e6,past:false,known:false},{key:'perp:hyperliquid',side:'sell',price:55000,usd:5e6,past:false,known:true},{key:'spot:okx',side:'sell',price:50400,usd:9e5,past:true,known:false},{key:'spot:kraken',side:'sell',price:50300,usd:1e6,past:false,known:false}],
 points:[{kind:'像真实买卖',tone:'good',text:[{t:'<b>像真想买。</b>'}],more:false,rest:[{t:'Binance 现货买单 49,800（300 万美元）',o:0},{t:'Hyperliquid 合约卖单 55,000（500 万美元）',o:1},{t:'OKX 现货卖单 50,400（90 万美元）价格靠近就撤走',o:2},{t:'Kraken 现货卖单 50,300（100 万美元）',o:3}]}]}});
test('the page says nothing of what a reading costs',()=>{
 for(const f of ['index.html','README.md','js/ai121.js'])assert.doesNotMatch(read(f),/费用|花费|分析次数|每天最多|额度/,f);
});

test('the reading of the service is taken field by field or not at all',()=>{
 const {ai121}=load(parts),plain=x=>JSON.parse(JSON.stringify(x)),good=plain(ai121.clean(reading()));
 assert.equal(good.answer.summary[1].o.price,49800);
 const extra=reading();extra.answer.html='x';extra.answer.orders[0].address='x';extra.other=1;assert.deepEqual(plain(ai121.clean(extra)),good);
 for(const state of ['off','wait','rest'])assert.deepEqual(plain(ai121.clean({version:121,state,answer:null})),{state,answer:null});
 for(const spoil of [v=>v.version=122,v=>v.state='wait',v=>v.answer=null,v=>v.answer.side='up',v=>v.answer.summary[1].o=4,v=>v.answer.summary[1].o='0',v=>v.answer.orders[0].key='spot:other',v=>v.answer.orders[0].usd=null,
  v=>v.answer.points[0].tone='bad x',v=>v.answer.points=Array(6).fill(v.answer.points[0]),v=>v.answer.lean='x'.repeat(21),v=>v.answer.at='now']){
  const v=reading();spoil(v);assert.throws(()=>ai121.clean(v),undefined,spoil.toString());
 }
});

test('the reading is the same for all, is marked against the live book, and never asks for another',async()=>{
 class Node{constructor(tag){this.tag=tag;this.children=[];this.own='';this.className='';this.hidden=true}appendChild(n){this.children.push(n);return n}replaceChildren(){this.children=[]}
  set textContent(v){this.children=[];this.own=String(v)}get textContent(){return this.own+this.children.map(c=>c.textContent).join('')}}
 const nodes={},el=id=>nodes[id]??=new Node('div'),asked=[],books={},own={},best={};let clock=now,look=false,reply=()=>Response.json({version:121,state:'off',answer:null});
 const Clock=class extends Date{static now(){return clock}};
 const {ai121}=load(parts,{Date:Clock,document:{createElement:t=>new Node(t)},fetch:async(url,o)=>{asked.push([url,o]);return reply()}});
 const p=ai121.panel(el,{amount:(key,k,price)=>books[key+k+price]??null,held:(side,price)=>own[side+price]??null,through:(key,side,price)=>best[key+side]>=price,seen:()=>look}),text=()=>el('a121Out').textContent;
 await p.tick();assert.equal(asked.length,0);
 look=true;await p.tick();assert.equal(asked[0][0],service+'/public-orders/ai');assert.equal(asked[0][1].method,undefined);assert.equal(asked[0][1].credentials,'omit');assert.equal(el('a121').hidden,true,'nothing to show, nothing shown');
 reply=()=>Response.json({version:121,state:'wait',answer:null});clock+=61000;await p.tick();assert.equal(el('a121').hidden,false);assert.match(el('a121Stamp').textContent,/正在等第一次分析/);
 reply=()=>Response.json(reading());clock+=11000;await p.tick();assert.equal(asked.length,3);
 assert.match(text(),/^买单更强买单更强，Binance 现货买单 49,800（300 万美元）没撤。不算机器单/);assert.match(text(),/<b>像真想买。<\/b>依据：/,'text stays text');
 assert.doesNotMatch(text(),/已不在|一半/,'a book nobody can see says nothing');
 for(let i=0;i<50;i++){clock+=1000;await p.tick()}assert.equal(asked.length,3);
 // The live book has the last word on what still stands.
 books['spot:binance049800']=20;books['perp:hyperliquid155000']=0;books['spot:okx150400']=0;books['spot:kraken150300']=0;await p.tick();
 assert.equal(text().match(/只剩一半以下/g).length,2);assert.equal(text().match(/已不在/g).length,1);assert.match(text(),/50,300（100 万美元）已不在$/);
 books['spot:binance049800']=60;await p.tick();assert.doesNotMatch(text(),/一半/);
 // An order of an address: what its owner has there, else whether a buyer got to it.
 const whale=/55,000（500 万美元）(已不在|只剩一半以下)?/;
 own.sell55000=40;await p.tick();assert.equal(whale.exec(text())[1],'只剩一半以下');
 own.sell55000=91;await p.tick();assert.equal(whale.exec(text())[1],undefined);
 best['perp:hyperliquidsell']=55001;await p.tick();assert.equal(whale.exec(text())[1],undefined,'its owner knows better');
 delete own.sell55000;best['perp:hyperliquidsell']=54999;await p.tick();assert.equal(whale.exec(text())[1],undefined);
 best['perp:hyperliquidsell']=55001;await p.tick();assert.equal(whale.exec(text())[1],'已不在');
 best['perp:hyperliquidsell']=54000;await p.tick();assert.equal(whale.exec(text())[1],'已不在','it does not come back with the price');
 // A failure keeps what was there, asks less often, and says how old it is.
 reply=()=>new Response('{}',{status:503});clock+=61000;const n=asked.length;for(let i=0;i<30;i++){clock+=60000;await p.tick()}assert.ok(asked.length-n<=5);
 assert.match(text(),/像真想买/);assert.match(el('a121Stamp').textContent,/已经过了 \d+ 分钟/);
 reply=()=>Response.json({version:121,state:'rest',answer:null});clock+=16*60000;await p.tick();assert.equal(text(),'');assert.equal(el('a121Stamp').textContent,'暂停分析，明天零点（GMT+8）恢复。');
});

test('the picture names the markets that are missing and says nothing of an AI',()=>{
 const c=vm.createContext({URL});vm.runInContext(read('js/live115.js')+'\n'+read('js/past116.js')+'\n'+read('js/shot116.js')+'\nglobalThis.shot116=shot116',c);
 const said=[],pen=new Proxy({},{get:(o,k)=>k==='measureText'?t=>({width:20*t.length}):k==='fillText'?t=>said.push(String(t)):()=>{},set:()=>true}),canvas={getContext:()=>pen};
 // 1,000 dollars in every ten dollars from 48,000 to 52,000, a tenth less a minute before.
 const book=q=>({key:'spot:kraken',name:'Kraken',x:{mid:50010,from:48000,to:52000,buy:Array.from({length:400},(_,i)=>i<201?q:0),sell:Array.from({length:400},(_,i)=>i<201?0:q)}}),at=Date.UTC(2026,11,25,21,30,7);
 c.shot116.draw({at,books:[book(1e4)],before:{at:at-60000,books:[book(9e3)]},venues:[{group:'spot',name:'Kraken',used:true},{group:'spot',name:'Upbit',used:false},{group:'perp',name:'Bybit',used:false}],
  orders:[{key:'spot:kraken',venue:'Kraken 现货',side:'sell',price:50400,usd:1.3e7,bps:78,tag:'未考验',age:'≥ 6 分钟'}],stats:[['买盘占比（上下 0.25%）','51%'],['近 1 分钟净主动买入','-843 万']]},null,canvas);
 assert.deepEqual([canvas.width,canvas.height],[3200,2192]);
 for(const t of ['2026-12-26 05:30:07 GMT+8','Kraken','没算入：Upbit','合约没连上：Bybit','一所现货挂单，每档 500 美元','和 1 分钟前比','50,500–51,000','50.0','买卖均衡','+5.0','卖单合计','150.00 万','$50,500–52,000','卖 50,400','1,300 万美元','+0.78%','未考验 · ≥ 6 分钟','买盘占比','51%','−843 万','下方没有机器单以外的大单','@PhyrexNi'])assert.ok(said.includes(t),t+' in '+said.join('|'));
 assert.ok(!said.some(t=>/AI|当前总结|NaN|undefined/.test(t)));
 assert.match(read('index.html'),/id="s116Png"/);
});

test('the walls of the service are taken field by field, and the chart moves them to the price of Binance spot',()=>{
 const {bands119,chart119}=load(parts),plain=x=>JSON.parse(JSON.stringify(x));
 const wall={m:'spot:coinbase',k:0,p:48900,q:40,f:now-9e5,t:now-3e5,y:'moved',g:.0002,o:0,n:2,e:0,b:1,a:0,c:'1799999100000b48950',s:[[now-9e5,40,0]],v:[now-4e5],path:[[now-9e5,48950]],to:[48880,now-3e5]};
 const answer={version:119,now,since:now-864e5,markets:['spot:coinbase'],rows:[wall],alive:[]};
 const good=plain(bands119.copy(answer,now));
 assert.equal(good.rows[0].y,'moved');assert.deepEqual(good.rows[0].to,[48880,now-3e5]);
 assert.deepEqual(plain(bands119.copy({...answer,rows:[{...wall,html:'<b>'}]},now)),good);
 // A row that is not what it should be is left out, another version is refused.
 for(const bad of [{p:'48900'},{m:'spot:other'},{y:'sure'},{s:[]}])assert.equal(bands119.copy({...answer,rows:[{...wall,...bad},wall]},now).rows.length,1);
 assert.throws(()=>bands119.copy({...answer,version:118},now));
 assert.equal(chart119.pick(good.rows,{min:1e6,life:6e5,off:[]},now).length,1);
 assert.equal(chart119.pick(good.rows,{min:1e6,life:6e5,off:['spot:coinbase']},now).length,0);
 assert.match(page,/id="c119Canvas"/);assert.match(page,/<div id="c119Back" hidden>/);assert.match(page,/id="c119Gone"/);
 // Binance alone and two million up to begin with, afterwards as it was chosen.
 const keys=['spot:binance','spot:coinbase','perp:binance','perp:okx'],first=plain(chart119.settings(null,keys));
 assert.deepEqual([first.min,first.off],[2e6,['spot:coinbase','perp:okx']]);
 assert.deepEqual(plain(chart119.settings(JSON.stringify({...first,min:1e6,off:[]}),keys)),{...first,min:1e6,off:[]});
 // A price the page's own book does not reach says nothing about the wall there.
 const up={...good.rows[0],t:0,y:null,at:now};
 assert.equal(chart119.stand([up],()=>null,new Map(),now)[0].t,0);assert.equal(chart119.stand([up],()=>30,new Map(),now)[0].l,30);
 assert.equal(chart119.stand([up],()=>0,new Map(),now+5)[0].y,null);assert.ok(chart119.stand([up],()=>0,new Map(),now+5)[0].t);
});
