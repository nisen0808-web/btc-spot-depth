import {VENUES,sampling} from './format.js?v=139';
import {patience} from './newer134.js?v=139';
export const ENDPOINT='https://btc-spot-minute-sg-0qlf.onrender.com/public-ten/latest';
export const DAY_ENDPOINT='https://btc-spot-minute-sg-0qlf.onrender.com/public-ten/day';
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
 const batch={slot,rows,start:q.start/1000,end:q.end/1000};
 // Optional prefix from newer collectors: one public count per older slot,
 // ending at start. A missing or unusable book is 0 and ten samples are 'a'.
 if(q.available!==undefined){
  check(typeof q.available==='string'&&q.available.length+q.rows.length<=limit(slot)&&
   (minute?/^[01]*$/:/^[089a]*$/).test(q.available));
  batch.available=q.available;
 }
 if(q.repairs!==undefined){
  check(batch.available&&Array.isArray(q.repairs)&&q.repairs.length<=24);
  let last=q.start-(batch.available.length+1)*MS;
  batch.repairs=q.repairs.map(r=>{
   check(Array.isArray(r)&&time(r[0])&&r[0]>last&&r[0]<q.start);
   last=r[0];
   const [row]=parseBatch({version:1,step:500,interval:MS,venues:q.venues,start:last,end:last+MS,rows:[r]},slot).rows;
   check(row&&row.n.toString(11)===batch.available.at((last-q.start)/MS));
   return row;
  });
 }
 return batch;
}
// A closed hour comes by column, each amount as the difference in cents to the minute
// before. This turns it back into the rows of the other answers.
export function unpack(q){
 const n=q?.counts?.length;
 check(n===60&&Array.isArray(q.books)&&q.books.length===VENUES.length);
 const cents=list=>{
  check(Array.isArray(list)&&list.length===n);
  let sum=0;
  return list.map(d=>{if(d===null)return null;check(Number.isSafeInteger(d));return (sum+=d)/100});
 };
 const books=q.books.map(([mid,lo,hi,levels,near])=>[cents(mid),cents(lo),cents(hi),
  levels.map(([p,b,a])=>[p,cents(b),cents(a)]),near.map(([span,b,a])=>{check(span.length===n);return [span,cents(b),cents(a)]})]);
 const {counts,books:_,...rest}=q;
 return {...rest,rows:counts.map((count,i)=>{
  const t=q.start+i*q.interval;
  if(books[0][0][i]===null)return [t,count,null,null];
  const entries=books.map(([mid,lo,hi,levels,near])=>[mid[i],lo[i],hi[i],
   levels.filter(l=>l[1][i]!==null).map(([p,b,a])=>[p,b[i],a[i]]),near.map(([span,b,a])=>span[i]===null?null:[span[i],b[i],a[i]])]);
  const one=entries.map(e=>e[4][1]);
  return [t,count,one.every(Boolean)?[one[0][0],one.map(x=>x.slice(1))]:null,entries];
 })};
}
// The day in short: of all but the latest minute only the price and the share of bids.
export function parseDay(q){
 check(q?.version===1&&Number.isSafeInteger(q.end)&&q.end%60000===0&&q.end<=Date.now()+30000);
 const list=(part,slot,most)=>{
  check(Number.isSafeInteger(part?.start)&&part.start%(slot*1000)===0&&Array.isArray(part.rows)&&part.rows.length<=most);
  return part.rows.flatMap((r,i)=>{
   if(r===null)return [];
   check(Array.isArray(r)&&(r.length===1||r.length===3)&&price(r[0])&&r.slice(1).every(amount));
   const [mid,b,a]=r;
   return [{t:part.start/1000+i*slot,mid,near:{score:b+a>0?100*b/(b+a):null,span:r.length===3?.01:null}}];
  });
 };
 return {end:q.end/1000,rows:list(q.minutes,60,60),past:list(q.tens,600,144),pastEnd:q.tens.start/1000+q.tens.rows.length*600,last:parseBatch(q.last,60)};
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
const calm=new Map();
async function get(url,wait,parse,cache='no-store'){
 const kind=url.replace(/=\d+$/,'');
 if(!calm.has(kind))calm.set(kind,patience());
 const c=calm.get(kind);
 if(c.wait())throw Error('waiting');
 const asked=c.ask(),res=await fetch(url,{credentials:'omit',redirect:'error',cache,referrerPolicy:'no-referrer',signal:AbortSignal.timeout(wait)});
 check(res.ok);
 const body=await res.json();
 let v;
 try{v=parse(body)}catch(error){c.unread(asked,body);throw error}
 c.read(asked);
 return v;
}
export async function fetchBatch(slot,query='',wait=35000){
 check(slot===60||slot===600);
 return get((slot===60?MINUTE_ENDPOINT:ENDPOINT)+query,wait,q=>parseBatch(q,slot));
}
export const fetchDay=()=>get(DAY_ENDPOINT,35000,parseDay);
// The last hour as it is, and the hours before it by column. Keep complete
// hours in the browser. Old caches may still have a day-long TTL on gaps.
async function readHour(t,cache='default'){
 const batch=await get(MINUTE_ENDPOINT+'?hour='+t*1000,35000,q=>parseBatch(unpack(q),60),cache);
 check(batch.start===t);
 return batch.rows;
}
// A correction can outlive the server's in-memory log. Compare public counts
// before asking for any more books; the normal update makes no extra request.
async function repair(rows,batch){
 if(!batch.available)return rows;
 const {slot,start,available}=batch,byTime=new Map(rows.map(r=>[r.t,r]));
 let changed=false;
 const include=extra=>{
  for(const r of extra)if(r.t>=start-available.length*slot&&r.t<start&&r.n>(byTime.get(r.t)?.n??0)){byTime.set(r.t,r);changed=true}
 };
 include(batch.repairs??[]);
 const missing=[];
 for(let i=0;i<available.length;i++){
  const t=start-(available.length-i)*slot;
  if(parseInt(available[i],11)>(byTime.get(t)?.n??0))missing.push(t);
 }
 // A stalled repair should not freeze the live tail. Remaining holes are
 // still visible in the next count string, without retrying a whole day.
 if(missing.length)try{
  if(slot===600)include((await fetchBatch(slot,'?after='+missing[0]*1000)).rows);
  else{
   const hours=new Set(missing.map(t=>Math.floor(t/3600)*3600));
   for(const t of [...hours].slice(-2)){
    if(t+3600>batch.end)include((await fetchBatch(60,'?count=60')).rows);
    else include(await readHour(t,'reload'));
   }
  }
 }catch{/* Leave this gap visible. */}
 return changed?[...byTime.values()].sort((a,b)=>a.t-b.t):rows;
}
async function loadMinutes(){
 const near=await fetchBatch(60,'?count=60'),start=near.end-limit(60)*60,hours=[];
 for(let t=Math.floor(start/3600)*3600;t<near.start;t+=3600)hours.push(t);
 const past=await Promise.all(hours.map(t=>readHour(t)));
 const older=await repair(past.flat().filter(r=>r.t>=start&&r.t<near.start),near);
 return {slot:60,start,end:near.end,rows:[...older,...near.rows]};
}
export async function loadSnapshot(slot=600){
 return mergeBatch(null,await(slot===60?loadMinutes():fetchBatch(slot)));
}
export async function nextBatch(state){
 const {slot}=state;
 if(Date.now()/1000-state.end>(limit(slot)-1)*slot)return loadSnapshot(slot);
 const batch=await fetchBatch(slot,'?after='+(state.end*1000));
 if(batch.end<state.end)return null;
 if(batch.start>state.end)return loadSnapshot(slot);
 const rows=await repair(state.rows,batch);
 if(batch.end===state.end&&rows===state.rows)return null;
 return mergeBatch({...state,rows},batch);
}
