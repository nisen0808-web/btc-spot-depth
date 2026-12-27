// What was liquidated in the last 24 hours, all six venues added up, the same on both
// pages. The collector sums the closed minutes of the chart above by the hour.
const liqs129=(()=>{
const MIN=60000,H=60*MIN,NAMES={binance:'Binance',hyperliquid:'Hyperliquid',okx:'OKX',bybit:'Bybit',deribit:'Deribit',kraken:'Kraken'};
const HOW={binance:'成交金额',hyperliquid:'逐张单核实，可能漏掉小额',okx:'按接管价',bybit:'按破产价',deribit:'成交金额',kraken:'成交金额，方向按主动方判断'};
const F=Number.isFinite,N=Number.isSafeInteger;
function copy(v,now=Date.now()){
 const ok=(x,yes)=>{if(!yes)throw Error('liqs');return x},usd=x=>ok(x,F(x)&&x>=0&&x<1e13),n=(x,max=1e8)=>ok(x,N(x)&&x>=0&&x<=max);
 const minute=t=>ok(t,N(t)&&t>0&&t%MIN===0&&t<=now+5*MIN);
 ok(0,v?.version===129&&Array.isArray(v.hours)&&v.hours.length>0&&v.hours.length<=25&&Array.isArray(v.venues)&&v.venues.length===6);
 let last=0;
 return {start:minute(v.start),end:minute(v.end),
  hours:v.hours.map(h=>{ok(0,h.t%H===0&&h.t>last);last=h.t;return {t:minute(h.t),minutes:n(h.minutes,60),full:n(h.full,h.minutes),long:usd(h.long),short:usd(h.short),n:n(h.n)}}),
  venues:v.venues.map(x=>({id:ok(x.id,Object.hasOwn(NAMES,x.id)),long:usd(x.long),short:usd(x.short),n:n(x.n),full:n(x.full,1440)}))};
}
const total=(rows,key)=>rows.reduce((s,x)=>s+x[key],0);
const num=(x,n=0)=>x.toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n});
const money=x=>x>=1e8?num(x/1e8,2)+' 亿美元':x>=1e4?num(x/1e4,x<1e6?1:0)+' 万美元':num(x)+' 美元';
const clock=t=>new Date(t+8*H).toISOString().slice(5,16).replace('-','/').replace('T',' ');
const INK='#142d49',MUTED='#526987',LINE='#d9e3ee',GREEN='#007966',RED='#bb164b';
function init(root,ask,{near=()=>true,now=Date.now,every=setInterval}={}){
 const theme=globalThis.theme115;
 const add=(p,t,s,css)=>{const n=document.createElement(t);if(s!=null)n.textContent=s;if(css)n.className=css;p.appendChild(n);return n};
 const say=(n,s)=>{if(n.textContent!==s)n.textContent=s};
 let v=null,asked=0,failed=0,busy=false,spot=null,drawn=null;
 root.replaceChildren();root.classList.add('l129');
 const head=add(root,'div',null,'l129-head');add(head,'h3','近 24 小时强平');
 const state=add(head,'p','正在读取…');state.setAttribute('role','status');
 const body=add(root,'div',null,'l129-body'),left=add(body,'div',null,'l129-sides');
 const sides=['long','short'].map(k=>{
  const box=add(left,'div',null,'l129-side');box.dataset.side=k;
  return {k,name:add(box,'b',(k==='long'?'多单':'空单')+'被强平'),sum:add(box,'strong'),top:add(box,'small')};
 });
 const plot=add(body,'div',null,'l129-plot'),area=add(plot,'div',null,'l129-area'),c=add(area,'canvas'),tip=add(plot,'p','','l129-tip');
 c.tabIndex=0;c.setAttribute('aria-label','每小时强平金额，左右键逐小时查看');
 const wrap=add(root,'div',null,'l129-scroll'),table=add(wrap,'table'),top=add(add(table,'thead'),'tr'),rows=add(table,'tbody');
 const heads=['交易所','多单','空单','笔数','收全的分钟','怎么算的'];for(const t of heads)add(top,'th',t);
 const note=add(root,'p','收到的强平全部相加，Gate、HTX、Bitget 等没有接入，所以会比全网统计小。OKX 和 Bybit 的数量是真实的，价格不是成交价。「收全」指这一分钟推送没有断过，没收全的分钟收到多少算多少。Hyperliquid 不推送强平，所以没有这一项。','l129-note');
 body.hidden=wrap.hidden=note.hidden=true;
 theme?.pen(c);theme?.on(()=>{drawn=null;draw()});
 function draw(){
  const W=area.clientWidth,H=area.clientHeight;
  if(!v||body.hidden||!W)return;
  const key=[v.end,W,H,spot].join();if(key===drawn)return;drawn=key;
  const dpr=Math.min(3,globalThis.devicePixelRatio||1),g=c.getContext('2d');
  c.width=Math.round(W*dpr);c.height=Math.round(H*dpr);g.setTransform(dpr,0,0,dpr,0,0);
  chart(g,W,H,spot);
  const h=v.hours[spot];
  say(tip,h?clock(h.t)+' 至 '+clock(Math.min(h.t+60*MIN,v.end)).slice(6)+'　多单 '+money(h.long)+'　空单 '+money(h.short)+'　'+num(h.n)+' 笔'+(h.full<h.minutes?'　'+h.minutes+' 分钟里收全 '+h.full+' 分钟':''):
   guide()+(matchMedia('(hover:hover)').matches?'鼠标移到柱子上看金额。':'点柱子看金额。'));
 }
 const guide=()=>'每根柱子一小时，向上绿色是被强平的多单，向下红色是空单。'+(v.hours.some(x=>x.full<x.minutes)?'浅色底是有分钟没收全的小时。':'');
 function chart(g,W,H,spot){
  const L=8,R=W-8,T=24,B=H-28,mid=(T+B)/2,step=(R-L)/v.hours.length,most=Math.max(1,...v.hours.flatMap(h=>[h.long,h.short]));
  const text=(x,y,s,color=MUTED,align='center',weight=500)=>{g.font=weight+' 13px "Microsoft YaHei",Arial,sans-serif';g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;g.fillText(s,x,y)};
  g.fillStyle='#fff';g.fillRect(0,0,W,H);
  const skip=Math.ceil(56/step);
  v.hours.forEach((h,i)=>{
   const x=L+i*step,w=Math.max(1,step*.72);
   // An hour with interruptions is shaded, there may have been more.
   if(h.full<h.minutes){g.fillStyle='#f4f7fb';g.fillRect(x,T,step,B-T)}
   g.globalAlpha=spot===null||spot===i?1:.5;
   g.fillStyle=GREEN;g.fillRect(x+(step-w)/2,mid-h.long/most*(mid-T),w,h.long/most*(mid-T));
   g.fillStyle=RED;g.fillRect(x+(step-w)/2,mid,w,h.short/most*(B-mid));
   g.globalAlpha=1;
   if(i%skip===0&&x+step/2>L+16)text(x+step/2,B+16,clock(h.t).slice(6));
  });
  g.strokeStyle=LINE;g.lineWidth=1;g.beginPath();g.moveTo(L,Math.round(mid)+.5);g.lineTo(R,Math.round(mid)+.5);g.stroke();
  const best=v.hours.reduce((a,h,i)=>['long','short'].reduce((b,k)=>h[k]>b.usd?{i,k,usd:h[k]}:b,a),{usd:0});
  // Above the bar, or beside the end of one that goes down to the hours.
  if(best.usd){
   const up=best.k==='long',x=L+(best.i+.5)*step,side=x-step*.36-6;
   if(up)text(Math.min(R-46,Math.max(L+46,x)),T-11,money(best.usd),GREEN,'center',700);
   else text(side>L+92?side:x+step*.36+6,B-9,money(best.usd),RED,side>L+92?'right':'left',700);
  }
 }
 // What it shows, for the picture that is saved of the page.
 const words=s=>[['b',s.name],['strong',s.sum],['small',s.top]].map(([kind,n])=>[kind,n.textContent]);
 const picture=()=>({title:head.children[0].textContent,said:state.textContent,...v&&{cards:sides.map(s=>({side:s.k,lines:words(s)})),
  plot:(g,w,h)=>chart(g,w,h,null),key:guide(),table:[heads,...[...rows.children].map(tr=>[...tr.children].map(td=>td.textContent))],total:true,note:note.textContent}});
 const pick=e=>{
  if(!v)return;
  const r=c.getBoundingClientRect(),i=Math.floor((e.clientX-r.left-8)/(r.width-16)*v.hours.length);
  spot=i>=0&&i<v.hours.length?i:null;draw();
 };
 c.addEventListener('pointermove',pick);c.addEventListener('pointerdown',pick);
 c.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch'){spot=null;draw()}});
 c.addEventListener('keydown',e=>{
  if(!v||!['ArrowLeft','ArrowRight','Escape'].includes(e.key))return;
  e.preventDefault();
  spot=e.key==='Escape'?null:Math.max(0,Math.min(v.hours.length-1,(spot??v.hours.length)+(e.key==='ArrowRight'?1:-1)));draw();
 });
 new ResizeObserver(()=>draw()).observe(area);
 function show(){
  const late=v&&now()-v.end>10*MIN;
  state.dataset.warn=String(!!(late||!v&&failed));
  if(!v)return say(state,failed?'暂时读不到，稍后会自动再试。':'正在读取…');
  say(state,'六所合计 · '+clock(v.start)+' 至 '+clock(v.end)+' GMT+8'+(late?' · 已经 '+Math.round((now()-v.end)/MIN)+' 分钟没有更新':''));
  body.hidden=wrap.hidden=note.hidden=false;
  for(const s of sides){
   const most=v.hours.reduce((a,h)=>h[s.k]>a[s.k]?h:a);
   say(s.sum,money(total(v.venues,s.k)));
   say(s.top,most[s.k]>0?'最多的一小时 '+clock(most.t)+'，'+money(most[s.k]):'没有收到');
  }
  rows.replaceChildren();
  const minutes=total(v.hours,'minutes');
  const line=(...cells)=>{const tr=add(rows,'tr');for(const s of cells)add(tr,'td',s)};
  for(const x of [...v.venues].sort((a,b)=>b.long+b.short-a.long-a.short))
   line(NAMES[x.id],money(x.long),money(x.short),num(x.n),x.id==='hyperliquid'?'—':num(x.full)+' / '+num(minutes),HOW[x.id]);
  line('六所合计',money(total(v.venues,'long')),money(total(v.venues,'short')),num(total(v.venues,'n')),num(total(v.hours,'full'))+' / '+num(minutes),'五所推送同时收全才算');
  draw();
 }
 async function tick(){
  // A minute is closed twelve seconds after its end.
  if(busy||!near()||now()-asked<(failed?Math.min(5,failed)*10000:20000)||v&&now()<v.end+MIN+14000){if(v&&near())draw();return}
  busy=true;asked=now();
  try{v=copy(await ask(),now());failed=0}catch{failed++}finally{busy=false}
  show();
 }
 every(tick,2000);tick();
 return {refresh:tick,picture};
}
return {copy,init,money};
})();
