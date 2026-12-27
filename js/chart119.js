// Candles of Binance spot with a band for every large wall, from the moment it was
// put up to the moment it was gone. The walls and what became of them come from
// bands119. What the page sees itself is drawn at once, what happened before it was
// opened comes from the collector. Nothing is filled in where nobody was watching.
// How much stands at a price is asked of the live book every time it is drawn.
const chart119=(()=>{
const QUIET=2500;                // ms without a word from an exchange before the chart says so
const FRESH=15000;               // ms that a wall which is gone is shown in any case
const MIN=60000,STEPS={m1:MIN,m5:5*MIN,m15:15*MIN,h1:60*MIN,h4:240*MIN};
const NAMES={m1:'1m',m5:'5m',m15:'15m',h1:'1h',h4:'4h'};
const usd=w=>w.q*w.p;
const clean=x=>Number.isFinite(x);
// One row of the exchange: [open time, open, high, low, close, ...].
function candles(rows){
 if(!Array.isArray(rows))throw Error('candles');
 const out=rows.map(r=>({t:+r[0],o:+r[1],h:+r[2],l:+r[3],c:+r[4]}));
 if(out.some((x,i)=>!Object.values(x).every(clean)||x.l>Math.min(x.o,x.c)||x.h<Math.max(x.o,x.c)||x.l<1000||i&&x.t<=out[i-1].t))throw Error('candles');
 return out;
}
// A trade moves the last candle, or opens the next one.
function touch(list,step,p,t){
 const last=list.at(-1),at=t-t%step;
 if(!last||at<last.t)return;
 if(at>last.t){list.push({t:at,o:p,h:p,l:p,c:p});return}
 last.c=p;if(p>last.h)last.h=p;if(p<last.l)last.l=p;
}
// The same wall seen by the collector and by the page is one wall: it has watched for
// longer, the page knows better how things stand right now.
function join(old,own){
 const by=new Map();
 for(const w of old){const k=w.m+w.k+w.p;if(by.has(k))by.get(k).push(w);else by.set(k,[w])}
 const out=new Set(old);
 for(const w of own){
  const x=by.get(w.m+w.k+w.p)?.find(o=>o.f<=(w.t||Infinity)&&(o.t||Infinity)>=w.f);
  if(!x){out.add(w);continue}
  if(x.t&&!(w.t===0||w.t>x.t))continue;
  out.delete(x);
  out.add({...x,at:w.at??0,t:w.t,y:w.y,q:Math.max(x.q,w.q),n:Math.max(x.n,w.n),e:Math.max(x.e,w.e),b:Math.max(x.b,w.b),a:Math.max(x.a,w.a),to:w.to,
   c:x.c??w.c,path:x.path.length>=w.path.length?x.path:w.path,
   s:[...x.s.filter(s=>s[0]<w.f),...w.s.map((s,i)=>i||!x.s.some(o=>o[0]<w.f)?s:[w.f,s[1],0])],v:[...x.v.filter(v=>v<w.f),...w.v]});
 }
 return [...out];
}
// Those that stand, as things are at this moment. amount(wall) is what the live book
// has at that price, or null for one it does not reach. Then the last word is the
// collector's, for ten minutes. seen remembers what was found the last time.
function stand(rows,amount,seen,now){
 return rows.map(w=>{
  const id=w.m+w.k+w.p+w.f,q=amount(w),was=seen.get(id);
  if(q==null)return w.at&&now-w.at>600000?{...w,t:w.at,y:'lost'}:w;
  if(q>=.3*w.q){if(was!==0)seen.set(id,0);return {...w,l:q}}
  // It is gone. The cause follows once the trades are in.
  const t=was||(was===0||!w.at?now:Math.max(w.at,w.f));
  if(!was)seen.set(id,t);
  return {...w,t,y:null};
 });
}
// Walls that moved belong together. A short stop on the way counts as long as all of
// them together, so one that keeps stepping back is not lost for being restless.
// Those that have not stood for long enough yet carry new. What was simply taken off is
// left out after a moment unless gone is set: what stands, what was eaten and what
// stepped back is what the picture is about.
function pick(rows,{min,life,off=[],gone=false},now){
 const span=new Map();
 for(const w of rows)if(w.c&&!w.a){const s=span.get(w.c)??[Infinity,0,0];span.set(w.c,[Math.min(s[0],w.f),Math.max(s[1],w.t||now),Math.max(s[2],w.b)])}
 return rows.flatMap(w=>{
  if(usd(w)<min||off.includes(w.m))return [];
  const s=w.b||w.c&&!w.a&&span.get(w.c)?.[2]?span.get(w.c):null;
  if(!gone&&w.t&&now-w.t>FRESH&&w.y!=='eaten'&&!(s&&!w.a))return [];
  if((s?s[1]-s[0]:(w.t||now)-w.f)>=life)return [w];
  return !w.t||w.y===null||w.till>now?[{...w,new:true}]:[];
 });
}
// Binance alone to begin with, and two million up. The rest is a click away. Settings
// from before that had every market on without anybody having asked for it.
function settings(text,markets){
 const saved={v:2,step:'m5',min:2e6,life:600000,bars:180,tall:0,gone:false,off:markets.filter(k=>!k.endsWith(':binance'))};
 let x=null;try{x=JSON.parse(text)}catch{}
 for(const k in saved)if(x&&k!=='v'&&typeof x[k]===typeof saved[k]&&(k!=='off'||x.v===2&&Array.isArray(x.off)))saved[k]=x[k];
 if(x&&x.v!==2&&x.min===1e6)saved.min=2e6;
 if(!Object.hasOwn(STEPS,saved.step))saved.step='m5';
 return saved;
}
// What is left of a candle, so that something moves also while the price stands still.
function remains(ms){
 const s=Math.max(0,Math.ceil(ms/1000)),two=n=>String(n).padStart(2,'0'),h=Math.floor(s/3600);
 return (h?h+':':'')+two(Math.floor(s/60)%60)+':'+two(s%60);
}
return {STEPS,NAMES,FRESH,QUIET,remains,candles,touch,join,stand,pick,settings,usd};
})();

function initChart119(el,hooks){
 const box=el('c119'),area=el('c119Area'),canvas=el('c119Canvas'),tip=el('c119Tip'),note=el('c119Note'),chips=el('c119Venues'),list=el('c119List'),stepped=el('c119Back'),more=el('c119Gone');
 const {STEPS,NAMES,FRESH,QUIET,remains,usd}=chart119,W0=78,H0=24,EDGE=24,GUTTER=96,FADED=.32;
 const markets=Object.keys(feeds112.venues).filter(k=>!feeds112.venues[k].layers);
 const saved=chart119.settings((()=>{try{return localStorage.getItem('chart119')}catch{return null}})(),markets);
 const keep=()=>{try{localStorage.setItem('chart119',JSON.stringify(saved))}catch{}};
 const make=(p,tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;p?.appendChild(n);return n};
 const formats=[],num=(x,d=0)=>(formats[d]??=new Intl.NumberFormat('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})).format(x);
 const wan=x=>num(x/1e4,x<1e6?1:0)+' 万',price=x=>num(x,Number.isInteger(x)?0:1),clock=(t,from,to)=>new Date(t+28800000).toISOString().slice(from,to).replace('T',' ');
 const name=key=>feeds112.venues[key].name+' '+(key.startsWith('spot')?'现货':'合约');
 // One hue for each exchange, tested against each other for colour-blind readers.
 // Futures have the hue of their exchange with gaps in the line.
 const HUES={binance:['#da950b','#cc8f22'],coinbase:['#184da3','#2566d6'],okx:['#00a0a1','#0fa6ae'],bybit:['#8f4625','#b04a26'],kraken:['#ac77fa','#a981ff']};
 const DAY={ground:'#fff',ink:'#132d46',soft:'#536881',grid:'#e9eff5',up:'#7cc7b1',down:'#e795b0',blank:'#f4f7fa',mark:'#944a00'},NIGHT={ground:'#10151d',ink:'#e6ecf5',soft:'#94a3b8',grid:'#212a37',up:'#2b8f73',down:'#b04468',blank:'#171e28',mark:'#e8a565'};
 const dark=()=>!!globalThis.theme115?.dark,hue=key=>HUES[key.slice(5)][+dark()];
 // Nobody sees it in a tab in the background, or scrolled far away.
 const unseen=()=>!active||document.hidden||!!hooks.away?.();
 let active=false,data=[],loading=0,asked=0,fresh=0,failed=false,history=[],since=null,own=[],rows=[],partly=false,due=null,drawn=0,cost=0,joined=0,effort=0,over=[],standing=[],early=[],mouse=null,shift=0,hit=null,places=[],serial=0,timer=null;
 // got: the record as far as it was sent. all: also the small walls and those of days ago.
 let got=null,wide=false,busy=false,signs=[],sign=null;
 const seen=new Map(),small=globalThis.matchMedia?.('(max-width:860px)');
 const tick=()=>STEPS[saved.step];
 // Every wall in one shape, whoever saw it. One out of sight was seen at u.
 function mine(key,w){const {u,...x}=bands119.pack(key,w);return u?{...x,at:u}:x}
 // Both records are put together ten times a second at most, or less often if that takes
 // long. How much is there now is looked up for every picture.
 function live(){
  const now=Date.now();
  if(now-joined>=Math.max(100,40*effort)){
   const from=performance.now();
   own=own.filter(w=>w.till?now<w.till:now-w.t<86400000).slice(-6000);
   const walls=hooks.walls().map(([key,w])=>mine(key,w)),known=new Set(walls.map(w=>w.m+w.k+w.p));
   early=early.filter(w=>now-w.f<3000&&!known.has(w.m+w.k+w.p));
   const all=chart119.join(history,[...own,...walls,...early]);
   over=all.filter(w=>w.t);standing=all.filter(w=>!w.t);joined=now;effort=performance.now()-from;
   if(seen.size>4*standing.length+500){const ids=new Set(standing.map(w=>w.m+w.k+w.p+w.f));for(const id of seen.keys())if(!ids.has(id))seen.delete(id)}
  }
  rows=[...over,...chart119.stand(standing,w=>hooks.amount(w.m,w.k,w.p),seen,now)];
 }
 // The verdicts wait for the trades, so a wall is known to them half a second after it was
 // put up. It is drawn at once all the same.
 function placed(key,k,p,q,t){
  if(q*p<saved.min||saved.off.includes(key))return;
  early.push({m:key,k,p,q,f:t,t:0,y:null,g:hooks.gap(key),o:false,n:0,e:0,b:0,a:0,c:null,s:[[t,q,0]],v:[],path:[],to:null});joined=0;
 }
 // A short one is still shown for a moment, so that one sees what became of it.
 function ended(key,w){
  const x=mine(key,w),short=x.t-x.f<60000&&!x.b;
  if(!short||x.q*x.p>=saved.min)own.push(short?{...x,till:Date.now()+FRESH}:x);
  joined=0;
 }
 async function load(){
  const id=++serial;loading=Date.now();
  try{
   const r=await fetch('https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval='+NAMES[saved.step]+'&limit=1000',{credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)});
   if(!r.ok)throw Error();
   const x=chart119.candles(await r.json());
   if(id!==serial)return;
   data=x;fresh=Date.now();failed=false;
  }catch{if(id===serial)failed=true}
  soon();
 }
 // The page keeps its own walls too: the collector leaves out short ones and does not
 // follow every market. Those both have seen are joined.
 // Every few hours it is sent as a whole again, in case anything was missed.
 const whole=()=>saved.min<bands119.LARGE||(saved.bars+shift)*tick()>bands119.DAY;
 async function past(){
  const now=Date.now(),want=whole(),recent=!!got&&(got.all||!want)&&now-got.at<bands119.RECENT&&now-got.base<21600000,all=wide=recent?got.all:want;
  asked=now;busy=true;
  try{
   const x=await hooks.history?.(bands119.ask(all,recent)),v=x&&recent?bands119.add(got,x):x;
   if(v){
    got={...v,all,at:now,base:recent?got.base:now};
    history=[...v.rows,...v.alive];joined=0;since=v.since;partly=since!=null&&v.rows.some(w=>w.f<since-60000);
   }else if(x){got=null;asked=0}
  }catch{asked-=240000}
  busy=false;soon();
 }
 // Smaller walls or an earlier time are asked for at once, the rest every five minutes.
 const renew=()=>{if(!busy&&(Date.now()-asked>=300000||!wide&&whole()))void past()};
 // The price on the axis is the one of Binance spot. The others stand a little above or
 // below it, so a wall is moved by as much as its market was off when it was put up.
 const at=w=>w.p/(1+(w.g??hooks.gap(w.m)??0));
 function view(){
  const step=tick(),end=data.length-shift,shown=data.slice(Math.max(0,end-saved.bars),end);
  if(!shown.length)return null;
  const w=area.clientWidth,h=area.clientHeight,t0=shown[0].t,t1=shown[0].t+saved.bars*step,right=w-W0-(shift?0:GUTTER);
  let lo=Infinity,hi=0;for(const c of shown){if(c.l<lo)lo=c.l;if(c.h>hi)hi=c.h}
  // The candles with some room, or as far up and down as was asked for.
  const pad=Math.max(.5*(hi-lo),.004*hi),mid=shown.at(-1).c;
  if(saved.tall){lo=Math.min(lo-.02*(hi-lo),mid*(1-saved.tall));hi=Math.max(hi,mid*(1+saved.tall))}else{lo-=pad;hi+=pad}
  const x=t=>(t-t0)/(t1-t0)*right,y=p=>EDGE+(hi-p)/(hi-lo)*(h-H0-2*EDGE);
  return {w,h,t0,t1,right,edge:w-W0,lo,hi,x,y,step,shown,wide:right/saved.bars,now:Date.now()};
 }
 const thick=v=>Math.max(2,Math.min(11,1.3*Math.sqrt(v/1e6)+.8));
 function draw(){
  if(unseen())return;
  const begun=performance.now();
  renew();
  drawn=Date.now();live();status();paint();cost=.8*cost+.2*(performance.now()-begun);
 }
 function paint(){
  const v=view(),ratio=Math.min(3,globalThis.devicePixelRatio||1);
  if(!v||!v.w)return;
  if(canvas.width!==Math.round(v.w*ratio)||canvas.height!==Math.round(v.h*ratio)){canvas.width=Math.round(v.w*ratio);canvas.height=Math.round(v.h*ratio)}
  const g=canvas.getContext('2d'),c=dark()?NIGHT:DAY;
  g.setTransform(ratio,0,0,ratio,0,0);g.fillStyle=c.ground;g.fillRect(0,0,v.w,v.h);
  g.font='12px system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';g.textBaseline='middle';
  const bottom=v.h-H0;
  // Before anybody watched there is no saying whether there were walls. Nor is there
  // while that part of the record is still on its way.
  const lacks=got&&!got.all&&whole(),first=lacks?Math.max(since??0,saved.min<bands119.LARGE?hooks.since()??v.now:got.base-bands119.DAY):since??hooks.since();
  let said=null;
  if(first==null||first>v.t0){
   const x=first==null?v.right:Math.min(v.right,v.x(first));
   if(x>2){g.fillStyle=c.blank;g.fillRect(0,0,x,bottom);if(x>330)said=[lacks?busy?'更早的正在取':'更早的没取到，一分钟后再试':first==null?'还没有墙的记录':clock(first,5,16)+' 起才有'+(partly?'完整记录，之前只有 Binance 的一部分':'墙的记录'),x-4]}
  }
  // The scales.
  const unit=[10,20,25,50,100,200,250,500,1000,2000].find(u=>(v.hi-v.lo)/u<=Math.max(4,v.h/62))??5000;
  // No number of the scale under the plates of the last price and the pointer.
  const mark=v.y(data.at(-1).c),aim=mouse&&mouse.x<=v.edge?mouse.y:-99,taken=y=>y>mark-16&&y<mark+32||Math.abs(y-aim)<16;
  g.lineWidth=1;g.textAlign='left';
  for(let p=Math.ceil(v.lo/unit)*unit;p<v.hi;p+=unit){const y=Math.round(v.y(p))+.5;g.strokeStyle=c.grid;g.beginPath();g.moveTo(0,y);g.lineTo(v.edge,y);g.stroke();if(taken(y))continue;g.fillStyle=c.soft;g.fillText(num(p),v.edge+8,y)}
  const gap=[5,15,30,60,120,240,480,1440,2880,5760,11520].map(m=>m*MINUTE).find(m=>m/(v.t1-v.t0)*v.right>=84)??23040*MINUTE;
  g.textAlign='center';
  for(let t=Math.ceil((v.t0+28800000)/gap)*gap-28800000;t<=v.t1;t+=gap){
   const x=v.x(t);if(x<24||x>v.right-10)continue;
   g.strokeStyle=c.grid;g.beginPath();g.moveTo(Math.round(x)+.5,0);g.lineTo(Math.round(x)+.5,bottom);g.stroke();
   g.fillStyle=c.soft;g.fillText((t+28800000)%86400000?clock(t,11,16):clock(t,5,10),x,bottom+13);
  }
  // Candles stay pale, the walls are what this is about.
  const body=Math.max(1,Math.min(14,.68*v.wide));
  for(const k of v.shown){
   const x=v.x(k.t+v.step/2),up=k.c>=k.o;g.fillStyle=up?c.up:c.down;
   g.fillRect(x-.5,v.y(k.h),1,Math.max(1,v.y(k.l)-v.y(k.h)));
   g.fillRect(x-body/2,v.y(Math.max(k.o,k.c)),body,Math.max(1,Math.abs(v.y(k.o)-v.y(k.c))));
  }
  signs=moments(g,c,v,bottom);
  const all=chart119.pick(rows,saved,v.now).filter(w=>(w.t||v.now)>=v.t0&&w.f<=v.t1);
  places=[];const beyond=[[],[]];
  for(const w of all.sort((a,b)=>usd(a)-usd(b))){
   const y=v.y(at(w));
   if(y<EDGE-4||y>bottom-EDGE+4){if(!w.t&&!shift)beyond[+(y>EDGE)].push(w);continue}
   const x0=Math.max(0,v.x(w.f)),x1=w.t?v.x(w.t):v.x(v.now)+(shift?0:14);
   places.push({w,y,x0,x1:Math.max(x0+3,x1)});
  }
  lay(g,v,beyond[0].length>0);hit=find();sign=pointed();
  const family=hit&&(hit.w.c??hit.w),lit=p=>!hit||p===hit||family===p.w.c;
  g.save();g.beginPath();g.rect(0,0,v.edge,bottom);g.clip();
  // Where a wall that stepped back went on, at the moment it did. Part of the old one may
  // have stayed for longer.
  for(const p of places){
   const x=p.w.to?v.x(p.w.to[1]):-1;
   if(x<0)continue;
   const q=places.find(q=>q.w.m===p.w.m&&q.w.k===p.w.k&&q.w.p===p.w.to[0]&&Math.abs(q.w.f-p.w.to[1])<2000);
   if(!q||!(q.w.b&&!q.w.a)&&!(hit&&lit(p)))continue;
   g.globalAlpha=lit(p)?1:.18;g.strokeStyle=hue(p.w.m);g.lineWidth=1.5;g.setLineDash([2,2]);g.beginPath();g.moveTo(x,p.y);g.lineTo(x,q.y);g.stroke();g.setLineDash([]);
  }
  for(const p of places)band(g,c,v,p,lit(p));
  labels(g,c,v,places.filter(p=>!p.w.t&&!shift),lit);
  // What stands outside the picture, so that nobody takes the part shown for all there is.
  const note=(text,right,y)=>{const wide=g.measureText(text).width+12;
   g.fillStyle=c.ground;g.fillRect(right-wide-4,y-8,wide+4,16);g.fillStyle=c.soft;g.textAlign='right';g.fillText(text,right-8,y)};
  beyond.forEach((a,i)=>{
   if(!a.length)return;
   const w=a.at(-1);note((i?'↓ 下方':'↑ 上方')+'还有 '+a.length+' 堵，最大 '+wan(usd(w))+'在 '+num(at(w)),v.edge,i?bottom-9:11);
  });
  if(said)note(...said,bottom-29);
  flags(g,c);
  g.restore();
  last(g,c,v,bottom);
  if(mouse&&!sign)cross(g,c,v,bottom);
  tell(v);
  canvas.style.cursor=sign&&hooks.picked?'pointer':'';
  recent();
 }
 const MINUTE=60000;
 // Moments to point out, such as the release of a figure: {id,t,name,lines}. A page
 // without any passes no hook. One that is still ahead has a broken line.
 function moments(g,c,v,bottom){
  const out=[];
  for(const m of hooks.marks?.()??[]){
   const x=Math.round(v.x(m.t))+.5;
   if(x<0||x>v.edge)continue;
   g.strokeStyle=c.mark;g.lineWidth=1.5;g.setLineDash(m.t>v.now?[4,4]:[]);g.beginPath();g.moveTo(x,0);g.lineTo(x,bottom);g.stroke();
   out.push({m,x});
  }
  g.setLineDash([]);
  return out;
 }
 // Where their names go, in as many rows as it takes. Known before the pointer is looked at.
 function lay(g,v,taken){
  const ends=[];
  for(const s of signs){
   const wide=g.measureText(s.m.name).width+14,x=Math.max(2,Math.min(s.x-wide/2,v.edge-wide-2));
   let row=taken&&x+wide>v.edge-330?1:0;while(ends[row]>x-4)row++;
   ends[row]=x+wide;s.box=[x,3+21*row,wide,18];
  }
 }
 // On top of everything else.
 function flags(g,c){
  g.textAlign='center';g.lineWidth=1.2;
  for(const {m,box} of signs){
   g.fillStyle=c.ground;g.strokeStyle=c.mark;g.beginPath();g.roundRect(...box,3);g.fill();g.stroke();
   g.fillStyle=c.mark;g.fillText(m.name,box[0]+box[2]/2,box[1]+9.5);
  }
 }
 // The one the pointer is on: its name, or its line where there is no wall.
 function pointed(){
  if(!mouse)return null;
  const on=s=>mouse.x>=s.box[0]&&mouse.x<=s.box[0]+s.box[2]&&mouse.y>=s.box[1]&&mouse.y<=s.box[1]+s.box[3];
  return signs.find(on)??(hit?null:signs.find(s=>Math.abs(s.x-mouse.x)<=5)??null);
 }
 function band(g,c,v,p,on){
  const {w,y}=p,colour=hue(w.m);
  g.globalAlpha=!on?.12:w.t&&!w.new?hit===p?.7:w.y==='lost'?.2:FADED:1;g.fillStyle=colour;
  // Just put up: thin and dotted until it has stood for as long as was asked for.
  if(w.new)for(let x=p.x0;x<p.x1;x+=5)g.fillRect(x,y-1,Math.min(2.5,p.x1-x),2);
  // As thick as the wall was at the time, and as it is now.
  else w.s.forEach((s,i)=>{
   const end=i+1===w.s.length,a=Math.max(p.x0,v.x(s[0])),b=end?p.x1:v.x(w.s[i+1][0]),h=thick((end&&w.l||s[1])*w.p);
   if(b<=a)return;
   if(w.m.startsWith('perp'))for(let x=a;x<b;x+=7)g.fillRect(x,y-h/2,Math.min(5,b-x),h);
   else g.fillRect(a,y-h/2,b-a,h);
  });
  if(on)g.globalAlpha=w.t&&!w.new?hit===p?1:w.y==='eaten'?.8:.55:1;
  // The price came close.
  g.fillStyle=c.ink;
  for(const t of w.v){const x=v.x(t);if(x>=0)g.fillRect(x-.75,y-6,1.5,12)}
  // A large part went at once: it was taken away, or trades took it. Of a wall that is
  // gone only what became of it in the end is shown, until it is pointed at.
  if(!w.t||hit?.w===w)for(const [t,,kind] of w.s)if(kind&&t!==w.t){
   const x=v.x(t);if(x<0)continue;
   g.beginPath();g.moveTo(x-4.5,y-11);g.lineTo(x+4.5,y-11);g.lineTo(x,y-4);g.closePath();
   if(kind===2){g.fillStyle=colour;g.fill()}else{g.fillStyle=c.ground;g.fill();g.strokeStyle=colour;g.lineWidth=1.4;g.stroke()}
  }
  if(w.t&&w.y!=='lost'&&p.x1<=v.edge){
   g.beginPath();g.arc(p.x1,y,w.y==='eaten'||w.new||hit===p?4.5:3.2,0,7);
   g.fillStyle=w.y==='eaten'?colour:c.ground;g.fill();g.strokeStyle=w.y==='eaten'?c.ground:w.y?colour:c.soft;g.lineWidth=w.y==='eaten'?1:1.8;g.stroke();
  }
  // How often it has stepped back, next to where it stands now.
  if(w.b&&!w.a&&!w.to){
   const text=(w.k?'↑':'↓')+w.b;g.font='600 12px system-ui,sans-serif';const wide=g.measureText(text).width+8,x=Math.max(2,Math.min(p.x0-wide-3,v.edge-wide));
   g.fillStyle=colour;g.beginPath();g.roundRect(x,y-8,wide,16,4);g.fill();g.fillStyle='#fff';g.textAlign='center';g.fillText(text,x+wide/2,y+.5);
   g.font='12px system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
  }
  g.globalAlpha=1;
 }
 // What still stands is named at the end of its line, the largest first.
 function labels(g,c,v,live,lit){
  const used=[];g.textAlign='left';
  for(const p of [...live.filter(p=>p.w.new),...live.filter(p=>!p.w.new)].reverse()){
   if(used.some(y=>Math.abs(y-p.y)<15)||used.length>=24)continue;
   used.push(p.y);g.globalAlpha=lit(p)?1:.3;g.fillStyle=p.w.new?c.soft:c.ink;g.fillText(wan(left(p.w)*p.w.p),Math.min(p.x1+5,v.edge-62),p.y+.5);
  }
  g.globalAlpha=1;
 }
 function last(g,c,v,bottom){
  const k=data.at(-1);if(!k)return;
  const y=v.y(k.c);if(y<0||y>bottom)return;
  g.strokeStyle=c.soft;g.lineWidth=1;g.setLineDash([3,3]);g.beginPath();g.moveTo(0,Math.round(y)+.5);g.lineTo(v.edge,Math.round(y)+.5);g.stroke();g.setLineDash([]);
  // Below it how long the candle still runs, or since when Binance has said nothing.
  const still=quiet('spot:binance',true);
  plate(g,c,v.edge+2,y,num(k.c,2),still?dark()?'#475469':'#5b6b7f':k.c>=k.o?(dark()?'#2b8f73':'#00745f'):(dark()?'#b04468':'#b61f50'),still?(still>99?'99+':still)+' 秒没更新':remains(k.t+v.step-v.now));
 }
 function plate(g,c,x,y,text,ground,under){g.fillStyle=ground;g.beginPath();g.roundRect(x,y-9,W0-4,under?33:18,3);g.fill();g.fillStyle='#fff';g.textAlign='left';g.fillText(text,x+6,y+.5);if(under)g.fillText(under,x+6,y+15.5)}
 // Whole seconds without news of a book, or of either the book or the trades. 0 as long
 // as there is some.
 const quiet=(key,either)=>{const ms=hooks.quiet?.(key,either)??0;return ms>QUIET?Math.floor(ms/1000):0};
 function cross(g,c,v,bottom){
  if(mouse.x>v.edge||mouse.y>bottom)return;
  g.strokeStyle=c.soft;g.lineWidth=1;g.beginPath();g.moveTo(Math.round(mouse.x)+.5,0);g.lineTo(Math.round(mouse.x)+.5,bottom);g.moveTo(0,Math.round(mouse.y)+.5);g.lineTo(v.edge,Math.round(mouse.y)+.5);g.stroke();
  plate(g,c,v.edge+2,mouse.y,num(v.hi-(mouse.y-EDGE)/(v.h-H0-2*EDGE)*(v.hi-v.lo),1),dark()?'#475469':'#384f69');
 }
 function find(){
  if(!mouse)return null;
  const away=p=>Math.abs(p.y-mouse.y)+(mouse.x<p.x0?p.x0-mouse.x:mouse.x>p.x1?mouse.x-p.x1:0);
  let best=null;for(const p of places)if(away(p)<=9&&(!best||away(p)<away(best)))best=p;
  return best;
 }
 const span=hooks.span,left=w=>w.l??w.s.at(-1)[1],ends={eaten:'被成交吃掉',pulled:'撤走，没有成交对应',moved:'换价重挂',lost:'后来看不到了'};
 function words(w,now){
  const out=[name(w.m)+'　'+(w.k?'卖单 ':'买单 ')+price(w.p)],size=left(w);
  const off=at(w)-w.p;if(Math.abs(off)>=5)out.push('对齐到 Binance 现货价，画在 '+num(at(w)));
  if(!w.t)out.push('现在 '+wan(size*w.p)+'美元（'+num(size,1)+' BTC）'+(size<.95*w.q?'，最多时 '+wan(usd(w)):''));
  else out.push('最多 '+wan(usd(w))+'美元（'+num(w.q,1)+' BTC）');
  if(!w.t&&w.l==null&&w.at)out.push('离现价远，本页还没读到，'+clock(w.at,11,16)+' 的记录里还在');
  out.push(clock(w.f,5,16)+(w.o?' 之前':'')+' 挂出，'+(w.t?clock(w.t,11,16)+' 结束，':'还在，')+'挂了'+(w.o?'至少 ':' ')+span(Math.max(1000,(w.t||now)-w.f)));
  if(w.n)out.push('价格靠近过 '+w.n+' 次');
  if(w.e*w.p>=1e4)out.push('成交吃掉约 '+wan(w.e*w.p)+'美元');
  for(const s of w.s.filter(s=>s[2]&&s[0]!==w.t).slice(-2))out.push(clock(s[0],11,16)+' 突然少了一块，剩 '+wan(s[1]*w.p)+(s[2]===1?'（撤的）':'（成交的）'));
  if(w.b&&!w.a)out.push('后撤 '+w.b+' 次：'+route(w));
  if(w.a&&w.path.length>1)out.push('来回换过至少 '+w.path.length+' 次价，像跟着价格走的程序');
  if(w.t)out.push(w.y===null?'刚没了，正在核对是撤走还是成交':'结果：'+ends[w.y]+(w.y==='moved'&&w.to?'到 '+price(w.to[0]):''));
  return out;
 }
 function tell(v){
  if(!mouse||mouse.x>v.edge){tip.hidden=true;return}
  const k=v.shown.find(k=>mouse.x>=v.x(k.t)&&mouse.x<v.x(k.t+v.step)),lines=sign?sign.m.lines:hit?words(hit.w,v.now):k?[clock(k.t,5,16),'开 '+num(k.o,1)+'　高 '+num(k.h,1),'低 '+num(k.l,1)+'　收 '+num(k.c,1)]:null;
  tip.hidden=!lines;if(!lines)return;
  tip.replaceChildren(...lines.map((text,i)=>make(null,i?'span':'b',text)));
  const w=tip.offsetWidth,h=tip.offsetHeight;
  tip.style.left=(mouse.x+w+22>v.edge?mouse.x-w-14:mouse.x+14)+'px';tip.style.top=Math.max(4,Math.min(v.h-h-4,mouse.y-h/2))+'px';
 }
 // Every price it stepped back to. One that ran on within seconds has more prices than
 // steps, then the first and the last say it.
 const route=w=>(w.path.length>w.b?[w.path[0][1],w.p]:[...w.path.slice(-5).map(x=>x[1]),w.p]).map(price).join(' → ');
 // The walls that stepped back, newest first.
 let listed='';
 function recent(){
  const now=Date.now(),by=new Map();
  for(const w of rows)if(w.b&&!w.a&&!saved.off.includes(w.m)&&usd(w)>=saved.min){const x=by.get(w.c);if(!x||w.f>x.f)by.set(w.c,w)}
  const a=[...by.values()].sort((x,y)=>y.f-x.f).slice(0,12),key=a.map(w=>w.c+w.b+w.t+(w.t?'':Math.floor((now-w.f)/60000))).join();
  // Without any there is nothing to head a list with.
  stepped.hidden=!a.length;
  if(key===listed)return;
  listed=key;list.replaceChildren();
  for(const w of a){
   const li=make(list,'li');
   make(li,'time',clock(w.f,5,16));make(li,'b',(w.k?'卖墙往上挪 ':'买墙往下挪 ')+w.b+' 次',w.k?'o112-down':'o112-up');
   make(li,'span',name(w.m));make(li,'span',wan(usd(w))+'美元');make(li,'span',route(w));
   make(li,'small',w.t?ends[w.y]??'刚没了':'现在还在');
  }
 }
 function status(){
  let text='';
  if(!data.length)text=failed?'K 线暂时读不到，正在重试。':'正在读 K 线…';
  else if(failed)text='K 线更新中断，正在重试。';
  else text=markets.filter(k=>!saved.off.includes(k)).map(k=>[k,quiet(k)]).filter(x=>x[1]).map(([k,s])=>name(k)+' '+s+' 秒没更新').join('，');
  if(note.was!==text)note.textContent=note.was=text;
  const look=saved.off+'|'+dark();if(chips.was===look)return;chips.was=look;
  for(const b of chips.children){const off=saved.off.includes(b.dataset.key);b.setAttribute('aria-pressed',String(!off));b.firstChild.style.color=hue(b.dataset.key)}
 }
 function soon(){
  if(due||unseen())return;
  due=setTimeout(()=>requestAnimationFrame(()=>{due=null;draw()}),Math.max(0,drawn+Math.max(small?.matches?100:50,4*cost)-Date.now()));
 }
 const now=()=>{if(!unseen())requestAnimationFrame(draw)};
 const turn=step=>{saved.step=step;shift=0;data=[];for(const x of el('c119Steps').children)x.setAttribute('aria-pressed',String(x.dataset.step===step));return load()};
 for(const b of el('c119Steps').children){b.setAttribute('aria-pressed',String(b.dataset.step===saved.step));b.onclick=()=>{void turn(b.dataset.step);keep()}}
 for(const [id,key] of [['c119Min','min'],['c119Life','life'],['c119Tall','tall']]){const s=el(id);s.value=String(saved[key]);if(!s.value){s.selectedIndex=0;saved[key]=+s.value}s.onchange=()=>{saved[key]=+s.value;keep();now()}}
 const title=()=>{more.textContent=saved.gone?'隐藏撤走的旧墙':'显示撤走的旧墙'};
 more.onclick=()=>{saved.gone=!saved.gone;keep();title();now()};title();
 for(const key of markets){
  const b=make(chips,'button');b.type='button';b.dataset.key=key;make(b,'i',key.startsWith('spot')?'━':'╍');make(b,'span',name(key));
  b.onclick=()=>{saved.off=saved.off.includes(key)?saved.off.filter(k=>k!==key):[...saved.off,key];keep();now()};
 }
 let drag=null;
 canvas.onpointermove=e=>{
  const r=canvas.getBoundingClientRect();mouse={x:e.clientX-r.left,y:e.clientY-r.top};
  if(drag){shift=Math.max(0,Math.min(Math.max(0,data.length-saved.bars),Math.round(drag.shift+(e.clientX-drag.x)/((area.clientWidth-W0)/saved.bars))))}
  now();
 };
 canvas.onpointerdown=e=>{if(e.pointerType==='mouse'){drag={x:e.clientX,shift,on:sign?.m.id};canvas.setPointerCapture(e.pointerId)}};
 canvas.onpointerup=canvas.onpointercancel=e=>{if(e.type==='pointerup'&&sign&&hooks.picked&&(!drag||drag.on===sign.m.id&&Math.abs(e.clientX-drag.x)<4))hooks.picked(sign.m.id);drag=null};
 canvas.onpointerleave=()=>{if(!drag){mouse=null;now()}};
 canvas.ondblclick=()=>{shift=0;saved.bars=180;keep();now()};
 // Whoever scrolls down the page and comes past here goes on scrolling.
 let passing=0;document.addEventListener('scroll',()=>{passing=Date.now()},{passive:true});
 canvas.addEventListener('wheel',e=>{if(!e.deltaY||Date.now()-passing<400)return;e.preventDefault();saved.bars=Math.round(Math.max(40,Math.min(700,saved.bars*(e.deltaY>0?1.12:1/1.12))));shift=Math.min(shift,Math.max(0,data.length-saved.bars));keep();now()},{passive:false});
 new ResizeObserver(now).observe(area);
 globalThis.theme115?.on(now);
 return {ended,placed,changed:soon,
  // Those it draws, and the one the price is taken from.
  markets:()=>['spot:binance',...markets.filter(k=>!saved.off.includes(k)&&k!=='spot:binance')],
  // Turns to a moment that has passed, with the finest candles that reach back to it.
  async go(t){
   const step=Object.keys(STEPS).find(k=>k!=='m1'&&Date.now()-t<900*STEPS[k]);
   if(!step)return false;
   await turn(step);
   const i=data.findIndex(k=>k.t+tick()>t);
   if(i<0)return false;
   shift=Math.max(0,Math.min(data.length-saved.bars,data.length-i-Math.round(saved.bars/2)));now();
   return true;
  },
  trade(p,t){if(data.length&&active){chart119.touch(data,tick(),p,t);soon()}},
  show(on){
   active=on;box.hidden=!on;clearInterval(timer);
   if(!on)return;
   if(!data.length||Date.now()-fresh>60000)void load();
   if(!busy&&Date.now()-asked>60000)void past();
   draw();
   timer=setInterval(()=>{
    if(unseen())return;
    // The exchange's own candles correct what the trades have drawn.
    if(Date.now()-loading>=(failed?10000:60000))void load();
    renew();
    soon();
   },1000);
  }};
}
