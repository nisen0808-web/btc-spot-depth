// Where the most longs and the most shorts would be liquidated right now, the same on
// both pages. Hyperliquid is the only venue that shows open positions with the price at
// which they are liquidated. The collector reads them one account at a time and hands
// out sums by price. How much of the open interest they stand for is said with them.
const levels129=(()=>{
const STEP=500,MIN=60000;
const F=Number.isFinite,N=Number.isSafeInteger;
// The answer of the collector, field by field.
function copy(v,now=Date.now()){
 const ok=(x,yes)=>{if(!yes)throw Error('levels');return x},some=(x,max)=>ok(x,F(x)&&x>=0&&x<=max),n=x=>ok(x,N(x)&&x>=0&&x<=1e6);
 const low=(x,step=STEP)=>ok(x,N(x)&&x>=0&&x%step===0),time=t=>ok(t,N(t)&&t>0&&t<=now+5*MIN),price=x=>ok(x,F(x)&&x>100&&x<1e7);
 const pair=x=>[some(x.long,1e7),some(x.short,1e7)],peak=(x,step)=>x===null?null:{p:low(x[0],step),usd:some(x[1],1e13),n:n(x[2])};
 const top=x=>({1:peak(x.long,100),2:peak(x.short,100)});
 ok(0,v?.version===129&&Array.isArray(v.bands)&&v.bands.length<=2000&&Array.isArray(v.past)&&v.past.length<=4);
 let last=-1;
 const oi=ok(v.oi,F(v.oi)&&v.oi>0&&v.oi<1e7);
 const found=pair(v.found),scan=v.scan,waiting=v.waiting===null?null:n(v.waiting);
 const progress=scan&&waiting!==null&&n(scan.mainLeft)+n(scan.subLeft)===waiting?
  [[n(scan.mainDone),scan.mainLeft],[n(scan.subDone),scan.subLeft]]:null;
 return {at:time(v.at),mark:price(v.mark),oi,waiting,progress,found,share:found.map(x=>x/oi),safe:pair(v.safe).map(x=>x/oi),
  accounts:v.accounts==null?null:n(v.accounts),oldest:v.oldest==null?null:time(v.oldest),
  bands:v.bands.map(b=>{ok(0,b[0]>last);last=low(b[0]);return [last,some(b[1],1e13),some(b[2],1e13),n(b[3]),n(b[4])]}),
  top:v.top?{...top(v.top),near:top(v.top.near)}:null,
  past:v.past.map(x=>({hours:n(x.hours),at:time(x.at),mark:price(x.mark),share:x.share.map(s=>some(s,1.05)),...x.top?{long:top(x.top)[1],short:top(x.top)[2]}:{long:peak(x.long),short:peak(x.short)}}))};
}
// The 500 dollars of price with the most on one side (1 long, 2 short), of all or within a
// tenth of the price, and how far the price is from their near edge. The collector lets
// them start at any full 100. An answer without that has the largest band instead. What
// holds the price itself is no level any more.
function find(v,k,near=false){
 if(v.top){const x=(near?v.top.near:v.top)[k];return x&&{...x,move:(k===1?x.p+STEP:x.p)/v.mark-1}}
 let best=null;const within=near?.1:Infinity;
 for(const b of v.bands){
  const p=b[0],edge=k===1?p+STEP:p,move=edge/v.mark-1;
  if((k===1?move>0:move<=0)||Math.abs(move)>within||!(b[k]>0)||best?.usd>=b[k])continue;
  best={p,usd:b[k],n:b[k+2],move};
 }
 return best;
}
const num=(x,n=0)=>x.toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n});
const money=x=>x>=1e8?num(x/1e8,2)+' 亿美元':x>=1e4?num(x/1e4)+' 万美元':num(x)+' 美元';
const percent=x=>x>1?'读数不一致':x>0&&x<.001?'不足 0.1%':x<1&&x>.999?'超过 99.9%':num(x*100,1)+'%';
const empty=v=>v.accounts===0||!v.found.some(Boolean);
const stale=(v,t)=>t-v.at>10*MIN||v.oldest!==null&&t-v.oldest>=3*60*MIN;
// Open interest is one side, in BTC. Both sides have the same denominator.
// A residual at the mark is unobserved notional, never a liquidation forecast.
function coverage(v,k,now){
 const i=k-1;
 if(stale(v,now))return '数据过期，暂停计算覆盖率';
 if(empty(v))return '暂无可核对的仓位';
 if(v.share[i]>1)return '已读量超过单边持仓，等待重查';
 const difference=(v.oi-v.found[i])*v.mark;
 return '持仓覆盖 '+percent(v.share[i])+' · 未覆盖约 '+money(difference);
}
const band=x=>x?num(x.p)+' 至 '+num(x.p+STEP)+' 美元':'—';
const clock=t=>new Date(t+8*60*MIN).toISOString().slice(5,16).replace('-','/').replace('T',' ');
const way=x=>(x.move>0?'再涨 ':'再跌 ')+num(Math.abs(x.move)*100,1)+'% 到';
const KEY='横轴是价格，每格 500 美元。绿色是价格跌到那里会被清算的多头，红色是涨到那里会被清算的空头。';
const INK='#142d49',MUTED='#526987',LINE='#d9e3ee',SIDE={1:'#007966',2:'#bb164b'};
// ask() resolves to the answer as it came, near() says whether anybody can see it.
function init(root,ask,{near=()=>true,now=Date.now,every=setInterval}={}){
 const theme=globalThis.theme115;
 const add=(p,t,s,css)=>{const n=document.createElement(t);if(s!=null)n.textContent=s;if(css)n.className=css;p.appendChild(n);return n};
 const say=(n,s)=>{if(n.textContent!==s)n.textContent=s};
 let v=null,asked=0,failed=0,busy=false,spot=null,drawn=null;
 root.replaceChildren();root.classList.add('l129');
 const head=add(root,'div',null,'l129-head');add(head,'h3','已核实样本中的最大清算位置');
 const state=add(head,'p','正在读取 Hyperliquid 的仓位…');state.setAttribute('role','status');
 const body=add(root,'div',null,'l129-body'),left=add(body,'div',null,'l129-sides');
 const sides=[2,1].map(k=>{
  const box=add(left,'div',null,'l129-side');box.dataset.side=k===1?'long':'short';
  return {k,name:add(box,'b',(k===1?'多头':'空头')+'最大清算位置'),where:add(box,'strong'),what:add(box,'span'),who:add(box,'small'),label:add(box,'small'),close:add(box,'span'),coverage:add(box,'small',null,'l129-coverage')};
 });
 const plot=add(body,'div',null,'l129-plot'),area=add(plot,'div',null,'l129-area'),c=add(area,'canvas'),tip=add(plot,'p','','l129-tip');
 c.tabIndex=0;c.setAttribute('aria-label','每个价位有多少仓位会被清算，左右键逐档查看');
 const moves=add(root,'details',null,'l129-moves');moves.open=true;add(moves,'summary','样本内清算位置与持仓覆盖率变化');
 const wrap=add(moves,'div',null,'l129-scroll'),table=add(wrap,'table'),top=add(add(table,'thead'),'tr'),rows=add(table,'tbody');
 const heads=['时间','当时价格','样本内空头最大档','样本内多头最大档','持仓覆盖率'];for(const t of heads)add(top,'th',t);
 const note=add(root,'p',null,'l129-note');
 body.hidden=moves.hidden=note.hidden=true;
 theme?.pen(c);theme?.on(()=>{drawn=null;draw()});
 // The chart ends where the largest levels are, or half and one and a half times the price.
 const range=()=>{
  const at=[find(v,1)?.p,find(v,2)?.p].filter(F);
  const lo=Math.min(v.mark*.6,...at.map(p=>p-4*STEP)),hi=Math.max(v.mark*1.4,...at.map(p=>p+5*STEP));
  return [Math.max(0,Math.floor(lo/STEP)*STEP),Math.ceil(hi/STEP)*STEP];
 };
 function draw(){
  const W=area.clientWidth,H=area.clientHeight;
  if(!v||body.hidden||!W)return;
  const key=[v.at,W,H,spot].join();if(key===drawn)return;drawn=key;
  const dpr=Math.min(3,globalThis.devicePixelRatio||1),g=c.getContext('2d');
  c.width=Math.round(W*dpr);c.height=Math.round(H*dpr);g.setTransform(dpr,0,0,dpr,0,0);
  chart(g,W,H,spot);
  const at=spot===null?null:v.bands.find(b=>b[0]===spot)??[spot,0,0,0,0];
  say(tip,at?band({p:at[0]})+'　'+([1,2].filter(k=>at[k]>0).map(k=>(k===1?'多头 ':'空头 ')+money(at[k])+'，'+at[k+2]+' 个仓位').join('　')||'没有读到会在这里清算的仓位'):
   KEY+(matchMedia('(hover:hover)').matches?'鼠标移到柱子上看金额。':'点柱子看金额。'));
 }
 function chart(g,W,H,spot){
  const [lo,hi]=range(),L=8,R=W-8,T=46,B=H-30,x=p=>L+(p-lo)/(hi-lo)*(R-L),shown=v.bands.filter(b=>b[0]>=lo&&b[0]<hi);
  const most=Math.max(1,...shown.flatMap(b=>[b[1],b[2]])),y=usd=>B-usd/most*(B-T);
  const text=(px,py,s,color=MUTED,align='center',weight=500,size=13)=>{g.font=weight+' '+size+'px "Microsoft YaHei",Arial,sans-serif';g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;g.fillText(s,px,py)};
  g.fillStyle='#fff';g.fillRect(0,0,W,H);
  g.fillStyle='#f4f7fb';g.fillRect(x(v.mark*.9),T-6,x(v.mark*1.1)-x(v.mark*.9),B-T+6);
  if(x(v.mark*1.1)-x(v.mark)>108)text(x(v.mark*1.1)-6,T+4,'离现价 10% 以内',MUTED,'right',500,12);
  g.strokeStyle=LINE;g.lineWidth=1;g.beginPath();g.moveTo(L,B+.5);g.lineTo(R,B+.5);g.stroke();
  const gap=[1000,2000,5000,10000,20000,50000,1e5].find(s=>(R-L)/((hi-lo)/s)>=74)??2e5;
  for(let p=Math.ceil(lo/gap)*gap;p<hi;p+=gap)if(x(p)>L+24&&x(p)<R-24)text(x(p),B+16,num(p));
  const wide=x(lo+STEP)-x(lo);
  for(const b of shown){
   // Both sides in one band stand next to each other.
   const both=b[1]>0&&b[2]>0;
   for(const k of [1,2]){
    if(!b[k])continue;
    const w=Math.max(1,(wide-1)/(both?2:1));
    g.globalAlpha=spot===null||spot===b[0]?1:.5;g.fillStyle=SIDE[k];
    g.fillRect(x(b[0])+(both&&k===2?w:0),Math.min(y(b[k]),B-1),w,Math.max(1,B-y(b[k])));
   }
  }
  g.globalAlpha=1;
  g.strokeStyle=INK;g.lineWidth=1.5;g.setLineDash([5,4]);g.beginPath();g.moveTo(x(v.mark),T-14);g.lineTo(x(v.mark),B);g.stroke();g.setLineDash([]);
  text(x(v.mark),T-24,'现价 '+num(v.mark),INK,'center',700);
  for(const k of [1,2]){
   const all=find(v,k);if(!all)continue;
   const px=x(all.p+STEP/2),label=(k===1?'多头最大 ':'空头最大 ')+num(all.p),half=62;
   // Beside the price, never on it.
   const clear=Math.abs(px-x(v.mark))>half+58?px:x(v.mark)+(k===1?-1:1)*(half+58);
   // Above the highest of the bars it reaches into.
   const high=Math.max(...v.bands.filter(b=>b[0]<all.p+STEP&&b[0]+STEP>all.p).map(b=>b[k]));
   text(Math.min(R-half,Math.max(L+half,clear)),Math.max(12,y(high)-12),label,SIDE[k],'center',700);
  }
 }
 // What it shows, for the picture that is saved of the page.
 const words=s=>[['b',s.name],['strong',s.where],['span',s.what],['small',s.who],['small',s.label],['span',s.close],['small',s.coverage]].filter(([,n])=>!n.hidden&&n.textContent).map(([kind,n])=>[kind,n.textContent]);
 const picture=()=>({title:head.children[0].textContent,said:state.textContent,...v&&{cards:sides.map(s=>({side:s.k===1?'long':'short',lines:words(s)})),
  plot:(g,w,h)=>chart(g,w,h,null),key:KEY,table:[heads,...[...rows.children].map(tr=>[...tr.children].map(td=>td.textContent))],note:note.textContent}});
 const pick=e=>{
  if(!v)return;
  const r=c.getBoundingClientRect(),[lo,hi]=range(),p=lo+(e.clientX-r.left-8)/(r.width-16)*(hi-lo);
  spot=p>=lo&&p<hi?Math.floor(p/STEP)*STEP:null;draw();
 };
 c.addEventListener('pointermove',pick);c.addEventListener('pointerdown',pick);
 c.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch'){spot=null;draw()}});
 c.addEventListener('keydown',e=>{
  if(!v||!['ArrowLeft','ArrowRight','Escape'].includes(e.key))return;
  e.preventDefault();
  const right=e.key==='ArrowRight',from=spot??Math.floor(v.mark/STEP)*STEP,list=v.bands.map(b=>b[0]).filter(p=>right?p>from:p<from);
  spot=e.key==='Escape'?null:(right?list[0]:list.at(-1))??spot;draw();
 });
 new ResizeObserver(()=>draw()).observe(area);
 function show(){
  const current=now(),late=v&&stale(v,current);
  state.dataset.warn=String(!!(late||failed||v&&(empty(v)||v.share.some(x=>x>1))));
  if(!v)return say(state,failed?'暂时读不到 Hyperliquid 的仓位，稍后会自动再试。':'正在读取 Hyperliquid 的仓位…');
  say(state,'真实仓位 · Hyperliquid · '+clock(v.at)+' GMT+8 · '+(late?'当时标记价 ':'标记价 ')+num(v.mark)+' 美元'+
   (late?current-v.at>10*MIN?' · 已经 '+Math.round((current-v.at)/MIN)+' 分钟没有更新，仅供回看':' · 仓位已过期，仅供回看':failed?' · 刷新失败，保留上次读数':''));
  body.hidden=note.hidden=moves.hidden=false;
  // Just started: the accounts are still being read for the first time.
  const early=!v.bands.length&&v.waiting!==0;
  for(const s of sides){
   say(s.coverage,coverage(v,s.k,current));
   s.coverage.dataset.warn=String(late||empty(v)||v.share[s.k-1]>1);
   const all=find(v,s.k),close=find(v,s.k,true),same=close&&close.p===all.p;
   say(s.where,all?band(all):early?'正在读取':'没有读到');
   say(s.what,all?money(all.usd)+'　'+way(all):'');
   say(s.who,all?all.n===1?'只有 1 个仓位，它一动这个位置就变':'共 '+all.n+' 个仓位':'');
   say(s.label,same?'也是离现价 10% 以内最大的':close?'离现价 10% 以内最大':early?'':'离现价 10% 以内未读到可用档');
   s.close.hidden=!close||same;
   if(!s.close.hidden)say(s.close,band(close)+'　'+money(close.usd)+'　'+way(close));
  }
  const cell=x=>x?band(x)+'，'+money(x.usd):'—',part=s=>s?'多头 '+percent(s[0])+'，空头 '+percent(s[1]):'—';
  const line=(when,mark,short,long,share)=>{const tr=add(rows,'tr');for(const s of [when,num(mark)+' 美元',cell(short),cell(long),part(share)])add(tr,'td',s)};
  rows.replaceChildren();
  line(late?'上次读数':'现在',v.mark,find(v,2),find(v,1),late||empty(v)?null:v.share);
  for(const x of v.past)line(x.hours+' 小时前（'+clock(x.at)+'）',x.mark,x.short,x.long,x.share);
  if(!v.past.length)add(add(rows,'tr'),'td','每小时存一次，满 1 小时后这里能看到位置往哪边移动。').colSpan=5;
  const progress=v.progress?v.progress.map(([done,left],i)=>(i?'子账户查询 ':'主账户 ')+num(done)+'/'+num(done+left)).join('，')+'。':'';
  const pending=v.waiting===null?'名单尚未核对。':v.waiting?'主账户和子账户还有 '+num(v.waiting)+' 项待核对，位置可能还会变。':'本轮名单已查完，名单以外仍有仓位。';
  say(note,progress+pending+'按 Hyperliquid 单边持仓 '+num(v.oi,2)+' BTC 分别计算多空覆盖率。'+
   (v.accounts?'已读 '+num(v.accounts)+' 个账户'+(v.oldest?'，最早读于 '+clock(v.oldest):'')+'。':'')+
   '只跟踪读取时价值至少 10 万美元的仓位。未覆盖金额是持仓差额按标记价折算的名义价值，含小仓位和未读账户，不能当作爆仓金额。未提供清算价的仓位只计持仓。'+
   (v.top?'样本按 500 美元区间找峰值，从哪个整百美元开始都可以，所以可能跨着图上两根柱子。':''));
  draw();
 }
 async function tick(){
  if(busy||!near()||now()-asked<(failed?Math.min(5,failed)*20000:MIN)){if(v&&near())draw();return}
  busy=true;asked=now();
  try{v=copy(await ask(),now());failed=0}catch{failed++}finally{busy=false}
  show();
 }
 every(tick,2000);tick();
 return {refresh:tick,picture};
}
return {copy,find,init,money,coverage,stale};
})();
