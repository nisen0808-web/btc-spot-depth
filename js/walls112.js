// Large resting orders at one exact price. Shared by the collector, which
// watches Binance around the clock, and the page, which runs one tracker per
// exchange while it is open. Exchanges publish no account or
// order numbers, so every verdict is inferred from how a single price level
// behaves: how much of a decrease trades explain, how close the price was, and
// whether other large orders of the same size act at the same moment.
const walls112=(()=>{
const NEAR=5,FAR=10;           // basis points from mid: enter / leave a price test
const KEEP=.7,GONE=.3;         // share of the peak that still counts as standing / as gone
const FLASH=10000,YOUNG=60000,REST=600000;
const BATCH=500,MOVE=2000;     // ms: cancelled together / re-placed elsewhere
const MEMORY=3600000,REACH=300; // basis points shown and grouped
const round=(x,n)=>Number(x.toFixed(n));
const near=(a,b,tolerance=2e-4)=>Math.abs(a-b)<=tolerance*Math.max(a,b);
// Whole-BTC sizes are popular. A few equal ones do not prove one owner.
const plain=q=>Math.abs(q-Math.round(q))<=1e-3*q;
// Round prices collect many small orders, so the total found there in a snapshot
// is no single order's size. Later arrivals are measured on their own.
const crowded=w=>w.old&&!plain(w.size)&&w.p%50===0;
const sum=(rows,f)=>rows.reduce((s,x)=>s+f(x),0);
const edge=(map,k)=>{let x=k?0:Infinity;for(const p of map.keys())if(k?p>x:p<x)x=p;return x};
// Take the furthest levels off until the rest fits. Returns the new edge.
function shorten(map,k,limit,out=p=>map.delete(p)){
 if(map.size>limit+20)for(const p of [...map.keys()].sort((a,b)=>k?a-b:b-a).slice(limit))out(p);
 while(map.size>limit)out(edge(map,k));
 return edge(map,k);
}

// limit: levels per side the exchange publishes. Its window moves with the
// price, so a level at the edge comes into or drops out of view.
// follow: a bands119 follower, told about the same changes at the same moment.
function tracker({min,limit=0,emit=()=>{},follow=null}){
 let book,walls=new Map(),fills,ended,dodges=[],at,mid,range,since,swept,flashes=0;
 function reset(){
  book=[new Map(),new Map()];walls=new Map();fills=new Map();ended=[];
  at=mid=since=swept=0;range=null;
 }
 reset();
 const id=(k,p)=>p+(k?'a':'b');
 const bps=(k,p)=>(k?p/mid-1:1-p/mid)*1e4;
 function centre(){
  let bid=0,ask=Infinity;
  for(const p of book[0].keys())if(p>bid)bid=p;
  for(const p of book[1].keys())if(p<ask)ask=p;
  if(!(bid>0&&bid<ask&&ask<Infinity))throw Error('crossed book');
  mid=(bid+ask)/2;
 }
 function open(k,p,q,t,size,old){
  const w={k,p,q,peak:q,size,since:t,old,far:bps(k,p),min:Infinity,eaten:0,held:0,moves:0,
   dodged:0,joint:false,zone:null,drop:null,group:null};
  // One size leaving a price and turning up at another is one program at work.
  if(!old)for(const e of ended)if(!e.next&&!e.filled&&e.k===k&&e.p!==p&&t-e.t<=MOVE&&near(e.size,size)){
   e.next=true;w.moves=e.moves+1;break;
  }
  dodges=dodges.filter(e=>t-e.t<MEMORY);
  w.dodged=dodges.filter(e=>e.k===k&&near(e.size,size)).length;
  walls.set(id(k,p),w);
 }
 function end(w,t){
  const d=w.drop,gone=d.eaten+d.pulled,share=gone?d.eaten/gone:0;
  walls.delete(id(w.k,w.p));
  ended.push({t,k:w.k,p:w.p,size:w.size,moves:w.moves,next:false,filled:share>=.5,share,bps:d.bps,
   peak:w.peak,life:t-w.since,old:w.old,far:w.far,eaten:w.eaten,held:w.held,tag:w.zone?.tag??null,machine:w.joint||w.group==='grid'||w.group==='program'});
 }
 // Wait two seconds before judging, so that orders cancelled together or put
 // back at another price are not mistaken for a wall that fled the price.
 function judge(t){
  while(ended.length&&t-ended[0].t>MOVE+BATCH){
   const e=ended.shift();
   const together=(e.group??=ended.filter(x=>!x.filled&&x.t-e.t<=BATCH));
   if(!e.filled&&together.length){e.batch=true;for(const x of together)x.batch=true}
   let verdict,why=null;
   if(e.filled)verdict='filled';
   else{
    why=!e.old&&e.life<FLASH?'flash':e.batch?'batch':e.next||e.moves?'moved':e.machine?'program':null;
    verdict=why?'machine':e.bps>FAR?'left':
     // It was placed well away and went only once the price had come close.
     e.far>=Math.max(FAR,2*e.bps)?'dodged':'quote';
   }
   if(why==='flash'){flashes++;continue}
   const event={t:e.t,side:e.k?'sell':'buy',price:e.p,verdict,why,btc:round(e.peak,3),usd:Math.round(e.peak*e.p),
    life:e.life,old:e.old,share:round(e.share,2),bps:round(e.bps,1),eaten:Math.round(e.eaten*e.p),held:e.held,tag:e.tag};
   if(verdict==='dodged')dodges.push({t:e.t,k:e.k,size:e.size});
   emit(event);
  }
 }
 function level(k,p,q,t){
  const map=book[k],known=map.has(p)||p>=range[0]&&p<=range[1],before=map.get(p)||0,key=id(k,p);
  let traded=0;
  const list=fills.get(key);
  if(list){
   while(list.length&&list[0].t<=t)traded+=list.shift().q;
   if(!list.length)fills.delete(key);
  }
  if(q)map.set(p,q);else map.delete(p);
  follow?.level(k,p,before,q,t,known);
  const w=walls.get(key),added=q-before+traded;
  if(!w){
   // Outside the first snapshot an unseen price may have held this for hours.
   if(q*p>=min)open(k,p,q,t,known&&added>=.8*q?added:q,!known);
   return;
  }
  w.q=q;w.eaten+=traded;
  // Trades beyond the visible amount were refilled within the same update.
  const pulled=Math.max(0,-added);
  if(w.zone)w.zone.pulled+=pulled,w.zone.eaten+=traded;
  if(q>w.peak){w.peak=q;if(added>=.8*q)w.size=added}
  if(q>=KEEP*w.peak)w.drop=null;
  else{
   w.drop??={eaten:0,pulled:0,bps:Math.max(0,bps(k,p))};
   w.drop.eaten+=traded;w.drop.pulled+=pulled;
   if(q<GONE*w.peak)end(w,t);
  }
 }
 // Apply what merely left the window without judging it. Only a removal at the
 // very edge can mean that, so everything else skips the search.
 function slide(k,rows){
  const map=book[k],out=p=>{map.delete(p);walls.delete(id(k,p));follow?.hide(k,p,at)},last=range[k];
  if(rows.some(r=>!r[1]&&(k?r[0]>=last:r[0]<=last))){
   const next=new Map(rows);let far=k?0:Infinity;
   const reach=p=>{if(k?p>far:p<far)far=p};
   for(const p of map.keys())if(next.get(p)!==0)reach(p);
   for(const [p,q] of rows)if(q)reach(p);
   rows=rows.filter(([p,q])=>{
    if(q||(k?p<=far:p>=far))return true;
    out(p);
   });
   range[k]=edge(map,k);
  }
  return [rows,()=>{range[k]=shorten(map,k,limit,out)}];
 }
 function visits(t){
  for(const w of walls.values()){
   const d=bps(w.k,w.p);
   if(d<w.min)w.min=d;if(d>w.far)w.far=d;
   if(!w.zone){
    if(d<=NEAR)w.zone={q:w.q,eaten:0,pulled:0,tag:w.far>=FAR?label(w,t):null};
   }else if(d>=FAR){
    // The price came close and went away again. Did the order stay?
    const z=w.zone;w.zone=null;
    if(z.tag&&w.q>=KEEP*(z.q-z.eaten)&&z.pulled<=(1-KEEP)*z.q){
     w.held++;
     // A quoting machine staying put says nothing about intent.
     if(z.tag!=='machine')emit({t,side:w.k?'sell':'buy',price:w.p,verdict:'held',why:null,btc:round(w.q,3),usd:Math.round(w.q*w.p),
      life:t-w.since,old:w.old,share:null,bps:round(Math.max(0,w.min),1),eaten:Math.round(z.eaten*w.p),held:w.held,tag:z.tag});
    }
   }
  }
 }
 function label(w,t=at){
  if(w.group==='grid'||w.group==='program'||w.joint||w.moves>=2)return 'machine';
  if(w.held||w.eaten>=.2*w.peak)return 'tested';
  if(w.dodged)return 'suspect';
  return t-w.since>=REST?'resting':!w.old&&t-w.since<YOUNG?'new':'waiting';
 }
 // Equal sizes at several prices are most likely one program or one person.
 // Both sides suggest market making or a grid. Odd equal sizes on one side are
 // a program too, round ones may be a person splitting an order.
 function groups(){
  const out=[];
  for(const w of walls.values())w.group=null;
  const sorted=[...walls.values()].filter(w=>!crowded(w)&&bps(w.k,w.p)<=REACH).sort((a,b)=>a.size-b.size);
  // Odd sizes placed at the same instant come from a program as well, even
  // when each has its own amount.
  const fresh=sorted.filter(w=>!w.old&&!plain(w.size)).sort((a,b)=>a.since-b.since);
  fresh.forEach((w,i)=>{if([fresh[i-1],fresh[i+1]].some(x=>x&&Math.abs(x.since-w.since)<=BATCH))w.joint=true});
  for(let i=0;i<sorted.length;){
   let j=i+1;
   const first=sorted[i];
   // Small orders at the same price blur the sizes read from a snapshot.
   const odd=!plain(first.size);
   while(j<sorted.length&&near(first.size,sorted[j].size,odd?2e-4:1e-3))j++;
   const set=sorted.slice(i,j),sells=set.filter(w=>w.k).length,buys=set.length-sells;
   i=j;
   if(set.length<(odd?2:3))continue;
   const both=odd?sells&&buys:sells>1&&buys>1;
   if(!both&&!odd&&sells&&buys)continue;
   const kind=both?'grid':odd?'program':'ladder',prices=set.map(w=>w.p);
   for(const w of set)w.group=kind;
   out.push({kind,size:round(first.size,5),buy:buys,sell:sells,usd:Math.round(sum(set,w=>w.q*w.p)),
    lo:Math.min(...prices),hi:Math.max(...prices)});
  }
  return out.sort((a,b)=>b.usd-a.usd);
 }
 // After a short gap the same amount at the same price is taken to be the same
 // wall. Whatever went missing meanwhile gets no verdict.
 function seed(bids,asks,t){
  const prior=at&&t-at<YOUNG?walls:new Map();
  reset();
  for(const [k,rows] of [bids,asks].entries())for(const [p,q] of rows)if(q)book[k].set(p,q);
  centre();at=since=t;
  range=[Math.min(...book[0].keys()),Math.max(...book[1].keys())];
  follow?.seed(book,mid,t);
  for(const k of [0,1])for(const [p,q] of book[k]){
   if(q*p<min)continue;
   const w=prior.get(id(k,p));
   if(w&&q>=KEEP*w.peak&&q*KEEP<=w.peak)walls.set(id(k,p),Object.assign(w,{q,peak:Math.max(q,w.peak),zone:null,drop:null}));
   else open(k,p,q,t,q,true);
  }
  groups();
 }
 // k is the resting side: 0 for a bid hit by a seller, 1 for an ask lifted.
 function trade(k,p,q,t){
  const key=id(k,p);
  follow?.trade(k,p,q,t);
  if(!fills.has(key))fills.set(key,[]);
  fills.get(key).push({q,t});
 }
 function depth(bids,asks,t){
  if(!since)throw Error('not seeded');
  for(const [k,all] of [bids,asks].entries()){
   const [rows,trim]=limit?slide(k,all):[all];
   for(const [p,q] of rows)level(k,p,q,t);
   trim?.();
  }
  at=t;centre();visits(t);judge(t);follow?.price(mid,t);
  if(t-swept<1000)return;
  if(Math.floor(t/60000)!==Math.floor(swept/60000)){
   for(const k of [0,1])for(const p of book[k].keys())if(Math.abs(p/mid-1)>.06){book[k].delete(p);walls.delete(id(k,p));follow?.hide(k,p,t)}
   range=[Math.max(range[0],mid*.94),Math.min(range[1],mid*1.06)];
  }
  swept=t;groups();
  for(const [key,list] of fills)if(list.at(-1).t<t-3000)fills.delete(key);
 }
 function read(limit=40){
  if(!since)return null;
  const sets=groups(),rows=[...walls.values()].filter(w=>bps(w.k,w.p)<=REACH);
  const total=[0,1].map(k=>{
   const out={};
   for(const w of rows)if(w.k===k){const s=label(w);out[s]=(out[s]||0)+w.q*w.p}
   for(const s in out)out[s]=Math.round(out[s]);
   return out;
  });
  return {at,since,mid:round(mid,2),min,buy:total[0],sell:total[1],count:rows.length,
   walls:rows.sort((a,b)=>b.q*b.p-a.q*a.p).slice(0,limit).map(w=>({side:w.k?'sell':'buy',price:w.p,btc:round(w.q,3),
    usd:Math.round(w.q*w.p),bps:round(bps(w.k,w.p),1),since:w.since,old:w.old,
    eaten:Math.round(w.eaten*w.p),held:w.held,moves:w.moves,dodged:w.dodged,joint:w.joint,group:w.group,label:label(w)})),
   groups:sets.slice(0,12)};
 }
 // The book itself. Prices outside lo and hi are unknown, not empty.
 const levels=()=>since?{at,mid,book,lo:range[0],hi:range[1]}:null;
 return {seed,trade,depth,read,reset,levels,mid:()=>since?mid:null,flashes(){const n=flashes;flashes=0;return n}};
}
const labels=['machine','tested','suspect','resting','waiting','new'];
const verdicts=['filled','held','dodged','quote','machine','left'];
return {tracker,shorten,labels,verdicts};
})();
