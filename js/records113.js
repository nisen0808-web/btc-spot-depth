// What this page cannot know by itself: what became of large Binance orders before
// it was opened, and which Hyperliquid addresses are worth a look. The site's own
// service watches both and publishes just these two. Everything else goes on
// without them, so a failure only leaves these two parts empty.
const records113=(()=>{
const URL='https://btc-spot-minute-sg-0qlf.onrender.com/public-orders/latest',EVERY=30000,OLD=600000;
const sides=['buy','sell'],roles=['maker','closeSell','openSell','closeBuy','openBuy'];
function check(ok){if(!ok)throw Error('unexpected record')}
const num=(x,max=1e13)=>{check(Number.isFinite(x)&&Math.abs(x)<=max);return x};
const some=(x,max)=>{check(num(x,max)>=0);return x},maybe=(x,f)=>x===null?null:f(x);
const count=x=>{check(Number.isSafeInteger(x)&&x>=0);return x},one=(x,list)=>{check(list.includes(x));return x};
const list=(a,max,f)=>{check(Array.isArray(a)&&a.length<=max);return a.map(f)};
const address=x=>{check(typeof x==='string'&&/^0x[0-9a-f]{40}$/.test(x));return x};
const text=x=>{check(typeof x==='string'&&x.length<=200);return x};
function clean(v){
 check(v?.version===112);
 const day=d=>({count:Object.fromEntries(['filled','held','dodged','quote','machine','left','flash'].map(k=>[k,count(d.count[k])])),
  tested:Object.fromEntries(['tested','suspect','resting','waiting','new'].filter(k=>d.tested[k]).map(k=>[k,{held:count(d.tested[k].held),filled:count(d.tested[k].filled),dodged:count(d.tested[k].dodged)}])),
  events:list(d.events,40,e=>({t:count(e.t),side:one(e.side,sides),price:some(e.price,1e7),verdict:one(e.verdict,['filled','held','dodged','left']),usd:some(e.usd),
   life:count(e.life),old:e.old===true,share:maybe(e.share,x=>some(x,1)),bps:num(e.bps,1e4)}))});
 const part=s=>({n:count(s.n),usd:some(s.usd),lo:maybe(s.lo,some),hi:maybe(s.hi,some)});
 const h=v.hyperliquid;
 return {now:count(v.now),spot:maybe(v.binance.spot,day),perp:maybe(v.binance.perp,day),
  whales:maybe(h,w=>({at:count(w.at),mid:some(w.mid,1e7),known:count(w.known),watched:count(w.watched),
   book:maybe(w.book,b=>({lo:some(b.lo),hi:some(b.hi),buy:some(b.buy),sell:some(b.sell)})),list:maybe(w.list,b=>({buy:some(b.buy),sell:some(b.sell),maker:some(b.maker)})),
   wallets:list(w.wallets,40,x=>({address:address(x.address),name:maybe(x.name,text),source:maybe(x.source,text),checked:count(x.checked),role:one(x.role,roles),
    position:{btc:num(x.position.btc),entry:maybe(x.position.entry,some),pnl:maybe(x.position.pnl,num)},buy:part(x.buy),sell:part(x.sell),
    big:list(x.big,5,b=>({side:one(b.side,sides),price:some(b.price),usd:some(b.usd),intent:one(b.intent,['close','open']),since:count(b.since)})),
    twin:maybe(x.twin,t=>[address(t[0]),some(t[1],1)]),record:maybe(x.record,r=>({n:count(r.n),wins:count(r.wins),pnl:num(r.pnl),from:maybe(r.from,count)}))}))}))};
}
// Only what has changed is sent. A number stands for the entry that had this place in the
// answer before.
function whole(v,old){
 if(v?.after===undefined)return v;
 check(old&&v.after===old.now);
 const {after,...x}=v,back=(a,b)=>a.map(n=>{if(typeof n!=='number')return n;check(b&&n in b);return b[n]});
 const day=k=>x.binance[k]&&{...x.binance[k],events:back(x.binance[k].events,old.binance[k]?.events)};
 return {...x,binance:{spot:day('spot'),perp:day('perp')},hyperliquid:x.hyperliquid&&{...x.hyperliquid,wallets:back(x.hyperliquid.wallets,old.hyperliquid?.wallets)}};
}
// wanted tells whether anybody can see either part.
function reader(wanted,changed){
 let data=null,last=null,failed=false,busy=false,due=0;
 async function tick(now=Date.now()){
  if(busy||now<due||!wanted())return;
  busy=true;
  try{
   const signal=AbortSignal.timeout(12000),get=query=>fetch(URL+query,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal});
   let r=await get(last?'?after='+last.now:'');
   // A service that was put back to an earlier version always sends everything.
   if(r.status===400&&last)r=await get('');
   if(!r.ok)throw Error('unavailable');
   const v=whole(await r.json(),last);
   data=clean(v);last=v;failed=false;due=Date.now()+EVERY;
  }catch{last=null;failed=true;due=Date.now()+2*EVERY}
  finally{busy=false}
  changed();
 }
 return {tick,failed:()=>failed,read:()=>data&&Date.now()-data.now<OLD?data:null};
}
return {reader,clean,whole};
})();
