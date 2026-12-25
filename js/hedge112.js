// Which trades and orders on two exchanges look like one program's work: the
// same amount at the same moment. Exchanges name nobody, so every match is an
// inference, and plenty of amounts coincide by accident. How many do is measured
// on the live data itself, by asking how often things match that cannot belong
// together, and nothing is named unless it clearly beats that.
const hedge112=(()=>{
// Milliseconds apart by the exchanges' own clocks, relative difference in
// amount, smallest amount in dollars.
const RULES={trade:{gap:100,off:.0005,min:2500},order:{gap:100,off:.0005,min:200000}};
// Messages of one moment arrive up to a second apart, so matching waits.
const SETTLE=1500,KEEP=70000,LONG=1800000,TWIN=400;
// The same comparison at the wrong time, and with the wrong amounts at the right time.
const SHIFTS=[7000,13000,29000,61000],NEAR=[.03,.13];
// A pair of exchanges is named from ten matches on, once accidents explain a fifth
// of them at most, and until they explain a third.
const ENOUGH=10,SURE=.2,DOUBT=.33;
// Two digits are what people type, which makes them match all the time.
const plain=q=>Math.abs(+q.toPrecision(2)-q)<1e-9*q;
// How many matches accidents account for, the worse of the two comparisons. Both
// orders of a pair count at every shift. The amounts next door cover a tenth, a
// match only its own small tolerance.
const luck=(what,x)=>Math.max(x.late/(2*SHIFTS.length),x.near*RULES[what].off/(NEAR[1]-NEAR[0]));
const apart=(a,b)=>Math.abs(a-b)/Math.max(a,b);
// rests tells whether an order is still there. Most of them last for less than a
// second, match everything and matter to nobody.
function finder(rests=()=>true){
 const wait=[],done={trade:[],order:[]},recent=[],pairs=[],tally=new Map(),spent=new Map();let last=0;
 const named=new Set(),type=(x,y,kind)=>[x.what,kind,...[x.key,y.key].sort()].join(' ');
 const count=(now,x,y,n)=>{
  const minute=Math.floor(now/60000),key=type(x,y,sort(x,y));
  if(!tally.has(minute))tally.set(minute,{});
  const m=tally.get(minute);(m[key]??={real:0,late:0,near:0})[n]++;
 };
 // Quoting on both sides of one book is market making and no hedge.
 const quoting=x=>recent.some(y=>y.key===x.key&&y.side!==x.side&&Math.abs(y.t-x.t)<=TWIN&&apart(x.btc,y.btc)<=.002);
 const sort=(a,b)=>a.side===b.side?'same':a.two||b.two?'quote':'opposite';
 function match(x,now){
  const {gap,off}=RULES[x.what];
  for(const y of done[x.what]){
   if(y.key===x.key)continue;
   const d=Math.abs(x.t-y.t),far=apart(x.btc,y.btc);
   if(far>NEAR[1])continue;
   if(d<=gap){
    if(far<=off){count(now,x,y,'real');pairs.push({what:x.what,kind:sort(x,y),a:x.t<=y.t?x:y,b:x.t<=y.t?y:x,gap:d,off:far,seen:now})}
    else if(far>NEAR[0])count(now,x,y,'near');
   }else if(far<=off&&SHIFTS.some(s=>Math.abs(d-s)<=gap))count(now,x,y,'late');
  }
 }
 return {
  // side is the direction: of the one who took the trade, or of the resting order.
  add(what,key,side,price,btc,t,now=Date.now()){
   if(price*btc<RULES[what].min||plain(btc))return;
   const x={what,key,side,price,btc,usd:price*btc,t,seen:now};wait.push(x);if(what==='order')recent.push(x);
  },
  // listening says whether anything is coming in. A page that was away for half of
  // the time has seen half as much, and must not claim the whole.
  read(now,listening=true){
   const minute=Math.floor(now/60000);
   if(listening&&last&&now-last<5000)spent.set(minute,(spent.get(minute)??0)+now-last);
   last=now;
   // In the order of arrival, and never before the slower exchanges had their say.
   while(wait.length&&now-wait[0].seen>=SETTLE){
    const x=wait.shift();
    if(x.what==='order'){if(!rests(x))continue;x.two=quoting(x)}
    match(x,now);done[x.what].push(x);
   }
   while(recent.length&&now-recent[0].seen>2*SETTLE)recent.shift();
   for(const k in done){let n=0;while(n<done[k].length&&now-done[k][n].seen>KEEP)n++;if(n)done[k].splice(0,n)}
   for(const a of [tally,spent])for(const m of a.keys())if(m*60000<now-LONG)a.delete(m);
   let n=0;while(n<pairs.length&&(now-pairs[n].seen>300000||pairs.length-n>500))n++;
   if(n)pairs.splice(0,n);
   // Per pair of exchanges, because a program works on the same few of them.
   const sums=new Map();
   for(const m of tally.values())for(const key in m){
    if(!sums.has(key))sums.set(key,{real:0,late:0,near:0});
    const x=sums.get(key);for(const k in x)x[k]+=m[key][k];
   }
   const chance={},whole={};
   for(const key of named)if(!sums.has(key))named.delete(key);
   for(const [key,x] of sums){
    const [what,kind]=key.split(' '),all=whole[what+kind]??={real:0,late:0,near:0},lucky=luck(what,x);
    for(const k in x)all[k]+=x[k];
    if(x.real<ENOUGH||lucky>DOUBT*x.real)named.delete(key);else if(lucky<=SURE*x.real)named.add(key);
   }
   for(const what in RULES)for(const kind of ['same','quote','opposite']){
    const x=whole[what+kind]??{real:0,late:0,near:0},n=x.real,lucky=luck(what,x);
    (chance[what]??={})[kind]={n,luck:lucky,share:n>=ENOUGH?Math.min(1,lucky/n):null};
   }
   return {pairs:pairs.filter(p=>named.has(type(p.a,p.b,p.kind))),chance,age:Math.min(LONG,[...spent.values()].reduce((a,b)=>a+b,0))};
  }};
}
// One program often reaches three or four exchanges at once. Pairs that share an
// order or a trade become one entry, in the order in which they happened. Orders
// that match both ways are quotes, trades that match both ways offset each other.
function groups(pairs){
 const of=new Map(),all=new Set(),join=(g,kind)=>{if(g.kind!==kind)g.kind=g.what==='order'?'quote':'opposite'};
 for(const p of pairs){
  const a=of.get(p.a),b=of.get(p.b),g=a??b??{what:p.what,kind:p.kind,parts:new Set(),seen:p.seen};
  if(a&&b&&a!==b){for(const x of b.parts)a.parts.add(x);join(a,b.kind);all.delete(b)}
  g.parts.add(p.a).add(p.b);g.seen=Math.max(g.seen,p.seen);
  join(g,p.kind);
  for(const x of g.parts)of.set(x,g);
  all.add(g);
 }
 return [...all].map(g=>{
  const parts=[...g.parts].sort((a,b)=>a.t-b.t),q=parts.map(x=>x.btc),most=Math.max(...q);
  return {what:g.what,kind:g.kind,parts,seen:g.seen,t:parts[0].t,gap:parts.at(-1).t-parts[0].t,off:(most-Math.min(...q))/most};
 });
}
return {finder,groups,RULES};
})();
