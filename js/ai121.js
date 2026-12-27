// The site's own service lets an AI read the large orders every few minutes while
// somebody has this page open, and publishes the finished text. Every visitor gets
// the same one. The page draws it and marks at once what the live book no longer
// has. Nothing here can cause another reading.
const ai121=(()=>{
const URL='https://btc-spot-minute-sg-0qlf.onrender.com/public-orders/ai',EVERY=60000,SOON=10000,LATE=900000;
const need=ok=>{if(!ok)throw Error('unexpected reading')};
const text=(x,max=400)=>{need(typeof x==='string'&&x.length<=max);return x},time=x=>{need(Number.isSafeInteger(x)&&x>0);return x};
const list=(a,max,f)=>{need(Array.isArray(a)&&a.length<=max);return a.map(f)},one=(x,a)=>{need(a.includes(x));return x},some=x=>{need(Number.isFinite(x)&&x>0&&x<1e13);return x};
function clean(v){
 need(v?.version===121);one(v.state,['off','wait','rest','ok']);
 const a=v.answer;need((a!==null)===(v.state==='ok'));
 if(!a)return {state:v.state,answer:null};
 const orders=list(a.orders,40,o=>({key:one(o.key,Object.keys(feeds112.venues)),side:one(o.side,['buy','sell']),price:some(o.price),usd:some(o.usd),past:o.past===true,known:o.known===true}));
 const part=x=>{need(x.o===undefined||Number.isSafeInteger(x.o)&&x.o>=0&&x.o<orders.length);return {t:text(x.t),o:orders[x.o]??null,b:x.b===1}};
 return {state:'ok',answer:{at:time(a.at),done:time(a.done),lean:text(a.lean,20),side:one(a.side,['buy','sell',null]),sums:text(a.sums),orders,summary:list(a.summary,60,part),
  points:list(a.points,5,x=>({kind:text(x.kind,20),tone:one(x.tone,['good','bad','']),text:list(x.text,60,part),more:x.more===true,rest:list(x.rest,40,part)}))}};
}
// amount(key,k,price): what the live book has there, or null where nobody can see.
// held(side,price): what the address behind an order has there, null likewise.
// through(key,side,price): whether the other side of the book has got to that price.
function panel(el,{amount,held,through,seen}){
 const box=el('a121'),out=el('a121Out'),stamp=el('a121Stamp');
 let data=null,failed=0,busy=false,due=0,painted='';const passed=new Set();
 const clock=t=>new Date(t+28800000).toISOString().slice(11,19);
 const make=(p,tag,t,cls)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;if(cls)n.className=cls;p.appendChild(n);return n};
 // The exchange tells what the largest addresses hold. Of the others only this is
 // sure: an order that the price has gone through is done with.
 function own(o){
  const now=held(o.side,o.price),id=[data.answer.at,o.side,o.price].join();
  if(now!==null)return now;
  if(through(o.key,o.side,o.price))passed.add(id);
  return passed.has(id)?0:null;
 }
 // Orders already done with are not looked for.
 function fate(o){
  if(o.past)return '';
  const btc=o.known?own(o):amount(o.key,o.side==='sell'?1:0,o.price),left=btc===null?null:btc*o.price;
  return left===null||left>=.5*o.usd?'':left<.1*o.usd?'已不在':'只剩一半以下';
 }
 function sentence(p,parts){
  for(const x of parts){
   if(!x.o){make(p,x.b?'b':'span',x.t);continue}
   const f=fate(x.o);make(p,'b',x.t,(x.o.side==='buy'?'o112-up':'o112-down')+(f?' a121-gone':''));
   if(f)make(p,'small',f);
  }
 }
 function draw(){
  const a=data?.answer,now=Date.now();box.hidden=!data||data.state==='off';
  if(box.hidden)return;
  const late=a&&now-a.at>LATE,said=a?'AI 分析于 '+clock(a.done)+'，用的是 '+clock(a.at)+' 的盘口（GMT+8）'+(late?'，已经过了 '+Math.round((now-a.at)/60000)+' 分钟，先看上面的实时订单簿':''):data.state==='rest'?'暂停分析，明天零点（GMT+8）恢复。':'正在等第一次分析，通常一分钟内。';
  if(stamp.textContent!==said)stamp.textContent=said;
  stamp.className='o112-note'+(late?' o112-warn':'');
  const key=a?a.done+a.orders.map(fate).join():'';
  if(key===painted)return;
  painted=key;out.replaceChildren();
  if(!a)return;
  const lead=make(out,'div',null,'o112-lead');
  make(lead,'strong',a.lean,a.side==='buy'?'o112-up':a.side==='sell'?'o112-down':'');
  sentence(make(lead,'p'),a.summary);make(lead,'p',a.sums,'o112-note');
  const points=make(out,'ul',null,'a121-points');
  for(const x of a.points){
   const li=make(points,'li');make(li,'span',x.kind,'o112-tag '+x.tone);sentence(make(li,'p'),x.text);
   if(x.rest.length)make(li,'small',(x.more?'还依据：':'依据：')+x.rest.map(r=>r.t+(r.o?fate(r.o):'')).join('；'),'o112-note');
  }
 }
 async function tick(now=Date.now()){
  if(!seen())return;
  if(data)draw();
  if(busy||now<due)return;
  busy=true;
  try{
   const r=await fetch(URL,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
   if(!r.ok)throw Error('unavailable');
   data=clean(await r.json());failed=0;due=Date.now()+(data.state==='wait'?SOON:EVERY);
  }catch{due=Date.now()+EVERY*2**Math.min(4,failed++)}
  finally{busy=false}
  draw();
 }
 return {tick};
}
return {panel,clean};
})();
