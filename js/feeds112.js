// One live order book per exchange, handed to the wall tracker. The collector
// runs the Binance feeds around the clock, the page runs all of them while its
// order book is open. Public market data only: no keys, accounts or orders.
const feeds112=(()=>{
const LAG=400,STALE=12000;
const int=Number.isSafeInteger;
const check=x=>{if(!x)throw Error('bad feed')};
const time=x=>{const t=typeof x==='number'?x:/^\d{13}$/.test(x)?+x:Date.parse(x);check(int(t)&&t>1.7e12);return t};
function rows(a,limit,unit=1){
 check(Array.isArray(a)&&a.length<=limit);
 return a.map(r=>{
  const p=+(r.price??r[0]),q=+(r.qty??r[1]);
  check(p>100&&p<1e7&&q>=0&&q<1e9);
  return [p,q*unit];
 });
}
// Futures updates name the update they follow. Spot updates are contiguous.
const binance=perp=>(j,on)=>{
 const d=j?.data;
 if(d?.e==='forceOrder'&&d.o?.s==='BTCUSDT'){
  const o=d.o;check(o.S==='BUY'||o.S==='SELL');
  return on.force(o.S==='SELL'?'long':'short',+(+o.ap||o.p),+(+o.z||o.q),time(o.T));
 }
 if(d?.s!=='BTCUSDT')return;
 if(d.e==='trade'||d.e==='aggTrade'){
  // The buyer resting (m) means the trade consumed a bid.
  check(typeof d.m==='boolean'&&int(d.T)&&+d.p>0&&+d.q>=0);
  if(+d.q)on.trade(d.m?0:1,+d.p,+d.q,d.T);
 }else if(d.e==='depthUpdate'){
  check(int(d.U)&&int(d.u)&&int(d.E)&&d.U<=d.u);
  on.update({bids:d.b,asks:d.a,t:d.E,first:d.U,last:d.u,prior:perp?d.pu:null});
 }
};
const okx=(swap,unit)=>(j,on)=>{
 if(j==='pong')return;
 const a=j.arg,d=j.data?.[0];
 if(j.event==='error')check(false);
 if(!d)return;
 if(a.channel==='books'){
  on.update({fresh:j.action==='snapshot',bids:d.bids,asks:d.asks,t:time(d.ts),prior:d.prevSeqId,last:d.seqId});
 }else if(a.channel==='trades'){
  for(const x of j.data)on.trade(x.side==='sell'?0:1,+x.px,+x.sz*unit,time(x.ts));
 }else if(a.channel==='liquidation-orders'){
  for(const g of j.data)if(g.instId===swap)for(const x of g.details)
   on.force(x.side==='sell'?'long':'short',+x.bkPx,+x.sz*unit,time(x.ts));
 }
};
const bybit=(j,on)=>{
 const d=j.data;
 if(j.success===false)check(false);
 if(j.topic==='orderbook.1000.BTCUSDT'){
  on.update({fresh:j.type==='snapshot',bids:d.b,asks:d.a,t:time(j.cts??j.ts),prior:d.u-1,last:d.u,seq:d.seq});
 }else if(j.topic==='orderbook.50.BTCUSDT'){
  on.near({fresh:j.type==='snapshot',bids:d.b,asks:d.a,prior:d.u-1,last:d.u,seq:d.seq});
 }else if(j.topic==='publicTrade.BTCUSDT'){
  for(const x of d)on.trade(x.S==='Sell'?0:1,+x.p,+x.v,time(x.T));
 }else if(j.topic==='allLiquidation.BTCUSDT'){
  // S is the side of the position that was closed.
  for(const x of d)on.force(x.S==='Buy'?'long':'short',+x.p,+x.v,time(x.T));
 }
};
const coinbase=(j,on)=>{
 if(j.product_id!=='BTC-USD'&&j.type!=='error')return;
 // The complete ladder runs from one cent to a hundred million dollars.
 const sane=a=>a.filter(r=>r[0]>1000&&r[0]<1e6);
 if(j.type==='snapshot')on.update({fresh:true,bids:sane(j.bids),asks:sane(j.asks),t:time(j.time)});
 else if(j.type==='l2update'){
  const side=k=>sane(j.changes.filter(c=>c[0]===k).map(c=>[c[1],c[2]]));
  on.update({bids:side('buy'),asks:side('sell'),t:time(j.time)});
 }else if(j.type==='match')on.trade(j.side==='buy'?0:1,+j.price,+j.size,time(j.time)); // side of the resting order
 else check(j.type!=='error');
};
const kraken=(j,on)=>{
 if(j.success===false)check(false);
 if(j.channel==='book')for(const d of j.data)
  on.update({fresh:j.type==='snapshot',bids:d.bids,asks:d.asks,t:d.timestamp?time(d.timestamp):null,sum:d.checksum});
 else if(j.channel==='trade'&&j.type==='update')for(const x of j.data)on.trade(x.side==='sell'?0:1,x.price,x.qty,time(x.timestamp));
};
// Hyperliquid publishes 20 prices per side every few seconds and the best five
// twice a second. Coarser copies reach further. They arrive without a name, but
// only the coarse ones consist of round prices. The coarsest covers 40%.
const hyperliquid=(j,on)=>{
 const d=j.data;
 if(j.channel==='l2Book'&&d.coin==='BTC'){
  const px=d.levels.flat().map(l=>+l.px),step=[1000,100,10,1].find(s=>px.every(p=>p%s===0))??0;
  check(px.length>=6);
  on.layer({step,near:px.length<=10,bids:d.levels[0].map(l=>[l.px,l.sz]),asks:d.levels[1].map(l=>[l.px,l.sz]),t:time(d.time)});
 }else if(j.channel==='trades')for(const x of d)on.trade(x.side==='A'?0:1,+x.px,+x.sz,time(x.time),true);
};
// Upbit trades in won. Its own dollar token gives the rate, from the same stream,
// so that nothing else has to be asked. Bids and asks come as whole books of 30
// prices, once at every price and again in coarser groups that reach further.
const upbit=(j,on)=>{
 check(!j.error);
 if(j.type==='orderbook'){
  const u=j.orderbook_units,side=k=>u.map(x=>[x[k+'_price'],x[k+'_size']]).filter(x=>x[1]);
  // One won is 0.07% of the dollar's price. Weighing both sides tells where in
  // between it stands, or every Upbit order would jump with each single won.
  if(j.code==='KRW-USDT')on.rate((u[0].bid_price*u[0].ask_size+u[0].ask_price*u[0].bid_size)/(u[0].ask_size+u[0].bid_size));
  else if(j.code==='KRW-BTC')on.layer({step:j.level||0,name:'w'+(j.level||0),bids:side('bid'),asks:side('ask'),t:time(j.timestamp)});
 }else if(j.type==='trade'&&j.code==='KRW-BTC'&&j.stream_type!=='SNAPSHOT')on.trade(j.ask_bid==='ASK'?0:1,j.trade_price,j.trade_volume,time(j.trade_timestamp),true);
};
const venues={
 'spot:binance':{name:'Binance',min:500000,size:5000,read:binance(false),
  urls:['wss://data-stream.binance.vision:443/stream?streams=btcusdt@trade/btcusdt@depth@100ms'],
  book:'https://data-api.binance.vision/api/v3/depth?symbol=BTCUSDT&limit=5000'},
 'spot:coinbase':{name:'Coinbase',min:500000,size:120000,read:coinbase,trim:true,urls:['wss://ws-feed.exchange.coinbase.com'],
  hello:[{type:'subscribe',product_ids:['BTC-USD'],channels:['matches','level2_batch','heartbeat']}]},
 'spot:okx':{name:'OKX',min:500000,size:400,limit:400,read:okx('',1),urls:['wss://ws.okx.com/ws/v5/public'],ping:'ping',
  hello:[{op:'subscribe',args:['books','trades'].map(channel=>({channel,instId:'BTC-USDT'}))}]},
 // The deep Bybit stream comes every 200 ms, the best fifty levels every 20 ms.
 'spot:bybit':{quick:{op:'subscribe',args:['orderbook.50.BTCUSDT']},name:'Bybit',min:500000,size:1000,limit:1000,read:bybit,urls:['wss://stream.bybit.com/v5/public/spot'],ping:'{"op":"ping"}',
  hello:[{op:'subscribe',args:['orderbook.1000.BTCUSDT','publicTrade.BTCUSDT']}]},
 'spot:kraken':{name:'Kraken',min:500000,size:1000,limit:1000,read:kraken,sum:true,urls:['wss://ws.kraken.com/v2'],
  hello:[{method:'subscribe',params:{channel:'trade',symbol:['BTC/USD'],snapshot:false}},
   {method:'subscribe',params:{channel:'book',symbol:['BTC/USD'],depth:1000}}]},
 // A page may ask Upbit once in ten seconds, a connection included, so there is
 // one message for everything and a longer wait before the next attempt.
 'spot:upbit':{name:'Upbit',min:500000,size:30,read:upbit,layers:true,krw:true,pause:11000,urls:['wss://api.upbit.com/websocket/v1'],
  hello:[[{ticket:'book'},{type:'orderbook',codes:['KRW-USDT.1']},...[0,10000,100000,1000000].map(level=>({type:'orderbook',codes:['KRW-BTC'],level})),{type:'trade',codes:['KRW-BTC']},{format:'DEFAULT'}]]},
 // Depth and trades are served from separate paths since April 2026.
 'perp:binance':{name:'Binance',min:1000000,size:1000,read:binance(true),
  urls:['wss://fstream.binance.com/public/stream?streams=btcusdt@depth@500ms',
   'wss://fstream.binance.com/market/stream?streams=btcusdt@aggTrade/btcusdt@forceOrder'],
  book:'https://fapi.binance.com/fapi/v1/depth?symbol=BTCUSDT&limit=1000'},
 // One contract is 0.01 BTC.
 'perp:okx':{name:'OKX',min:1000000,size:400,limit:400,unit:.01,read:okx('BTC-USDT-SWAP',.01),urls:['wss://ws.okx.com/ws/v5/public'],ping:'ping',
  hello:[{op:'subscribe',args:[{channel:'books',instId:'BTC-USDT-SWAP'},{channel:'trades',instId:'BTC-USDT-SWAP'},{channel:'liquidation-orders',instType:'SWAP'}]}]},
 'perp:bybit':{quick:{op:'subscribe',args:['orderbook.50.BTCUSDT']},name:'Bybit',min:1000000,size:1000,limit:1000,read:bybit,urls:['wss://stream.bybit.com/v5/public/linear'],ping:'{"op":"ping"}',
  hello:[{op:'subscribe',args:['orderbook.1000.BTCUSDT','publicTrade.BTCUSDT','allLiquidation.BTCUSDT']}]},
 'perp:hyperliquid':{name:'Hyperliquid',min:1000000,read:hyperliquid,layers:true,urls:['wss://api.hyperliquid.xyz/ws'],ping:'{"method":"ping"}',
  hello:[...[false,true].flatMap(fast=>[2,3,4,5].map(nSigFigs=>({type:'l2Book',coin:'BTC',nSigFigs,fast}))),{type:'trades',coin:'BTC'}].map(subscription=>({method:'subscribe',subscription}))}
};
// OKX streams 400 levels, on futures barely 0.1% of the price. What lies beyond
// comes from its full book, asked for every five seconds.
for(const [key,id] of [['spot:okx','BTC-USDT'],['perp:okx','BTC-USDT-SWAP']])
 venues[key].wide='https://www.okx.com/api/v5/market/books-full?instId='+id+'&sz=5000';
// CRC-32 as in zip files. Kraken sends one over the best ten levels per side.
const table=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?3988292384^n>>>1:n>>>1;return n});
const crc=s=>{let c=-1;for(let i=0;i<s.length;i++)c=table[(c^s.charCodeAt(i))&255]^c>>>8;return (c^-1)>>>0};
function agrees(book,sum){
 const digits=(x,n)=>x.toFixed(n).replace('.','').replace(/^0+/,'');
 return crc([1,0].map(k=>[...book[k].keys()].sort((a,b)=>k?a-b:b-a).slice(0,10)
  .map(p=>digits(p,1)+digits(book[k].get(p),8)).join('')).join(''))===sum;
}
// hooks.event gets wall verdicts, hooks.trade every trade as (resting side,
// price, BTC, time) and hooks.force liquidations as (position, price, BTC, time).
// With hooks.change there is a second copy of the book for the screen. It takes
// every update as it arrives, while the verdicts still wait for the trades.
// hooks.placed gets every amount of options.large dollars and up that is added at
// one price, as (offer, price, BTC, time).
// options.span is how far from the price that copy goes, 0.06 being six percent.
function screen(limit,span){
 let book,range=null;
 const trim=()=>{if(limit)for(const k of [0,1])walls112.shorten(book[k],k,limit)};
 return {cursor:null,book:()=>book,
  seed(bids,asks){
   book=[bids,asks].map(rows=>new Map(rows.filter(r=>r[1])));trim();
   range=[Math.min(...book[0].keys()),Math.max(...book[1].keys())];
  },
  depth(bids,asks){
   for(const [k,rows] of [bids,asks].entries())for(const [p,q] of rows)if(q)book[k].set(p,q);else book[k].delete(p);
   trim();
  },
  prune(mid){
   for(const k of [0,1])for(const p of book[k].keys())if(Math.abs(p/mid-1)>span)book[k].delete(p);
   range=[Math.max(range[0],mid*(1-span)),Math.min(range[1],mid*(1+span))];
  },
  levels(){
   let bid=0,ask=Infinity,lo=Infinity,hi=0;
   for(const p of book[0].keys()){if(p>bid)bid=p;if(p<lo)lo=p}
   for(const p of book[1].keys()){if(p<ask)ask=p;if(p>hi)hi=p}
   if(!(bid>0&&bid<ask&&ask<Infinity))return null;
   return {mid:(bid+ask)/2,book,lo:limit?lo:range[0],hi:limit?hi:range[1]};
  }};
}
function feed(key,hooks,options={}){
 const v=venues[key],span=options.span??.06,clock=options.clock||Date.now,Socket=options.Socket||globalThis.WebSocket,request=options.fetch||globalThis.fetch;
 const walls=walls112.tracker({min:v.min,limit:v.limit,emit:hooks.event});
 // Both copies follow the same updates, each at its own place in the sequence.
 const late={cursor:null,seed:walls.seed,depth:walls.depth,book:()=>walls.levels().book},front=hooks.change&&!v.layers?screen(v.limit,span):null;
 const copies=front?[late,front]:[late],changed=()=>{seen=null;try{hooks.change?.()}catch{}};
 let sockets=[],queue=[],layers={},close=null,deep=0,due=0,opened=0,last=0,errors=0,abort,stopped=false,asked=false,ticked=0,pinged=0,rate=v.krw?0:1,wide=null,seen=null,wideDue=0,pruned=0,summed=0;
 function drop(wait=0){
  const old=sockets;sockets=[];queue=[];asked=false;layers={};close=null;seen=null;summed=0;
  for(const c of copies)c.cursor=null;
  abort?.abort();
  for(const s of old)try{s.close()}catch{}
  due=clock()+Math.max(wait,v.pause??0,Math.min(120000,2000*2**Math.min(6,errors++)));
 }
 const parse=a=>rows(a,120000,v.unit);
 function follows(d,cursor){
  if(!v.book)return d.prior==null||d.prior===cursor.id;
  if(!cursor.live)return d.first<=cursor.id+1&&d.last>=cursor.id;
  return d.prior!=null?d.prior===cursor.id:d.first<=cursor.id+1;
 }
 function apply(d,to){
  const cursor=to.cursor;let {bids,asks}=d;
  if(!d.fresh){
   // OKX repeats its number when nothing changed.
   if(v.book&&(cursor.live?d.last<=cursor.id:d.prior!=null?d.last<cursor.id:d.last<=cursor.id))return;
   check(cursor&&follows(d,cursor));
   if(to===front&&hooks.placed){
    const book=front.book();
    for(const [k,side] of [bids,asks].entries())for(const [p,q] of side)if(q*p>=options.large){
     const more=q-(book[k].get(p)??0);
     if(more*p>=options.large)hooks.placed(k,p,more,d.t);
    }
   }
   to.depth(bids,asks,d.t);
  }else{
   check(bids.length&&asks.length);
   if(v.trim){
    const mid=(bids[0][0]+asks[0][0])/2,far=([p])=>Math.abs(p/mid-1)<=(to===late?.06:span);
    bids=bids.filter(far);asks=asks.filter(far);
   }
   to.seed(bids,asks,d.t);
  }
  to.cursor={id:d.last,live:true};
  // The sum covers the whole best ten, so one a second finds any earlier slip.
  if(v.sum&&to===late&&d.t-summed>=1000){summed=d.t;check(agrees(to.book(),d.sum))}
 }
 // Trades and book changes travel separately. Let the trades arrive first.
 function drain(now){
  while(queue.length&&(late.cursor||!v.book)&&queue[0].at<=now-LAG)apply(queue.shift().d,late);
 }
 async function snapshot(){
  asked=true;
  const mine=sockets,ctrl=abort=new AbortController();
  try{
   const r=await request(v.book,{redirect:'error',cache:'no-store',credentials:'omit',headers:{accept:'application/json'},
    signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(10000)])});
   if(r.status===429||r.status===418){
    if(mine===sockets)drop(Math.max(300000,(+r.headers.get('retry-after')||0)*1000));
    await r.body?.cancel();return;
   }
   check(r.ok&&!r.redirected&&!(+r.headers.get('content-length')>2500000));
   const x=await r.json();
   if(mine!==sockets||stopped)return;
   check(int(x.lastUpdateId));
   const bids=rows(x.bids,v.size),asks=rows(x.asks,v.size);
   check(bids.length&&asks.length);
   for(const c of copies){c.seed(bids,asks,clock());c.cursor={id:x.lastUpdateId,live:false}}
   if(front){for(const x of queue)apply(x.d,front);changed()}
  }catch{if(mine===sockets&&!stopped)drop()}
 }
 async function widen(now){
  wideDue=now+5000;
  try{
   const r=await request(v.wide,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(4500)});
   if(!r.ok){wideDue=clock()+60000;await r.body?.cancel();return}
   const x=(await r.json())?.data?.[0],bids=parse(x?.bids),asks=parse(x?.asks);
   check(bids.length&&asks.length);
   wide={bids,asks,seen:clock()};seen=null;
  }catch{wideDue=clock()+30000} // the stream alone still shows the best levels
 }
 // Streamed levels win wherever the stream reaches.
 function joined(x){
  if(!wide||clock()-wide.seen>20000)return x;
  const book=[new Map(x.book[0]),new Map(x.book[1])];
  for(const [p,q] of wide.bids)if(p<x.lo)book[0].set(p,q);
  for(const [p,q] of wide.asks)if(p>x.hi)book[1].set(p,q);
  return {book,lo:Math.min(x.lo,wide.bids.at(-1)[0]),hi:Math.max(x.hi,wide.asks.at(-1)[0])};
 }
 const on=now=>({
  update(d){
   d.t??=now;d.bids=parse(d.bids);d.asks=parse(d.asks);
   queue.push({at:now,d});check(queue.length<3000);
   last=now;
   if(front&&(front.cursor||!v.book)){apply(d,front);deep=d.seq??0;changed()}
   if(v.book&&!asked&&now-opened>=1000)void snapshot();
   if(late.cursor&&now-opened>60000)errors=0;
  },
  // The best levels again from a quicker stream with numbers of its own.
  near(d){
   if(!front)return;
   const bids=parse(d.bids),asks=parse(d.asks);
   if(d.fresh){close=screen(50,span);close.seed(bids,asks)}
   else{check(close&&d.prior===close.cursor);close.depth(bids,asks)}
   close.cursor=d.last;close.seq=d.seq;changed();
  },
  rate(x){check(x>100&&x<1e5);rate=x},
  layer(d){
   last=now;
   if(!rate)return;
   d.step/=rate;
   const side=[d.bids,d.asks].map(a=>rows(a.map(([p,q])=>[p/rate,q]),v.size??20)),edge=k=>side[k].at(-1)[0],name=d.name??d.step,old=layers[name];
   if(!d.near||!old)layers[name]={step:d.step,book:side.map(a=>new Map(a)),at:d.t,seen:now,full:d.near?0:now,lo:edge(0),hi:edge(1)};
   else if(d.t>=old.at){
    // The best five replace everything up to their own edge. If the price ran
    // past the older copy, what lies in between is unknown until the next one.
    // Deep copies have been seen 19 seconds apart, so theirs is a longer life.
    const far=[0,1].map(k=>edge(k)),best=k=>Math[k?'min':'max'](...old.book[k].keys());
    const joined=k=>now-old.full<=45000&&(k?far[1]+d.step>=best(1):far[0]-d.step<=best(0));
    const book=side.map((a,k)=>new Map([...a,...(joined(k)?[...old.book[k]].filter(([p])=>k?p>far[1]:p<far[0]):[])]));
    layers[name]={...old,book,at:d.t,seen:now,lo:joined(0)?Math.min(old.lo,far[0]):far[0],hi:joined(1)?Math.max(old.hi,far[1]):far[1]};
   }
   if(now-opened>60000)errors=0;
   changed();
  },
  trade(k,p,q,t,only){
   if(!rate)return;
   p/=rate;
   check(p>100&&p<1e7&&q>0&&q<1e6);
   if(!only&&(late.cursor||!v.book))walls.trade(k,p,q,t);
   hooks.trade?.(k,p,q,t);
  },
  force(side,p,q,t){if(p>100&&q>0)hooks.force?.(side,p,q,t)}
 });
 function connect(now){
  opened=last=pinged=now;
  const mine=sockets=v.urls.map(url=>new Socket(front?url.replace('@500ms','@100ms'):url));
  for(const s of mine){
   s.binaryType='arraybuffer';
   s.onopen=()=>{if(mine===sockets)try{for(const m of [...v.hello||[],...front&&v.quick?[v.quick]:[]])s.send(JSON.stringify(m))}catch{drop()}};
   s.onclose=s.onerror=()=>{if(mine===sockets)drop()};
   s.onmessage=e=>{
    if(mine!==sockets||stopped)return;
    try{
     const text=e.data instanceof ArrayBuffer?new TextDecoder().decode(e.data):e.data;
     check(typeof text==='string'&&text.length<8000000);
     v.read(text==='pong'?'pong':JSON.parse(text),on(clock()));
    }catch{drop()}
   };
  }
 }
 function tick(){
  if(stopped)return;
  const now=clock(),stalled=now-ticked>STALE/2;ticked=now;
  try{
   // After a stall in this thread the sockets need a moment to catch up.
   if(sockets.length&&!stalled&&now-last>STALE)drop();
   if(!sockets.length&&now>=due)connect(now);
   if(v.ping&&sockets.length&&now-pinged>=15000){pinged=now;for(const s of sockets)if(s.readyState===1)s.send(v.ping)}
   if(v.wide&&late.cursor&&now>=wideDue)void widen(now);
   drain(now);
   if(front?.cursor&&!v.limit&&now-pruned>=60000){const x=front.levels();pruned=now;if(x)front.prune(x.mid)}
  }catch{drop()}
 }
 function fresh(){
  if(v.layers){
   const list=Object.values(layers).filter(l=>clock()-l.seen<=15000).sort((a,b)=>a.step-b.step);
   if(!list.length)return null;
   const [b,a]=[Math.max(...list[0].book[0].keys()),Math.min(...list[0].book[1].keys())];
   // A coarse copy alone cannot tell the price.
   return list[0].step>a*3e-4?null:{mid:(b+a)/2,rate,layers:list};
  }
  const x=front?front.cursor&&front.levels():late.cursor&&walls.levels();
  if(!x)return null;
  const {book,lo,hi}=joined(x),top=close&&close.seq>=deep?close.levels():null;
  if(top)return {mid:top.mid,layers:[{step:0,lo,hi,
   book:book.map((m,k)=>new Map([...top.book[k],...[...m].filter(([p])=>k?p>top.hi:p<top.lo)]))}]};
  return {mid:x.mid,layers:[{step:0,book,lo,hi}]};
 }
 return {key,name:v.name,tick,
  read(limit){
   const x=walls.read(limit);
   return x&&late.cursor&&clock()-last<=15000?x:null;
  },
  // What can be drawn now: one exact book, or copies of growing step and reach.
  // The layers stay the same object for as long as nothing changed.
  view(){
   if(clock()-last>15000)return null;
   // Copies grow old by themselves, so look again now and then.
   if(!seen||!front&&!v.layers||clock()-seen.at>=1000){seen=fresh();if(seen)seen.at=clock()}
   return seen&&{...seen,quiet:clock()-last};
  },
  failed:()=>errors>1&&!late.cursor&&!Object.keys(layers).length,
  // Whether at least nine tenths of an amount are still on offer at a price.
  rests:(k,p,q)=>(front?.book()?.[k].get(p)??0)>=.9*q,
  flashes:walls.flashes,
  stop(){stopped=true;drop()}};
}
return {feed,venues};
})();
