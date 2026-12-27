// The life of each large wall, from the moment it is put up to the moment it is
// gone, for the bands on the candle chart and the "moved back N times" marks.
// Shared by the collector, which keeps the finished ones, and the page. It is fed
// with price levels that changed and never keeps a book of its own.
// Exchanges publish totals per price, no order numbers. That one order moved is
// inferred: an amount goes without trades and the same amount turns up at another
// price on the same side within seconds.
const bands119=(()=>{
const NEAR=5,FAR=10;           // basis points: the price has come close / has left again
const KEEP=.7,GONE=.3;         // share of the peak that still counts as standing / as gone
const WAIT=2500;               // ms: trades may be reported after the level has changed
const STAND=10000;             // ms an order has to stand before moving it means anything
const STEP=1;                  // basis points: anything less is no step back
const REACH=50;                // basis points: put up further away than this it is another order
const AGAIN=60000,HIDDEN=3600000;
const STEPS=24,VISITS=30;
const round=(x,n)=>Number(x.toFixed(n));

// min: dollars at one price. ref: the price of the market the chart is drawn in.
// same, before, after: how far an order that moved may differ in size and in time.
function follow({min,emit=()=>{},ref=null,same=.01,before=1000,after=3000}){
 let walls,hidden,out,puts,gone,mid,at,edge;
 function reset(){walls=new Map();hidden=new Map();out=[];puts=[];gone=[];mid=at=0;edge=[0,Infinity]}
 reset();
 const id=(k,p)=>p+(k?'a':'b'),bps=(k,p)=>(k?p/mid-1:1-p/mid)*1e4;
 const sum=(w,from,to)=>w.fills.reduce((s,f)=>s+(f.t>from&&f.t<=to?f.q:0),0);
 function open(k,p,q,t,old){
  const other=ref?.();
  const w={k,p,q,from:t,old,peak:q,gap:other?mid/other-1:null,steps:[[t,q,0]],visits:[],count:0,inside:false,min:Infinity,far:bps(k,p),
   eaten:0,fills:[],sure:t,lost:0,back:0,toward:0,chain:null,path:[],prior:null,next:null,to:null,why:null,seen:t};
  walls.set(id(k,p),w);return w;
 }
 // Out of sight for a while and back with about the same amount: the same wall.
 const alike=(w,q)=>q>=KEEP*w.q&&q*KEEP<=w.q&&q>=GONE*w.peak;
 const lose=(w,t)=>{w.to=t;w.end=mid;w.why='lost';w.bps=null;out.push(w)};
 const show=(key,w,q,t)=>{hidden.delete(key);walls.set(key,w);w.q=q;w.hid=0;w.sure=t;w.lost=0;w.peak=Math.max(w.peak,q);step(w,t,q)};
 const differ=(a,b)=>Math.abs(a-b)>=.3*Math.max(a,b);
 // How large it was and since when. A loss is written down at once, what became of it
 // is added when the trades are in.
 function step(w,t,q,loss=false){
  if(!loss&&!differ(q,w.steps.at(-1)[1]))return null;
  const s=[t,q,0];
  if(w.steps.length<STEPS)w.steps.push(s);else w.steps[STEPS-1]=s;
  return s;
 }
 function settle(w,c,kind){
  const a=w.steps,i=a.indexOf(c.step);
  if(i<1)return;
  // Filled up again before anybody could tell: nothing was lost.
  const full=a.findIndex((s,j)=>j>i&&s[1]>=KEEP*c.was);
  if(full>0)a.splice(i,full-i+(differ(a[full][1],a[i-1][1])?0:1));
  // While it is still being put up its size changes, that is not a wall losing a part.
  else if(!w.old&&c.t-w.from<STAND){if(!differ(c.step[1],a[i-1][1]))a.splice(i,1)}
  else c.step[2]=kind;
 }
 function end(w,t,why){
  walls.delete(id(w.k,w.p));w.to=t;w.end=mid;w.why=why;w.bps=Math.max(0,bps(w.k,w.p));out.push(w);
 }
 function level(k,p,was,q,t,known=true){
  if(!mid)return;
  const key=id(k,p),big=Math.abs(q-was)*p>=min;
  let w=walls.get(key);
  if(!w){
   const h=hidden.get(key);
   // The first word of a price since it went out of sight.
   if(h&&!known){
    if(alike(h,q)){show(key,h,q,t);return}
    hidden.delete(key);lose(h,h.hid);
   }
   if(q*p<min)return;
   w=open(k,p,q,t,!known);
   if(known&&big)puts.push({t,k,p,a:q-was,w});
   return;
  }
  w.seen=t;
  const cut=was-q;let loss=null;
  if(q>=was){if(known&&big)puts.push({t,k,p,a:-cut,w})}
  else{
   w.lost+=cut;
   // One order taken away, or a large part of the wall. What trades explain is
   // subtracted once they have all arrived.
   if(big||cut>=.3*was&&cut*p>=min/2)gone.push(loss={t,k,p,a:cut,was,big,since:w.last??w.from,w,bps:Math.max(0,bps(k,p)),far:w.far,life:t-(w.moved??w.from),step:null});
  }
  w.last=t;w.q=q;
  if(q>w.peak)w.peak=q;
  if(q>=KEEP*w.peak){w.sure=t;w.lost=0}
  if(q<GONE*w.peak)end(w,t,null);
  else if(loss)loss.step=step(w,t,q,true);
  else step(w,t,q);
 }
 function trade(k,p,q,t){
  const w=walls.get(id(k,p))??out.findLast(w=>w.k===k&&w.p===p&&t<=w.to+100);
  if(w){w.eaten+=q;w.fills.push({t,q})}
 }
 // The exchange publishes a limited window and the price has moved it away.
 function hide(k,p,t){
  const key=id(k,p),w=walls.get(key);
  if(w){walls.delete(key);w.hid=t;hidden.set(key,w)}
 }
 function match(c){
  const near=x=>Math.abs(x.a-c.a)/Math.max(x.a,c.a);
  let best=null;
  for(const x of puts)if(!x.used&&x.k===c.k&&x.p!==c.p&&x.t>=c.t-before&&x.t<=c.t+after&&near(x)<=same&&
   (!best||near(x)<near(best)-1e-9||near(x)<=near(best)+1e-9&&Math.abs(x.t-c.t)<Math.abs(best.t-c.t)))best=x;
  return best;
 }
 function judge(t){
  while(gone.length&&gone[0].t+Math.max(WAIT,after)<=t){
   const c=gone.shift(),w=c.w,sold=Math.min(c.a,sum(w,c.since-100,c.t+100)),pulled=c.a-sold;
   if(c.step)settle(w,c,pulled>=.5*c.a?1:2);
   if(!c.big||pulled<.8*c.a)continue;
   const x=match(c);
   if(!x)continue;
   x.used=true;
   const away=c.k?x.p>c.p:x.p<c.p,n=x.w;
   // It joined a wall that is mostly made of others. That one has not moved.
   if(x.a<.5*n.peak)continue;
   n.moved=x.t;n.prior=[c.p,c.t];n.chain=w.chain??=w.from+(c.k?'a':'b')+c.p;n.path=[...w.path,[c.t,c.p]].slice(-VISITS);n.back=w.back;n.toward=w.toward;
   // It stood there, the price came close, and it stepped back. A program that keeps
   // its distance also moves the other way, sooner or later, and gives itself away.
   const apart=Math.abs(x.p/c.p-1)*1e4>=STEP,back=away&&apart&&Math.abs(x.p/c.p-1)*1e4<=REACH&&c.life>=STAND&&c.bps<=FAR&&c.bps<=.7*c.far;
   if(back)n.back++;else if(!away&&apart)n.toward++;
   w.next=[x.p,x.t];
   emit('move',{t:x.t,k:c.k,from:c.p,to:x.p,a:c.a,b:x.a,bps:c.bps,life:c.life,far:c.far,away,apart,back,old:w,wall:n});
  }
  while(out.length&&out[0].to+Math.max(WAIT,after)+1000<=t){
   const w=out.shift();
   if(!w.why){
    const sold=sum(w,w.sure-100,w.to+100);
    w.why=sold>=.5*w.lost?'eaten':w.next?'moved':'pulled';
   }
   emit('end',w);
  }
  puts=puts.filter(x=>x.t+after+before+WAIT>t);
  for(const [key,w] of hidden)if(t-w.hid>HIDDEN){hidden.delete(key);lose(w,w.hid)}
  for(const w of walls.values())if(w.fills.length&&w.fills[0].t<Math.min(w.sure,t-60000)-100)w.fills=w.fills.filter(f=>f.t>=Math.min(w.sure,t-60000)-100);
 }
 // After every update, with the price in the middle of the best bid and ask.
 function price(m,t){
  mid=m;at=t;
  for(const w of walls.values()){
   const d=bps(w.k,w.p);
   if(d<w.min)w.min=d;if(d>w.far)w.far=d;
   if(!w.inside&&d<=NEAR){w.inside=true;w.count++;if(w.visits.length<VISITS)w.visits.push(t)}
   else if(w.inside&&d>=FAR)w.inside=false;
  }
  judge(t);
 }
 // rows: [bids, asks] as [price, amount]. After a short gap the same amount at the
 // same price is the same wall. What went missing meanwhile ends without a reason.
 // A snapshot may list the nearest prices only, Binance futures a thousand per side.
 // A wall further out has not gone, it is out of sight until its price is heard of.
 const beyond=(k,p)=>k?p>edge[1]:p<edge[0];
 function seed(rows,m,t){
  const prior=walls,late=t-at;
  mid=m;walls=new Map();edge=[Infinity,0];
  for(const p of rows[0].keys())if(p<edge[0])edge[0]=p;
  for(const p of rows[1].keys())if(p>edge[1])edge[1]=p;
  for(const k of [0,1])for(const [p,q] of rows[k])if(q*p>=min){
   const key=id(k,p),w=prior.get(key)??hidden.get(key);
   if(w&&t-(w.hid||at)<=(w.hid?HIDDEN:AGAIN)&&alike(w,q)){prior.delete(key);show(key,w,q,t)}
   else open(k,p,q,t,true);
  }
  for(const [key,w] of hidden)if(!beyond(w.k,w.p)){hidden.delete(key);lose(w,w.hid)}
  for(const [key,w] of prior)if(late<=AGAIN&&beyond(w.k,w.p)){w.hid=at;hidden.set(key,w)}else lose(w,at);
  puts=[];gone=[];at=t;
 }
 // Standing walls written down by an earlier run, once the book is there again. The
 // same amount at the same price is the same wall, the rest went unseen.
 function restore(rows,seen){
  for(const r of rows){
   const key=id(r.k,r.p),w=walls.get(key),q=r.s.at(-1)[1];
   if(!w&&beyond(r.k,r.p)&&!hidden.has(key)){
    hidden.set(key,{k:r.k,p:r.p,q,from:r.f,old:r.o,peak:r.q,gap:r.g,steps:r.s,visits:r.v,count:r.n,inside:false,min:Infinity,far:bps(r.k,r.p),
     eaten:r.e,fills:[],sure:seen,lost:0,back:r.b,toward:r.a,chain:r.c,path:r.path,prior:null,next:null,to:null,why:null,seen,hid:r.u||seen});
    continue;
   }
   if(!w?.old||r.f>=w.from||!alike({q,peak:r.q},w.steps[0][1])){emit('end',{k:r.k,p:r.p,peak:r.q,from:r.f,to:seen,why:'lost',gap:r.g,old:r.o,count:r.n,eaten:r.e,back:r.b,toward:r.a,chain:r.c,steps:r.s,visits:r.v,path:r.path,next:null});continue}
   w.from=r.f;w.old=r.o;w.gap=r.g??w.gap;w.steps=run(r.s,w.steps);w.visits=[...r.v,...w.visits].slice(-VISITS);
   w.count+=r.n;w.eaten+=r.e;w.peak=Math.max(w.peak,r.q);w.back=r.b;w.toward=r.a;w.chain=r.c;w.path=r.path;
  }
 }
 // walls: standing. hidden: out of sight, last seen at w.hid. ending: just gone, what
 // became of them follows within seconds.
 return {seed,level,trade,hide,price,reset,restore,walls:()=>[...walls.values()],hidden:()=>[...hidden.values()],ending:()=>out.filter(w=>!w.why)};
}
// The steps of one wall from two records. The first one says since when, so it stays.
function run(a,b){
 const last=a.at(-1)[1],more=b.filter((s,i)=>i||Math.abs(s[1]-last)>=.3*Math.max(s[1],last)),all=[...a,...more];
 return all.length>STEPS?[all[0],...all.slice(1-STEPS)]:all;
}
// Where the record broke off and a wall of the same market, side and price was there
// again with the same amount, it is one wall. The longer nobody knows, the closer the
// amount has to be. Anything less sure stays apart.
const SAME=.05;
function mend(rows){
 const by=new Map(),out=[];
 for(const w of [...rows].sort((a,b)=>a.f-b.f)){
  const key=w.m+w.k+w.p,x=by.get(key),q=x?.s.at(-1)[1],n=w.s[0][1];
  if(x?.y==='lost'&&w.o&&w.f>=x.t&&w.f-x.t<=HIDDEN&&Math.abs(n-q)<=(w.f-x.t<=AGAIN?1-KEEP:SAME)*Math.max(n,q)){
   Object.assign(x,{...w,q:Math.max(x.q,w.q),f:x.f,g:x.g??w.g,o:x.o,n:x.n+w.n,e:round(x.e+w.e,3),b:x.b+w.b,a:x.a+w.a,c:x.c??w.c,
    path:w.path.length?w.path:x.path,s:run(x.s,w.s),v:[...x.v,...w.v].slice(-VISITS)});
   continue;
  }
  const y={...w};by.set(key,y);out.push(y);
 }
 return out;
}
// How often it was put up again too far away to be called a step.
const leaps=w=>[...w.path.map(x=>x[1]),w.p].filter((p,i,a)=>i&&Math.abs(p/a[i-1]-1)*1e4>REACH).length;
// How many times it stepped back from the price, or null for a program that follows it.
const retreats=w=>w.toward?null:w.back;
// The one shape in which a wall is stored, sent and drawn, whoever watched it.
// t is 0 for as long as it stands. s: [time, BTC, 1 part taken away / 2 part traded].
const WHY=['eaten','pulled','moved','lost'];
function pack(market,w){
 return {m:market,k:w.k,p:w.p,q:round(w.peak,3),f:w.from,t:w.to??0,y:w.why,g:w.gap==null?null:round(w.gap,6),o:w.old,n:w.count,e:round(w.eaten,3),
  b:w.back,a:w.toward,c:w.chain,...(w.hid?{u:w.hid}:{}),s:w.steps.map(([t,q,kind])=>[t,round(q,3),kind]),v:w.visits,path:w.path,to:w.next};
}
// The collector's record, copied field by field: whatever it may add later goes no
// further without being listed here, and one odd row does not cost the others.
function copy(v,now){
 const N=Number.isSafeInteger,F=Number.isFinite;
 const check=ok=>{if(!ok)throw Error('invalid walls')},time=t=>{check(N(t)&&t>15e11&&t<=now+60000);return t};
 const some=(x,max)=>{check(F(x)&&x>=0&&x<=max);return x},px=x=>{check(F(x)&&x>1000&&x<1e7);return x},btc=x=>some(x,1e6),count=x=>{check(N(x)&&x>=0&&x<=1e6);return x};
 const maybe=(x,f)=>x==null?null:f(x),list=(a,max,f)=>{check(Array.isArray(a)&&a.length<=max);return a.map(f)},one=(x,a)=>{check(a.includes(x));return x};
 check(v?.version===119);
 const markets=list(v.markets,12,m=>{check(/^(?:spot|perp):[a-z]{2,16}$/.test(m));return m});
 const row=w=>({m:one(w.m,markets),k:one(w.k,[0,1]),p:px(w.p),q:btc(w.q),f:time(w.f),t:w.t===0?0:time(w.t),y:maybe(w.y,y=>one(y,WHY)),g:maybe(w.g,g=>{check(F(g)&&Math.abs(g)<.2);return g}),o:w.o===true,
  n:count(w.n),e:btc(w.e),b:count(w.b),a:count(w.a),c:maybe(w.c,c=>{check(/^\d{13}[ab][\d.]{4,16}$/.test(c));return c}),s:list(w.s,STEPS,([t,q,kind])=>[time(t),btc(q),one(kind,[0,1,2])]),
  v:list(w.v,VISITS,time),path:list(w.path,VISITS,([t,p])=>[time(t),px(p)]),to:maybe(w.to,([p,t])=>[px(p),time(t)]),...(w.at?{at:time(w.at)}:{})});
 const rows=a=>{check(Array.isArray(a)&&a.length<=8000);return a.flatMap(w=>{try{const x=row(w);return x.s.length&&(!x.t||x.t>=x.f)?[x]:[]}catch{return []}})};
 return {version:119,now:time(v.now),since:maybe(v.since,time),markets,rows:rows(v.rows),alive:rows(v.alive)};
}
// A chart opens with the walls it shows then: from two million up, of the last day, with
// those that stepped back before it. The rest is most of the record and is sent for when
// it is asked for. Whoever has either of them asks for the last quarter of an hour only.
const LARGE=2e6,DAY=86400000,RECENT=900000;
const ask=(all,recent)=>{const q=[...all?[]:['min='+LARGE],...recent?['last='+RECENT]:[]].join('&');return q&&'?'+q};
function part(v,all,recent){
 if(all&&!recent)return v;
 const from=v.now-(recent?RECENT:DAY),some=w=>all||w.q*w.p>=LARGE;
 return {...v,rows:v.rows.filter(w=>some(w)&&(w.t>=from||!recent&&w.b&&!w.a)),alive:v.alive.filter(some)};
}
const parts=Object.fromEntries([[true,false],[false,false],[true,true],[false,true]].map(x=>[ask(...x),v=>part(v,...x)]));
// What has ended since is added, and whatever stands is in the newer answer. A wall that
// went on after a break is there under the time it began, instead of its first part.
// null: more time has passed than the newer answer covers. The collector writes once a
// minute, so there have to be some minutes to spare.
function add(old,x){
 if(x.now-RECENT>old.now-180000)return null;
 const id=w=>[w.m,w.k,w.p,w.f].join(),has=new Set([...x.rows,...x.alive].map(id));
 return {...x,rows:[...old.rows.filter(w=>!has.has(id(w))),...x.rows]};
}
return {follow,retreats,pack,copy,mend,leaps,ask,parts,add,LARGE,DAY,RECENT,WHY};
})();
