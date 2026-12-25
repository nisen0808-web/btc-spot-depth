// What a page that was only just opened has not seen for itself. A picture taken in the
// first minutes reads it from what was recorded, so that it says as much as a later one.
// Only what was counted in the same way stands in. The rest stays out and is named.
const past116=(()=>{
const TEN=10,BAND=500,SECOND=1000,MINUTE=60000,FIVE=300000,LATE=2*MINUTE;
const check=ok=>{if(!ok)throw Error('Invalid record')};
// One market of a stored five-second frame, in the ten dollar steps of the live books.
function fine({mid,lo,hi,bins}){
 const n=(hi-lo)/TEN,x={mid,from:lo,to:hi,buy:new Float64Array(n),sell:new Float64Array(n)};
 for(const [p,b,a] of bins){const i=(p-lo)/TEN;x.buy[i]=b;x.sell[i]=a}
 return x;
}
// One market of a published minute. Only the sum of every 500 dollars is known, and
// the totals within a few distances from its middle price.
const coarse=({mid,lo,hi,bins,extra})=>({mid,from:lo,to:hi,bins,extra});
// Dollars on either side between two prices. Null if that is only a part of a band.
function between(x,a,b){
 if(!x.bins)return live115.sum(x,a,b);
 const out=[0,0];
 for(let p=Math.floor(Math.max(a,x.from)/BAND)*BAND;p<Math.min(b,x.to);p+=BAND){
  if(Math.max(p,x.from)<a||Math.min(p+BAND,x.to)>b)return null;
  x.bins.get(p)?.forEach((v,k)=>out[k]+=v);
 }
 return out;
}
// Dollars within a share of the middle price, or null if it cannot be seen that far.
function around(x,share){
 if(x.bins)return x.extra.find(e=>e&&Math.abs(e[0]-share)<1e-8)?.slice(1)??null;
 const a=Math.ceil(x.mid*(1-share)/TEN-1e-8)*TEN,b=Math.floor(x.mid*(1+share)/TEN+1e-8)*TEN;
 return a>=x.mid||b<=x.mid?null:live115.sum(x,a,b);
}
// Of recorded moments the one closest to a minute earlier, and the last one before.
function pick(frames,at){
 const done=frames.filter(f=>f.at<=at&&at-f.at<=2*MINUTE),off=f=>Math.abs(at-MINUTE-f.at);
 return [...new Set([done.reduce((a,b)=>a&&off(a)<=off(b)?a:b,null),done.at(-1)])].filter(Boolean);
}
// Net buying by takers on Binance's spot market, and how far its price moved. Candles
// of one second hold the trades that the page would have added up itself.
async function flow(at){
 const end=Math.floor((at-SECOND)/SECOND)*SECOND,start=end-FIVE;
 const r=await fetch('https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1s&startTime='+start+'&endTime='+(end-1)+'&limit=300',
  {credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(4000)});
 check(r.ok);
 const rows=await r.json();
 check(Array.isArray(rows)&&rows.length===FIVE/SECOND);
 const net=rows.map((x,i)=>{
  const [open,close,all,taken]=[x[1],x[4],x[7],x[10]].map(Number);
  check(x[0]===start+i*SECOND&&open>0&&close>0&&taken>=0&&taken<=all*(1+1e-9));
  return 2*taken-all;
 });
 const sum=a=>a.reduce((s,x)=>s+x,0);
 return {net1:sum(net.slice(-MINUTE/SECOND)),net5:sum(net),turn:rows.at(-1)[4]/rows[0][1]-1};
}
// Liquidations of the last five minutes that are complete, on the exchanges asked for.
// The rows stand for five seconds or for a minute, and say how much of it was watched.
function forced(rows,step,at,ids){
 const n=FIVE/step,whole=step/5000,on=(r,id)=>r.liquidations?.[id]?.covered===whole;
 const last=rows.findLastIndex(r=>r.t+step<=at&&ids.some(id=>on(r,id))),part=rows.slice(Math.max(0,last-n+1),last+1);
 if(part.length<n||at-part.at(-1).t-step>LATE)return null;
 const seen=ids.filter(id=>part.every(r=>on(r,id))),sum=side=>part.reduce((s,r)=>s+seen.reduce((s,id)=>s+r.liquidations[id][side],0),0);
 return seen.length?{long:sum('long'),short:sum('short'),from:part[0].t,to:part.at(-1).t+step,lost:ids.filter(id=>!seen.includes(id))}:null;
}
return {fine,coarse,between,around,pick,flow,forced};
})();
