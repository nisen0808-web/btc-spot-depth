// Alerts the owner sets for this browser: a price that is reached, a large wall the price
// comes close to, a large wall that is suddenly gone, and the largest liquidation level.
// They sound for as long as the page is open, whichever of its tabs is shown and also
// from the background. Nothing here changes a signal, a statistic or what is recorded.
//
// It has connections of its own. The order book hangs up a minute after nobody looks at
// it, which is right for a picture and wrong for an alert.
const alarm131=(()=>{
const S=1000,MIN=60*S,HOUR=60*MIN,STEP=500;
const MARKETS=['spot:binance','perp:binance','spot:coinbase','spot:okx','spot:bybit','spot:kraken','perp:okx','perp:bybit'],PRICED=MARKETS.slice(0,2);
const CHOICES={least:[2e6,5e6,1e7,2e7,5e7],life:[10*MIN,30*MIN,HOUR,4*HOUR],nearBy:[.1,.2,.3,.5,1],goneBy:[.5,1,2,3],liqBy:[.5,1,2,3],sound:[0,1,2,3]};
const START={v:1,prices:[],least:5e6,life:30*MIN,markets:PRICED,near:false,nearBy:.2,gone:false,goneBy:1,eaten:false,liq:false,liqBy:1,sound:2,notify:false};
const SUDDEN=5*MIN;            // taking a wall away over longer than this is no surprise
const OLD=15*MIN;              // a reading of the liquidation levels that is too old to go by
const BREAK=90*S;              // the page stood still for longer than a background timer waits
const formats=[],num=(x,d=0)=>(formats[d]??=new Intl.NumberFormat('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})).format(x);
const price=x=>num(x,Number.isInteger(x)?0:Math.round(x*10)===x*10?1:2),part=x=>num(Math.max(0,x),x<.995?2:1)+'%';
const money=x=>x>=1e8?num(x/1e8,2)+' 亿美元':num(x/1e4)+' 万美元';
const span=ms=>ms<HOUR?Math.max(1,Math.round(ms/MIN))+' 分钟':ms<48*HOUR?num(ms/HOUR,ms<10*HOUR?1:0).replace('.0','')+' 小时':num(ms/24/HOUR)+' 天';
const clock=(t,from=11,to=19)=>new Date(t+8*HOUR).toISOString().slice(from,to).replace('T',' ');
const name=key=>feeds112.venues[key].name+' '+(key.startsWith('spot')?'现货':'合约'),wall=k=>k?'卖墙':'买墙';
// What was kept from before, field by field. Anything odd falls back to the start.
function settings(text){
 let x=null;try{x=JSON.parse(text)}catch{}
 const s={...START,prices:[],markets:[...START.markets]};
 if(x?.v!==1)return s;
 for(const k in CHOICES)if(CHOICES[k].includes(x[k]))s[k]=x[k];
 for(const k of ['near','gone','eaten','liq','notify'])s[k]=x[k]===true;
 if(Array.isArray(x.markets)){const m=MARKETS.filter(k=>x.markets.includes(k));if(m.length)s.markets=m}
 if(Array.isArray(x.prices))s.prices=x.prices.filter(r=>r&&PRICED.includes(r.key)&&r.p>1000&&r.p<1e7&&typeof r.up==='boolean'&&r.at>0).slice(0,30)
  .map(({key,p,up,at,hit})=>({key,p,up,at,hit:hit?.t>0?{t:hit.t}:null}));
 return s;
}
const active=s=>s.prices.filter(r=>!r.hit).length+['near','gone','liq'].filter(k=>s[k]).length;
// 50500, 50,500 or 50.5k.
function read(text){
 const m=/^\s*\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(k?)\s*$/i.exec(text);
 return m?+(+m[1].replaceAll(',','')*(m[2]?1000:1)).toFixed(2):null;
}
// How far a level is from the price, in percent. Below zero the price is past it.
const off=(k,p,mid)=>(k?p/mid-1:1-p/mid)*100;
// Since when it stands. One that steps back from the price keeps its age.
const born=w=>w.back&&!w.toward&&w.chain?Math.min(w.from,+w.chain.slice(0,13)):w.from;
const same=(a,b)=>Math.abs(a-b)<=.01*Math.max(a,b);
// What became of a wall, as far as it can be told in the moment it is gone. The trades
// are in by then, the book waits for them. bands119 has the last word four seconds later.
const traded=w=>w.lost?Math.min(1,w.fills.reduce((a,x)=>a+(x.t>w.sure-100&&x.t<=w.to+100?x.q:0),0)/w.lost):0;
const first=(w,all)=>traded(w)>=.5?'eaten':w.next||all.some(x=>x!==w&&x.k===w.k&&x.p!==w.p&&x.from>=w.to-S&&[w.lost,w.lost+w.q].some(q=>same(x.steps[0][1],q)))?'moved':'pulled';

// tell(note) announces something and returns a function that corrects it. took() says
// that a price alert is used up. ask() reads 'levels' and 'walls?…' from the collector,
// candles(key,from) the minutes the page has missed as {t,h,l}. fresh is how often the
// levels are read: they change over many minutes, the price itself comes with every trade.
function watch({tell,took,ask,candles,now=Date.now,feed=feeds112.feed,Socket=globalThis.WebSocket,defer=null,fresh=MIN}){
 let s=settings(null),peeking=false,timer=null,beaten=0,due=false,levels=null,levelled=0,again=0,unread=false,failed=0,record=null,recorded=0,waits=0,open=[];
 const feeds=new Map(),near=new Map(),reach=new Map(),rung={},done=new WeakSet();
 // Timers of a tab in the background run once a minute. What arrives is on time, so
 // every message leads to a look, a moment after the book has taken it in.
 if(!defer){const c=new MessageChannel();let job;c.port1.onmessage=()=>job();defer=f=>{job=f;c.port2.postMessage(0)}}
 const soon=()=>{if(!due&&now()-beaten>=100){due=true;defer(()=>{due=false;beat()})}};
 const Line=Socket&&class extends Socket{constructor(url){super(url);this.addEventListener('message',soon)}};
 const walled=()=>s.near||s.gone||peeking,market=key=>walled()&&s.markets.includes(key);
 const wanted=()=>new Set([...s.prices.filter(r=>!r.hit).map(r=>r.key),...walled()?s.markets:[],...s.liq?['perp:binance']:[],...peeking?PRICED:[]]);
 function begin(key){
  const x={key,last:null,seen:null,walls:[],up:0,due:false,since:now(),ready:false,still:true,idle:0};
  // The far end of a book is only for the eye. Here it would be a download every few seconds.
  const get=(u,o)=>u===feeds112.venues[key].wide?Promise.resolve({ok:false}):fetch(u,o);
  x.f=feed(key,{band(){},trade:(k,p,q,t)=>trade(x,p,t)},{Socket:Line,fetch:get,clock:now,idle:()=>true});
  feeds.set(key,x);
 }
 const last=key=>{const x=feeds.get(key)?.last;return x&&now()-x.at<MIN?x.p:null};
 function strike(r,t,p,missed){
  r.hit={t};
  tell({kind:r.up?'up':'down',go:'Orders',t,title:missed?'BTC 到过 '+price(r.p):'BTC '+(r.up?'涨到 ':'跌到 ')+price(r.p),
   body:missed?'没收到行情的时候，'+clock(t,5,16)+' 到过（'+name(r.key)+'）':name(r.key)+' '+price(p)});
  took();
 }
 function trade(x,p,t){
  if(!Number.isFinite(t))return;
  // A late trade can still have crossed a price after it was armed, but it
  // cannot rewind the quote used to set the next alert.
  if(!x.last||t>=x.last.t)x.last={p,t,at:now()};
  for(const r of s.prices)if(!r.hit&&r.key===x.key&&t>=r.at&&(r.up?p>=r.p:p<=r.p))strike(r,t,p,false);
 }
 // Prices that were reached while the page was closed, stood still or was cut off.
 const reading=new Set();
 let retryFrom=Infinity,retryAt=0;
 function safeThrough(at){return Math.min(at,retryFrom,...[...reading].map(x=>x.from))}
 async function missed(from){
  const batch={from};reading.add(batch);
  let failed=false;
  const mine=key=>s.prices.filter(r=>!r.hit&&r.key===key);
  for(const key of PRICED){
   if(!mine(key).length)continue;
   try{
    const rows=await candles(key,from);
    for(const r of mine(key)){const c=rows.find(c=>c.t>=r.at&&(r.up?c.h>=r.p:c.l<=r.p));if(c)strike(r,c.t,null,true)}
   }catch{failed=true} // live alerts remain active
  }
  reading.delete(batch);
  if(failed){retryFrom=Math.min(from,retryFrom);retryAt=now()+5*MIN}
  else if(from<=retryFrom)retryFrom=Infinity;
 }
 const lies=(w,key,mid,q=w.q)=>name(key)+'，'+money(q*w.p)+'，挂了'+(w.old?'至少 ':' ')+span((w.to||now())-born(w))+'，'+(w.to?'当时':'')+'离现价 '+part(Math.abs(w.to?w.bps/100:off(w.k,w.p,mid)));
 const stands=w=>!w.to&&!w.hid&&w.q*w.p>=s.least&&now()-born(w)>=s.life;
 // Each wall once, until the price has gone away from it again.
 function close(x,mid){
  for(const [id,e] of near)if(e.key===x.key&&off(e.k,e.p,mid)>Math.max(2*s.nearBy,s.nearBy+.1))near.delete(id);
  for(const w of x.walls){
   const id=x.key+w.k+w.p;
   if(!stands(w)||near.has(id)||off(w.k,w.p,mid)>s.nearBy)continue;
   near.set(id,{key:x.key,k:w.k,p:w.p});
   if(x.ready&&!x.still)tell({kind:'near',go:'Orders',title:'价格靠近'+wall(w.k)+' '+price(w.p),body:lies(w,x.key,mid)});
  }
 }
 function word(o,kind){
  const {w,x,size}=o,to=w.next?.[0],about=lies(w,x.key,null,size),share=Math.round(100*traded(w));
  if(kind==='moved')return {kind:'gone',title:wall(w.k)+'往'+(to>w.p?'上':'下')+'挪了 '+price(w.p)+' → '+price(to),body:about};
  if(kind==='eaten')return {kind:'eaten',title:wall(w.k)+'被成交吃掉 '+price(w.p),body:about+'，'+share+'% 能用成交解释'};
  if(kind==='again')return {kind:'gone',title:wall(w.k)+'撤走又挂回 '+price(w.p),body:about};
  return {kind:'gone',title:wall(w.k)+'撤走了 '+price(w.p),body:about+'，'+(share?'只有 '+share+'% 是成交':'没有成交')};
 }
 const say=(o,kind)=>{o.said=kind;o.fix=tell({go:'Orders',t:o.w.to,...word(o,kind)})};
 function left(x){
  for(const w of x.walls){
   if(!w.to||done.has(w))continue;
   done.add(w);
   const size=Math.min(w.peak,w.lost+w.q);
   if(!x.ready||size*w.p<s.least||w.to-born(w)<s.life||w.bps/100>s.goneBy)continue;
   const kind=first(w,x.walls),o={w,x,size,t:now(),said:null};
   if(kind!=='eaten'&&w.to-w.sure>SUDDEN)continue;
   if(kind==='pulled'||kind==='eaten'&&s.eaten)say(o,kind);
   open.push(o);
  }
 }
 // The last word, once everything is in: it may have been put up again somewhere else.
 function settle(){
  open=open.filter(o=>{
   const {w,x}=o;
   if(!w.why)return now()-o.t<10*S;
   let kind=w.why;
   if(kind==='pulled'&&x.walls.some(y=>y!==w&&!y.to&&y.k===w.k&&y.p===w.p&&y.q>=.7*o.size))kind='again';
   // Towards the price, or by less than a hundredth of a percent, is no retreat.
   const back=kind==='moved'&&(w.k?w.next[0]>w.p:w.next[0]<w.p)&&Math.abs(w.next[0]/w.p-1)>=1e-4;
   if(o.said){if(kind!==o.said)o.fix(word(o,kind))}
   else if(back||kind==='pulled'||kind==='eaten'&&s.eaten)say(o,kind);
   return false;
  });
 }
 const sides=()=>!levels?[]:[2,1].map(k=>{
  const p=last('perp:binance')??last('spot:binance')??levels.mark,all=[levels129.find(levels,k,true),levels129.find(levels,k)].filter((b,i,a)=>b&&!a.slice(0,i).some(c=>c?.p===b.p));
  return {k,p,all:all.map(b=>({...b,top:b===all.at(-1),off:off(k-1,k===1?b.p+STEP:b.p,p)}))};
 });
 // It moves by a hundred dollars or two when one of its positions does.
 const same=(a,b)=>Math.abs(a.p-b.p)<STEP;
 function liquid(loud){
  for(const {k,all} of sides()){
   for(const [id,e] of reach)if(e.k===k){const b=all.find(b=>same(b,e));if(b?b.off>1.5*s.liqBy:now()-e.t>HOUR)reach.delete(id)}
   for(const b of all){
    const id=k+'/'+b.p;
    if(b.off>s.liqBy||[...reach.values()].some(e=>e.k===k&&same(b,e)))continue;
    reach.set(id,{k,p:b.p,t:now()});
    // The largest level may change back and forth between two places.
    if(!loud||now()-(rung[k]??0)<10*MIN)continue;
    rung[k]=now();
    tell({kind:'liq',go:'Perp',title:(b.off>0?'快碰到':'已经到了')+'样本内'+(k===1?'多头':'空头')+(b.top?'最大清算位置':'近价最大清算位置'),body:num(b.p)+' 至 '+num(b.p+STEP)+'，'+(b.off>0?(k===1?'再跌 ':'再涨 ')+part(b.off):'价格已经在里面')+'，'+money(b.usd)+'，'+(b.n===1?'只有 1 个仓位':b.n+' 个仓位')+(b.top?'':'，是离现价 10% 以内最大的')+(levels.waiting===null?'，名单尚未核对':levels.waiting?'，账户还没读完':'')+'（Hyperliquid）'});
   }
  }
 }
 async function renew(){
  levelled=now();again=levelled+fresh;
  try{const v=levels129.copy(await ask('levels'),now()),begun=!levels;levels=v;unread=false;failed=0;if(begun)liquid(false)}
  catch{unread=true;again=levelled+Math.min(30,2**failed++)*MIN}
 }
 // How long a wall has stood before this page saw it, from the collector.
 async function recall(){
  recorded=now();
  try{const v=bands119.copy(await ask('walls'+bands119.ask(false,true)),now());record={at:recorded,v};waits=0}
  catch{waits=Math.min(10,waits+1)}
 }
 function beat(){
  const at=now(),want=wanted();
  if(Number.isFinite(retryFrom)&&at>=retryAt&&!reading.size)void missed(beaten?Math.min(beaten,retryFrom):retryFrom);
  else if(beaten&&at-beaten>BREAK)void missed(beaten);
  beaten=at;
  for(const [key,x] of feeds){x.idle=want.has(key)?0:x.idle||at;if(x.idle&&at-x.idle>=MIN){x.f.stop();feeds.delete(key)}}
  for(const key of want)if(!feeds.has(key))begin(key);
  for(const x of feeds.values()){
   x.f.tick();
   const up=x.f.heard(),mid=x.f.mid();
   if(up!==x.up){
    x.up=up;x.due=!!up;x.since=at;
    // From the last trade before the cut, not from the first one after it.
    if(up&&x.seen)void missed(x.seen);
   }
   if(up)x.seen=x.last?.at;
   if(!market(x.key)){x.walls=[];x.since=at;continue}
   if(!up||!mid)continue;
   if(x.due&&record?.at>=up){
    x.due=false;
    x.f.restore(record.v.alive.filter(w=>w.m===x.key).map(w=>({...w,u:w.at})),record.v.now);
   }
   x.walls=x.f.bands();
   if(s.near)close(x,mid);
   if(s.gone)left(x);else for(const w of x.walls)if(w.to)done.add(w);
   // What was there before anybody looked is shown, it is no news.
   if(x.ready)x.still=false;else if(!x.due||at-x.since>20*S)x.ready=true;
  }
  settle();
  if([...feeds.values()].some(x=>x.due&&x.up&&market(x.key)&&!(record?.at>=x.up))&&at-recorded>=(waits?waits*MIN:5*S))void recall();
  if((s.liq||peeking)&&at>=again)void renew();
  if(s.liq&&levels&&at-levels.at<OLD&&!levels129.stale(levels,at))liquid(true);
  if(!want.size&&!feeds.size){clearInterval(timer);timer=null;beaten=0}
 }
 const run=()=>{if(wanted().size&&timer===null){timer=setInterval(beat,250);beat()}};
 return {beat,missed,safeThrough,last,sides,
  set(next){
   // The page goes on changing its own copy.
   const was=s;s={...next};
   if(['near','nearBy','least','life','markets'].some(k=>String(was[k])!==String(s[k]))){near.clear();for(const x of feeds.values())x.still=true}
   if(was.liq!==s.liq||was.liqBy!==s.liqBy){reach.clear();if(levels)liquid(false)}
   run();
  },
  peek(on){peeking=on;run()},
  levels:()=>levels,unread:()=>unread,
  // The nearest wall on either side that the settings let through, for the panel.
  walls(){
   const all=[...feeds.values()].filter(x=>market(x.key)&&x.f.mid()).flatMap(x=>x.walls.filter(stands).map(w=>({key:x.key,k:w.k,p:w.p,usd:w.q*w.p,old:w.old,age:now()-born(w),off:off(w.k,w.p,x.f.mid())})));
   return [1,0].map(k=>{const mine=all.filter(w=>w.k===k).sort((a,b)=>a.off-b.off);return {k,n:mine.length,one:mine[0]??null}});
  },
  // Which of the wanted markets say nothing at the moment.
  silent:()=>[...wanted()].filter(key=>{const f=feeds.get(key)?.f;return !f?.heard()||!f.mid()}),
  stop(){clearInterval(timer);timer=null;for(const x of feeds.values())x.f.stop();feeds.clear()}};
}
return {MARKETS,PRICED,CHOICES,settings,active,read,off,watch,price,part,money,span,clock,name,wall,num};
})();

// ask as above, go(tab) brings 'Orders' or 'Perp' to the front.
function initAlarm131(el,{ask,go,fresh}){
 const {MARKETS,PRICED,CHOICES,price,part,money,span,clock,name,wall,num}=alarm131;
 const box=el('alarm131'),button=el('a131Open'),slot='alarm131',kept='alarm131:log',beating='alarm131:seen';
 const load=k=>{try{return localStorage.getItem(k)}catch{return null}},store=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
 const make=(p,tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;p?.appendChild(n);return n};
 const put=(n,text)=>{if(n.textContent!==text)n.textContent=text};
 const records=()=>{try{const a=JSON.parse(load(kept));return Array.isArray(a)?a.filter(x=>x&&x.t>0&&typeof x.title==='string').slice(0,60):[]}catch{return []}};
 let s=alarm131.settings(load(slot)),log=records(),lead=!navigator.locks,unseen=0;
 const save=()=>store(slot,JSON.stringify(s)),here=()=>!document.hidden&&document.hasFocus();

 // A browser lets a page make a sound only after it was clicked once.
 let ctx=null,allowed=false,rang=0,rest=null;
 const NOTES={up:[784,1047],down:[784,523],near:[880,880],gone:[988,740,554],eaten:[554,554],liq:[1047,1047,1047]};
 const mute=()=>s.sound&&!allowed;
 function wake(ringing=false){
  // The last price is already marked as hit when its sound starts.
  if(!s.sound||!ringing&&!alarm131.active(s)&&box.hidden)return Promise.resolve(false);
  // Between two alerts the sound device can sleep.
  clearTimeout(rest);rest=setTimeout(()=>{if(allowed)ctx.suspend()},4000);
  try{ctx??=new AudioContext();return ctx.resume().then(()=>{if(!allowed){allowed=true;draw()}return true},()=>false)}catch{return Promise.resolve(false)}
 }
 for(const type of ['pointerdown','keydown'])document.addEventListener(type,()=>{if(mute())void wake()},{capture:true,passive:true});
 async function ring(kind){
  if(!s.sound||Date.now()-rang<1500)return;
  const from=rang=Date.now();
  // Not allowed yet: when the click comes the moment has passed.
  if(!await wake(true)||Date.now()-from>3000)return;
  const notes=NOTES[kind],loud=[0,.08,.22,.5][s.sound];
  // Twice, so that it is not taken for something else.
  [...notes,null,...notes].forEach((f,i)=>{
   if(!f)return;
   const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+.03+i*.17;
   o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(loud,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+.3);
   o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+.32);
  });
 }
 const may=()=>typeof Notification==='undefined'?'none':Notification.permission;
 function notify(x){
  if(!s.notify||may()!=='granted'||here())return;
  try{const n=new Notification(x.title,{body:x.body,tag:'alarm131-'+x.id});n.onclick=()=>{window.focus();show(x);n.close()}}catch{} // Android has none for pages
 }
 const show=x=>go(x.go);

 const toasts=el('a131Toasts'),title=document.title;
 // Above everything. What is outside a book that fills the whole screen cannot be clicked, so they move into it.
 function raise(){
  const full=document.fullscreenElement;
  if(full){if(toasts.parentNode!==full)full.append(toasts)}else if(box.nextElementSibling!==toasts)box.after(toasts);
  try{toasts.hidePopover?.();if(toasts.children.length)toasts.showPopover?.()}catch{}
 }
 document.addEventListener('fullscreenchange',raise);
 function toast(x){
  const n=make(toasts,'button',null,'a131-toast');n.type='button';n.dataset.kind=x.kind;
  make(n,'b',x.title);make(n,'span',x.body);
  n.onclick=()=>{show(x);away()};
  const away=()=>{n.remove();if(!toasts.children.length)toasts.hidePopover?.()};
  while(toasts.children.length>4)toasts.firstChild.remove();
  raise();
  // Nobody has read it while the page was in the background.
  let left=15;const tick=setInterval(()=>{if(!document.hidden&&!n.matches(':hover')&&--left<=0){clearInterval(tick);away()}},1000);
  return n;
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)document.title=title});
 let ids=Date.now();
 function tell(note){
  const x={id:ids++,t:Date.now(),...note};
  log=[x,...log].slice(0,60);store(kept,JSON.stringify(log));
  const n=toast(x);void ring(x.kind);notify(x);
  if(document.hidden)document.title='● '+x.title;
  if(box.hidden)unseen++;
  draw();
  // The same alert with the last word on it: not another sound.
  return fix=>{
   Object.assign(x,fix);store(kept,JSON.stringify(log));
   if(n.isConnected){n.dataset.kind=x.kind;put(n.children[0],x.title);put(n.children[1],x.body)}
   draw();
  };
 }
 async function candles(key,from){
  const minutes=(Date.now()-from)/60000,[step,ms]=minutes<990?['1m',60000]:minutes<4900?['5m',300000]:['1h',3600000];
  const url=key==='spot:binance'?'https://data-api.binance.vision/api/v3/klines':'https://fapi.binance.com/fapi/v1/klines';
  const r=await fetch(url+'?symbol=BTCUSDT&interval='+step+'&limit=1000&startTime='+Math.floor(from/ms)*ms,{credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('candles');
  return (await r.json()).map(c=>({t:+c[0],h:+c[2],l:+c[3]}));
 }
 const watch=alarm131.watch({tell,took:()=>{save();apply()},ask,candles,fresh});
 // Only one window sounds. The next one takes over when it is closed.
 const quiet=()=>({...s,prices:[],near:false,gone:false,liq:false});
 function apply(){watch.set(lead?s:quiet());draw()}
 function change(){save();apply();void wake()}
 if(!lead)navigator.locks.request(slot,()=>{lead=true;begin();return new Promise(()=>{})}).catch(()=>{lead=true;begin()});
 function begin(){
  const seen=+load(beating)||0;
  apply();
  // The first price may have been saved just before the page closed, before
  // there was a heartbeat. Nothing earlier than the oldest open price matters.
  const oldest=Math.min(...s.prices.filter(r=>!r.hit).map(r=>r.at));
  if(Number.isFinite(oldest))void watch.missed(Math.max(seen,oldest));
  const mark=()=>{if(alarm131.active(s))store(beating,String(watch.safeThrough(Date.now())))};
  mark();setInterval(mark,30000);
 }
 window.addEventListener('storage',e=>{
  if(e.key===slot){s=alarm131.settings(e.newValue);fill();apply()}
  if(e.key===kept){log=records();draw()}
 });

 // The panel.
 const picks=[['a131Least','least',money],['a131Life','life',span],['a131NearBy','nearBy',x=>x+'%'],['a131GoneBy','goneBy',x=>x+'%'],['a131LiqBy','liqBy',x=>x+'%'],['a131Sound','sound',x=>['关','小','中','大'][x]]];
 for(const [id,key,text] of picks){
  const n=el(id);
  for(const x of CHOICES[key])make(n,'option',text(x)).value=String(x);
  n.onchange=()=>{s[key]=+n.value;change();if(key==='sound'){rang=0;void ring('near')}};
 }
 const checks=[['a131Near','near'],['a131Gone','gone'],['a131Eaten','eaten'],['a131Liq','liq']];
 for(const [id,key] of checks)el(id).onchange=e=>{s[key]=e.target.checked;change()};
 const chips=MARKETS.map(key=>{
  const b=make(el('a131Markets'),'button',name(key));b.type='button';
  b.onclick=()=>{const on=s.markets.includes(key),next=MARKETS.filter(k=>k===key?!on:s.markets.includes(k));if(next.length){s.markets=next;change();fill()}};
  return [key,b];
 });
 el('a131Notify').onchange=async e=>{
  let on=e.target.checked;
  if(on&&may()==='default')try{on=await Notification.requestPermission()==='granted'}catch{on=false}
  s.notify=on&&may()==='granted';change();fill();
 };
 function fill(){
  for(const [id,key] of picks)el(id).value=String(s[key]);
  for(const [id,key] of checks)el(id).checked=s[key];
  for(const [key,b] of chips)b.setAttribute('aria-pressed',String(s.markets.includes(key)));
  el('a131Notify').checked=s.notify&&may()==='granted';el('a131Notify').disabled=may()==='none'||may()==='denied';
 }
 el('a131Test').onclick=()=>{
  if(!s.sound){s.sound=2;save();fill()}
  rang=0;void ring('near');
  if(s.notify&&may()==='granted')try{new Notification('这是一条试的提醒',{body:'能看到这条，桌面通知就没问题。',tag:'alarm131-test'})}catch{}
 };
 el('a131Form').onsubmit=e=>{
  e.preventDefault();
  const field=el('a131Price'),key=el('a131Where').value,p=alarm131.read(field.value),at=watch.last(key),say=t=>put(el('a131Said'),t);
  if(p===null)return say('写一个价格，例如 50,500 或 50.5k。');
  if(!at)return say('还没收到'+name(key)+'的现价，等一两秒再加。');
  if(p===at)return say('现在就是这个价。');
  if(p<at/3||p>at*3)return say('现价 '+price(at)+'，这个价差得太远，看看是不是写错了。');
  if(s.prices.some(r=>!r.hit&&r.key===key&&r.p===p))return say('这个价已经设过了。');
  if(s.prices.length>=30)return say('最多 30 个，先删掉几个。');
  s.prices.push({key,p,up:p>at,at:Date.now(),hit:null});field.value='';say('');change();
 };
 el('a131Clear').onclick=()=>{log=[];store(kept,'[]');draw()};
 // Rows are made anew only when what they say changes, or a click would miss its button.
 function list(root,rows,none){
  const key=JSON.stringify(rows.map(r=>r.key));
  if(root.dataset.key===key)return rows.forEach((r,i)=>r.live&&put(root.children[i].children[1],r.live));
  root.dataset.key=key;root.replaceChildren();
  if(!rows.length)return void make(root,'li',none,'a131-none');
  for(const r of rows){const li=make(root,'li');r.draw(li)}
 }
 function status(){
  const n=alarm131.active(s),silent=watch.silent().map(name),out=[];
  if(!n)out.push('还没有打开任何提醒。');
  else if(!lead)out.push('另一个窗口也开着这个网页，由那个窗口来响。');
  else out.push('正在看 '+n+' 项。'+(silent.length?'还在连接：'+silent.join('、')+'。':''));
  if(n&&lead&&mute())out.push('刚打开网页，点一下任意位置，声音才能响。');
  if(may()==='denied')out.push('浏览器拦了这个网站的通知，要在地址栏左边的图标里放行。');
  return out.join('');
 }
 function draw(){
  const n=alarm131.active(s);
  put(el('a131Count'),n?String(n):'');button.dataset.news=unseen?'yes':'no';
  button.title=n&&lead&&mute()?'点一下网页任意位置，声音才能响':'';
  if(box.hidden)return;
  put(el('a131State'),status());
  const now={};for(const key of PRICED)now[key]=watch.last(key);
  put(el('a131Now'),now[el('a131Where').value]?'现价 '+price(now[el('a131Where').value]):'正在连接…');
  list(el('a131Prices'),[...s.prices].sort((a,b)=>!!a.hit-!!b.hit||b.p-a.p).map(r=>{
   const at=now[r.key],live=r.hit?clock(r.hit.t,5,16)+' 响过':at?'还差 '+part(Math.abs(r.p/at-1)*100):'';
   return {key:[r.at,r.key,r.p,r.up,!!r.hit],live,draw(li){
    li.dataset.over=r.hit?'yes':'no';
    make(li,'b',(r.up?'涨到 ':'跌到 ')+price(r.p),r.up?'a131-up':'a131-down');make(li,'span',live);make(li,'small',name(r.key));
    const act=(text,f)=>{const b=make(li,'button',text);b.type='button';b.onclick=f};
    // Another window may have saved since: the same alert is another object then.
    const {at:set,key,p}=r,mine=x=>x.at===set&&x.key===key&&x.p===p;
    if(r.hit)act('再设一次',()=>{const x=s.prices.find(mine),at=watch.last(key);if(x&&at&&at!==p){Object.assign(x,{up:p>at,at:Date.now(),hit:null});change()}});
    act('删除',()=>{s.prices=s.prices.filter(x=>!mine(x));change()});
   }};
  }),'还没有设价格。');
  const walls=watch.walls();
  put(el('a131Walls'),'现在符合的墙\n'+walls.map(({k,n,one})=>(k?'上方 ':'下方 ')+(n?n+' 堵，最近的 '+price(one.p)+'，'+money(one.usd)+'，'+name(one.key)+'，离 '+part(Math.abs(one.off)):'没有')).join('\n'));
  const sides=watch.sides(),v=watch.levels();
  put(el('a131Levels'),!v?watch.unread()?'暂时读不到清算位置，稍后会再试。':'正在读清算位置…':'Hyperliquid 已核实样本\n'+sides.map(({k,all})=>(k===1?'多头 ':'空头 ')+(all.length?all.map(b=>num(b.p)+' 至 '+num(b.p+500)+'，'+money(b.usd)+'，'+(b.off>0?(k===1?'再跌 ':'再涨 ')+part(b.off):'价格在里面')).join('\n　　 '):'没有读到')).join('\n')+(v.waiting===null?'\n名单尚未核对。':v.waiting?'\n主账户和子账户还有 '+num(v.waiting)+' 项待核对。':'')+(levels129.stale(v,Date.now())?'\n数据过期，清算位置提醒已暂停。':''));
  list(el('a131Log'),log.map(x=>({key:[x.id,x.title,x.body],draw(li){
   li.dataset.kind=x.kind;
   const b=make(li,'button');b.type='button';b.onclick=()=>show(x);
   make(b,'time',(Date.now()-x.t>43200000?clock(x.t,5,10).replace('-','/')+' ':'')+clock(x.t));make(b,'b',x.title);make(b,'span',x.body);
  }})),'还没有响过。');
  el('a131Clear').hidden=!log.length;
 }
 function toggle(on){
  box.hidden=!on;button.setAttribute('aria-expanded',String(on));watch.peek(on);
  if(on){unseen=0;fill();void wake()}
  draw();
 }
 button.onclick=()=>toggle(box.hidden);
 el('a131Close').onclick=()=>{toggle(false);button.focus()};
 box.addEventListener('keydown',e=>{if(e.key==='Escape'){toggle(false);button.focus()}});
 setInterval(()=>{if(!document.hidden)draw()},500);
 fill();if(lead)begin();else apply();
}
