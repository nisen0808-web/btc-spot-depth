// Shared renderer. The embedding page supplies only its own data reader.
function modelFast86(v,key,step){
 const venues=['binance','hyperliquid','okx','bybit','deribit','kraken'];
 const ids=key==='six'?venues:key==='dual'?venues.slice(0,2):[key];
 const mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
 return v.rows.map(r=>{
  const m=ids.map(id=>r.markets.find(x=>x.id===id));
  if(m.some(x=>!x))return {...r,price:null,btc:null,bins:null};
  const price=mean(m.map(x=>x.price)),btc=m.reduce((a,x)=>a+x.btc,0);
  const bins=new Map();
  for(const x of m)for(const leverage of [5,10,20,50])for(const side of [0,1]){
   const p=Math.floor(x.price*(1+(side?1:-1)*(1/leverage-.005))/step)*step;
   if(!bins.has(p))bins.set(p,[0,0]);
   bins.get(p)[side]+=x.btc*x.price/4;
  }
  return {...r,price,btc,bins,partial:m.some(x=>x.n<v.step/5)};
 });
}
function initFast86(root,step,read){
 root.replaceChildren();root.classList.add('f86');
 const ids=['binance','hyperliquid','okx','bybit','deribit','kraken'],names=['Binance','Hyperliquid','OKX','Bybit','Deribit','Kraken'];
 const add=(p,t,s,css)=>{const n=document.createElement(t);if(s!=null)n.textContent=s;if(css)n.className=css;p.appendChild(n);return n};
 const label=step===5?'5 秒':'1 分钟',bar=add(root,'div',null,'fbar');
 add(bar,'h2','BTC 永续持仓与清算 · '+label);
 function select(s,values,titles){
  const n=add(add(bar,'label',s),'select');n.setAttribute('aria-label',s);
  values.forEach((x,i)=>add(n,'option',titles[i]).value=x);
  return n;
 }
 const market=select('合约',['binance','dual','six',...ids.slice(1)],['Binance','双所合计','六所合计',...names.slice(1)]);
 const length=step===5?select('最近',[60,12,180,360,720],['5 分钟','1 分钟','15 分钟','30 分钟','1 小时']):
  select('最近',[60,240,720,1440],['1 小时','4 小时','12 小时','24 小时']);
 const bucket=select('每档',[500,200,100],['500 美元','200 美元','100 美元']);
 const follow=add(bar,'button','回到最新'),save=add(bar,'button','保存 PNG');
 follow.type=save.type='button';save.disabled=true;
 const status=add(root,'p','正在读取已完成的采样…','fstatus');
 const wrap=add(root,'div',null,'fscroll'),c=add(wrap,'canvas');
 const point=add(root,'p','选择图中任一时刻查看该档的多空金额。','fpoint');
 c.width=1920;c.height=1240;c.tabIndex=0;c.setAttribute('aria-label','按左右方向键回看，按上下键切换价格档，按 End 返回最新');
 c.hidden=true;
 const grid=add(add(root,'div',null,'fscroll'),'table'),head=add(add(grid,'thead'),'tr'),body=add(grid,'tbody');
 for(const t of ['所选时刻','标记价 / 美元','持仓 / BTC','较上格 / BTC','有效采样'])add(head,'th',t);
 const help=add(root,'details');add(help,'summary','模型假设、时效与覆盖范围');
 add(help,'p','双所为 Binance 和 Hyperliquid。组合只在所选交易所齐全时显示，价格取标记价均值，持仓按 BTC 相加。灰色为缺测，浅底为模型未分配金额。美元稳定币按 1 美元折算。');
 add(help,'p','以各所标记价模拟开仓，持仓名义金额每个方向分别均分给 5、10、20、50 倍杠杆。距离按 1 除以杠杆倍数再减 0.5% 估算。两侧是独立情景，不能相加，无法还原真实账户的开仓价、保证金和清算价。');
 add(help,'p','仅下方柱图是 Binance 已收到的强平成交样本，推送可能不全。橙色标识连接覆盖不足。0 表示监测期间未收到样本。'+(step===5?'最近几格可能补入延迟回报。':'每分钟结束后再等 12 秒封存。每所需至少 6 次有效采样，均值按有效采样计算，星号表示不足 12 次。'));
 add(help,'p','有效采样次数按快照计算，持仓发布可能较慢。Binance 和 OKX 需本格标记价及距采样不足 20 秒的持仓。Deribit 持仓披露延迟 8 小时，Hyperliquid 按收到时间记录，Bybit 沿用同一连接中未变的字段。');
 const ink='#152e4a',muted='#516884',green='#007965',red='#bf1850',blue='#235ec9',line='#d9e3ee',grey='#e3eaf2';
 const fmt=(x,n=2)=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumFractionDigits:n}):'—';
 const when=t=>new Date(t+28800000).toISOString().slice(5,step===5?19:16).replace('T',' ').replace('-','/');
 const name=()=>market.options[market.selectedIndex].textContent;
 let data,rows=[],lock=null,focus=null,failed=false,busy=false,timer,rev=0,axis;
 const X=132,W=1400,Y=194,H=544,R=1580,RW=302;
 function draw(){
  if(!data)return;
  const b=+bucket.value;
  rows=modelFast86(data,market.value,b);
  const n=rows.length,dx=W/n,x=i=>X+dx*(i+.5),good=rows.filter(r=>r.bins);
  if(lock!=null&&lock<rows[0].t)lock=rows[0].t;
  const sel=lock==null?n-1:rows.findIndex(r=>r.t===lock),i=sel<0?n-1:sel,r=rows[i];
  const missing=names.filter((s,k)=>!r.markets.some(m=>m.id===ids[k]));
  const late=Date.now()-data.end>(step===5?20000:95000);
  status.dataset.error=String(failed||late||!r.bins);
  status.textContent=(failed?'更新失败，保留上次数据。':late?'数据更新延迟。':'')+(lock==null?'跟随最新':'已锁定')+'　'+when(r.t)+' GMT+8　'+name()+' 齐全 '+good.length+' / '+n+' 格　'+(missing.length?'该格缺 '+missing.join('、'):'该格六所齐全')+'　·　点击图表回看，方向键逐格切换';
  body.replaceChildren();
  ids.forEach((id,j)=>{
   const a=r.markets.find(m=>m.id===id),prev=rows[i-1]?.markets.find(m=>m.id===id),tr=add(body,'tr');
   const diff=a&&prev?a.btc-prev.btc:null;
   [names[j]+(id==='deribit'?'（持仓延迟）':''),fmt(a?.price),fmt(a?.btc),diff>0?'+'+fmt(diff):fmt(diff),(a?.n||0)+' / '+step/5].forEach(s=>add(tr,'td',s));
  });
  c.hidden=false;
  const g=c.getContext('2d');
  function rect(a,b,w,h,color){g.fillStyle=color;g.fillRect(a,b,w,h)}
  function text(x,y,s,size=20,color=ink,align='left',weight=500,max=1800){
   g.font=weight+' '+size+'px "Microsoft YaHei",Arial,sans-serif';g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;g.fillText(s,x,y,max);
  }
  function rule(a,y,b,z,color=line,w=1){g.beginPath();g.moveTo(a,y);g.lineTo(b,z);g.lineWidth=w;g.strokeStyle=color;g.stroke()}
  rect(0,0,c.width,c.height,'#fff');
  text(36,53,'BTC 永续合约与潜在清算',43,ink,'left',750);
  text(645,54,name()+'   /   '+label+'采样',27,blue,'left',650);
  text(1880,54,when(rows[0].t)+' 至 '+when(rows.at(-1).t)+' GMT+8',24,ink,'right');
  text(38,115,'标记价   '+fmt(r.price)+' 美元',27,ink,'left',700);
  text(590,115,'持仓   '+fmt(r.btc)+' BTC'+(r.partial?' *':''),27,ink,'left',700);
  text(1880,115,'每档 '+b+' 美元　·　'+good.length+' / '+n+' 格齐全'+(failed||late?'　数据延迟':''),23,muted,'right');
  rule(36,146,1880,146);
  text(X,169,'多单情景',21,green,'left',700);text(X+140,169,'空单情景',21,red,'left',700);
  text(X+290,169,'深色金额较大　灰色缺测　深蓝线为标记价',20,muted);
  text(R,169,'分价估算 / 百万美元',21,ink,'left',700);
  const prices=good.flatMap(q=>Array.from(q.bins.keys()));
  let low=Math.min(...prices)-b,hi=Math.max(...prices)+b*2;
  if(!good.length){low=0;hi=b}
  const y=p=>Y+(hi-p)/(hi-low)*H,dy=b*H/(hi-low);
  axis={low,hi,b,dx};
  const peak=Math.max(1,...good.map(q=>Math.max(...Array.from(q.bins.values()).flat())));
  rect(X,Y,W,H,'#f7fafc');rect(R,Y,RW,H,'#f6f8fc');
  const skip=Math.max(1,Math.ceil(36/dy));
  if(good.length)for(let p=low;p<hi;p+=skip*b){
   text(X-12,y(p),fmt(p,0),19,muted,'right');rule(X,y(p),R+RW,y(p));
  }
  rows.forEach((q,k)=>{
   if(!q.bins){rect(X+dx*k,Y,dx+.2,H,grey);return}
   if(q.partial)rect(X+dx*k,Y,dx,3,'#cc7c24');
   for(const [p,sides] of q.bins)for(const side of [0,1]){
    if(!sides[side])continue;
    g.globalAlpha=.15+.85*Math.sqrt(sides[side]/peak);
    rect(X+dx*k,y(p+b),dx+.1,Math.max(1,dy-.25),side?red:green);g.globalAlpha=1;
   }
  });
  function series(prop,map,col,width){
   g.lineJoin='round';g.lineCap='round';let last=null;
   rows.forEach((q,k)=>{
    if(!Number.isFinite(q[prop])){last=null;return}
    const py=map(q[prop]);if(last!=null)rule(x(k-1),last,x(k),py,col,width);
    else rect(x(k)-2,py-2,4,4,col);last=py;
   });
  }
  series('price',y,'#fff',8);series('price',y,ink,4);
  if(!r.bins)text(X+W/2,Y+H/2,'所选时刻缺少共同覆盖，可切换至下表中有记录的交易所',25,ink,'center',650);
  const ranked=Array.from(r.bins||[]).sort((a,b)=>Math.max(...b[1])-Math.max(...a[1]));
  const labels=[];
  for(const [p,sides] of ranked){
   const py=y(p+b/2);
   for(const side of [0,1])if(sides[side]){
    rect(R,y(p+b)+side*dy*.5,205*sides[side]/peak,Math.max(1,dy*.5),side?red:green);
   }
   if(labels.every(a=>Math.abs(a-py)>22)){
    const s=sides[1]>sides[0]?1:0;
    text(R+RW,Math.min(Y+H-9,Math.max(Y+10,py)),fmt(sides[s]/1e6,1),18,s?red:green,'right',650,92);labels.push(py);
   }
  }
  if(focus==null||focus<low||focus>=hi)focus=ranked[0]?.[0]??null;
  const active=focus==null?null:r.bins?.get(focus)||[0,0];
  if(focus!=null){
   g.strokeStyle='#624bb8';g.lineWidth=2;g.strokeRect(X,y(focus+b),R+RW-X,dy);
  }
  const amount=s=>r.bins&&active?fmt(active[s]/10000)+' 万美元':'—';
  const desc=(focus==null?'未覆盖':fmt(focus,0)+' 至 '+fmt(focus+b,0)+' 美元')+'　多单 '+amount(0)+'　空单 '+amount(1);
  text(X,771,when(r.t)+'　'+desc,22,ink,'left',650,1680);
  text(X,818,'永续持仓 / BTC',21,blue,'left',650);
  const oi=good.map(a=>a.btc),mx=Math.max(...oi),mn=Math.min(...oi),mid=(mx+mn)/2,span=Math.max(1,(mx-mn)*.55);
  rect(X,842,W,98,'#f3f7fd');
  if(oi.length){
   text(X-12,853,fmt(mx),17,muted,'right',500,X-23);text(X-12,927,fmt(mn),17,muted,'right',500,X-23);
   series('btc',v=>891-(v-mid)/span*45,blue,3);
  }
  text(R,850,'所选时刻持仓',19,muted);text(R,902,fmt(r.btc)+' BTC',26,blue,'left',700,RW);
  text(X,978,'Binance 强平成交样本 / 万美元　·　与上方所选范围独立　·　橙色为覆盖不全',21,ink,'left',650);
  const maxForce=Math.max(1,...rows.map(q=>Math.max(q.force.long||0,q.force.short||0)));
  rule(X,1062,X+W,1062);
  rows.forEach((q,k)=>{
   const f=q.force,a=X+dx*k;
   if(f.covered<step/5)rect(a,1004,dx+.1,116,'#ffebd2');
   if(f.long)rect(a,1062,dx,-55*f.long/maxForce,green);
   if(f.short)rect(a,1062,dx,55*f.short/maxForce,red);
  });
  const f=r.force;
  text(R,1020,'多单   '+fmt(f.long==null?null:f.long/1e4)+' 万',21,green,'left',700,RW);
  text(R,1064,'空单   '+fmt(f.short==null?null:f.short/1e4)+' 万',21,red,'left',700,RW);
  text(R,1107,'样本 '+f.n+' 笔　覆盖 '+f.covered+'/'+step/5,19,muted);
  g.setLineDash([6,5]);rule(x(i),Y,x(i),1120,'#6159a1',2);g.setLineDash([]);
  for(let j=0;j<6;j++){
   const k=Math.round((n-1)*j/5);
   text(x(k),1149,when(rows[k].t).slice(6),19,muted,j===0?'left':j===5?'right':'center');
  }
  rule(36,1177,1880,1177);
  text(36,1208,'双向独立估算 · 5 / 10 / 20 / 50 倍等权 · 维持保证金率假设 0.5% · Deribit 持仓延迟 · * 部分采样',19,muted);
  text(1880,1208,'交易所直采    /    @PhyrexNi',20,ink,'right',700);
  g.save();g.translate(960,630);g.rotate(-.066);g.globalAlpha=.052;
  text(0,0,'@PhyrexNi',280,ink,'center',750,1720);g.restore();
  point.textContent=when(r.t)+'　'+desc+'　·　Binance 已收强平 '+f.n+' 笔，覆盖 '+f.covered+' / '+step/5+' 格';
  save.disabled=!good.length&&!rows.some(q=>q.force.n);
 }
 function move(k,p){
  if(!rows.length)return;
  lock=rows[Math.max(0,Math.min(rows.length-1,k))].t;
  if(p!=null)focus=p;draw();
 }
 c.onclick=e=>{
  const a=c.getBoundingClientRect(),cx=(e.clientX-a.left)*c.width/a.width,cy=(e.clientY-a.top)*c.height/a.height;
  if(!axis||cx<X||cy<Y||cy>1120)return;
  const idx=cx>=R?rows.findIndex(r=>r.t===(lock??rows.at(-1).t)):Math.floor((cx-X)/axis.dx);
  move(idx,cy<Y+H?Math.floor((axis.hi-(cy-Y)/H*(axis.hi-axis.low))/axis.b)*axis.b:null);
 };
 c.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','End'].includes(e.key)||!rows.length)return;
  e.preventDefault();
  if(e.key==='End'){follow.onclick();return}
  const k=rows.findIndex(q=>q.t===(lock??rows.at(-1).t));
  move(k+(e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0),focus==null?null:focus+(e.key==='ArrowUp'?1:e.key==='ArrowDown'?-1:0)*axis.b);
 };
 save.onclick=()=>c.toBlob(blob=>{
  if(!blob)return;
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);
  a.download='BTC-perpetual-'+step+'s-'+(lock??rows.at(-1).t)+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
 },'image/png');
 follow.onclick=()=>{lock=null;focus=null;draw()};
 market.onchange=bucket.onchange=()=>{focus=null;draw()};
 const visible=()=>!document.hidden&&!root.closest('[hidden]');
 async function poll(){
  clearTimeout(timer);
  if(!visible()){timer=setTimeout(poll,1200);return}
  if(busy)return;
  busy=true;const id=rev;
  try{
   const v=await read(+length.value);
   if(id!==rev)return;
   if(v.version!==86||v.step!==step||v.rows.length!==+length.value||data&&v.end<data.end)throw Error('stale');
   data=v;failed=false;draw();
  }catch{
   if(id===rev){
    failed=true;
    if(data)draw();
    else{status.dataset.error='true';status.textContent='尚未取得'+label+'合约数据，稍后自动重试。';}
   }
  }finally{
   busy=false;
   timer=setTimeout(poll,id!==rev?0:failed?Math.min(step*1000,15000):step*1000-(Date.now()-(step===60?13500:450))%(step*1000));
  }
 }
 length.onchange=()=>{rev++;data=null;lock=focus=null;rows=[];c.hidden=save.disabled=true;body.replaceChildren();point.textContent='';status.textContent='正在切换时段…';poll()};
 document.addEventListener('visibilitychange',poll);poll();
}
