// The live order book, its large orders and the addresses behind some of them. The
// book comes straight from the exchanges to the visitor's browser. Two parts need a
// longer memory than a page has and come from records113. Except on Hyperliquid,
// whose order it is stays unknown, so every verdict is an inference and has to read
// like one.
function initOrders112(){
 const el=id=>document.getElementById(id),body=el('o112Body'),people=el('whaleBody');
 // Markets this page leaves out. The page's connect-src has to follow this list.
 const hidden=[];
 for(const key of hidden)delete feeds112.venues[key];
 let machines=false,out=null,drawn=0,cost=0,due=null,events=[];
 const whole={walls:false,events:false,wallets:false},FEW=10;let makers=false;
 const opened=Date.now();
 const add=(p,tag,text,cls)=>{
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  if(cls)n.className=cls;
  p.appendChild(n);return n;
 };
 const formats=[];
 const number=(x,d=0)=>(formats[d]??=new Intl.NumberFormat('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})).format(x);
 const money=x=>!Number.isFinite(x)?'—':Math.abs(x)>=1e8?number(x/1e8,2)+' 亿美元':number(x/1e4,Math.abs(x)<1e5?1:0)+' 万美元';
 const price=x=>number(x,Number.isInteger(x)?0:2);
 const share=(a,b)=>b?number(100*a/b)+'%':'—';
 const away=bps=>number(Math.abs(bps)/100,2)+'%';
 const clock=t=>new Date(t+28800000).toISOString().slice(11,19),day=t=>new Date(t+28800000).toISOString().slice(5,10).replace('-','/');
 const span=ms=>ms<60000?Math.max(1,Math.round(ms/1000))+' 秒':ms<3600000?Math.round(ms/60000)+' 分钟':number(ms/3600000,1)+' 小时';
 const labels={known:['已知地址','good'],machine:['机器单',''],tested:['经受过考验','good','考验过'],suspect:['有撤单前科','bad','撤过单'],resting:['长时间挂着','','久挂'],waiting:['还没受考验','','未考验'],new:['刚挂出','']};
 const results={filled:['被成交吃掉','good'],held:['靠近没撤','good'],dodged:['靠近就撤 · 疑似假墙','bad'],left:['远处撤走',''],back:['后撤','bad']};
 const roles={maker:'两边挂单 · 做市或网格',closeSell:'多头减仓',openSell:'挂空单',closeBuy:'空头平仓',openBuy:'等低价买入'};
 const sideName=s=>s==='sell'?'卖':'买';
 function tag(p,[text,tone]){return add(p,'span',text,'o112-tag '+tone)}
 // Phones show the rows of a wide table as cards. The roles keep it a table for a
 // reader that listens.
 function table(p,kind,heads,rows,empty){
  if(!rows.length)return add(p,'p',empty,'o112-note');
  const box=add(p,'div',null,'o112-scroll o112-'+kind+(kind==='tested'?'':' o112-cards'));box.tabIndex=0;
  const t=add(box,'table'),h=add(add(t,'thead'),'tr'),b=add(t,'tbody');
  for(const x of heads){const th=add(h,'th',x,x==='依据'||x==='最大几笔'?'o112-text':'');th.scope='col';th.role='columnheader'}
  t.role='table';h.role='row';
  for(const row of rows){
   const r=add(b,'tr');r.role='row';
   for(const x of row){const td=add(r,'td');td.role='cell';if(typeof x==='function')x(td);else td.textContent=x}
  }
 }
 const place=(side,p)=>td=>{add(td,'b',sideName(side)+' '+price(p),side==='sell'?'o112-down':'o112-up')};
 const cell=(main,small,cls)=>td=>{add(td,'span',main);if(small)add(td,'small',small,cls)};
 function why(w){
  if(w.ground)return w.ground;
  const a=[];
  if(w.group==='grid')a.push('同样数量两边都挂');
  if(w.group==='program')a.push('同样的零头数量挂在几个价位');
  if(w.group==='ladder')a.push('同样的整数数量分几个价位挂，可能是同一个人');
  if(w.joint)a.push('和别的大单同一瞬间挂出');
  if(w.moves)a.push('撤掉后换价重挂 '+w.moves+' 次');
  if(w.held)a.push('价格靠近过 '+w.held+' 次没撤');
  if(w.eaten>=1e4)a.push('已成交约 '+money(w.eaten));
  for(const [x,said] of [[w.hedge,'反向'],[w.twin,'']])if(x)a.push(x.venue+' 同时'+said+'挂出 '+number(x.btc,2)+' BTC，前后 '+number(x.gap)+' 毫秒，疑似同一套程序');
  if(w.back)a.push('价格靠近就往'+(w.side==='sell'?'上':'下')+'挪，'+[...w.path.slice(-4),w.price].map(price).join(' → '));
  else if(w.dodged)a.push('近一小时同样数量撤过 '+w.dodged+' 次');
  return a.join('，')||'暂无特别迹象';
 }
 // Nobody watched before the page was opened, so the record starts there.
 function event(key,e){
  if(!results[e.verdict]||e.verdict==='left'&&e.life<600000)return;
  events=[{...e,key},...events].slice(0,60);
 }
 // The page goes on below. What nobody can see is not drawn, and catches up later.
 const inSight=node=>{
  let yes=true;
  new IntersectionObserver(list=>{yes=list.at(-1).isIntersecting},{rootMargin:'300px'}).observe(node);
  return ()=>yes&&!document.hidden;
 };
 const ladder=inSight(el('b112')),listed=inSight(body),named=inSight(people),beside=inSight(el('a121'));
 const records=records113.reader(()=>Date.now()-opened>1500&&(ladder()||listed()||named()||beside()),()=>{follow();soon()});
 // The service finds the addresses and gets to each only once in a while. What the
 // ten that matter most hold right now comes straight from the exchange.
 const short=a=>a.slice(0,6)+'…'+a.slice(-4),owners=owners112(()=>soon());
 const wallet=()=>{
  const w=records.read()?.whales;
  return w?w.wallets.map(x=>{
   const o=owners.read(x.address);
   return o?{...x,...whales112.classify(o.rows,o.position,w.mid),position:o.position,checked:o.at}:x;
  }).filter(x=>x.role!=='none'):[];
 };
 const follow=()=>owners.watch(!ladder()&&!listed()&&!named()&&!beside()?[]:(records.read()?.whales?.wallets??[]).filter(x=>x.role!=='maker'&&(named()||x.big[0]?.usd>=1e6)).map(x=>x.address));
 // Large Hyperliquid orders outside market making, with what their owner holds.
 // An older look says too little about what is on the book now.
 const known=key=>key!=='perp:hyperliquid'?[]:wallet().filter(x=>x.role!=='maker'&&Date.now()-x.checked<180000).flatMap(x=>x.big.filter(o=>o.usd>=1e6).map(o=>({
  side:o.side,price:o.price,usd:o.usd,btc:o.usd/o.price,since:o.since,old:false,label:'known',intent:o.intent,
  said:(x.name||x.address.slice(0,6))+' '+(o.intent==='close'?(o.side==='sell'?'多头减仓':'空头平仓'):o.side==='sell'?'挂空单':'等低价买入'),
  ground:short(x.address)+(x.position.btc?' 持'+(x.position.btc>0?'多 ':'空 ')+number(Math.abs(x.position.btc),1)+' BTC':' 无持仓')+(x.record?.n?'，平仓胜率 '+share(x.record.wins,x.record.n)+'（'+x.record.n+' 单）':'')+'，查于 '+clock(x.checked)})));
 // What was recorded before the page was opened: the published minutes of the books,
 // and those of the liquidations.
 const recorded=async(at,lacks,forces)=>{
  const none=()=>null,minute=Math.floor(at/60000)*60000;
  const books=async()=>{
   const {fetchBatch}=await import('./data.js?v=139'),{rows}=await fetchBatch(60,'?after='+(minute-180000),8000);
   // The collector looks nine seconds into each minute.
   return past116.recent(rows.map(r=>({at:r.t*1000+9000,markets:r.markets})),at).map(f=>({at:f.at,books:f.markets.map(m=>({key:'spot:'+m.id,name:feeds112.venues['spot:'+m.id].name,at:f.at,x:past116.coarse(m)}))}));
  };
  const liquidations=async()=>{
   const r=await fetch('https://btc-spot-minute-sg-0qlf.onrender.com/public-minute/perps?after='+(minute-3660000),{credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)});
   if(!r.ok)throw Error();
   const v=await r.json(),rows=v.rows.filter(x=>x.t>=v.end-3600000);
   return past116.forced(validateMinute90({...v,rows},60).rows,60000,at,forces.map(k=>k.slice(5)));
  };
  const [frames,forced]=await Promise.all([lacks.books?books().catch(none):null,lacks.forced?liquidations().catch(none):null]);
  return {frames,forced};
 };
 const book=initBook112(el,{away:()=>!ladder(),server:()=>null,known,labels,results,span,why,event,past:recorded,drawn:()=>soon(),
  band:(key,type,x)=>{if(type==='end')chart.ended(key,x)},placed:(...x)=>chart.placed(...x),trade:(key,p,t)=>{if(key==='spot:binance')chart.trade(p,t)}});
 // Every wall the page follows, drawn over the candles. It uses the books that are open.
 const above=inSight(el('c119'));
 // What the service has watched around the clock. Until it answers the chart starts here.
 const history=async(part='')=>{
  const r=await fetch('https://btc-spot-minute-sg-0qlf.onrender.com/public-orders/walls'+part,{credentials:'omit',cache:'no-cache',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
  // A service from before there were parts sends everything at once, which will do.
  if(r.status===400&&part)return history();
  if(!r.ok)throw Error();
  return bands119.copy(await r.json(),Date.now());
 };
 const chart=initChart119(el,{away:()=>!above(),span,walls:book.bands,amount:book.amount,quiet:book.quiet,since:()=>opened,gap:key=>{const a=book.mid(key),b=book.mid('spot:binance');return a&&b?a/b-1:null},history,marks:()=>releases.marks(),picked:id=>releases.picked(id)});
 // The releases that the chart marks, and what happened around each of them.
 const releases=initRelease130(el,{chart:()=>chart});
 // Finished text from the service, held against the live book.
 const held=(side,price)=>{
  const who=(records.read()?.whales?.wallets??[]).filter(x=>x.big.some(o=>o.side===side&&o.price===price)).map(x=>owners.read(x.address));
  return who.length&&who.every(Boolean)?who.flatMap(x=>x.rows).filter(o=>o.k===(side==='sell'?1:0)&&o.p===price).reduce((s,o)=>s+o.q,0):null;
 };
 // No buyer offers as much as a sell order asks without getting it.
 const through=(key,side,price)=>{
  const across=lent.read(key)?.view()?.layers[0].book[side==='sell'?0:1];
  return !!across?.size&&(side==='sell'?Math.max(...across.keys())>=price:Math.min(...across.keys())<=price);
 };
 const reading=ai121.panel(el,{amount:book.amount,held,through,seen:()=>above()||beside()||listed()});
 const lent=book.lend(()=>chart.markets(),()=>chart.changed());
 // The picture is taken when the button is pressed. The book goes on underneath.
 // What became of it is said for a few seconds where the number of markets stands.
 const png=el('s116Png'),note=el('s116Note');let gone;
 const say=text=>{note.textContent=text;clearTimeout(gone);gone=setTimeout(()=>{note.textContent=''},8000)};
 pick131.init(png,el('s116Pick'),'book',()=>shot116.pieces,async chosen=>{
  png.disabled=true;
  let told='图没有生成，请再点一次';
  try{
   const s=await book.take(say);
   if(!s)told='现货盘口还没到，稍后再点';
   else if(await shot116.save(shot116.trim(shot116.draw(s),chosen),shot116.file(s)))told='已保存 '+clock(s.at)+' 的画面';
  }catch(error){console.error(error)}
  png.disabled=false;say(told);
 });
 const market=key=>feeds112.venues[key].name+(key.startsWith('spot')?' 现货':' 合约');
 function lead(p,m){
  const all=m.rows.reduce((a,w)=>a+w.usd,0),bots=m.rows.reduce((a,w)=>a+(w.label==='machine'?w.usd:0),0);
  const box=add(p,'div',null,'o112-lead');
  add(box,'p','中间价 '+number(m.mid,1)+'，看得到 '+m.rows.length+' 笔大单，共 '+money(all)+'，其中机器单占 '+share(bots,all)+'。');
  for(const side of ['sell','buy']){
   const rows=m.rows.filter(w=>w.side===side&&w.label!=='machine');
   const set=m.groups.filter(g=>g.kind==='ladder'&&g[side]).sort((a,b)=>b.usd-a.usd)[0];
   const line=add(box,'p'),one=rows[0],where=side==='sell'?'上方':'下方';
   if(set&&(!one||set.usd>one.usd)){
    const edge=side==='sell'?set.lo:set.hi;
    add(line,'strong',where+'最大：'+set.venue+' '+set[side]+' 笔各约 '+number(set.size,set.size%1?2:0)+' BTC 的'+sideName(side)+'单，'+price(set.lo)+' 至 '+price(set.hi)+'，共 '+money(set.usd)+'，离现价 '+away((edge/m.mid-1)*1e4)+'。',side==='sell'?'o112-down':'o112-up');
   }else if(one)add(line,'strong',where+'最大：'+one.venue+' '+price(one.price)+' 的'+sideName(side)+'单，'+money(one.usd)+'，离现价 '+away(one.bps)+'，'+(one.said??labels[one.label][0])+'。',side==='sell'?'o112-down':'o112-up');
   else add(line,'span',where+'没有机器单以外的大单。');
  }
 }
 // Ten rows tell the most. The rest is one press away, so the page stays short.
 const few=(key,rows)=>rows.slice(0,whole[key]?40:FEW);
 function more(key,n,unit){
  if(n<=FEW)return;
  const b=add(out,'button',whole[key]?'只看前 '+FEW+' '+unit:'显示全部 '+Math.min(n,40)+' '+unit,'o112-all');b.type='button';
  b.onclick=()=>{whole[key]=!whole[key];draw()};
 }
 function lists(){
  const now=Date.now(),m=book.walls();
  if(!m.mid)return void add(out,'p','盘口正在连接，暂时没有大单。','o112-note o112-warn');
  lead(out,m);
  const head=add(out,'div',null,'o112-head');
  add(head,'h2','现在挂着的大单');
  const toggle=add(head,'button',machines?'隐藏机器单':'显示机器单');toggle.type='button';
  toggle.onclick=()=>{machines=!machines;draw()};
  const all=m.rows.filter(w=>machines||w.label!=='machine'),rows=few('walls',all);
  table(out,'walls',['价位 / 美元','市场','金额','离现价','已挂','判断','依据'],rows.map(w=>[place(w.side,w.price),w.venue,cell(money(w.usd),number(w.btc,2)+' BTC'),away(w.bps),
   (w.old?'至少 ':'')+span(Math.max(1000,now-w.since)),td=>tag(td,w.hedge?['疑似对冲','']:w.said?[w.said,'good']:w.back?['后撤 '+w.back+' 次','bad']:labels[w.label]),td=>{td.className='o112-text';td.textContent=why(w)}]),'目前没有机器单以外的大单。');
  more('walls',all.length,'笔');
  past();
 }
 // Binance has been watched all day, the other markets only since the page is open.
 function past(){
  add(add(out,'div',null,'o112-head'),'h2','价格靠近时发生了什么');
  const data=records.read(),days=[['spot','Binance 现货'],['perp','Binance 合约']].map(([g,name])=>({name,key:g+':binance',...data?.[g]})).filter(d=>d.count);
  // What the page saw itself, until the service reports it.
  const own=events.filter(e=>!days.some(d=>d.key===e.key&&(e.t<=data.now-20000||d.events.some(x=>x.side===e.side&&x.price===e.price&&Math.abs(x.t-e.t)<5000))));
  for(const {name,count:c} of days)add(out,'p',name+'近 24 小时：'+(c.held+c.filled+c.dodged?'没撤 '+c.held+' 次，被成交吃掉 '+c.filled+' 次，靠近就撤 '+c.dodged+' 次。':'还没有大单受到考验。')+
   '另有机器单批量撤改 '+number(c.machine+c.quote)+' 次、挂出不到 10 秒就撤的 '+number(c.flash)+' 次，不算在内。','o112-note');
  if(!days.length)add(out,'p',records.failed()?'Binance 近 24 小时的记录暂时没有数据，稍后自动重试。下面只有打开页面以后看到的。':'Binance 近 24 小时的记录正在读取…','o112-note'+(records.failed()?' o112-warn':''));
  const mine=events.filter(e=>!days.some(d=>d.key===e.key)),n=v=>mine.filter(e=>e.verdict===v).length;
  add(out,'p',(days.length?'其他市场':'全部市场')+'从 '+clock(opened)+' 打开页面开始记，刷新后重来：没撤 '+n('held')+' 次，被成交吃掉 '+n('filled')+' 次，靠近就撤 '+n('dodged')+' 次。','o112-note');
  const tested=days.flatMap(d=>Object.entries(d.tested).map(([k,v])=>[d.name,labels[k][0],v.held,v.filled,v.dodged,share(v.dodged,v.held+v.filled+v.dodged)]));
  if(tested.length)table(out,'tested',['Binance 近 24 小时','靠近前的判断','没撤','被吃掉','靠近就撤','撤走占比'],tested,'');
  const rows=[...own,...days.flatMap(d=>d.events.map(e=>({...e,key:d.key})))].sort((a,b)=>b.t-a.t);
  table(out,'events',['时间','市场','价位 / 美元','金额','结果','当时离现价','挂了多久','成交解释了多少'],few('events',rows).map(e=>[Date.now()-e.t>43200000?day(e.t)+' '+clock(e.t):clock(e.t),market(e.key),place(e.side,e.price),money(e.usd),
   td=>tag(td,results[e.verdict]),away(e.bps),(e.old?'至少 ':'')+span(e.life),e.share==null?'—':number(100*e.share)+'%']),'还没有大单受到考验，页面开久一点才会有记录。');
  more('events',rows.length,'条');
 }
 function side(s){
  if(!s.n)return '—';
  return cell(money(s.usd),s.n+' 笔，'+(s.lo===s.hi?price(s.lo):price(s.lo)+' 至 '+price(s.hi)));
 }
 function wallets(){
  const w=records.read()?.whales;
  if(!w){add(out,'p',records.failed()||records.read()?'Hyperliquid 地址暂时没有数据，稍后自动重试。上面的实时订单簿不受影响。':'正在读取 Hyperliquid 地址…','o112-note'+(records.failed()?' o112-warn':''));return}
  const total=w.book?w.book.buy+w.book.sell:0,mine=w.list?w.list.buy+w.list.sell:0,box=add(out,'div',null,'o112-lead');
  add(box,'p','名单里有 '+w.watched+' 个地址挂着 BTC 大单，从 '+number(w.known)+' 个成交过的地址里筛出。'+(total?'在 '+price(w.book.lo)+' 至 '+price(w.book.hi)+' 之间，它们占全部挂单的 '+share(mine,total)+'，其中两边挂单的做市或网格占 '+share(w.list.maker,total)+'。其余不知道是谁的。':''));
  const head=add(out,'div',null,'o112-head'),all=wallet(),rows=all.filter(x=>makers||x.role!=='maker');
  add(head,'span','名单和胜率更新于 '+clock(w.at)+' GMT+8','o112-note');
  const toggle=add(head,'button',makers?'隐藏做市和网格':'显示做市和网格');toggle.type='button';
  toggle.onclick=()=>{makers=!makers;draw()};
  table(out,'wallets',['地址','疑似在做什么','平仓胜率','BTC 持仓','卖单','买单','最大几笔'],few('wallets',rows).map(x=>[
   cell(x.name||short(x.address),(x.name?short(x.address)+'，名字据公开报道　':'')+'查于 '+clock(x.checked)),
   cell(roles[x.role]||'—',x.twin?'和 '+x.twin[0].slice(0,6)+' 有 '+number(100*x.twin[1])+'% 价位相同，疑似同一套程序':'','o112-wrap'),
   x.record?.n?cell(share(x.record.wins,x.record.n),x.record.wins+'/'+x.record.n+' 单，净'+(x.record.pnl<0?'亏 ':'赚 ')+money(Math.abs(x.record.pnl))+(x.record.from?'，'+day(x.record.from)+' 起':''),'o112-wrap'):'—',
   x.position.btc?cell((x.position.btc>0?'多 ':'空 ')+number(Math.abs(x.position.btc),2)+' BTC','均价 '+price(x.position.entry)+(x.position.pnl==null?'':'，浮'+(x.position.pnl<0?'亏 ':'盈 ')+money(Math.abs(x.position.pnl)))):'无持仓',
   side(x.sell),side(x.buy),
   td=>{td.className='o112-text';for(const b of x.big.slice(0,3))add(td,'small',sideName(b.side)+' '+price(b.price)+'　'+money(b.usd)+'　'+(b.intent==='close'?'减仓':'开仓'))}
  ]),'名单里暂时没有单边挂大单的地址。');
  more('wallets',rows.length,'个');
 }
 // Only what differs is touched, so that a selection, the focus and a sideways
 // scrolled table survive a redraw several times a second.
 function morph(a,b){
  if(a.tagName!==b.tagName)return void a.replaceWith(b);
  if(a.className!==b.className)a.className=b.className;
  a.onclick=b.onclick;
  if(!b.children.length){if(a.children.length||a.textContent!==b.textContent)a.textContent=b.textContent;return}
  if(!a.children.length)a.textContent='';
  const x=[...a.children],y=[...b.children];
  y.forEach((n,i)=>x[i]?morph(x[i],n):a.appendChild(n));
  for(const n of x.slice(y.length))n.remove();
 }
 // Either part is drawn only while somebody can see it.
 function draw(){
  drawn=Date.now();const from=performance.now();
  for(const [node,seen,fill] of [[body,listed,lists],[people,named,wallets]])if(seen()){
   out=document.createElement('div');fill();out.className=node.className;morph(node,out);
  }
  cost=performance.now()-from;
 }
 // The lists follow the book, four times a second at most and less on a slow device.
 function soon(){
  if(due)return;
  due=setTimeout(()=>{due=null;if(listed()||named())draw()},Math.max(0,drawn+Math.max(250,25*cost)-Date.now()));
 }
 book.show(true);chart.show(true);lent.want(true);draw();
 setInterval(()=>{
  void records.tick();void reading.tick();follow();owners.tick();
  if((listed()||named())&&Date.now()-drawn>=500)draw();
 },500);
 return book.lend;
}
// The minute chart reads the same books.
globalThis.lend115=initOrders112();
