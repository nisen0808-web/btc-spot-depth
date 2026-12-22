import {hour,num,date} from './format.js?v=86';
import {strength} from './metrics.js?v=109';

const endpoint='https://btc-spot-minute-sg-0qlf.onrender.com/public-minute/perps?count=';
const minute=60;
// The latest bucket needs its reference 24 hours earlier, so read and keep 20
// minutes beyond one day. A server that only offers one day answers 400.
const full=1460,older=1440,keep=full*minute;
const startOf=(t,slot)=>Math.floor(t/slot)*slot;

export function requestedMinute106(search=globalThis.location?.search){
 const at=Number(new URLSearchParams(search).get('at'));
 return Number.isSafeInteger(at)&&at>0&&at%minute===0&&at<=Date.now()/1000?at:null;
}

// An unavailable minute is called out next to the chart, never silently filled.
export function locate106(rows,slot,at){
 if(at==null)return rows.length-1;
 const t=startOf(at,slot);
 const i=rows.findIndex(r=>r.t>=t);
 if(i<0)return rows.length-1;
 if(i===0||rows[i].t===t)return i;
 return i-1;
}

// Use the perpetual chart's verified minute model, never treating order or
// bankruptcy estimates as fills. Only complete no-event windows count as zero.
export function aggregate106(minutes,slot){
 const groups=new Map(),total=slot/minute;
 for(const row of minutes.values()){
  const t=startOf(row.t/1000,slot);
  if(!groups.has(t))groups.set(t,{t,total,full:0,partialOi:false,oiCount:0,sum:0,n:0,l:0,s:0});
  const v=groups.get(t);
  if(row.btc!=null){v.sum+=row.btc;v.oiCount++;v.partialOi||=row.partial}
  if(row.expected===36&&row.force.covered===row.expected)v.full++;
  if(row.force.n){
   v.n+=row.force.n;
   v.l+=Math.round(row.force.long*100);v.s+=Math.round(row.force.short*100);
  }
 }
 for(const v of groups.values()){
  v.oi=v.oiCount===total?v.sum/total:null;
  const known=v.n||v.full===total;
  v.long=known?v.l/100:null;
  v.short=known?v.s/100:null;
 }
 return groups;
}

export function merge106(minutes,rows,end){
 for(const r of rows)minutes.set(r.t,r);
 for(const t of minutes.keys())if(t<end-keep*1000||t>=end)minutes.delete(t);
}

const formatTime=t=>date(t)+' '+hour(t);
const price=x=>x==null?'—':num(x)+' 美元';
const amount=x=>x==null?'—':x<1e4?price(x):num(x/1e4)+' 万美元';
const title=['现货中间价','买单占比','永续持仓','强平成交样本'];
const colors=['#193d63','#6143ad','#165aca','#00765f','#bc2054'];
const add=(host,tag,text)=>{
 const el=document.createElement(tag);
 if(text!=null)el.textContent=text;
 host.appendChild(el);
 return el;
};
function build(host){
 const head=add(host,'div');
 head.className='link106-head';
 add(head,'h2','现货与合约联动');
 const stamp=add(head,'strong');
 const more=add(head,'a','同一时刻看合约与清算 →');
 const note=add(host,'div');
 note.setAttribute('role','status');
 const tracks=title.map((label,i)=>{
  const row=add(host,'div');
  row.className='link106-row';
  const meta=add(row,'div');
  add(meta,'span',label+' · '+(i<3?'六所':'三所'));
  const value=add(meta,'strong');
  const canvas=add(row,'canvas');
  canvas.setAttribute('role','img');
  return {canvas,value};
 });
 const times=add(host,'div');
 times.className='link106-times';
 const first=add(times,'span'),hint=add(times,'span','点击或按左右键回看'),last=add(times,'span');
 const foot=add(host,'div');
 const help=add(host,'details');
 add(help,'summary','交易所、统计方法与缺口');
 add(help,'p','现货为 Binance、Coinbase、OKX、Bybit、Kraken、Upbit 的中间价中位数与共同可见范围内买单占比。选择单所不会改变本图。实际统计半径改变时买单占比曲线断开。');
 add(help,'p','永续合约为 Binance、Hyperliquid、OKX、Bybit、Deribit、Kraken 的持仓合计。每分钟每所至少 6 次有效采样，任一所少于 12 次标橙色。Binance 和 OKX 可能沿用不足 20 秒前的数据，Deribit 持仓延迟约 8 小时。');
 add(help,'p','强平仅合计 Binance、Deribit、Kraken 已收到的强平成交样本，Kraken 方向按主动方判断。绿柱向上为多单，红柱向下为空单。每分钟三所各有 12 格推送证据才算完整，仍可能存在未发布的成交。覆盖不足时只计已收样本，未收到则留空。');
 add(help,'p','10 分钟视图中，现货按至少 8 次同步观测的均值计算。持仓取同一时段 10 个有效分钟的均值，缺分钟留空。强平累加这段时间的已收样本。合约页跳转至所选分钟，直接点选十分钟段时定位段首。');
 tracks[0].canvas.tabIndex=0;
 tracks[0].canvas.setAttribute('aria-describedby','linked106Keys');
 hint.id='linked106Keys';
 return {stamp,more,note,tracks,first,last,foot};
}

function drawTrack(el,i,points,cursor){
 const width=Math.max(el.clientWidth||500,80),height=52;
 const scale=Math.min(3,globalThis.devicePixelRatio||1);
 el.width=Math.round(width*scale);el.height=Math.round(height*scale);
 const ctx=el.getContext('2d');
 if(!ctx)return;
 ctx.scale(el.width/width,el.height/height);
 const dx=width/points.length,x=n=>(n+.5)*dx;
 const isFill=i===3;
 const values=points.map(p=>p[i]);
 const valid=values.filter(Number.isFinite);
 const max=isFill?Math.max(1,...valid,...points.map(p=>p[4]??0)):Math.max(...valid,i===1?50:-Infinity);
 const min=isFill?-max:Math.min(...valid,i===1?50:Infinity);
 const y=v=>min===max?height/2:4+(height-8)*(max-v)/(max-min);
 const rect=(left,top,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(left,top,w,h)};
 rect(0,0,width,height,'#f7f9fd');
 values.forEach((v,j)=>{
  if(v==null)rect(j*dx,0,Math.max(1,dx),height,'#e5ebf3');
  if(points[j][5][i])rect(j*dx,0,Math.max(1,dx),4,'#c97517');
 });
 if(isFill||i===1)rect(0,y(isFill?0:50),width,1,'#b4bfd7');
 if(isFill){
  for(let k=3;k<=4;k++)points.forEach((p,j)=>{
   if(p[k]>0){
    const h=Math.max(1,(height/2-4)*p[k]/max);
    const w=Math.max(1,dx*.9);
    rect(x(j)-w/2,height/2-(k===3?h:0),w,h,colors[k]);
   }
  });
 }else{
  ctx.strokeStyle=colors[i];ctx.lineWidth=1.7;ctx.lineJoin='round';
  ctx.beginPath();
  values.forEach((v,j)=>{
   if(v==null)return;
   if(values[j-1]==null||i===1&&points[j][6]!==points[j-1][6]){
    ctx.moveTo(x(j),y(v));rect(x(j)-1,y(v)-1,2,2,colors[i]);
   }else ctx.lineTo(x(j),y(v));
  });
  ctx.stroke();
 }
 const line=Math.max(1,Math.min(width-1,x(cursor)));
 rect(line-.75,0,1.5,height,'#193d63');
 if(!isFill&&values[cursor]!=null){
  ctx.beginPath();ctx.arc(line,y(values[cursor]),3.4,0,Math.PI*2);
  ctx.fillStyle=colors[i];ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.stroke();
 }
 if(!valid.length){
  ctx.font='13px Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#465771';
  ctx.fillText('所选时段暂无数据',width/2,height/2,width-8);
 }
}

export function createLink106(host,pick,brief){
 const ui=build(host),minutes=new Map();
 const links=[document.getElementById('perpJump'),ui.more,...(document.querySelectorAll?.('a[href="./perpetual.html"]')||[])];
 let data,cache,cacheSlot,end=0,oldest=0,busy=false,failed=false,points=[],cursor,timer;
 function redraw(){
  if(!points.length)return;
  ui.tracks.forEach(({canvas},i)=>drawTrack(canvas,i,points,cursor));
 }
 function paint(){
  const {rows,idx,view,slot,inspected,span}=data;
  if(!cache||cacheSlot!==slot){
   cache=aggregate106(minutes,slot);
   cacheSlot=slot;
  }
  const t=rows[idx].t,chosen=cache.get(t),prior=cache.get(t-Math.round(span*3600)),total=slot/minute;
  const loading=(t+slot)*1000>end&&busy;
  const perp={t,total,oi:chosen?.oi??null,previousOi:prior?.oi??null,partialOi:!!chosen?.partialOi,
   previousPartialOi:!!prior?.partialOi,long:chosen?.long??null,short:chosen?.short??null,full:chosen?.full??0,loading};
  brief({...data,perp,minutes,failed});
  const selected=inspected!=null&&startOf(inspected,slot)===t?inspected:t;
  for(const link of links)if(link)link.href='./perpetual.html?at='+selected+'&step='+slot;
  ui.stamp.textContent=formatTime(t)+' 至 '+hour(t+slot)+' GMT+8';
  const info=[];
  if(inspected!=null&&startOf(inspected,slot)!==t){
   info.push('所选 '+formatTime(inspected)+' 超出当前范围或缺测，暂显 '+formatTime(t)+'。');
  }
  if(failed)info.push('合约暂时未更新，保留已核对的数据。');
  else if(loading)info.push('正在核对合约。');
  else if(t*1000<oldest)info.push('公开合约只显示近 24 小时，所选时段未完整覆盖。');
  else if((t+slot)*1000>end)info.push('所选时段合约尚未封存。');
  ui.note.textContent=info.join(' ');
  const byTime=new Map(rows.map((r,i)=>[r.t,i]));
  points=Array.from({length:view.count},(_,j)=>{
   const at=view.start+j*slot,k=byTime.get(at),spot=rows[k],s=strength(spot),p=cache.get(at);
   return [spot?.mid,s.score,p?.oi,p?.long,p?.short,
    [spot&&spot.n<total,spot&&spot.n<total,p?.partialOi,p&&p.full<total],s.span,k];
  });
  cursor=(t-view.start)/slot;
  const v=points[cursor];
  const labels=[price(v[0]),v[1]==null?'—':v[1].toFixed(1)+'%',
   v[2]==null?'—':num(v[2])+' BTC',
   '多 '+amount(v[3])+'　空 '+amount(v[4])];
  ui.tracks.forEach(({canvas,value},i)=>{
   value.textContent=labels[i]+(v[5][i]?' *':'');
   canvas.setAttribute('aria-label',title[i]+'，'+ui.stamp.textContent+'，'+value.textContent+(v[5][i]?'，部分采样':''));
  });
  ui.first.textContent=formatTime(view.start);
  ui.last.textContent=formatTime(view.end+slot);
  ui.foot.textContent='灰底缺测，橙线或 * 为部分采样。绿柱为多单，红柱为空单。'+
   (slot===600?'持仓取均值，强平取合计。':'')+
   '持仓六所齐全 '+(chosen?.oiCount??0)+'/'+total+' 分钟，Deribit 持仓延迟约 8 小时。'+
   '强平推送完整 '+perp.full+'/'+total+' 分钟。';
  redraw();
 }
 for(const {canvas} of ui.tracks){
  canvas.onclick=e=>{
   const box=canvas.getBoundingClientRect();
   const j=Math.max(0,Math.min(points.length-1,Math.floor((e.clientX-box.left)*points.length/box.width)));
   const i=points[j]?.[7];
   if(i!=null)pick(i);
   else ui.note.textContent='该时段现货缺测，保留当前选择。';
  };
  canvas.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight','End','Home'].includes(e.key))return;
   e.preventDefault();
   if(e.key==='End'){document.getElementById('end').click();return}
   pick(e.key==='Home'?0:data.idx+(e.key==='ArrowLeft'?-1:1));
  };
 }
 // Fetch history once, then only the shortest public batch that can fill
 // the elapsed time. Closed minutes are published 12 seconds after each end.
 async function poll(){
  if(document.hidden||busy||!data||typeof globalThis.validateMinute90!=='function')return;
  clearTimeout(timer);
  const now=Date.now();
  const missing=(Math.floor((now-12000)/60000)*60000-end)/60000;
  if(missing>0){
   let count=[60,240,720].find(n=>n>missing)??full;
   busy=true;
   try{
    const signal=AbortSignal.timeout(24000);
    const get=n=>fetch(endpoint+n,{credentials:'omit',cache:'no-cache',redirect:'error',
     referrerPolicy:'no-referrer',signal});
    let res=await get(count);
    if(res.status===400&&count===full)res=await get(count=older);
    if(!res.ok)throw Error('minute unavailable');
    const q=globalThis.validateMinute90(await res.json(),count);
    if(q.end<end)throw Error('stale minutes');
    const current=globalThis.modelFast86(q,'six',100,'fills');
    merge106(minutes,current,q.end);
    end=q.end;oldest=Math.min(...minutes.keys());failed=false;cache=null;
   }catch{failed=true}
   busy=false;
   paint();
  }
  if(!document.hidden){
   const delay=end+60000+13500-Date.now();
   timer=setTimeout(poll,failed||delay<=0?20000:delay);
  }
 }
 document.addEventListener('visibilitychange',poll);
 window.addEventListener('resize',redraw);
 let started=false;
 return selection=>{
  data=selection;
  if(!started){started=true;poll()}
  paint();
 };
}
