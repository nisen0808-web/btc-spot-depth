// A merged order book, redrawn as soon as the exchanges' own public streams
// bring something new. The browser connects to them directly, so the collector neither
// relays nor stores any of it. Spot and futures share one price axis.
const book112=(()=>{
const median=a=>{const s=[...a].sort((x,y)=>x-y),n=s.length;return n?(s[n-1>>1]+s[n>>1])/2:null};
const sum=a=>a.reduce((s,x)=>s+(x||0),0);
// The coarsest copy that still fits the chosen step reaches furthest.
const layerFor=(v,step)=>v.layers.findLast(l=>l.step<=step);
// One price axis for every market, n rows to each side of the middle. A row above
// it covers (price-step, price], one below [price, price+step).
//
// Futures trade away from spot and dollars away from USDT, so near the middle one
// market's offers lie below another's bids. They stay at their true price, in the
// other half, and are kept apart as "wrong".
//
// views may hold null for an exchange that is not connected yet. What lies past
// the reach of an exchange is unknown and never counts as empty.
let pool=[],kept=[];
function rungs(views,step,n){
 const live=views.filter(Boolean);
 if(!live.length)return null;
 const mid=median(live.map(v=>v.mid)),f=1/step,e=1e-9,first=[Math.ceil(mid/step-e)-1,Math.floor(mid/step+e)+1]; // the rows next to the middle
 if(pool.length!==views.length*4||pool[0]?.length!==n){pool=Array.from({length:views.length*4},()=>new Float64Array(n));kept=[]}
 const total=[new Float64Array(n),new Float64Array(n)],known=[],deep=[],all=[0,0]; // all: amounts that lie in the other half
 views.forEach((v,j)=>{
  // Bids below, offers above, bids above, offers below.
  const cells=pool.slice(4*j,4*j+4),l=v&&layerFor(v,step),was=kept[j];
  known[j]=deep[j]=[0,0];
  // What did not change since the last picture is still in place.
  if(was&&was.layers===v?.layers&&was.step===step&&was.first[0]===first[0]&&was.first[1]===first[1]){
   known[j]=was.known;deep[j]=was.deep;
   for(const k of [0,1]){all[k]+=was.past[k];for(let i=0;i<n;i++)total[k][i]+=was.sum[k][i]}
   return;
  }
  for(const c of cells)c.fill(0);
  kept[j]=null;
  if(!l)return;
  const sees=l=>[Math.min(n,Math.max(0,first[0]-Math.ceil(l.lo*f-e)+1)),Math.min(n,Math.max(0,Math.floor(l.hi*f+e)-first[1]+1))];
  const past=[0,0],sum=[new Float64Array(n),new Float64Array(n)];
  known[j]=sees(l);deep[j]=sees(v.layers.at(-1));
  for(const k of [0,1])for(const [p,q] of l.book[k]){
   const x=p*f,up=Math.ceil(x-e)-first[1],down=first[0]-Math.floor(x+e);
   const home=k?up>=0:down>=0,i=Math.max(0,(k===1)===home?up:down);
   if(!home)past[k]+=q;
   if(i<n&&(!home||i<known[j][k]||l.loose))cells[home?k:2+k][i]+=q;
  }
  // Coarser copies cannot fill these rows, but they still tell what adds up to there.
  for(const k of [0,1]){
   const more=v.layers.filter(x=>x.step>l.step).map(x=>{
    const out=new Float64Array(n),end=sees(x)[k];
    for(const [p,q] of x.book[k]){const i=Math.max(0,k?Math.ceil(p*f-e)-first[1]:first[0]-Math.floor(p*f+e));if(i<n)out[i]+=q}
    return {out,end,acc:0};
   });
   for(let i=0,acc=0;i<n;i++){
    acc+=cells[k][i];
    for(const x of more){x.acc+=x.out[i];if(i>=known[j][k]&&i<x.end)acc=Math.max(acc,x.acc)}
    sum[k][i]=acc;total[k][i]+=acc;
   }
   all[k]+=past[k];
  }
  kept[j]={layers:v.layers,step,first,known:known[j],deep:deep[j],past,sum};
 });
 for(const k of [0,1])for(let i=0;i<n;i++)total[k][i]+=all[k];
 return {mid,step,n,first,known,
  row(k,i){
   // Past what an exchange lists there may still be prices that have changed since.
   // They are really there, but others next to them may be missing: thin.
   const cells=views.map((v,j)=>v&&(i<known[j][k]||pool[4*j+k][i])?pool[4*j+k][i]:null),wrong=views.map((_,j)=>pool[4*j+(k?2:3)][i]);
   return {price:(k?first[1]+i:first[0]-i)*step,cells,wrong,thin:cells.map((q,j)=>q!==null&&i>=known[j][k]),btc:sum(cells),other:sum(wrong),total:total[k][i],
    part:views.some((v,j)=>v&&i>=deep[j][k])};
  },
  // Where a price is found: the half and the row.
  find:p=>p>mid?[1,Math.max(0,Math.ceil(p/step-e)-first[1])]:[0,Math.max(0,first[0]-Math.floor(p/step+e))]};
}
// Whether a book still has room for an order known from an earlier look. Null
// when it does not reach that price. Merged levels sit at their outer edge.
function holds(v,side,price,btc){
 const k=side==='sell'?1:0,l=v?.layers.find(l=>k?price<=l.hi:price>=l.lo);
 if(!l)return null;
 const e=1e-9,wide=Math.max(l.step,2*e);let q=0;
 for(const [p,x] of l.book[k])if(k?p>=price-e&&p<price+wide-e:p<=price+e&&p>price-wide+e)q+=x;
 return q>=.9*btc;
}
const within=(v,l,k,r)=>{
 let btc=0;
 for(const [p,q] of l.book[k])if(k?p<=v.mid*(1+r):p>=v.mid*(1-r))btc+=q;
 return btc;
};
// Only exchanges whose book reaches that far on both sides take part.
function balance(views,r){
 let buy=0,sell=0;const used=[],left=[];
 for(const v of views){
  const l=v.layers.find(l=>l.lo<=v.mid*(1-r)&&l.hi>=v.mid*(1+r));
  if(!l){left.push(v.name);continue}
  used.push(v.name);buy+=within(v,l,0,r);sell+=within(v,l,1,r);
 }
 return {buy,sell,share:buy+sell?buy/(buy+sell):null,used,left};
}
// Amounts from the price outwards. Past the reach of an exchange its share stays
// level, and the caller has to say so. seen is where the last one ends.
function curve(views,range,n=60){
 const sides=[Array(n+1).fill(0),Array(n+1).fill(0)],seen=[0,0],short=[];
 for(const v of views){
  const reach=[0,1].map(k=>{
   let last=0,from=0,edge=0,all=0;
   for(const l of v.layers){
    const bins=Array(n+1).fill(0);
    edge=Math.abs((k?l.hi:l.lo)/v.mid-1);all=0;
    for(const [p,q] of l.book[k]){
     if(k?p>l.hi:p<l.lo)continue;
     const i=Math.max(0,Math.ceil((k?p/v.mid-1:1-p/v.mid)/range*n-1e-9));
     if(i<=n){bins[i]+=q;all+=q}
    }
    for(let i=0,acc=0;i<=n;i++){
     acc+=bins[i];
     if(i>=from&&i/n*range<=edge+1e-9){last=Math.max(last,acc);sides[k][i]+=last;from=i+1}
    }
   }
   for(let i=from;i<=n;i++)sides[k][i]+=Math.max(last,all);
   seen[k]=Math.max(seen[k],from-1);
   return edge;
  });
  if(Math.min(...reach)<range*.99)short.push([v.name,Math.min(...reach)]);
 }
 return {buy:sides[0],sell:sides[1],seen,range,short};
}
// Exchanges print one market order as several fills. Join those of one side
// that arrive within a moment, or the size filter would hide most of them.
// whole gets every joined trade, however small.
function tape(whole){
 const open=new Map(),flow=new Map();let trades=[],forced=[],walls=[],from=0;
 const commit=(x,now)=>{if(x.usd>=10000)trades.push(x);whole?.(x,now)};
 const flush=now=>{for(const [key,x] of open)if(now-x.seen>400){commit(x,now);open.delete(key)}};
 return {flush,
  // Windows follow the arrival, because the clock here may differ from theirs.
  trade(key,k,p,q,t,now=Date.now()){
   from||=now;
   // Every trade counts for the net amount, however small.
   const s=Math.floor(now/1000);let f=flow.get(key);
   if(!f)flow.set(key,f=new Map());
   f.set(s,(f.get(s)??0)+(k?1:-1)*p*q);
   const x=open.get(key);
   if(x&&x.k===k&&Math.abs(t-x.t)<=30){x.usd+=p*q;x.btc+=q;x.p=p;return}
   if(x)commit(x,now);
   open.set(key,{key,k,p,btc:q,usd:p*q,t,seen:now});
  },
  // OKX repeats orders that are minutes old, also after the line was lost.
  force(key,side,p,q,t,now=Date.now()){
   if(now-t<300000&&!(key==='perp:okx'&&forced.some(x=>x.key===key&&x.t===t&&x.side===side&&x.p===p&&x.usd===p*q)))forced.push({key,side,p,usd:p*q,t,seen:now});
  },
  // A wall that went and came back further away is one story, not two.
  wall(key,e,now=Date.now()){
   const same=x=>x.key===key&&x.side===e.side&&Math.abs(x.t-e.t)<5000;
   if(e.verdict==='back')walls=walls.filter(x=>!(same(x)&&x.verdict==='dodged'&&x.price===e.from));
   else if(!['filled','held','dodged'].includes(e.verdict)||e.tag==='machine'||e.verdict==='dodged'&&walls.some(x=>same(x)&&x.verdict==='back'&&x.from===e.price))return;
   walls.push({...e,key,seen:now});
  },
  read(now,min,keep=()=>true){
   flush(now);
   trades=trades.filter(x=>now-x.seen<300000).slice(-5000);
   forced=forced.filter(x=>now-x.seen<300000).slice(-2000);walls=walls.filter(x=>now-x.seen<3600000).slice(-200);
   const mine=a=>a.filter(x=>keep(x.key)),big=mine(trades).filter(x=>x.usd>=min),lost=mine(forced);
   for(const f of flow.values())for(const s of f.keys())if(s*1000<=now-300000)f.delete(s);else break;
   const net=ms=>{let n=0;for(const [key,f] of flow)if(keep(key))for(const [s,usd] of f)if(s*1000>now-ms)n+=usd;return n},gone=side=>sum(lost.map(x=>x.side===side?x.usd:0));
   return {age:from?now-from:0,big,forced:lost,walls:mine(walls),net1:net(60000),net5:net(300000),long:gone('long'),short:gone('short')};
  }};
}
return {rungs,balance,curve,tape,holds,median,sum,layerFor};
})();

function initBook112(el,hooks){
 const box=el('b112'),scroll=el('b112Grid'),chips=el('b112Venues'),note=el('b112Note'),list=el('b112Tape'),plot=el('b112Depth'),hint=el('b112Tip'),back=el('b112Back');
 const LINGER=60000,SPAN=.25,names={spot:'现货',perp:'合约'},keys=Object.keys(feeds112.venues);
 const group=key=>key.slice(0,4),label=key=>feeds112.venues[key].name+' '+names[group(key)];
 const make=(p,tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;p?.appendChild(n);return n};
 // One formatter per number of decimals. Making a new one each time was the most
 // expensive part of a picture.
 const formats=[];
 const num=(x,d=0)=>(formats[d]??=new Intl.NumberFormat('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})).format(x);
 const put=(n,text)=>{if(n.was!==text)n.textContent=n.was=text};
 const wan=x=>num(x/1e4,Math.abs(x)<1e6?1:0)+' 万';
 const sign=x=>(x>0?'+':x<0?'-':'')+wan(Math.abs(x));
 const saved={step:10,unit:'usd',look:'merged',reach:.0025,min:50000,range:.02,off:[]};
 try{
  const x=JSON.parse(localStorage.getItem('book112'));
  for(const k in saved)if(x&&typeof x[k]===typeof saved[k]&&(k!=='off'||Array.isArray(x.off)))saved[k]=x[k];
 }catch{}
 const keep=()=>{try{localStorage.setItem('book112',JSON.stringify(saved))}catch{}};
 // A range reached with the wheel may not be on the list.
 function span(){
  const s=el('b112Range'),free=el('b112Free');
  free.value='';s.value=String(saved.range);
  if(!s.value){free.value=String(saved.range);free.textContent='±'+num(saved.range*100,2)+'%';s.value=free.value}
 }
 for(const [id,key] of [['b112Step','step'],['b112Reach','reach'],['b112Min','min'],['b112Range','range']]){
  const s=el(id),read=()=>typeof saved[key]==='number'?+s.value:s.value;
  s.value=String(saved[key]);
  if(key==='range')span();
  else if(!s.value){s.selectedIndex=0;saved[key]=read()}
  s.onchange=()=>{saved[key]=read();keep();if(key==='step'){follow=true;pin=null}slow=0;draw()};
 }
 for(const [id,key] of [['b112Unit','unit'],['b112Look','look']]){
  const all=[...el(id).children],show=()=>{for(const b of all)b.setAttribute('aria-pressed',String(b.dataset.value===saved[key]))};
  if(!all.some(b=>b.dataset.value===saved[key]))saved[key]=all[0].dataset.value;
  for(const b of all)b.onclick=()=>{saved[key]=b.dataset.value;keep();show();slow=0;draw()};
  show();
 }
 // Twenty pictures a second are all an eye can follow. A slow device gets fewer,
 // so that drawing never holds up the updates themselves. A phone gets ten, which
 // saves it a quarter of the work.
 const phone=globalThis.matchMedia?.('(max-width:860px) and (pointer:coarse)'),every=()=>phone?.matches?100:50,REST=1.5;
 let due=null,drawn=0,cost=0,slow=0;
 let active=false,shown=0,paused=false,ticker=null,painter=null,hover=null,hiddenAt=0;
 const open=new Map(); // open feeds, kept for a minute after they were last wanted
 const finder=hedge112.finder(x=>open.get(x.key)?.rests(x.side==='sell'?1:0,x.price,x.btc)??false),tape=book112.tape((x,now)=>finder.add('trade',x.key,x.k?'buy':'sell',x.p,x.btc,x.t,now));
 let twins={pairs:[],chance:{},age:0};
 // A page hears nothing while its line is down, and a tab in the background hangs
 // up after a minute. What was missed never comes again, so every window says how
 // far back it is whole. A market that cannot be reached at all has its own mark.
 const first=new Map();
 const since=on=>on.map(key=>({key,t:open.get(key)?.heard()})).filter(x=>x.t).sort((a,b)=>b.t-a.t);
 const most=(some,all)=>2*some.length>all.length;
 const intact=(now,on)=>{const all=since(on);return all.length?now-all[0].t:0};
 function gap(now,on,span){
  const all=since(on),short=all.filter(x=>now-x.t<span-5000);
  if(!short.length)return '';
  const only='只有 '+hooks.span(Math.max(1000,now-short[0].t));
  return '（'+(most(short,all)?'':short.length>2?short.length+' 个市场':short.map(x=>label(x.key)).join('、')+' ')+only+'）';
 }
 const enabled=()=>keys.filter(k=>!saved.off.includes(k));
 // Another chart may look at the same books. While it does, they stay open, also
 // the ones that are switched off here, and nothing is asked for twice.
 const guests=[],lent=()=>guests.flatMap(g=>g.on?g.keys:[]);
 function begin(key){
  open.set(key,{left:0,...feeds112.feed(key,{change:()=>{soon();for(const g of guests)if(g.on&&g.keys.includes(key))g.changed()},event:e=>{tape.wall(key,e);hooks.event(key,e);soon()},
   trade:(k,p,q,t)=>{tape.trade(key,k,p,q,t);hooks.trade?.(key,p,t);soon()},band:(type,x)=>band(key,type,x),ref:()=>mid('spot:binance'),force:(side,p,q,t)=>{tape.force(key,side,p,q,t);soon()},
   placed:(k,p,q,t)=>{finder.add('order',key,k?'sell':'buy',p,q,t);hooks.placed?.(key,k,p,q,t)}},{span:SPAN+.01,large:hedge112.RULES.order.min,idle:()=>resting()&&!lent().includes(key)})});
  open.get(key).tick();
 }
 // What bands119 says about the walls of this market.
 function band(key,type,x){
  if(type==='move'&&x.back&&bands119.retreats(x.wall))tape.wall(key,{t:x.t,verdict:'back',side:x.k?'sell':'buy',price:x.to,from:x.from,usd:Math.round(x.b*x.to),btc:x.b,n:x.wall.back,tag:null});
  hooks.band?.(key,type,x);soon();
 }
 const mid=key=>open.get(key)?.mid()??null;
 // The page may say that nobody can see the book, because it was scrolled past.
 // The books and verdicts go on then, only the pictures wait.
 const resting=()=>document.hidden||(hooks.away?.()??false);
 // However much arrives between two pictures, it takes one picture to show it.
 function soon(){
  if(due||!active||resting())return;
  due=setTimeout(()=>requestAnimationFrame(()=>{
   due=null;
   if(!active||resting())return;
   const from=performance.now();draw();
   // This runs once the browser has painted, which costs as much as the drawing.
   setTimeout(()=>{cost=.8*cost+.2*(performance.now()-from)});
  }),Math.max(0,drawn+Math.max(every(),REST*cost)-Date.now()));
 }
 function tick(){
  const now=Date.now(),on=active?enabled():[],wanted=new Set([...on,...lent()]);
  if(document.hidden)hiddenAt||=now;else hiddenAt=0;
  for(const [key,f] of open){
   f.left=wanted.has(key)?0:f.left||now;
   if(f.left&&now-f.left>LINGER||hiddenAt&&now-hiddenAt>LINGER){f.stop();open.delete(key)}else f.tick();
  }
  if(!hiddenAt)for(const key of wanted)if(!open.has(key))begin(key);
  // Trades and orders of one moment are compared here, also while the picture is paused.
  const up=since(on);for(const x of up)if(!first.has(x.key))first.set(x.key,x.t);
  tape.flush(now);twins=finder.read(now,up.length>1);
  if(active&&!paused)remember(now,on);
  if(!active&&!wanted.size&&!open.size){clearInterval(ticker);ticker=null}
 }
 // One picture reads every book once.
 let looks=new Map();
 const seen=key=>{if(!looks.has(key))looks.set(key,open.get(key)?.view()??null);return looks.get(key)};
 // Every exchange's walls. The collector has watched Binance for longer, so its
 // record of the same order wins, and stands in when the browser gets none.
 let found=null,foundAt=0;
 const walls=()=>Date.now()-foundAt<200&&found?found:(foundAt=Date.now(),found=look());
 function look(){
  const rows=[],groups=[],servers=['spot','perp'].map(hooks.server);
  for(const key of enabled()){
   const venue=label(key),r=open.get(key)?.read(40),old=key.endsWith(':binance')?servers[+(group(key)==='perp')]:null;
   const least=feeds112.venues[key].min/2,now=r&&seen(key)?.layers[0].book,kept=new Map((open.get(key)?.bands()??[]).filter(bands119.retreats).map(b=>[b.p+(b.k?'sell':'buy'),b]));
   for(const w of r?.walls??old?.walls??[]){
    if(w.usd<least||now&&(now[w.side==='sell'?1:0].get(w.price)??0)*w.price<least)continue; // little is left of it
    const x=r&&old?.walls.find(o=>o.side===w.side&&o.price===w.price&&Math.abs(o.btc-w.btc)<=.3*w.btc);
    rows.push({...w,...(x?{since:Math.min(x.since,w.since),old:x.old,eaten:Math.max(x.eaten,w.eaten),held:Math.max(x.held,w.held),moves:Math.max(x.moves,w.moves),
     dodged:Math.max(x.dodged,w.dodged),joint:x.joint||w.joint,group:w.group??x.group,label:better(x.label,w.label)}:{}),venue,key});
    // One that steps back whenever the price comes is no quoting program, as long as
    // nothing else says so.
    const b=kept.get(w.price+w.side),row=rows.at(-1);
    if(b){row.back=b.back;row.path=b.path.map(s=>s[1]);row.dodged=Math.max(row.dodged,b.back);if(!row.group&&!row.joint)row.label='suspect'}
   }
   for(const g of (r??old)?.groups??[])groups.push({...g,venue});
   // Orders whose address is known say more than any inference. Addresses are only
   // looked up once a minute, so what the live book no longer holds is dropped.
   for(const w of hooks.known(key))if(book112.holds(seen(key),w.side,w.price,w.btc)!==false)rows.push({...w,venue,key});
  }
  const mid=axis?.mid??servers.find(Boolean)?.mid??null;
  for(const w of rows)if(mid)w.bps=Math.abs(w.price/mid-1)*1e4;
  // The other half of a pair, if this order was placed together with one elsewhere.
  const pairs=mates().filter(p=>p.what==='order');
  for(const w of rows){
   const mine=pairs.filter(p=>[p.a,p.b].some(x=>x.key===w.key&&x.side===w.side&&x.price===w.price&&x.t>=w.since-1000)).sort((a,b)=>a.gap-b.gap);
   const other=p=>p&&leg(p,p.a.key===w.key&&p.a.price===w.price?p.b:p.a);
   w.hedge=other(mine.find(p=>p.kind==='opposite'))??null;w.twin=other(mine.find(p=>p.kind!=='opposite'))??null;
  }
  return {mid,rows:rows.sort((a,b)=>b.usd-a.usd),groups};
 }
 // Trades and orders that two of the chosen markets had at the same moment.
 const mates=()=>{const on=enabled();return twins.pairs.filter(p=>on.includes(p.a.key)&&on.includes(p.b.key))};
 const leg=(p,x)=>({kind:group(p.a.key)===group(p.b.key)?'cross':'basis',key:x.key,venue:label(x.key),side:x.side,price:x.price,btc:x.btc,usd:x.usd,gap:p.gap,off:p.off,at:x.t});
 const pairs=()=>{
  const list=mates().map(p=>({what:p.what,both:p.kind==='quote',opposite:p.kind==='opposite',...leg(p,p.a),own:leg(p,p.b)}));
  return {hedges:list.filter(p=>p.opposite),same:list.filter(p=>!p.opposite),chance:twins.chance,age:twins.age};
 };
 // What the AI reads: the large orders and the figures next to them. A window that
 // is not full yet, and a kind of market that is not chosen, count as unknown.
 function facts(){
  const now=Date.now(),on=enabled(),t=tape.read(now,saved.min,k=>on.includes(k)),live=on.filter(seen),perp=live.some(k=>group(k)==='perp');
  const age=intact(now,on),full=(ms,x)=>age>=ms?x:null,same=twins.age>=300000&&age>=300000?hedge112.groups(mates()):null;
  const count=f=>{const a=same?.filter(f);return a?{trade:a.filter(g=>g.what==='trade').length,order:a.filter(g=>g.what==='order').length}:null};
  return {now,...walls(),live,share:book112.balance(live.map(k=>({...seen(k),name:label(k)})),saved.reach).share,
   net1:full(60000,t.net1),net5:full(300000,t.net5),long:perp?full(300000,t.long):null,short:perp?full(300000,t.short):null,
   same:count(g=>g.kind!=='opposite'),hedge:count(g=>g.kind==='opposite'),events:t.walls};
 }
 // What either side has established about an order outranks what it only waits for.
 const rank=['machine','suspect','tested','resting','waiting','new'];
 const better=(a,b)=>rank.indexOf(a)<rank.indexOf(b)?a:b;

 // The ladder is thousands of rows long. Only those in sight exist, each keeps
 // its price while the middle moves past it, and a scrolled ladder stays where it is.
 const ROW=26,OVER=6,head=make(scroll,'div',null,'b112-head'),sheet=make(scroll,'div',null,'b112-sheet'),middle=make(sheet,'div',null,'b112-mid');
 head.setAttribute('role','row');
 let shape='',lines=[],markets=[],axis=null,marks=new Map(),size=0,follow=true,lock=-9,moved=0,owed=0,pin=null,hot=null,heads=[];
 // Measured when the size changes and not in between, which would lay the page out again.
 let room=600,at=0;
 const spot=v=>v*ROW+ROW/2-room/2,measure=()=>{room=Math.max(ROW,scroll.clientHeight-head.offsetHeight);if(axis){settle(Date.now());paint()}};
 const move=y=>{scroll.scrollTop=y;lock=at=Math.max(0,Math.min(y,(2*size+1)*ROW-room))};
 new ResizeObserver(measure).observe(scroll);
 function skeleton(on){
  const key=on.join()+saved.unit+saved.look;
  if(key===shape)return;
  shape=key;markets=on;head.replaceChildren();for(const n of lines)n.el.remove();lines=[];
  scroll.dataset.look=saved.look;
  const apart=saved.look==='apart',wide=on.map(k=>feeds112.venues[k].name.length>9?'var(--long)':'var(--cell)');
  // How wide a market is belongs to the style sheet, which knows the screen.
  scroll.style.setProperty('--cells',wide.map(w=>apart?`minmax(calc(${w} + 16px),1fr)`:w).join(' ')||'0px');
  scroll.style.setProperty('--sum',on.length?`calc(${wide.join(' + ')} + ${apart?16*on.length:0}px)`:'0px');
  const cell=(text,cls,small)=>{const n=make(head,'div',text,cls);n.setAttribute('role','columnheader');if(small)make(n,'small',small);return n};
  const unit=saved.unit==='usd'?'万美元':'BTC';
  cell('价格','b112-price');cell('合计','',unit);cell('累计','','从现价起');
  const bar=cell('各所占多少','b112-bar');make(bar,'small','深色现货，浅色合约','byDay');make(bar,'small','亮色现货，暗色合约','byNight');
  const big=cell('大单','b112-mark');make(big,'small','粗体数字是所在市场');
  heads=on.map((k,j)=>{
   const n=cell(feeds112.venues[k].name,'b112-venue',names[group(k)]);n.dataset.group=group(k);
   n.far=make(n,'small');n.title='只突出 '+label(k)+' 的部分。下面是按现在的档距，它的公开盘口能看到离中间价多远。';
   n.onpointerenter=e=>{if(e.pointerType==='mouse'){hot=j;paint()}};n.onpointerleave=e=>{if(e.pointerType==='mouse'){hot=null;paint()}};
   n.onclick=()=>{hot=hot===j&&!matchMedia('(hover:hover)').matches?null:j;paint()};
   return n;
  });
 }
 function line(){
  const n=make(sheet,'div',null,'b112-row'),cell=cls=>{const c=make(n,'div',null,cls);c.setAttribute('role','cell');return c};n.setAttribute('role','row');
  const x={el:n,price:cell('b112-price'),btc:cell(),total:cell(),bar:cell('b112-bar'),mark:cell('b112-mark')};
  x.fill=make(x.bar,'i');x.edge=make(x.bar,'span');x.cells=markets.map(()=>cell('b112-venue'));
  return x;
 }
 const style=(n,key,value)=>{const k='s'+key;if(n[k]!==value)n.style[key]=n[k]=value};
 const as=(n,value)=>{if(n.cls!==value)n.className=n.cls=value};
 const amount=(btc,p)=>{
  const x=saved.unit==='usd'?btc*p/1e4:btc;
  return !x?'0':num(x,x<(saved.unit==='usd'?100:10)?1:0);
 };
 // Offers red, bids green, spot darker than futures. One market can be singled out.
 const theme=globalThis.theme115,hue=c=>theme?.now(c)??c;
 const tints={ask:{spot:'#e795b0',perp:'#f6cfdb'},bid:{spot:'#7cc7b1',perp:'#c3e8dd'}},rgb={ask:'182,31,80',bid:'0,116,95'};
 // The bars are pale so that they stay behind the figures. On black the same
 // step would hardly show.
 const dusk={ask:{spot:'#b04468',perp:'#6d2f45'},bid:{spot:'#2b8f73',perp:'#1d5847'}},tint=(side,j)=>(theme?.dark?dusk:tints)[side][group(markets[j])];
 function strip(x,k,most){
  const out=[];let at=0;
  for(const [side,cells] of [[k?'ask':'bid',x.cells],[k?'bid':'ask',x.wrong]])cells.forEach((q,j)=>{
   if(!q)return;
   const w=100*q/most,c=hot==null?tint(side,j):hue(hot===j?`rgb(${rgb[side]})`:'#e9eef3');
   out.push(`${c} ${at.toFixed(2)}% calc(${(at+w).toFixed(2)}% - 1px)`,`transparent 0 ${(at+w).toFixed(2)}%`);at+=w;
  });
  return out.length?`linear-gradient(90deg,${out.join()},transparent 0)`:'';
 }
 function paint(){
  const r=axis;
  if(!r||!markets.length)return;
  const top=at,from=Math.max(0,Math.floor(top/ROW)-OVER),to=Math.min(2*r.n,Math.ceil((top+room)/ROW)+OVER);
  // A row keeps its element for as long as it is in sight, whatever the middle does.
  const slots=Math.max(lines.length,to-from+3);
  while(lines.length<slots)lines.push(line());
  const rows=[],wide=saved.look==='apart';
  for(let v=from;v<=to;v++)if(v!==r.n){const k=v<r.n?1:0,i=k?r.n-1-v:v-r.n-1;rows.push({v,k,i,at:k?r.first[1]+i:r.first[0]-i,...r.row(k,i)})}
  const most=Math.max(...rows.map(x=>x.btc+x.other),1e-9),peak=Math.max(...rows.flatMap(x=>x.cells.map((c,j)=>(c||0)+x.wrong[j])),1e-9);
  const edge=[0,1].map(k=>r.find(r.mid*(1+(k?1:-1)*saved.reach))[1]),full=Math.max(...rows.map(x=>x.total),1e-9),within=num(saved.reach*100,2)+'% 内',used=new Set(),digits=saved.step<1?1:0;
  for(const x of rows){
   const slot=(x.at%slots+slots)%slots,n=lines[slot],side=x.k?'ask':'bid',half=x.i===edge[x.k];used.add(slot);n.at=x.at;
   style(n.el,'transform',`translateY(${x.v*ROW}px)`);style(n.el,'visibility','visible');
   as(n.el,'b112-row b112-'+side+(half?' b112-half':'')+(pin===x.at?' b112-pin':''));
   put(n.price,num(x.price,digits));put(n.btc,x.cells.every(c=>c===null)?'—':(x.thin.includes(true)?'≥ ':'')+amount(x.btc,x.price));put(n.total,(x.part?'≥ ':'')+amount(x.total,x.price));
   // How much has added up belongs to its own figure. Next to the shares it would
   // look like orders in rows where nothing is known.
   style(n.total,'background',`linear-gradient(90deg,${hue(x.k?'#fbe6ec':'#e0f2ec')} ${(100*x.total/full).toFixed(1)}%,transparent 0)`);
   if(!wide)style(n.fill,'background',strip(x,x.k,most));
   put(n.edge,half?within:'');mark(n.mark,marks.get(x.at));
   n.cells.forEach((c,j)=>{
    const q=x.cells[j],other=x.wrong[j],live=views[j],thin=x.thin[j]&&q>=other,mine=other>(q||0)?other:q,tone=other>(q||0)?(x.k?'bid':'ask'):side,none=mine===null;
    put(c,none?(!live?'':x.i===r.known[j][x.k]?'没有数据':'—'):(thin?'≥':'')+amount(mine,x.price));
    as(c,'b112-venue'+(none&&live?' b112-none':thin?' b112-thin':!mine?' b112-zero':'')+(hot===j?' b112-hot':'')+(marks.get(x.at)?.some(o=>o.key===markets[j])?' b112-has':''));
    const part=mine?mine/peak:0;
    style(c,'background',!part||thin?'':wide?`linear-gradient(90deg,${tint(tone,j)} ${(100*part).toFixed(1)}%,transparent 0)`:hue(`rgba(${rgb[tone]},${(Math.round(25*part)/50).toFixed(2)})`));
   });
  }
  lines.forEach((n,i)=>{if(!used.has(i))style(n.el,'visibility','hidden')});
  back.hidden=follow;
  if(!follow)put(back,(top>spot(r.n)?'↑':'↓')+' 回到现价 '+num(r.mid));
 }
 let views=[],sync=[];
 // Rows are added and dropped as the middle moves. A reader who scrolled away
 // keeps the same prices in sight, but never against a scroll that is under way.
 function settle(now){
  if(size!==axis.n){size=axis.n;sheet.style.height=(2*size+1)*ROW+'px';middle.style.transform=`translateY(${size*ROW}px)`}
  if(owed&&!follow&&now-moved>150){move(at+owed*ROW);owed=0}
  if(follow){owed=0;const want=Math.round(spot(size));if(Math.abs(at-want)>1)move(want)}
 }
 let frame=0;
 scroll.addEventListener('scroll',()=>{
  // Sticky prices cost a layer each, so they only stick while they have to.
  scroll.classList.toggle('b112-aside',scroll.scrollLeft>0);
  if(!axis||Math.abs(scroll.scrollTop-lock)<=1)return;
  lock=-9;at=scroll.scrollTop;moved=Date.now();follow=Math.abs(at-spot(size))<ROW;
  frame||=requestAnimationFrame(()=>{frame=0;paint()});
 },{passive:true});
 back.onclick=()=>{follow=true;settle(Date.now());paint();scroll.focus({preventScroll:true})};
 function go(price){
  if(!axis)return;
  const [k,i]=axis.find(price),row=Math.min(size-1,i);
  follow=false;owed=0;move(Math.round(spot(k?size-1-row:size+1+row)));
  pin=k?axis.first[1]+row:axis.first[0]-row;slow=0;draw();
 }
 // A row that was clicked stays marked at its price, here and in the depth chart.
 sheet.onclick=e=>{
  const n=lines.find(n=>n.el.contains(e.target));
  if(n){pin=pin===n.at?null:n.at;slow=0;draw()}
 };
 function draw(){
  if(!active)return;
  const now=drawn=Date.now(),on=enabled();looks=new Map();
  status(on);
  if(paused)return put(note,'已暂停');
  views=on.map(key=>{const v=seen(key);return v&&{...v,name:label(key),key,group:group(key)}});
  const live=views.filter(Boolean),late=now-slow>=Math.max(200,4*cost);
  if(late){slow=now;sync=hedge112.groups(mates());tapeList(now,on)}
  if(!live.length){
   put(note,on.length?'正在连接交易所…':'至少选一个市场。');scroll.classList.add('b112-wait');
   // Another selection has nothing in common with what is still on the screen.
   if(on.join()!==markets.join()){skeleton(on);axis=null;follow=back.hidden=true}
   return;
  }
  scroll.classList.toggle('b112-wait',false);
  skeleton(on);
  const was=axis,rows=was&&was.step===saved.step?was.n:Math.ceil(live[0].mid*SPAN/saved.step);
  axis=book112.rungs(views,saved.step,rows);
  if(was&&was.step===axis.step)owed+=axis.first[1]-was.first[1];
  settle(now);
  if(late){
   marks=new Map();
   const list=walls();
   for(const w of list.rows){const [k,i]=axis.find(w.price),at=k?axis.first[1]+i:axis.first[0]-i;if(marks.has(at))marks.get(at).push(w);else marks.set(at,[w])}
   // Orders one program placed on several exchanges, for as long as they rest there.
   for(const g of sync)if(g.what==='order'&&now-g.seen<120000)for(const x of g.parts){
    const [k,i]=axis.find(x.price),at=k?axis.first[1]+i:axis.first[0]-i,here=marks.get(at)??[];
    if(here.some(w=>w.key===x.key&&w.side===x.side&&w.price===x.price)||!book112.holds(seen(x.key),x.side,x.price,x.btc))continue;
    marks.set(at,[...here,{...x,venue:label(x.key),since:x.t,label:'machine',said:g.kind==='opposite'?'疑似对冲':'几所同单',ground:proof(g)}]);
   }
   share(live);depth(live,list);
  }
  paint();
  const mids=g=>live.filter(v=>v.group===g).map(v=>v.mid),[s,p]=['spot','perp'].map(g=>book112.median(mids(g))),all=live.map(v=>v.mid);
  put(middle,'中间价 '+num(axis.mid,1)+(s&&p?'　合约比现货'+(p<s?'低 ':'高 ')+num(Math.abs(p-s),1)+' 美元':'')+(all.length>1?'　各所最多相差 '+num(Math.max(...all)-Math.min(...all),1)+' 美元':''));
  put(note,live.length<on.length?on.length+' 个市场里 '+live.length+' 个有行情':'行情一到就更新');
  hooks.drawn();
 }
 function share(live){
  const b=book112.balance(live,saved.reach),pct=num(saved.reach*100,2)+'%',mid=axis.mid;
  put(el('b112Share'),b.share==null?'—':num(100*b.share)+'%');
  put(el('b112ShareNote'),b.share==null?'没有市场看得到上下 '+pct:'上下 '+pct+' 内，买 '+wan(b.buy*mid)+'美元，卖 '+wan(b.sell*mid)+'美元'+(b.left.length?'。'+b.left.join('、')+'看不到这么远，没算':''));
  el('b112ShareBar').style.width=(100*(b.share??.5)).toFixed(1)+'%';
 }
 function mark(n,rows){
  let text='',tone='',title='';
  if(rows){
   const [a]=rows,[said,t,brief]=hooks.labels[a.label];
   text='◆ '+num(a.usd/1e4)+' 万 '+(a.hedge?'疑似对冲':a.said??(a.back?'后撤 '+a.back+' 次':brief??said))+' · '+hooks.span(Date.now()-a.since)+(rows.length>1?' +'+(rows.length-1):'');
   tone=a.label==='machine'?'machine':t;
   title=rows.map(x=>x.venue+' '+num(x.price,Number.isInteger(x.price)?0:2)+'，'+wan(x.usd)+'美元，挂了'+(x.old?'至少 ':' ')+hooks.span(Date.now()-x.since)+'，'+(x.said??(x.back?'后撤 '+x.back+' 次':hooks.labels[x.label][0]))+'，'+hooks.why(x)).join('\n');
  }
  put(n,text);
  if(n.tone!==tone)n.dataset.tone=n.tone=tone;
  if(n.tip!==title)n.title=n.tip=title;
 }
 for(const g of ['spot','perp']){
  const p=make(chips,'div',null,'b112-group');make(p,'b',names[g]);
  for(const key of keys.filter(k=>group(k)===g)){
   const b=make(p,'button');b.type='button';b.dataset.key=key;make(b,'i');make(b,'span',feeds112.venues[key].name);make(b,'small');
   b.onclick=()=>pick(saved.off.includes(key)?saved.off.filter(k=>k!==key):[...saved.off,key]);
  }
 }
 function pick(off){saved.off=off;keep();shape='';slow=foundAt=0;tick();draw();hooks.drawn()}
 const sets={all:()=>[],spot:()=>keys.filter(k=>group(k)==='perp'),perp:()=>keys.filter(k=>group(k)==='spot'),flip:()=>enabled()};
 for(const b of el('b112Sets').children)b.onclick=()=>pick(sets[b.dataset.set]());
 const state=(key,on)=>{const v=seen(key);return !on.includes(key)?'off':v?v.quiet>2500?'slow':'live':open.get(key)?.failed()?'down':'wait'};
 function status(on){
  for(const b of el('b112Sets').children)if(b.dataset.set!=='flip')b.setAttribute('aria-pressed',String(String(sets[b.dataset.set]())===String(keys.filter(k=>!on.includes(k)))));
  for(const b of chips.querySelectorAll('button')){
   const key=b.dataset.key,now=state(key,on);
   if(b.dataset.state!==now)b.dataset.state=now;
   b.setAttribute('aria-pressed',String(now!=='off'));
   put(b.children[2],now==='slow'?num(seen(key).quiet/1000)+' 秒没更新':now==='down'?'连不上':now==='wait'?'连接中':'');
  }
 }
 // What makes a group look like one program: who, where, how far apart.
 const proof=g=>g.parts.map(x=>label(x.key)+' '+num(x.price,Number.isInteger(x.price)?0:1)+(g.what==='trade'?' 主动':' 挂')+(x.side==='buy'?'买':'卖')).join('，')+'，前后 '+num(g.gap)+' 毫秒，数量'+(g.off?'相差 '+num(g.off*100,2)+'%':'完全一样');
 const title=g=>{
  const way=g.parts[0].side==='buy'?'买':'卖',trade=g.what==='trade';
  return g.kind==='opposite'?'疑似对冲'+(trade?'成交':'挂单'):g.kind==='quote'?'几所同时两边挂':'几所同时'+(trade?'主动'+way:'挂'+way+'单');
 };
 function machines(){
  const same=sync.filter(g=>g.kind!=='opposite'),against=sync.filter(g=>g.kind==='opposite'),by=a=>'成交 '+a.filter(g=>g.what==='trade').length+' 组，挂单 '+a.filter(g=>g.what==='order').length+' 组';
  // Which exchanges act together is learned from half an hour. Until then two pages
  // opened at different times may count differently, so the figure says so.
  const early=twins.age<300000,young=twins.age<1740000,seenFor='已看 '+hooks.span(Math.max(1000,twins.age));
  const half=young?'。'+seenFor+'，满 30 分钟才稳定':'';
  const tell=(id,a,none,rest)=>{
   put(el(id),early?'积累中':a.length?(young?'约 ':'')+a.length+' 组':none);
   put(el(id+'Note'),early?seenFor+'，至少要 5 分钟':(a.length?by(a):rest)+half);
  };
  const all=['trade','order'].map(k=>twins.chance[k]?.opposite).filter(Boolean),n=book112.sum(all.map(x=>x.n)),luck=book112.sum(all.map(x=>x.luck));
  tell('b112Sync',same,'0 组','没有明显多于碰巧的');
  tell('b112Hedge',against,'没认出来','反向同量 '+n+' 组，只靠碰巧也会有约 '+num(luck,luck<10?1:0)+' 组');
 }
 let kind='all';
 for(const b of el('b112Kinds').children)b.onclick=()=>{
  kind=b.dataset.kind;for(const x of el('b112Kinds').children)x.setAttribute('aria-pressed',String(x===b));slow=0;draw();
 };
 function tapeList(now,on){
  const mine=g=>{const a=on.filter(k=>!g||group(k)===g);return x=>a.includes(x)};
  const t=tape.read(now,saved.min,mine());
  const tone=x=>x>0?'o112-up':x<0?'o112-down':'',both=['spot','perp'].every(g=>on.some(k=>group(k)===g));
  const parts=both?['spot','perp'].map(g=>[names[g],tape.read(now,saved.min,mine(g))]):[];
  for(const [id,key] of [['b112Net1','net1'],['b112Net5','net5']]){
   put(el(id),sign(t[key]));el(id).className=tone(t[key]);
   put(el(id+'By'),parts.map(([name,x])=>name+' '+sign(x[key])).join('\n'));
  }
  put(el('b112Net1Name'),'近 1 分钟净主动买入'+gap(now,on,60000));put(el('b112Net5Name'),'近 5 分钟净主动买入'+gap(now,on,300000));
  // The page was here before, so this is not a page that was only just opened.
  const broken=since(on).some(x=>x.t>first.get(x.key)&&now-x.t<295000);
  el('b112Gap').hidden=!broken;
  if(broken)put(el('b112Gap'),'行情断开过，'+gap(now,on,300000).slice(1,-1)+'是连着的。断开时的成交、强平和同单没有补，近 5 分钟的数会偏少。');
  el('b112Forced').hidden=!on.some(k=>group(k)==='perp');
  put(el('b112Long'),wan(t.long));put(el('b112Short'),wan(t.short));
  const clock=x=>new Date(x+28800000).toISOString().slice(11,19),price=x=>num(x,Number.isInteger(x)?0:1);
  const rows=[
   ...kind==='all'||kind==='trade'?t.big.map(x=>({t:x.t,cls:x.k?'up':'down',what:x.k?'主动买':'主动卖',...x})):[],
   ...kind==='all'||kind==='force'?t.forced.filter(x=>kind==='force'||x.usd>=saved.min).map(x=>({cls:x.side==='short'?'up':'down',what:x.side==='long'?'多单强平':'空单强平',...x})):[],
   ...kind==='all'||kind==='wall'?t.walls.map(x=>({cls:x.side==='buy'?'up':'down',what:(x.side==='buy'?'买单':'卖单')+hooks.results[x.verdict][0],p:x.price,...x})):[]
   ,...sync.filter(g=>kind==='pair'||kind==='all'&&g.kind==='opposite').map(g=>({t:g.t,cls:g.kind==='same'?g.parts[0].side==='buy'?'up':'down':'both',what:title(g),usd:g.parts[0].usd,btc:g.parts[0].btc,ids:g.parts.length,said:proof(g)}))
  ].sort((a,b)=>b.t-a.t).slice(0,60);
  machines();
  const key=rows.map(x=>[x.t,x.key,x.usd|0,x.ids].join()).join('|');
  if(list.dataset.key===key)return;
  list.dataset.key=key;list.replaceChildren();
  if(!rows.length)return void make(list,'li',kind==='force'?'还没收到强平。':kind==='pair'?'还没有几所同时、同量的记录。刚打开时要先积累几分钟，才分得出是不是碰巧。':'还没有达到门槛的记录。','o112-note');
  for(const x of rows){
   const li=make(list,'li');
   make(li,'time',clock(x.t));make(li,'b',x.what,'o112-'+x.cls);
   if(x.said){make(li,'span',num(x.btc,3)+' BTC');make(li,'span',wan(x.usd));make(li,'p',x.said);continue}
   make(li,'span',price(x.p));make(li,'span',wan(x.usd));make(li,'small',label(x.key).replace(/^(Coinbase|Kraken|Upbit|Hyperliquid) .*/,'$1'));
  }
 }
 // The depth chart stands upright, prices run the same way as in the ladder.
 const W=100,H=1000,ns='http://www.w3.org/2000/svg';
 const svg=(p,tag,a)=>{const n=document.createElementNS(ns,tag);for(const k in a)n.setAttribute(k,a[k]);p.appendChild(n);return n};
 let art;
 const zoom=x=>{saved.range=+Math.min(SPAN,Math.max(.0025,x)).toFixed(4);keep();span();slow=0;draw()};
 function depth(live,found){
  const mid=axis.mid,range=saved.range,c=book112.curve(live,range,120),n=c.buy.length-1,top=Math.max(c.buy[n],c.sell[n],1e-9)*1.08;
  const y=i=>H/2-i/n*H/2,x=v=>v/top*W,place=price=>50-50*(price/mid-1)/range;
  if(!art){
   const tags=make(el('b112Plot'),'div',null,'b112-tags');
   art={bid:svg(plot,'path',{class:'b112-bidarea'}),ask:svg(plot,'path',{class:'b112-askarea'}),
    lines:[0,1].map(()=>svg(plot,'line',{class:'b112-cross',x1:0,x2:W})),tags,seen:make(tags,'i',null,'b112-window'),pin:make(tags,'i',null,'b112-pinned'),
    ticks:[1,.5,0,-.5,-1].map(f=>{const t=make(tags,'span');t.style.top=50-50*f+'%';return [f,t]}),walls:[0,1].map(()=>{const b=make(tags,'button');b.type='button';return b})};
   const at=e=>{const r=plot.getBoundingClientRect();return 1-2*(e.clientY-r.top)/r.height};
   plot.onpointermove=e=>{hover=Math.abs(at(e));slow=0;soon()};
   plot.onpointerleave=()=>{hover=null;slow=0;soon()};
   plot.onclick=e=>go(axis.mid*(1+at(e)*saved.range));
   plot.ondblclick=()=>zoom(.02);
   plot.addEventListener('wheel',e=>{if(!e.deltaY)return;e.preventDefault();zoom(saved.range*(e.deltaY>0?1.15:1/1.15))},{passive:false});
  }
  const area=(a,s,end)=>'M0,'+y(0)+a.slice(0,end+1).map((v,i)=>'L'+x(v).toFixed(1)+','+y(s*i).toFixed(1)).join('')+'L0,'+y(s*end)+'Z';
  art.bid.setAttribute('d',area(c.buy,-1,c.seen[0]));art.ask.setAttribute('d',area(c.sell,1,c.seen[1]));
  for(const [f,t] of art.ticks)put(t,num(mid*(1+f*range)));
  // What the ladder shows now, the marked row, and the largest order on either
  // side that does not come from a machine.
  const line=(node,price)=>{const p=place(price);node.hidden=!(p>=0&&p<=100);if(!node.hidden)style(node,'top',p.toFixed(2)+'%')};
  const price=v=>(v<size?axis.first[1]+size-1-v:axis.first[0]-(v-size-1))*axis.step;
  const [a,b]=[at/ROW,(at+room)/ROW].map(v=>Math.max(0,Math.min(100,place(price(v)))));
  style(art.seen,'top',a.toFixed(2)+'%');style(art.seen,'height',Math.max(.4,b-a).toFixed(2)+'%');
  if(pin==null)art.pin.hidden=true;else line(art.pin,pin*axis.step);
  ['sell','buy'].forEach((side,i)=>{
   const node=art.walls[i],w=found.rows.find(w=>w.side===side&&w.label!=='machine'&&Math.abs(w.price/mid-1)<=range);
   node.hidden=!w;
   if(!w)return;
   line(node,w.price);put(node,'◆ '+num(w.usd/1e4)+' 万');node.dataset.side=side;node.onclick=()=>go(w.price);
   node.title=(side==='buy'?'最大买单 ':'最大卖单 ')+w.venue+' '+num(w.price);
  });
  const i=hover==null?n:Math.max(1,Math.min(n,Math.round(hover*n))),d=i/n*range;
  art.lines.forEach((l,k)=>{const at=y(k?i:-i);l.setAttribute('y1',at);l.setAttribute('y2',at);l.style.display=hover==null?'none':''});
  put(hint,'离中间价 '+num(d*100,2)+'% 以内：买单 '+wan(c.buy[i]*mid)+'美元（到 '+num(mid*(1-d))+'），卖单 '+wan(c.sell[i]*mid)+'美元（到 '+num(mid*(1+d))+'）'+
   (c.short.length?'。看不到这么远的：'+c.short.map(([name,r])=>name+' '+num(r*100,2)+'%').join('，')+'，再往外的没有算进去':''));
  for(const [j,k] of markets.entries()){const v=views[j],l=v&&book112.layerFor(v,saved.step),near=v&&l&&Math.min(1-l.lo/v.mid,l.hi/v.mid-1);put(heads[j].far,near==null?'':near>=SPAN?'±25%':'±'+num(near*100,near<.01?2:1)+'%'+(l.loose?'＋':''))}
 }
 const whole=el('b112Full');
 whole.hidden=!document.fullscreenEnabled;
 whole.onclick=()=>document.fullscreenElement?document.exitFullscreen():box.requestFullscreen().catch(()=>{});
 document.addEventListener('fullscreenchange',()=>put(whole,document.fullscreenElement===box?'退出全屏':'全屏'));
 // On a phone the settings would fill the first screen, so they fold away.
 const more=el('b112More');
 more.onclick=()=>{const on=box.classList.toggle('b112-open');put(more,on?'收起':'设置');more.setAttribute('aria-expanded',String(on))};
 // What one market's book holds in every ten dollars. Upbit's market in dollars takes
 // part, as in the snapshots, because its market in won ends close to the price.
 const tens=key=>{const f=open.get(key);return live115.steps(key==='spot:upbit'?f?.beside():f?.view())};
 const counted=on=>on.map(key=>({key,name:feeds112.venues[key].name,x:tens(key)})).filter(b=>b.x);
 // The spot markets make the table of the picture, futures only if no spot is chosen.
 const table=on=>{const spot=on.filter(k=>group(k)==='spot');return spot.length?spot:on};
 // A look at them every five seconds, so that there is something to compare with.
 const EVERY=5000,BACK=60000,LEAST=10000,FORCES=['perp:binance','perp:okx','perp:bybit'];let past=[];
 function remember(now,on){
  if(past.length&&now-past.at(-1).at<EVERY)return;
  past=past.filter(x=>now-x.at<=BACK+3*EVERY);past.push({at:now,books:counted(table(on))});
 }
 // One moment for a picture or a report, read in one go. Nothing in it changes later,
 // so whatever is made from it belongs together. While the page is paused it is the
 // moment that is on the screen.
 let still=null;
 function shot(){
  if(paused)return still;
  if(!active)return null;
  slow=foundAt=0;draw();
  if(!views.some(Boolean))return null;
  const on=markets,read=facts(),now=read.now,said=id=>el(id).textContent,books=counted(table(on)),used=new Set(books.map(b=>b.key));
  if(!books.length)return null;
  // A minute back is what to compare with. A market that was missing then counts as much
  // as a quarter of a minute off.
  const lost=x=>books.filter(b=>!x.books.some(o=>o.key===b.key)).length,off=x=>Math.abs(now-BACK-x.at)+BACK/4*lost(x);
  const before=past.filter(x=>now-x.at>=LEAST&&lost(x)<books.length).sort((a,b)=>off(a)-off(b))[0]??null;
  const tag=w=>{const [name,,brief]=hooks.labels[w.label];return w.hedge?'疑似对冲':w.label==='known'?'已知地址':brief??name};
  // What the page has not watched for long enough to say it itself.
  const all=since(on),short=span=>!all.length||most(all.filter(x=>now-x.t<span-5000),all),forces=on.filter(k=>FORCES.includes(k));
  const lacks={books:!before||off(before)>BACK/4||table(on).some(k=>!used.has(k)),net1:short(60000),net5:short(300000),
   forced:forces.some(k=>!all.some(x=>x.key===k&&now-x.t>=295000)),twins:twins.age<300000};
  const s={at:now,books,before,venues:on.map((key,j)=>({key,group:group(key),name:feeds112.venues[key].name,used:table(on).includes(key)?used.has(key):!!views[j]})),
   orders:read.rows.filter(w=>w.label!=='machine').map(w=>({key:w.key,venue:w.venue,side:w.side,price:w.price,usd:w.usd,bps:w.bps,tag:tag(w),age:(w.old?'≥ ':'')+hooks.span(Math.max(1000,now-w.since))})),
   lacks,forces,watched:hooks.span(Math.max(1000,intact(now,on))),
   said:{share:['买盘占比（上下 '+num(saved.reach*100,2)+'%）',said('b112Share')],net1:[said('b112Net1Name'),said('b112Net1')],net5:[said('b112Net5Name'),said('b112Net5')],
    // Hyperliquid does not publish any, so alone it says nothing about them.
    forced:forces.length?['近 5 分钟强平','多 '+said('b112Long')+'　空 '+said('b112Short')]:null,twins:['近 5 分钟几所同时同量',said('b112Sync')],hedge:['近 5 分钟疑似对冲',said('b112Hedge')]},facts:read};
  return {...s,...figures(s)};
 }
 // The six figures under the table. A window that is not full is never shown as if it
 // were: what was recorded elsewhere stands in and says what it covers.
 function figures(s,flow=null,forced=null){
  const {lacks,said}=s,clock=t=>new Date(t+28800000).toISOString().slice(11,16),until=(name,n)=>[name+'（已看 '+s.watched+'，满 '+n+' 分钟才有）','积累中'],only='（只算 Binance 现货）';
  const names=ids=>ids.map(id=>feeds112.venues['perp:'+id].name).join('、'),more=x=>(Math.abs(x)<500?'':x>0?'+':'−')+wan(Math.abs(x));
  const net1=!lacks.net1?said.net1:flow?['近 1 分钟净主动买入'+only,sign(flow.net1)]:until('近 1 分钟净主动买入',1);
  const net5=!lacks.net5?said.net5:flow?['近 5 分钟净主动买入'+only,sign(flow.net5)]:until('近 5 分钟净主动买入',5);
  const force=!said.forced||!lacks.forced?said.forced:forced?['近 5 分钟强平（'+clock(forced.from)+' 到 '+clock(forced.to)+(forced.lost.length?'，不含 '+names(forced.lost):'')+(forced.gap?'，缺 '+forced.gap+' 秒':'')+'）','多 '+wan(forced.long)+'　空 '+wan(forced.short)]:until('近 5 分钟强平',5);
  // Which exchanges act together can only be seen live. Until then its two places tell
  // something about the same minutes that is known.
  const turn=lacks.twins?shot116.turned(shot116.board(s)):null;
  const two=!lacks.twins?[said.twins,said.hedge]:[turn?['图内挂单增减','买 '+more(turn.buy)+'　卖 '+more(turn.sell)]:until('近 5 分钟几所同时同量',5),
   flow?['近 5 分钟涨跌（Binance 现货）',(flow.turn>=.00005?'+':flow.turn<=-.00005?'−':'')+num(Math.abs(flow.turn)*100,2)+'%']:until('近 5 分钟疑似对冲',5)];
  return {stats:[said.share,net1,net5,force,...two].filter(Boolean),aside:turn||flow&&lacks.twins?'几所同时同量、疑似对冲要开页满 5 分钟':null};
 }
 // The same moment with what the page has missed: the books of a minute earlier, the
 // last snapshot of a market that has not answered yet, and the minutes before.
 function complete(s,{frames,forced,flow}){
  const near=past116.recent(frames??[],s.at),missing=table(s.venues.map(v=>v.key)).filter(k=>!s.books.some(b=>b.key===k));
  const late=missing.map(k=>near.findLast(f=>f.books.some(b=>b.key===k))?.books.find(b=>b.key===k)).filter(Boolean),books=[...s.books,...late].sort((a,b)=>keys.indexOf(a.key)-keys.indexOf(b.key));
  const lost=x=>books.filter(b=>!x.books.some(o=>o.key===b.key)).length,off=x=>Math.abs(s.at-BACK-x.at)+BACK/4*lost(x);
  let before=[...near,s.before].filter(x=>x&&s.at-x.at>=LEAST).sort((a,b)=>off(a)-off(b))[0]??null;
  // A snapshot can only be compared with an older one.
  if(before)before={...before,books:before.books.filter(b=>!late.some(l=>l.key===b.key&&l.at-before.at<LEAST))};
  const done={...s,books,before,venues:s.venues.map(v=>({...v,used:v.used||late.some(b=>b.key===v.key)}))};
  return {...done,...figures(done,flow,forced)};
 }
 // A moment that is fit to be shown to others, also right after the page was opened.
 const WAIT=5000,rest=ms=>new Promise(done=>setTimeout(done,ms));
 async function take(tell=()=>{}){
  const answered=()=>enabled().every(k=>open.get(k)?.view()&&(!table(enabled()).includes(k)||tens(k)));
  while(active&&!paused&&Date.now()-shown<WAIT&&!answered()){tell('交易所还在连接，最多等 '+WAIT/1000+' 秒…');await rest(200)}
  let s=shot();
  if(!s||!Object.values(s.lacks).some(Boolean))return s;
  tell('正在补前几分钟的数据…');
  const none=()=>null,{lacks}=s,[kept,flow]=await Promise.all([lacks.books||lacks.forced?Promise.resolve(hooks.past?.(s.at,lacks,s.forces)).catch(none):null,
   (lacks.net1||lacks.net5||lacks.twins)&&s.venues.some(v=>v.key==='spot:binance')?past116.flow(s.at).catch(none):null]),more={...kept,flow};
  let done=complete(s,more);
  // Without a record the page needs ten seconds of its own to have something to compare.
  for(let i=0;!done.before&&!paused&&active&&i<15;i++){
   tell('前一分钟的快照没读到，先攒 '+LEAST/1000+' 秒再比…');await rest(1000);
   s=shot();if(!s)break;
   done=complete(s,more);
  }
  return done;
 }
 el('b112Pause').onclick=()=>{if(!paused)still=shot();paused=!paused;put(el('b112Pause'),paused?'继续':'暂停');el('b112Pause').setAttribute('aria-pressed',String(paused));slow=0;draw()};
 theme?.on(()=>{if(active){slow=0;draw()}});
 return {
  walls,pairs,facts,shot,take,mid,
  bands:()=>[...open].flatMap(([key,f])=>f.bands().map(w=>[key,w])),
  amount:(key,k,p)=>open.get(key)?.amount(k,p)??null,quiet:(key,either)=>open.get(key)?.quiet(either)??null,
  // keys: a list of markets, or a function that tells which ones are wanted by now.
  lend(keys,changed){
   const guest={get keys(){return typeof keys==='function'?keys():keys},changed,on:false};guests.push(guest);
   return {read:key=>open.get(key)??null,want(on){
    if(guest.on===on)return;
    guest.on=on;if(on){ticker??=setInterval(tick,200);tick()}
   }};
  },
  groups:()=>['spot','perp'].filter(g=>enabled().some(k=>group(k)===g)),
  show(on){
   active=on;box.hidden=!on;
   clearInterval(painter);painter=null;
   if(!on)return;
   shown=Date.now();
   follow=true;slow=0;ticker??=setInterval(tick,200);tick();draw();
   // The clock parts, such as ages and net flow, move on even when nothing arrives.
   painter=setInterval(()=>{if(!resting()&&Date.now()-drawn>=500)draw()},500);
  }};
}
