// The public page around the live order book. Everything on it comes straight from
// the exchanges to the visitor's browser: no server of ours, no keys, no accounts.
// Whose order it is stays unknown, so every verdict is an inference and has to
// read like one.
function initOrders112(){
 const el=id=>document.getElementById(id),body=el('o112Body');
 // Markets this page leaves out. The page's connect-src has to follow this list.
 const hidden=['spot:coinbase','spot:okx','perp:okx'];
 for(const key of hidden)delete feeds112.venues[key];
 let machines=false,out=null,drawn=0,cost=0,due=null,events=[];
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
 const clock=t=>new Date(t+28800000).toISOString().slice(11,19);
 const span=ms=>ms<60000?Math.max(1,Math.round(ms/1000))+' 秒':ms<3600000?Math.round(ms/60000)+' 分钟':number(ms/3600000,1)+' 小时';
 const labels={machine:['机器单',''],tested:['经受过考验','good','考验过'],suspect:['有撤单前科','bad','撤过单'],resting:['长时间挂着','','久挂'],waiting:['还没受考验','','未考验'],new:['刚挂出','']};
 const results={filled:['被成交吃掉','good'],held:['靠近没撤','good'],dodged:['靠近就撤 · 疑似假墙','bad'],left:['远处撤走','']};
 const sideName=s=>s==='sell'?'卖':'买';
 function tag(p,[text,tone]){return add(p,'span',text,'o112-tag '+tone)}
 function table(p,heads,rows,empty){
  if(!rows.length)return add(p,'p',empty,'o112-note');
  const box=add(p,'div',null,'o112-scroll');box.tabIndex=0;
  const t=add(box,'table'),h=add(add(t,'thead'),'tr'),b=add(t,'tbody');
  for(const x of heads)add(h,'th',x,x==='依据'?'o112-text':'').scope='col';
  for(const row of rows){
   const r=add(b,'tr');
   for(const x of row){const td=add(r,'td');if(typeof x==='function')x(td);else td.textContent=x}
  }
 }
 const place=(side,p)=>td=>{add(td,'b',sideName(side)+' '+price(p),side==='sell'?'o112-down':'o112-up')};
 const cell=(main,small)=>td=>{add(td,'span',main);if(small)add(td,'small',small)};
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
  if(w.dodged)a.push('近一小时同样数量撤过 '+w.dodged+' 次');
  return a.join('，')||'暂无特别迹象';
 }
 // Nobody watched before the page was opened, so the record starts there.
 function event(key,e){
  if(!results[e.verdict]||e.verdict==='left'&&e.life<600000)return;
  events=[{...e,key},...events].slice(0,60);
 }
 const book=initBook112(el,{server:()=>null,known:()=>[],labels,results,span,why,event,drawn:()=>soon()});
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
   }else if(one)add(line,'strong',where+'最大：'+one.venue+' '+price(one.price)+' 的'+sideName(side)+'单，'+money(one.usd)+'，离现价 '+away(one.bps)+'，'+labels[one.label][0]+'。',side==='sell'?'o112-down':'o112-up');
   else add(line,'span',where+'没有机器单以外的大单。');
  }
 }
 function lists(){
  const now=Date.now(),m=book.walls();
  if(!m.mid)return void add(out,'p','盘口正在连接，暂时没有大单。','o112-note o112-warn');
  lead(out,m);
  const head=add(out,'div',null,'o112-head');
  add(head,'h2','现在挂着的大单');
  const toggle=add(head,'button',machines?'隐藏机器单':'显示机器单');toggle.type='button';
  toggle.onclick=()=>{machines=!machines;draw()};
  const rows=m.rows.filter(w=>machines||w.label!=='machine').slice(0,40);
  table(out,['价位 / 美元','市场','金额','离现价','已挂','判断','依据'],rows.map(w=>[place(w.side,w.price),w.venue,cell(money(w.usd),number(w.btc,2)+' BTC'),away(w.bps),
   (w.old?'至少 ':'')+span(Math.max(1000,now-w.since)),td=>tag(td,w.hedge?['疑似对冲','']:labels[w.label]),td=>{td.className='o112-text';td.textContent=why(w)}]),'目前没有机器单以外的大单。');
  add(add(out,'div',null,'o112-head'),'h2','价格靠近时发生了什么');
  const count=v=>events.filter(e=>e.verdict===v).length;
  add(out,'p','从 '+clock(opened)+' 打开页面开始记，刷新后重来。没撤 '+count('held')+' 次，被成交吃掉 '+count('filled')+' 次，靠近就撤 '+count('dodged')+' 次。','o112-note');
  table(out,['时间','市场','价位 / 美元','金额','结果','当时离现价','挂了多久','成交解释了多少'],events.slice(0,40).map(e=>[clock(e.t),market(e.key),place(e.side,e.price),money(e.usd),
   td=>tag(td,results[e.verdict]),away(e.bps),(e.old?'至少 ':'')+span(e.life),e.share==null?'—':number(100*e.share)+'%']),'还没有大单受到考验，页面开久一点才会有记录。');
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
 function draw(){
  drawn=Date.now();const from=performance.now();out=document.createElement('div');
  lists();
  out.className=body.className;morph(body,out);cost=performance.now()-from;
 }
 // The lists follow the book, four times a second at most and less on a slow device.
 function soon(){
  if(due)return;
  due=setTimeout(()=>{due=null;if(!document.hidden)draw()},Math.max(0,drawn+Math.max(250,25*cost)-Date.now()));
 }
 book.show(true);draw();
 setInterval(()=>{if(!document.hidden&&Date.now()-drawn>=1000)draw()},1000);
}
initOrders112();
