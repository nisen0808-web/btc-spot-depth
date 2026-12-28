'use strict';
// around(): {levels,day}, what stands above and below the chart on the page. With it whoever
// saves the picture picks from the whole page. Without it the picture is the chart.
function initFast86(root,step,read,near=()=>true,around=null){
 if(step!==60)throw Error('Only completed minutes are available');
 root.replaceChildren();root.classList.add('f86');
 const names=['Binance','Hyperliquid','OKX','Bybit','Deribit','Kraken'];
 const add=(p,t,s,css)=>{const n=document.createElement(t);if(s!=null)n.textContent=s;if(css)n.className=css;p.appendChild(n);return n};
 const bar=add(root,'div',null,'fbar');
 function select(label,keys,titles){
  const n=add(add(bar,'label',label),'select');n.setAttribute('aria-label',label);
  keys.forEach((x,i)=>add(n,'option',titles[i]).value=x);
  return n;
 }
 const market=select('合约',['binance','dual','six',...perpVenues90.slice(1)],['Binance','双所合计','六所合计',...names.slice(1)]);
 const length=select('最近',[60,240,720,1440],['1 小时','4 小时','12 小时','24 小时']);
 const bucket=select('强平分档',[100,200,500],['100 美元','200 美元','500 美元']);
 const forceSource=select('强平来源',['all','binance','hyperliquid','okx','bybit','deribit','kraken'],
  ['六所合计','Binance','Hyperliquid · 逐单核实','OKX · 按接管价','Bybit · 按破产价','Deribit','Kraken']);
 const follow=add(bar,'button','回到最新'),save=add(bar,'button','保存 PNG');
 follow.type=save.type='button';save.disabled=true;
 const choice=add(root,'div');choice.hidden=true;
 const status=add(root,'p','正在读取已完成的分钟数据…','fstatus');
 status.setAttribute('role','status');
 const coverage=add(root,'p','','coverage91');
 const wrap=add(root,'div',null,'fscroll'),c=add(wrap,'canvas');
 const theme=globalThis.theme115,word=(day,night)=>theme?.word(day,night)??day;
 theme?.pen(c);theme?.on(()=>{if(data)draw()});
 const point=add(root,'p','点击图表锁定分钟，点击下方热图或右侧金额条选择价格区间。','fpoint');
 c.width=1920;c.height=1510;c.tabIndex=0;c.hidden=true;
 c.setAttribute('aria-label','左右键逐分钟回看，上下键切换强平价档，End 回到最新');
 // The price in the violet frame, venue by venue, and what this picture is not.
 const same=add(root,'section',null,'same137');
 same.hidden=true;
 const detail=add(root,'details',null,'bands90'),caption=add(detail,'summary');
 const table=add(add(detail,'div',null,'fscroll'),'table'),titles=add(add(table,'thead'),'tr'),amountBody=add(table,'tbody');
 detail.hidden=true;
 const priceHead=add(titles,'th');
 for(const t of ['多单金额','空单金额','多单笔数','空单笔数'])add(titles,'th',t);
 const forceGrid=add(root,'section',null,'force91'),forceTitle=add(forceGrid,'h3','六所强平来源与覆盖');
 const venueTable=add(add(forceGrid,'div',null,'fscroll'),'table'),venueHead=add(add(venueTable,'thead'),'tr'),venueBody=add(venueTable,'tbody');
 for(const t of ['交易所','数据类型','本分钟推送','完整覆盖 / 分钟','整段笔数','多单金额','空单金额'])add(venueHead,'th',t);
 add(forceGrid,'p','每分钟分成 12 个五秒时段，五所推送同时收全才算覆盖完整。Hyperliquid 只计逐单核实的强平，可能漏掉小额。推送中断时仍计入已收到的金额，缺测且没有样本时显示 —。');
 const holding=add(root,'h3','所选分钟合约持仓','venue91');
 const grid=add(add(root,'div',null,'fscroll'),'table'),head=add(add(grid,'thead'),'tr'),body=add(grid,'tbody');
 const columns=['所选分钟','标记价 / 美元','持仓 / BTC','较上一分钟 / BTC','有效采样'];for(const t of columns)add(head,'th',t);
 add(root,'p','持仓每分钟采样 12 次。6 至 11 次取已有读数的均值，标为部分采样。▲ 是事后补回的分钟起点读数，不计入曲线和相邻分钟变化。');
 const help=add(root,'details');add(help,'summary','如何看图与核对覆盖范围');
 add(help,'p','标记价与持仓按交易所直采的分钟均值显示。双所为 Binance 和 Hyperliquid，组合的标记价取各所均值，持仓按 BTC 相加。每所至少 6 次有效采样，缺所留空。星号表示部分采样。Binance 和 OKX 持仓可能沿用不到 20 秒，Deribit 持仓延迟约 8 小时。');
 add(help,'p','▲ 表示这一分钟采集断线，数值事后从交易所历史补回。补回的是该分钟开始时的一个读数，不是分钟均值，所以不连进曲线，点选该分钟后列在下方表格。Kraken 可以逐分钟补，Binance、OKX、Bybit 每 5 分钟才有一个历史读数，中间的分钟仍是缺测。Hyperliquid 和 Deribit 不提供历史持仓，补不回来。');
 add(help,'p','强平来源独立于上方合约选择。六所合计把收到的强平全部相加。Binance、Deribit 和 Kraken 是成交金额，Kraken 方向按主动方判断。OKX 按强平委托的接管价、Bybit 按破产价计算，数量是真实的，金额和成交价会差一点。Gate、HTX、Bitget 等没有接入，所以会比全网统计小。');
 add(help,'p','Hyperliquid 不推送强平，由本站服务逐张主动单核实。主动单碰到常见做市地址时，看对方成交回执里有没有强平标记，其余的从大到小去交易所查。确认是强平才计入，并按整张单计。可能漏掉小额的单，所以不写覆盖率。这个做法上线之前的记录每 5 秒只查一笔，会明显偏小。');
 add(help,'p','分钟结束后等 12 秒封存。每所推送覆盖 12 / 12 才算完整，六所合计要求同一分钟除 Hyperliquid 以外的五所都完整。覆盖完整也不能保证收到每笔强平。0 表示覆盖期间未收到对应方向的样本，覆盖不完整且无样本时留空。缺口期间收到的样本仍计入金额。');
 add(help,'p','按成交价、接管价或破产价归入每 100 美元档，再合并到所选宽度，含下限、不含上限。每所的笔数和多空金额与该分钟核对一致才显示价档。灰底缺少可核对的分价数据，橙色表示推送覆盖不足。粗线为所选强平来源的标记价，六所合计时取 Binance。颜色和底色差得越多，已收金额越大。每个强平来源都用六所合计里最大的一格当最深的颜色，所以换来源以后，同样的颜色还是同样的金额。');
 add(help,'p','整段金额包括无法分档的强平。分价表与右侧横条只统计已核对的样本。1 USDT 按 1 美元折算。无法据此推算未平仓账户的清算价。');
 const ink='#142d49',muted='#526987',green='#007966',red='#bb164b',blue='#225ec6',line='#d9e3ee',grey='#dfe6f0',amber='#a85508',purple='#6045af';
 const fmt=(x,n=2)=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumFractionDigits:n}):'—';
 const money=x=>x==null?'—':x>=10000?fmt(x/10000)+' 万美元':fmt(x)+' 美元';
 const when=t=>new Date(t+28800000).toISOString().slice(5,16).replace('T',' ').replace('-','/');
 const name=()=>market.options[market.selectedIndex].textContent;
 const venue=id=>names[perpVenues90.indexOf(id)];
 const mended='事后从交易所历史补回分钟起点读数';
 const classify={all:'强平',fill:'强平成交',order:'强平委托',bankruptcy:'强平 · 破产价',sample:'已核实强平',unsupported:'暂无数据'};
 let data,rows=[],common,lock=null,focus=null,failed=false,busy=false,timer,rev=0,axis,lastFile='';
 const back=document.getElementById?.('spotJump');
 const query=back?new URLSearchParams(globalThis.location?.search):null;
 let originStep=60,waiting=null;
 // The minute that was looked at among the spot orders, with all six venues.
 function aim(at,step){
  originStep=step==='600'?600:60;
  if(!Number.isSafeInteger(at)||at<=0||at%60||at>Date.now()/1000)return false;
  lock=at*1000;waiting=focus=null;
  length.value='1440';market.value='six';forceSource.value='all';
  return true;
 }
 aim(Number(query?.get('at')),query?.get('step'));
 const X=138,W=1230,R=1407,RW=472,Y=884,H=408;
 function draw(){
  if(!data)return;
  const b=+bucket.value;
  const src=forceSource.value,combined=src==='all',label=combined?'六所合计':venue(src);
  const ref=combined?'binance':src;
  rows=modelFast86(data,market.value,b,src);
  const n=rows.length,dx=W/n,x=i=>X+dx*(i+.5),good=rows.filter(r=>r.price!=null);
  if(waiting!=null&&waiting<=rows.at(-1).t){lock=waiting;waiting=null}
  const expired=lock!=null&&lock<rows[0].t;
  if(expired){lock=rows[0].t;focus=null}
  if(lock!=null&&lock>rows.at(-1).t){waiting=lock;lock=null}
  const i=lock==null?n-1:(lock-rows[0].t)/60000,r=rows[i];
  if(back)back.href='./?at='+((waiting??r.t)/1000)+'&step='+originStep+'#history';
  const back115=r.filled.map(m=>venue(m.id)),missing=names.filter((s,k)=>!r.markets.some(m=>m.id===perpVenues90[k])&&!back115.includes(s));
  const partial=r.markets.filter(m=>m.n<12).map(m=>venue(m.id)+' '+m.n+'/12');
  const samplingNote=[missing.length?'该分钟持仓缺 '+missing.join('、'):'',back115.length?'▲ '+back115.join('、')+' '+mended:'',
   partial.length?'部分采样 '+partial.join('、'):''].filter(Boolean).join('　');
  const late=Date.now()-data.end>95000, fills=summarize90(rows);
  const stats=Object.fromEntries(perpVenues90.map(id=>[id,venueStats91(data.rows,id)]));
  const kind=combined?'all':stats[src].kind,type=classify[kind],sample=kind==='sample',absent=kind==='unsupported';
  const f=r.force,full=f.covered===r.expected;
  const priced=kind==='order'?'接管价':kind==='bankruptcy'?'破产价':combined?'价格':'成交价';
  const note=absent?'当前时段无此来源':sample?'逐单核实，可能漏掉小额':
   combined?'收到的强平相加，OKX 按接管价，Bybit 按破产价，Hyperliquid 只计已核实的单':
   kind==='order'?'强平委托按接管价计算，数量真实，价格不是成交价':kind==='bankruptcy'?'按破产价计算，数量真实，价格不是成交价':
   src==='kraken'?'已收强平成交，方向按主动方判断':'已收强平成交';
  const scope=absent?'未接入':sample?'逐单核实':combined?'推送完整 '+r.complete.length+' / 5 所':'推送覆盖 '+f.covered+' / 12';
  const period=absent?'暂无数据':sample?'不写覆盖率':'完整覆盖 '+fills.full+' / '+n+' 分钟';
  coverage.dataset.warn=String(!full||absent||sample||fills.full<n);
  coverage.textContent=label+'　·　'+note+(absent?'':'　·　本分钟'+scope+
   (combined&&r.complete.length?'（'+r.complete.map(venue).join('、')+'）':'')+'　·　整段'+period)+
   (data.rows.some(row=>row.liquidations)?'':'　·　当前接口仅提供 Binance 强平');
  forceTitle.textContent='六所强平来源与覆盖　·　近 '+n+' 分钟';
  venueBody.replaceChildren();
  for(const id of perpVenues90){
   const detail=stats[id],current=venueForce91(data.rows[i],id),tr=add(venueBody,'tr');
   const available=detail.kind!=='unsupported',sampled=detail.kind==='sample';
   tr.dataset.selected=String(combined?available:src===id);
   const received=current.kind==='unsupported'?'—':sampled?(current.n?'核实 '+current.n+' 笔':'—'):current.covered+' / 12';
   for(const value of [venue(id),classify[detail.kind],received,sampled?'逐单核实':available?detail.full+' / '+n:'—',
    detail.n||detail.full?fmt(detail.n):'—',money(detail.long),money(detail.short)])add(tr,'td',value);
  }
  const range=p=>fmt(p,0)+' 至 '+fmt(p+b,0)+' 美元';
  const bands=[...fills.bins].sort(([p],[q])=>q-p);
  const match=!fills.n&&!fills.full?'暂无可核对的数据':'已分档 '+fmt(fills.matched)+' / '+fmt(fills.n)+' 笔';
  detail.hidden=absent;
  priceHead.textContent='整段'+priced+'档 / 美元';
  caption.textContent=label+' '+type+'分价表　·　'+match+'　·　每档 '+b+' 美元';
  amountBody.replaceChildren();
  for(const [p,[l,s,nl,ns]] of bands){
   const tr=add(amountBody,'tr');
   for(const v of [range(p),money(l/100),money(s/100),fmt(nl),fmt(ns)])add(tr,'td',v);
  }
  const none=absent?'该时段无此来源':fills.n?'有强平汇总，暂无可核对的'+priced+'档':
   sample?'该时段没有核实到强平':fills.full?'该时段未收到强平':'强平推送覆盖不足，暂无样本';
  if(!bands.length)add(add(amountBody,'tr'),'td',none).colSpan=5;
  status.dataset.error=String(failed||late||r.price==null);
  status.textContent=(failed?'更新失败，保留上次数据。':late?'数据更新延迟。':'')+
   (waiting!=null?'所选 '+when(waiting)+' 尚未封存，暂时显示最新分钟。':expired?'原时刻超出窗口，已定位最早一分钟。':'')+
   (lock==null?'跟随最新':'已锁定')+'　'+when(r.t)+' GMT+8　'+name()+' 有效 '+good.length+' / '+n+' 分钟　'+
   (samplingNote||'该分钟六所持仓采样完整')+
   (good.length&&good[0].t>rows[0].t?'　最早有效 '+when(good[0].t):'')+
   '　·　'+label+' '+type+'　·　'+match;
  body.replaceChildren();
  perpVenues90.forEach((id,j)=>{
   const a=r.markets.find(m=>m.id===id),prev=rows[i-1]?.markets.find(m=>m.id===id),tr=add(body,'tr');
   const diff=a&&prev?a.btc-prev.btc:null,old=r.filled.find(m=>m.id===id),v=a??old;
   const sampling=old?'▲ 事后补回':!a?'— 缺测':a.n+' / 12'+(a.n<12?' 部分采样':'');
   [names[j]+(id==='deribit'?'（持仓延迟）':''),fmt(v?.price),fmt(v?.btc),diff>0?'+'+fmt(diff,4):fmt(diff,4),sampling].forEach(s=>add(tr,'td',s));
   if(old)tr.title=mended;
  });
  c.hidden=false;
  const g=c.getContext('2d');
  g.lineCap='round';g.lineJoin='round';
  function rect(a,b,w,h,color){g.fillStyle=color;g.fillRect(a,b,w,h)}
  function text(x,y,s,size=20,color=ink,align='left',weight=500,max=1800){
   g.font=weight+' '+size+'px "Microsoft YaHei",Arial,sans-serif';g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;g.fillText(s,x,y,max);
  }
  function rule(a,y,b,z,color=line,w=1){g.beginPath();g.moveTo(a,y);g.lineTo(b,z);g.lineWidth=w;g.strokeStyle=color;g.stroke()}
  function series(values,y,col,width){
   let last=null;
   values.forEach((v,k)=>{
    if(!Number.isFinite(v)){last=null;return}
    const py=y(v);
    if(last!=null)rule(x(k-1),last,x(k),py,col,width);
    else rect(x(k)-1.5,py-1.5,3,3,col);
    last=py;
   });
  }
  function ticks(py){
   for(let j=0;j<6;j++){
    const k=Math.round((n-1)*j/5);
    text(x(k),py,when(rows[k].t).slice(6),18,muted,j===0?'left':j===5?'right':'center');
   }
  }
  const cursor=(a,b)=>{g.setLineDash([6,5]);rule(x(i),a,x(i),b,purple,2);g.setLineDash([])};
  rect(0,0,c.width,c.height,'#fff');
  text(36,48,'BTC 永续持仓与清算',40,ink,'left',700);
  text(510,49,name()+'   /   1 分钟',27,blue,'left',700);
  text(1880,48,when(rows[0].t)+' 至 '+when(rows.at(-1).t)+' GMT+8',24,ink,'right');
  rule(36,94,1880,94);
  text(X,130,'标记价  '+fmt(r.price)+' 美元',26,ink,'left',700);
  text(X+454,130,'持仓  '+fmt(r.btc)+' BTC'+(r.partial?' *':''),26,blue,'left',700,438);
  text(X+W,130,good.length+' / '+n+' 分钟有效'+(failed||late?'　数据延迟':''),20,failed||late?amber:muted,'right');
  text(R,130,'所选分钟   '+when(r.t),23,ink,'left',700);
  function trend(key,top,h,color){
   const values=good.map(q=>q[key]);
   rect(X,top,W,h,'#f5f8fc');
   rows.forEach((q,k)=>{
    if(q.price==null)rect(X+k*dx,top,dx+.1,h,grey);
    else if(q.partial)rect(X+k*dx,top,dx+.1,3,'#db8a30');
   });
   // Under the minute, so that the gap in the curve stays a gap.
   g.fillStyle=purple;
   rows.forEach((q,k)=>{if(!q.mended)return;g.beginPath();g.moveTo(x(k),top+h+3);g.lineTo(x(k)-6,top+h+14);g.lineTo(x(k)+6,top+h+14);g.fill()});
   if(!values.length){text(X+W/2,top+h/2,'所选交易所缺少共同采样',20,muted,'center');return}
   const hi=Math.max(...values),lo=Math.min(...values),mid=(hi+lo)/2,span=Math.max(.05,(hi-lo)*.58);
   const y=v=>top+h/2+(mid-v)/span*h/2;
   for(const v of [mid+span,mid,mid-span]){
    rule(X,y(v),X+W,y(v));text(X-12,y(v),fmt(v),18,muted,'right',500,X-20);
   }
   const start=rows.indexOf(good[0])*dx;
   if(key==='price'&&start>=340)text(X+start/2,top+h*.32,when(good[0].t)+' 前缺少所选合约数据',20,muted,'center',500,start-36);
   cursor(top,top+h);series(rows.map(q=>q[key]),y,color,3);
   if(r[key]!=null)rect(x(i)-4,y(r[key])-4,8,8,color);
  }
  trend('price',171,209,ink);
  text(R,187,label+'  ·  本分钟'+type,22,ink,'left',700,RW);
  text(R,232,'多单   '+money(f.long),23,green,'left',700,RW);
  text(R,273,'空单   '+money(f.short),23,red,'left',700,RW);
  text(R,317,(f.n||full?f.n+' 笔':'未确认')+'　'+scope,19,full?muted:amber,'left',500,RW);
  const unknown=absent?'当前时段无此来源':sample?'本分钟没有核实到强平':'覆盖不足，无法判断是否有强平';
  text(R,361,f.n?(r.bins?'本分钟'+priced+'档已核对 '+r.matched+' / '+f.n+' 笔':'本分钟缺少可核对的'+priced+'档'):full?'本分钟未收到强平':unknown,19,muted,'left',500,RW);
  text(X,416,'永续持仓  /  BTC',21,blue,'left',700);
  text(X+W,416,(rows.some(q=>q.mended)?'▲ 断线后补回　·　':'')+'灰色缺测　·　橙线或 * 为部分采样',18,muted,'right');
  trend('btc',443,108,blue);
  text(R,434,'较上一分钟持仓变化',20,muted);
  const change=r.btc==null||rows[i-1]?.btc==null?null:r.btc-rows[i-1].btc;
  text(R,485,(change>0?'+':'')+fmt(change,4)+' BTC',30,blue,'left',700);
  text(R,532,['six','deribit'].includes(market.value)?'含 Deribit 延迟约 8 小时的持仓':'按有效采样计算分钟均值',19,muted);
  text(X,594,label+'  '+type,24,ink,'left',700);
  text(X+W,594,'上方为多单　下方为空单　·　'+(sample||absent?period:'橙色覆盖不足'),19,muted,'right');
  const {deepest,venues,peak,most,lo,top,whole,totalBins}=scale(b);
  const maxForce=Math.max(1,...rows.map(q=>Math.max(q.force.long||0,q.force.short||0)));
  if(fills.n)for(const sign of [-1,1])text(X-12,674+sign*48,money(maxForce),17,sign<0?green:red,'right',500,122);
  rows.forEach(({force:f,expected},k)=>{
   const a=X+dx*k;
   if(f.covered<expected)rect(a,615,dx+.1,118,sample&&f.n?'#f7fafc':f.covered||f.n?'#ffebd2':grey);
   if(f.long)rect(a,674,dx,-Math.max(1,56*f.long/maxForce),green);
   if(f.short)rect(a,674,dx,Math.max(1,56*f.short/maxForce),red);
  });
  rule(X,674,X+W,674);cursor(615,733);
  text(R,589,label+'  ·  整段'+type,22,ink,'left',700,RW);
  text(R,634,'多单   '+money(fills.long),23,green,'left',700,RW);
  text(R,674,'空单   '+money(fills.short),23,red,'left',700,RW);
  text(R,718,(fills.n||fills.full?fmt(fills.n)+' 笔':'未确认')+'　'+period,19,fills.full<n?amber:muted,'left',500,RW);
  ticks(761);
  rule(36,792,1880,792);
  text(36,830,label+'  ·  '+(absent?type:type+'价档'),28,ink,'left',700,394);
  text(455,831,'每档 '+b+' 美元',21,blue,'left',700);
  // Drawn in steps of the same strength as the cells.
  for(const [at,side,col] of [[620,'多单',green],[770,'空单',red]]){
   text(at,831,side,20,col,'left',700);
   for(let j=0;j<10;j++){g.globalAlpha=.24+.76*j/9;rect(at+48+j*8,822,8.4,18,col)}
   g.globalAlpha=1;
  }
  text(X+W,831,(deepest?word('最深 ','最亮 ')+money(deepest/100):'暂无可核对的价档')+'　·　'+word('深蓝线为 ','亮线为 ')+venue(ref)+' 标记价',18,muted,'right',500,440);
  text(R,831,'整段分价合计',22,ink,'left',700);
  text(R+RW,831,match,18,fills.matched<fills.n?amber:muted,'right');
  const marks=rows.map(row=>row.markets.find(m=>m.id===ref)?.price);
  const low=Math.max(0,lo-Math.max(1,Math.floor((7-(top-lo)/b)/2))*b);
  const hi=Math.max(low+b*8,top+2*b);
  const dy=b*H/(hi-low),y=v=>Y+H*(hi-v)/(hi-low);
  rect(X,Y,W,H,'#f7fafc');rect(R,Y,RW,H,'#f7fafc');
  rows.forEach((q,k)=>{
   const left=X+dx*k;
   if(!q.bins)rect(left,Y,dx+.1,H,grey);
   if(!sample&&!absent&&(q.force.covered<q.expected||q.matched<q.force.n))rect(left,Y,dx+.1,4,'#df8b2d');
   if(q.bins)for(const [p,a] of q.bins){
    const split=a[0]&&a[1]?2:1;
    for(let side=0;side<2;side++)if(a[side]){
     g.globalAlpha=.24+.76*Math.sqrt(a[side]/deepest);
     rect(left,y(p+b)+(split===2?side*dy/2:0),Math.max(dx,1),Math.max(.7,dy/split-.6),side?red:green);
     g.globalAlpha=1;
    }
   }
  });
  const skip=Math.max(1,Math.ceil(30/dy));
  if(top)for(let p=low;p<hi;p+=skip*b){
   text(X-12,y(p+b/2),fmt(p,0),18,muted,'right');rule(X,y(p),R+RW,y(p));
  }
  if(lock==null||focus==null||focus<low||focus>=hi)focus=most;
  axis={low,hi,b,dx};
  cursor(Y,Y+H);series(marks,y,'#fff',7);series(marks,y,ink,3);
  const labels=[];
  for(const [p,[l,s]] of [...bands].sort((a,b)=>b[1][0]+b[1][1]-a[1][0]-a[1][1])){
   const py=y(p+b/2),h=Math.max(1,Math.min(22,dy*.64)),unit=256/peak,wide=x=>x&&Math.max(2,x*unit);
   if(l)rect(R,py-h/2,wide(l),h,green);
   if(s)rect(R+wide(l),py-h/2,wide(s),h,red);
   if(labels.every(l=>Math.abs(py-l)>=22)){
    text(R+RW-6,py,money((l+s)/100),18,l&&s?ink:l?green:red,'right',700,198);
    labels.push(py);
   }
  }
  if(!bands.length)text(R+RW/2,Y+H/2,none,20,muted,'center',500,RW-22);
  if(focus!=null){
   g.strokeStyle=purple;g.lineWidth=2;g.strokeRect(X,y(focus+b),W,dy);
   if(dy>5)rect(R-8,y(focus+b),4,dy,purple);
  }
  ticks(1323);
  text(R,1323,absent?'暂无强平数据':sample?'灰底无已核实的分价样本':'灰底缺分价　·　橙线覆盖或分价不足',18,muted);
  const desc=a=>a?'多单 '+money(a[0]/100)+'　空单 '+money(a[1]/100)+'　'+fmt(a[2]+a[3])+' 笔':'本档未收到强平';
  const total=focus==null||!bands.length?none:range(focus)+'　整段已分档　'+desc(fills.bins.get(focus));
  const local=when(r.t)+'　'+(r.bins?(focus==null?'该分钟未收到强平':desc(r.bins.get(focus))):f.n?'本分钟有强平汇总，缺少可核对的价档':absent||sample?unknown:'本分钟推送覆盖不足')+
   (f.n>r.matched&&r.matched?'　另有 '+(f.n-r.matched)+' 笔缺价档':'');
  text(36,1370,total,23,ink,'left',700,1820);
  text(36,1410,local,20,muted,'left',500,1820);
  rule(36,1434,1880,1434);
  text(36,1470,label+'　·　'+note+'。'+(absent?'':'这些强平已经发生，没有按杠杆推算。缺少分价时仍计入整段汇总。')+'时间为 GMT+8。',19,muted,'left',500,1440);
  text(1880,1470,'交易所直采  /  @PhyrexNi',20,ink,'right',700);
  if(!bare){
   g.save();g.translate(960,755);g.rotate(-.066);g.globalAlpha=.046;
   text(0,0,'@PhyrexNi',270,ink,'center',700,1720);g.restore();
  }
  point.textContent=total+'　·　'+local+'　·　点击图表锁定，方向键回看，End 回到最新。';
  compare(venues,b,r,data.rows[i],deepest,totalBins,whole[i]);
  save.disabled=!good.length&&!fills.n&&!fills.full;
  lastFile='BTC-'+market.value+'-1m-'+r.t+'-'+b+'USD'+'-'+src+'.png';
 }
 // What stays when the source is changed: the strength of colour and the length of a bar
 // for one amount, the prices at the side, and the price in the frame. Each source used to be shaded by its own
 // largest cell, so that 4 dollars on Kraken were as dark as 100,000 on Binance.
 function scale(b){
  if(common?.data===data&&common.b===b)return common;
  const whole=data.rows.map(q=>minuteForce91(q,'all',b)),totalBins=summarize90(whole).bins,bands=[...totalBins];
  let deepest=0;
  for(const {bins} of whole)if(bins)for(const [l,s] of bins.values())deepest=Math.max(deepest,l,s);
  const venues=perpVenues90.map(id=>{
   const parts=data.rows.map(q=>minuteForce91(q,id,b));
   // An empty Map is a checked minute with no fills. null means no price breakdown.
   return {id,bins:parts.some(q=>q.bins)?summarize90(parts).bins:null};
  });
  let most=null,peak=1;
  for(const [p,[l,s]] of bands)if(most==null||l+s>peak){most=p;peak=Math.max(1,l+s)}
  let lo=Infinity,top=0;
  const reach=p=>{lo=Math.min(lo,p);top=Math.max(top,p)};
  for(const [p] of bands)reach(p);
  for(const q of data.rows)for(const m of q.markets)reach(Math.floor(m.price/b)*b);
  return common={data,b,deepest,venues,peak,most,lo:top?lo:0,top,whole,totalBins:whole.some(q=>q.bins)?totalBins:null};
 }
 function compare(venues,b,r,row,deepest,totalBins,current){
  same.replaceChildren();
  const box=add(same,'div');
  add(box,'h3','同一个价位，六所各强平了多少');
  if(focus==null)add(box,'p','这段时间没有可核对的价档。');
  else{
   add(box,'p',fmt(focus,0)+' 至 '+fmt(focus+b,0)+' 美元，点上面的图换价位。');
   const table=add(add(box,'div',null,'fscroll'),'table'),head=add(add(table,'thead'),'tr'),body=add(table,'tbody');
   for(const t of ['强平来源','整段多单','整段空单',when(r.t)+' 多单',when(r.t)+' 空单'])add(head,'th',t);
   const line=(id,bins,now)=>{
    const tr=add(body,'tr');tr.dataset.selected=String(forceSource.value===id);
    add(tr,'td',id==='all'?'六所合计':venue(id));
    for(const map of [bins,now])for(const k of [0,1])add(tr,'td',map?money((map.get(focus)?.[k]??0)/100):'—');
   };
   for(const {id,bins} of venues)line(id,bins,minuteForce91(row,id,b).bins);
   // Use the chart's combined minute. One quiet feed cannot establish zero for all six.
   line('all',totalBins,current.bins);
   add(box,'p','只合计已核对价档的强平。— 表示对应时段没有可核对的分价，0 美元表示已核对的样本里没有这一档的金额。OKX 按接管价、Bybit 按破产价，可能落在相邻价档。');
   const checked=current.force.n?'共收到 '+fmt(current.force.n)+' 笔，已分档 '+fmt(current.matched)+' 笔':current.bins?'未收到强平':'覆盖不足，无法确认是否有强平';
   add(box,'p','所选分钟推送完整 '+current.complete.length+' / 5 所，'+checked+'。Hyperliquid 只计已核实的单。');
  }
  const say=add(same,'div');
  add(say,'h3','颜色怎么看');
  add(say,'p',deepest?'六所用同一个标准上色，'+word('最深','最亮')+'代表 '+money(deepest/100)+'，是所选时段和分档里六所合计最大的一格。换强平来源以后，同样的颜色还是同样的金额，右边的横条也一样。':'所选时段暂无可用于上色的强平金额。');
  add(say,'h3','有没有杠杆假设');
  const p=add(say,'p','没有。这里画的是已经发生的强平，金额和价格来自交易所，不是按几倍杠杆推算哪里会被清算。交易所的强平数据里没有杠杆倍数，所以也标不出杠杆分布。');
  if(around){
   const q=add(say,'p','还没发生的，看最上面的');
   add(q,'a','已核实样本中的最大清算位置').href='#levels129';
   add(q,'span','，用的是 Hyperliquid 的真实仓位，也没有杠杆假设。');
  }
  same.hidden=false;
 }
 function move(k,p){
  if(!rows.length)return;
  waiting=null;
  lock=rows[Math.max(0,Math.min(rows.length-1,k))].t;
  if(p!=null)focus=Math.max(axis.low,Math.min(axis.hi-axis.b,p));
  draw();
 }
 c.onclick=e=>{
  const a=c.getBoundingClientRect(),cx=(e.clientX-a.left)*c.width/a.width,cy=(e.clientY-a.top)*c.height/a.height;
  if(!axis||!rows.length||cx<X||cx>R+RW||(cx>=X+W&&cx<R))return;
  const k=cx>=R?rows.findIndex(q=>q.t===(lock??rows.at(-1).t)):Math.floor((cx-X)/axis.dx);
  if(cy>=Y&&cy<Y+H)move(k,Math.floor((axis.hi-(cy-Y)/H*(axis.hi-axis.low))/axis.b)*axis.b);
  else if(cx<X+W&&cy>=160&&cy<=735)move(k);
 };
 c.onmousemove=e=>{
  const a=c.getBoundingClientRect(),k=axis?Math.floor(((e.clientX-a.left)*c.width/a.width-X)/axis.dx):-1,cy=(e.clientY-a.top)*c.height/a.height;
  const tip=cy>=160&&cy<=735&&rows[k]?.mended?when(rows[k].t)+'　'+mended:'';
  if(c.title!==tip)c.title=tip;
 };
 c.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','End'].includes(e.key)||!rows.length)return;
  e.preventDefault();
  if(e.key==='End'){follow.onclick();return}
  const k=rows.findIndex(q=>q.t===(lock??rows.at(-1).t));
  move(k+(e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0),focus==null?null:focus+(e.key==='ArrowUp'?1:e.key==='ArrowDown'?-1:0)*axis.b);
 };
 const cells=el=>[...el.children].map(tr=>[...tr.children].map(td=>td.textContent));
 const items=()=>[['levels','已核实样本中的最大清算位置'],['trend','标记价、持仓和强平走势'],['bands','强平价档'],['venues',holding.textContent],['day','近 24 小时强平']].map(([id,name])=>({id,name}));
 // The heading and the last line of the chart go with either half of it. The watermark lies
 // across both, so a half is drawn without it.
 const half=chosen=>chosen&&chosen.has('trend')!==chosen.has('bands');
 function page(chosen){
  const {levels,day}=around(),on=id=>chosen.has(id),chart=on('trend')||on('bands');
  return sheet131.make([on('levels')&&levels,
   chart&&{from:c,cuts:[[0,96],on('trend')&&[96,792],on('bands')&&[792,1432],[1432,1510]].filter(Boolean),marked:!half(chosen)},
   on('venues')&&{title:holding.textContent,said:when((rows.find(q=>q.t===lock)??rows.at(-1)).t)+' GMT+8',table:[columns,...cells(body)]},on('day')&&day].filter(Boolean),'BTC 合约持仓与清算',when(Date.now()));
 }
 let bare=false;
 function store(chosen){
  if(save.disabled)return;
  const file=lastFile,dark=theme?.dark,again=dark||half(chosen);
  let out=c;
  const paint=()=>{bare=half(chosen);if(again)draw();bare=false;if(chosen)out=page(chosen)};
  // The picture is taken by day. At night the page has it back before it is shown.
  if(dark)theme.day(paint);else paint();
  out.toBlob(blob=>{
   if(!blob){status.textContent='PNG 生成失败，请重试。';return}
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);
   a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  },'image/png');
  if(again)draw();
 }
 if(around)pick131.init(save,choice,'futures',items,store);else save.onclick=()=>store(null);
 follow.onclick=()=>{waiting=lock=focus=null;draw()};
 market.onchange=()=>draw();
 bucket.onchange=()=>{focus=null;draw()};
 forceSource.onchange=()=>draw();
 const visible=()=>!document.hidden&&near()&&!root.closest('[hidden]');
 async function poll(){
  clearTimeout(timer);
  if(!visible()||busy)return;
  busy=true;const id=rev;
  try{
   const count=+length.value,v=await read(count);
   if(id!==rev)return;
   validateMinute90(v,count);
   if(data&&v.end<data.end)throw Error('stale');
   data=v;failed=false;draw();
  }catch{
   if(id===rev){
    failed=true;
    if(data)draw();
    else{status.dataset.error='true';status.textContent='尚未取得一分钟合约数据，稍后自动重试。'}
   }
  }finally{
   busy=false;
   if(visible())timer=setTimeout(poll,id!==rev?0:failed||Date.now()-data.end>95000?15000:60000-(Date.now()-13500)%60000);
  }
 }
 function restart(){
  rev++;data=common=null;axis=null;rows=[];c.hidden=detail.hidden=same.hidden=save.disabled=true;
  same.replaceChildren();
  body.replaceChildren();amountBody.replaceChildren();venueBody.replaceChildren();coverage.textContent=point.textContent='';
  forceTitle.textContent='六所强平来源与覆盖';status.textContent='正在切换时段…';poll();
 }
 length.onchange=restart;
 document.addEventListener('visibilitychange',poll);poll();
 return {wake:poll,at(minute,step){if(aim(minute,step))data?.rows.length===1440?draw():restart()}};
}
