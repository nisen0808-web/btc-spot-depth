// Validate the public minute contract. Timestamps are the starts of closed
// minutes. A missing price profile never invalidates a known minute total.
const perpVenues90=['binance','hyperliquid','okx','bybit','deribit','kraken'];
const kinds91={binance:'fill',deribit:'fill',kraken:'fill',okx:'order',bybit:'bankruptcy',hyperliquid:'sample'};
// Hyperliquid has no feed of liquidations. What is verified there counts, but it
// cannot prove that a minute is complete.
const feedIds91=Object.keys(kinds91).filter(id=>kinds91[id]!=='sample');
function validateMinute90(v,count,now=Date.now()){
 const check=ok=>{if(!ok)throw Error('Invalid minute data')};
 const positive=x=>Number.isFinite(x)&&x>0&&x<1e7;
 const checkForce=f=>{
  check(f&&Number.isSafeInteger(f.n)&&f.n>=0&&Number.isInteger(f.covered)&&f.covered>=0&&f.covered<=12);
  if(f.n)check([f.long,f.short].every(x=>Number.isFinite(x)&&x>=0&&Number.isSafeInteger(Math.round(x*100))&&Math.round(x*100)/100===x));
  else check(f.covered===12?f.long===0&&f.short===0:f.long===null&&f.short===null);
 };
 check([60,240,720,1440,1460].includes(count)&&v?.version===86&&v.step===60&&
  Number.isSafeInteger(v.end)&&v.end>=count*60000&&v.end%60000===0&&v.end<=now&&
  Array.isArray(v.rows)&&v.rows.length===count);
 for(const [i,r] of v.rows.entries()){
  check(r?.t===v.end-(count-i)*60000&&Array.isArray(r.markets)&&r.markets.length<=6);
  const ids=new Set();
  for(const m of r.markets){
   check(perpVenues90.includes(m.id)&&!ids.has(m.id)&&positive(m.price)&&m.price>=100&&
    positive(m.btc)&&m.price*m.btc<1e13&&Number.isInteger(m.n)&&m.n>=6&&m.n<=12);
   ids.add(m.id);
  }
  checkForce(r.force);
  if(!Object.hasOwn(r,'liquidations'))continue;
  check(r.liquidations&&Object.keys(r.liquidations).length===perpVenues90.length);
  for(const id of perpVenues90){
   const f=r.liquidations[id];
   checkForce(f);
   check(Object.keys(f).every(k=>['kind','covered','n','long','short','bands'].includes(k)));
   if(id==='hyperliquid')check(f.covered===0&&(f.kind==='sample'&&f.n<=5000||f.kind==='unsupported'&&f.n===0));
   else check(f.kind===kinds91[id]);
  }
 }
 return v;
}

// Only use aggregate bands of the selected type. Never infer a price from
// the minute mark or allocate open interest to hypothetical leverage tiers.
function profile90(r,width){
 const {force:f,bands}=r;
 if(!f.n)return f.covered===12?new Map():null;
 if(!Array.isArray(bands)||!bands.length||bands.length>f.n||![100,200,500].includes(width))return null;
 const merged=new Map(),totals=[0,0,0,0];
 let last=0;
 for(const a of bands){
  if(!Array.isArray(a)||a.length!==5||!a.every(x=>Number.isSafeInteger(x)&&x>=0))return null;
  const [p,l,s,n,m]=a;
  if(p<=last||p%100||p>=1e7||!(n+m)||(!n&&l)||(!m&&s))return null;
  last=p;
  const low=Math.floor(p/width)*width,row=merged.get(low)||[0,0,0,0];
  for(let i=0;i<4;i++){row[i]+=a[i+1];totals[i]+=a[i+1]}
  merged.set(low,row);
 }
 if(!totals.every(Number.isSafeInteger)||totals[0]/100!==f.long||totals[1]/100!==f.short||totals[2]+totals[3]!==f.n)return null;
 return merged;
}
function venueForce91(row,id){
 if(row.liquidations)return row.liquidations[id];
 if(id==='binance')return {...row.force,bands:row.bands,kind:'fill'};
 return {kind:'unsupported',covered:0,n:0,long:null,short:null};
}
function minuteForce91(row,source,width){
 const ids=source==='all'?perpVenues90:[source];
 const parts=ids.map(id=>{
  const force=venueForce91(row,id);
  return {force,bins:profile90({force,bands:force.bands},width)};
 });
 const complete=ids.filter((id,i)=>parts[i].force.covered===12);
 if(source!=='all'){
  const {force,bins}=parts[0];
  return {force,bins,complete,expected:12,matched:bins?force.n:0};
 }
 // Sum each venue's reconciled bands separately. A missing profile must not
 // discard other venues' prices or attach a guessed price to this total.
 const {n,covered,bins,matched,long,short}=summarize90(parts);
 const expected=12*feedIds91.length,known=n>0||covered===expected;
 return {force:{kind:'all',n,covered,long:known?long:null,short:known?short:null},
  bins:matched||!n&&known?bins:null,expected,complete,matched};
}
function venueStats91(rows,id){
 const parts=rows.map(row=>({force:venueForce91(row,id)}));
 const kind=parts.find(r=>r.force.kind!=='unsupported')?.force.kind??'unsupported';
 const {n,full,long,short}=summarize90(parts);
 return {kind,n,full,long,short};
}
// Minutes in which a feed was down and the venue's own history was read later.
// Each is one reading from the start of the minute, never part of an average.
function filled90(row){
 const good=(x,max)=>Number.isFinite(x)&&x>0&&x<max;
 return (Array.isArray(row.filled)?row.filled:[]).filter((x,i,all)=>['binance','okx','bybit','kraken'].includes(x?.id)&&
  good(x.price,1e7)&&good(x.btc,1e7)&&!row.markets.some(m=>m.id===x.id)&&all.findIndex(y=>y?.id===x.id)===i);
}
function modelFast86(v,key,width,source='binance'){
 const ids=key==='six'?perpVenues90:key==='dual'?perpVenues90.slice(0,2):[key];
 return v.rows.map(r=>{
  const selected=ids.map(id=>r.markets.find(x=>x.id===id)),ok=selected.every(Boolean),filled=filled90(r);
  return {t:r.t,markets:r.markets,filled,mended:filled.some(x=>ids.includes(x.id)),...minuteForce91(r,source,width),
   price:ok?selected.reduce((a,x)=>a+x.price,0)/ids.length:null,
   btc:ok?selected.reduce((a,x)=>a+x.btc,0):null,
   partial:ok&&selected.some(x=>x.n<12)};
 });
}
function summarize90(rows){
 const totals={bins:new Map(),n:0,matched:0,full:0,covered:0,long:null,short:null};
 let l=0,s=0;
 for(const r of rows){
  const f=r.force;
  totals.covered+=f.covered;
  if(f.covered===(r.expected??12))totals.full++;
  totals.n+=f.n;
  if(!f.n)continue;
  l+=Math.round(f.long*100);s+=Math.round(f.short*100);
  if(!r.bins)continue;
  totals.matched+=r.matched??f.n;
  for(const [p,a] of r.bins){
   const b=totals.bins.get(p)||[0,0,0,0];
   for(let i=0;i<4;i++)b[i]+=a[i];
   totals.bins.set(p,b);
  }
 }
 if(totals.n||totals.full){totals.long=l/100;totals.short=s/100}
 return totals;
}
