import {VENUES,sampling} from './format.js?v=123';
export const ENDPOINT='https://btc-spot-minute-sg-0qlf.onrender.com/public-ten/latest';
export const MINUTE_ENDPOINT='https://btc-spot-minute-sg-0qlf.onrender.com/public-minute/latest';
// Include one extra snapshot so the latest minute has an exact 24h reference.
const limit=slot=>slot===60?1441:1008;
const price=x=>Number.isFinite(x)&&x>0&&x<1e7;
const amount=x=>Number.isFinite(x)&&x>=0&&x<=1e14;
const check=ok=>{if(!ok)throw Error('Invalid public depth')};

function market(entry,i){
 check(Array.isArray(entry)&&entry.length===5);
 const [mid,lo,hi,levels,extra]=entry;
 check(price(mid)&&price(lo)&&price(hi)&&lo<mid&&hi>mid&&lo%10===0&&hi%10===0&&hi-lo<=160000);
 check(Array.isArray(levels)&&levels.length<=322&&Array.isArray(extra)&&extra.length===4);
 const bins=new Map();
 for(const cell of levels){
  check(Array.isArray(cell)&&cell.length===3);
  const [p,b,a]=cell;
  check(price(p)&&p%500===0&&p<hi&&p+500>lo&&!bins.has(p)&&amount(b)&&amount(a));
  bins.set(p,[b,a]);
 }
 for(const [k,item] of extra.entries()){
  if(item===null)continue;
  check(Array.isArray(item)&&item.length===3&&item[0]>0&&item[0]<=[.005,.01,.02,.05][k]+1e-8&&amount(item[1])&&amount(item[2]));
 }
 return {id:VENUES[i],mid,lo,hi,bins,extra};
}
export function parseBatch(q,slot=600){
 check(slot===600||slot===60);
 const MS=slot*1000,minute=slot===60;
 const time=x=>Number.isSafeInteger(x)&&x>0&&x%MS===0;
 check(q?.version===1&&q.interval===MS&&q.step===500&&Array.isArray(q.venues)&&q.venues.join()===VENUES.join()&&q.venues.length===6);
 check(time(q.start)&&time(q.end)&&q.end<=Date.now()+30000&&Array.isArray(q.rows)&&q.rows.length<=limit(slot)&&q.rows.length*MS===q.end-q.start);
 const rows=[];
 for(const [i,r] of q.rows.entries()){
  check(Array.isArray(r)&&r.length===4);
  const [t,n,depth,entries]=r;
  check(t===q.start+i*MS&&Number.isInteger(n)&&n>=0&&n<=slot/60);
  if(!entries){check(entries===null&&depth===null&&(!minute||n===0));continue}
  check(n>=(minute?1:8)&&Array.isArray(entries)&&entries.length===6);
  const markets=entries.map(market);
  if(depth!==null){
   check(Array.isArray(depth)&&depth.length===2&&depth[0]>0&&depth[0]<=.01000001&&Array.isArray(depth[1])&&depth[1].length===6);
   for(const a of depth[1])check(a===null||Array.isArray(a)&&a.length===2&&a.every(amount));
  }
  const mids=markets.map(m=>m.mid).sort((a,b)=>a-b);
  rows.push({t:t/1000,n,markets,mid:(mids[2]+mids[3])/2,depth});
 }
 return {slot,rows,start:q.start/1000,end:q.end/1000};
}
// Keep a missing source distinct from a zero inside an observed book.
function grid(r,p){
 let b=0,s=0,complete=0,seen=0;
 for(const m of r.markets){
  if(m.hi<=p||m.lo>=p+500)continue;
  seen++;
  if(m.lo<=p&&m.hi>=p+500)complete++;
  const a=m.bins.get(p);
  if(a){b+=Math.round(100*a[0]);s+=Math.round(100*a[1])}
 }
 return seen?[b/100,0,s/100,complete,seen]:null;
}
export const bands=(r,lows)=>lows.map(p=>grid(r,p));
export function mergeBatch(prev,batch){
 const {slot}=batch;
 check(!prev||prev.slot===slot);
 if(prev&&batch.end<prev.end)return null;
 const oldest=batch.end-limit(slot)*slot;
 const rows=[...(prev?.rows||[]).filter(r=>r.t>=oldest&&r.t<batch.start),...batch.rows];
 check(rows.length&&rows.length<=limit(slot));
 let lo=Infinity,hi=0;
 for(const r of rows)for(const m of r.markets){
  lo=Math.min(lo,Math.floor(m.lo/500)*500);hi=Math.max(hi,Math.ceil(m.hi/500)*500);
 }
 check(hi>lo&&hi-lo<=500000);
 const lows=Array.from({length:(hi-lo)/500},(_,i)=>lo+500*i);
 for(const r of rows)if(!r.grid||r.base!==lo||r.grid.length!==lows.length){
  r.grid=bands(r,lows);r.base=lo;
 }
 return {slot,rows,lows,end:batch.end,target:batch.end-slot,generated:batch.end,
  status:'六所直采 · '+sampling(slot),budget:''};
}
export async function fetchBatch(slot,query='',wait=35000){
 check(slot===60||slot===600);
 const endpoint=slot===60?MINUTE_ENDPOINT:ENDPOINT;
 const res=await fetch(endpoint+query,{credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(wait)});
 check(res.ok);
 return parseBatch(await res.json(),slot);
}
export async function loadSnapshot(slot=600){
 return mergeBatch(null,await fetchBatch(slot,slot===60?'?count=1441':''));
}
export async function nextBatch(state){
 const {slot}=state;
 if(Date.now()/1000-state.end>(limit(slot)-1)*slot)return loadSnapshot(slot);
 const batch=await fetchBatch(slot,'?after='+(state.end*1000));
 if(batch.end<=state.end)return null;
 if(batch.start>state.end)return loadSnapshot(slot);
 return mergeBatch(state,batch);
}
