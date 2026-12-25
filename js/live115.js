// The minute in progress, read from the books that the live ladder has open and
// measured the way the collector measures its minute snapshots. Where a live book
// ends the latest snapshot goes on, so a price nobody sees now is never counted as
// empty, and nothing jumps when the snapshot of this minute arrives.
const live115=(()=>{
const TEN=10,down=p=>Math.floor(p/TEN)*TEN,up=p=>Math.ceil(p/TEN)*TEN,cents=x=>Math.round(x*100)/100;
// The collector takes its snapshot nine seconds into the minute.
const SHOT=9000,LONGEST=30;
const known=new WeakMap();
// Dollars in every ten dollar step, and between which prices nothing is missing.
// A feed hands out the same layers until something changes.
function steps(view){
 const layer=view?.layers?.[0];
 if(!layer||layer.step||!(layer.lo<view.mid&&view.mid<layer.hi))return null;
 if(known.has(view.layers))return known.get(view.layers);
 const from=up(layer.lo),to=down(layer.hi),n=Math.max(0,(to-from)/TEN),sums=[0,1].map(()=>new Float64Array(n));
 for(const k of [0,1])for(const [p,q] of layer.book[k]){
  const i=(down(p)-from)/TEN;
  if(i>=0&&i<n)sums[k][i]+=p*q;
 }
 const x={mid:view.mid,from,to,buy:sums[0],sell:sums[1]};
 known.set(view.layers,x);
 return x;
}
const covers=(x,lo,hi)=>x.from<=lo&&x.to>=hi;
function sum(x,lo,hi){
 let buy=0,sell=0;
 for(let i=Math.max(0,(lo-x.from)/TEN),n=Math.min(x.buy.length,(hi-x.from)/TEN);i<n;i++){buy+=x.buy[i];sell+=x.sell[i]}
 return [cents(buy),cents(sell)];
}
// One exchange as in the published minutes: the middle, how far it could be seen,
// 500 dollar bands and the totals near the price. Null if nothing live is known.
function market(old,view,band=500){
 const x=steps(view);
 if(!x)return null;
 // Within a minute the price can leave what the snapshot has covered.
 const gone=!(x.mid>old.lo&&x.mid<old.hi),lo=gone?x.from:old.lo,hi=gone?x.to:old.hi,bins=new Map();
 for(let p=Math.floor(lo/band)*band;p<hi;p+=band){
  const a=Math.max(p,lo),b=Math.min(p+band,hi),seen=covers(x,a,b),v=seen?sum(x,a,b):old.bins.get(p);
  if(v&&(v[0]||v[1]))bins.set(p,v);
 }
 const extra=old.extra.map(e=>{
  if(!e)return e;
  const a=up(x.mid*(1-e[0])),b=down(x.mid*(1+e[0]));
  return covers(x,a,b)?[e[0],...sum(x,a,b)]:e;
 });
 return {id:old.id,mid:x.mid,lo,hi,bins,extra};
}
// The same exchange in ten dollar steps, as a stored frame keeps it. A price
// that the live book does not reach keeps the amount of the snapshot, and without a
// snapshot nothing is said about it.
function tens(old,view){
 const x=steps(view);
 if(!x)return null;
 const gone=!old||!(x.mid>old.lo&&x.mid<old.hi),lo=gone?x.from:old.lo,hi=gone?x.to:old.hi,bins=[],rest=gone?[]:old.bins;
 for(const b of rest)if(b[0]<x.from)bins.push(b);
 for(let i=0;i<x.buy.length;i++){
  const p=x.from+i*TEN;
  if(p>=lo&&p<hi&&(x.buy[i]||x.sell[i]))bins.push([p,cents(x.buy[i]),cents(x.sell[i])]);
 }
 for(const b of rest)if(b[0]>=x.to)bins.push(b);
 return {id:old?.id,mid:x.mid,lo,hi,bins};
}
// Keeps the row of the current minute, and of those that have just closed until
// their snapshots are published. What a closed minute keeps is what was on the
// books when the collector looked, so the two are the same but for a moment.
function minutes(slot,make,close=r=>r){
 const kept=new Map(),firm=new Set();
 return {
  // Everything from the end of the published minutes on, oldest first.
  rows(now,end){
   const t=Math.max(end,Math.floor(now/slot)*slot);
   for(const k of kept.keys())if(k<end||k<t-LONGEST*slot){kept.delete(k);firm.delete(k)}
   const row=make(t,now);
   if(row&&!firm.has(t)){kept.set(t,close(row));if(now-t>=SHOT)firm.add(t)}
   return [...[...kept].filter(([k])=>k<t).sort((a,b)=>a[0]-b[0]).map(x=>x[1]),...(row?[row]:[])];
  }};
}
// Draws as often as the books change, and takes no more than a fifth of the time.
function pacer(on,draw,{every=100,rest=4}={}){
 let due=null,last=0,cost=0;
 return function soon(){
  if(due||!on())return;
  due=setTimeout(()=>requestAnimationFrame(()=>{
   due=null;
   if(!on())return;
   last=Date.now();const from=performance.now();draw();
   // This runs once the browser has painted, which costs as much as the drawing.
   setTimeout(()=>{cost=.8*cost+.2*(performance.now()-from)});
  }),Math.max(0,last+Math.max(every,rest*cost)-Date.now()));
 };
}
// A chart borrows the books of the live ladder while somebody looks at it. The
// exchanges get a few seconds to answer. Until then the chart stays with the last
// snapshot instead of filling up one by one.
const WAIT=4000;
function borrow(lender,venues,near,draw){
 let open=0,books=null;
 const keys=venues.map(id=>'spot:'+id),on=()=>!document.hidden&&near(),soon=pacer(on,draw);
 // Upbit's market in dollars comes along with the one in won.
 const view=(id,i)=>{const f=books.read(keys[i]);return (id==='upbit'?f?.beside():f?.view())??null};
 function follow(){
  const yes=on()&&!!(books??=lender()?.(keys,soon));
  if(yes&&!open)open=Date.now();else if(!yes)open=0;
  books?.want(yes);
  // The clock goes on when nothing arrives, and a closed minute has to be left.
  if(yes)soon();
 }
 document.addEventListener('visibilitychange',follow);
 setInterval(follow,500);
 return {follow,open:()=>!!open,views(now){
  const all=open?venues.map(view):[];
  return all.some(Boolean)&&(now-open>=WAIT||all.every(Boolean))?all:null;
 }};
}
return {steps,covers,sum,market,tens,minutes,pacer,borrow};
})();
