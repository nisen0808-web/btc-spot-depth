// What the open orders and the position of one Hyperliquid address amount to.
// Shared by the collector and the page.
const whales112=(()=>{
const BIG=1000000,SMALL=100000,BAND=.05;
const isAddress=x=>typeof x==='string'&&/^0x[0-9a-f]{40}$/.test(x);
const num=x=>typeof x==='number'||typeof x==='string'&&/^-?\d{1,16}(?:\.\d{1,20})?$/.test(x)?Number(x):NaN;
const round=(x,n=0)=>Number(x.toFixed(n));
function parseOrders(rows){
 if(!Array.isArray(rows)||rows.length>5000)return null;
 const out=[];
 for(const r of rows){
  if(r?.coin!=='BTC'||r.isTrigger===true)continue; // a trigger order is not on the book yet
  const p=num(r.limitPx),q=num(r.sz);
  if(!['A','B'].includes(r.side)||!(p>100&&p<1e7&&q>0&&q<1e6)||!Number.isSafeInteger(r.timestamp))return null;
  out.push({k:r.side==='A'?1:0,p,q,since:r.timestamp,reduce:r.reduceOnly===true});
 }
 return out;
}
function parsePosition(x){
 if(!Array.isArray(x?.assetPositions))return null;
 const p=x.assetPositions.find(a=>a?.position?.coin==='BTC')?.position;
 if(!p)return {btc:0,entry:null,pnl:null,liq:null};
 const btc=num(p.szi),entry=num(p.entryPx);
 if(!Number.isFinite(btc)||btc&&!(entry>0))return null;
 return {btc,entry:btc?entry:null,pnl:btc?num(p.unrealizedPnl):null,liq:p.liquidationPx==null?null:num(p.liquidationPx)};
}
// What the orders would do if filled. Nearest prices fill first, so they use
// up the position first. Anything beyond it opens a position the other way.
function classify(orders,position,mid){
 const sides=[0,1].map(k=>{
  const rows=orders.filter(o=>o.k===k&&Math.abs(o.p/mid-1)<=.2).sort((a,b)=>k?a.p-b.p:b.p-a.p);
  let left=k?Math.max(0,position.btc):Math.max(0,-position.btc);
  const s={n:rows.length,usd:0,near:0,lo:null,hi:null,close:0,profit:0,open:0};
  for(const o of rows){
   const usd=o.p*o.q,closes=Math.min(o.q,o.reduce?o.q:left);
   left=Math.max(0,left-closes);
   o.intent=closes>=o.q/2?'close':'open';
   s.usd+=usd;if(Math.abs(o.p/mid-1)<=BAND)s.near+=usd;
   s.close+=closes*o.p;s.open+=(o.q-closes)*o.p;
   if(position.entry&&(k?o.p>position.entry:o.p<position.entry))s.profit+=closes*o.p;
   s.lo=Math.min(s.lo??Infinity,o.p);s.hi=Math.max(s.hi??0,o.p);
  }
  for(const key of ['usd','near','close','profit','open'])s[key]=round(s[key]);
  return s;
 });
 const [buy,sell]=sides,low=Math.min(buy.near,sell.near),high=Math.max(buy.near,sell.near);
 // One order on each side, both hugging the price, is quoting as well. Orders
 // too far out to matter have no intent and do not speak against it.
 const tight=orders.every(o=>!o.intent||Math.abs(o.p/mid-1)<=.003);
 const maker=low>=SMALL&&(low>=.25*high&&Math.min(buy.n,sell.n)>=3||low>=.5*high&&tight);
 let role='none';
 if(maker)role='maker';
 else if(buy.usd+sell.usd>=SMALL){
  const main=sell.usd>=buy.usd?1:0,s=sides[main];
  role=(s.close>=s.open?'close':'open')+(main?'Sell':'Buy');
 }
 const big=orders.filter(o=>o.intent&&o.p*o.q>=SMALL).sort((a,b)=>b.p*b.q-a.p*a.q).slice(0,5)
  .map(o=>({side:o.k?'sell':'buy',price:o.p,usd:round(o.p*o.q),intent:o.intent,since:o.since}));
 return {role,buy,sell,big};
}
return {BIG,SMALL,isAddress,num,round,parseOrders,parsePosition,classify};
})();
