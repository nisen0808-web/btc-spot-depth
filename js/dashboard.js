import { HOUR, SLOT,VENUES,NAMES,spanLabel, local, date, hour, rangeLabel, mark, num, usd, level, amount, total, full } from './format.js?v=119';
import { stats as rangeStats, band, rankValue, depthRanks, pressureZone, strength, samePriceChange } from './metrics.js?v=119';
import { createCharts } from './charts.js?v=119';
import { createLink106, locate106, requestedMinute106 } from './link106.js?v=119';
import { perps113 } from './perps113.js?v=119';
import { renderBrief106 } from './brief106.js?v=119';
import { createLens } from './book-lens.js?v=119';
import { createWallHistory } from './wall-history.js?v=119';
import { clock, stamp } from './now115.js?v=119';

const theme=globalThis.theme115;

// Mount once, after every referenced data part has been checked.
export function mount(DATA) {
const {rows,lows}=DATA, $=id=>document.getElementById(id);
const byTime=new Map(rows.map((r,i)=>[r.t,i]));
const canvas=$('chart'),tip=$('tip');
const W=canvas.width,H=canvas.height,L=181,R=1660,A=1706,Z=2224,T=267,B=1183;
const ink='#121f39',muted='#50617b',line='#dce3ed',buy='#00775e',sell='#bf1b55',mixed='#7987a2',gap='#e7ebf2';
let lower,upper;
const bandTitle=()=>lower==null?"暂无买档":'$'+usd(lower)+'–'+usd(upper);
const compact=x=>x>=1e8?num(x/1e8)+' 亿':x>=1e4?amount(x):num(x);
function limits(r){return [Math.min(...r.markets.map(m=>m.lo)),Math.max(...r.markets.map(m=>m.hi))]}
function stats(r,lo=lower,hi=upper){return rangeStats(r,lo,hi)}
function parsePrice(raw){
 const s=String(raw).normalize('NFKC').trim().replace(/^\$\s*/,'');
 if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,3})?[kK]?$/.test(s))return NaN;
 const k=/[kK]$/.test(s),[a,b='']=s.replace(/[,kK]/g,'').split('.');
 return k?Number(a+b.padEnd(3,'0')):Number(a+'.'+b);
}
function priceError(lo,hi){
 let error='';
 if(![lo,hi].every(v=>Number.isSafeInteger(v)&&v>0&&v%500===0))error='请填写 500 美元的正整数倍，例如 41,500 或 41.5k。';
 else if(lo>=hi)error='上限需要高于下限。';
 else if(hi>10000010)error='价格超出可用范围。';
 return error;
}
function choose(lo,hi){
 const message=$('rangeMessage'),error=priceError(lo,hi);
 if(error){message.textContent=error+' 当前仍显示 '+bandTitle()+'。';return false}
 zoneAuto[0]=zoneDirty[0]=false;
 lower=lo;upper=hi;
 $('fromPrice').value=usd(lo);$('toPrice').value=usd(hi);
 message.textContent='';
 show(idx,focus);
 return true;
}
const sum=a=>a.reduce((s,x)=>s+(x??0),0);
const marketList=a=>a.map((x,i)=>NAMES[i]+' '+(x==null?'—':'$'+num(x))).join('　');
const condition=z=>z.reason||(z.partial?'可见 '+z.seen+'/6 所 · 整段 '+z.fullCount+' 所':'六所覆盖完整');
function summary(r){
 const mode=$('trendMode').value;
 $('primaryTitle').textContent=mode==='bid'?'买单区间':mode==='all'?'全部挂单区间':'主区间 · 卖单';
 for(const [prefix,d,title,kind] of [['bid',stats(r),bandTitle(),mode],['sell',stats(r,askLower,askUpper),askTitle(),'ask']]){
  const values=direction(d,kind);
  $(prefix+'Label').textContent=title+' · '+condition(d);
  $(prefix+'Total').textContent=d.reason?'—':'$'+num(sum(values));
  $(prefix+'Split').replaceChildren(...values.map((v,i)=>{
   const node=document.createElement('span');
   node.textContent=NAMES[i]+' '+(v==null?'—':(d.counts[i]<(prefix==='bid'?upper-lower:askUpper-askLower)?'* ':'')+'$'+num(v));return node;
  }));
  $(prefix+'Info').textContent=d.reason?'':'买单 $'+num(d.side[0])+'　卖单 $'+num(d.side[2])+'　全部 $'+num(d.all);
 }
 $('closes').textContent=(SLOT===60?'各所中间价　':'各所中间价均值　')+marketList(r.markets.map(m=>m.mid))+(r.live?'　·　即时':'　·　同步样本 '+r.n+'/'+(SLOT/60));
}
let idx=rows.length-1,anchor=idx,focus=-1,view;
let inspected=null;
const link106=createLink106($('linked106'),i=>show(i),renderBrief106,perps113());
const trendTop=1398,trendBottom=1706;
const controls=['lineB','lineC','lineO','lineY','lineK','lineU','lineT','compare'];
const colorsT=['#bf6700','#1260ce','#138179','#b74807','#973eb0','#3d7baf','#5537a8',sell];
const labelsT=[...NAMES,'六所合计','对比卖单合计'];
const modes={all:'全部挂单',bid:'买单',ask:'卖单'};
let askLower,askUpper,trend;
const askTitle=()=>askLower==null?"暂无卖档":'$'+usd(askLower)+'–'+usd(askUpper);
function selectAsks(lo,hi){
 const error=priceError(lo,hi);
 if(error){$('askMessage').textContent=error+' 当前仍显示 '+askTitle();return}
 zoneAuto[1]=zoneDirty[1]=false;
 askLower=lo;askUpper=hi;
 $('askLo').value=usd(lo);$('askHi').value=usd(hi);
 $('askMessage').textContent='';
 show();
}
function direction(z,mode){
 if(z.reason)return NAMES.map(()=>null);
 return mode==='all'?z.sums:z.perVenue.map(v=>v?.[mode==='bid'?0:2]??null);
}
function coverageSummary(hours){
 const missing=hours.filter(h=>h.z.reason).length,part=hours.filter(h=>h.z.partial).length;
 $('coverageNote').textContent='主区间 '+hours.length+' 段 · '+(hours.length-part-missing)+' 段完整 · '+part+' 段部分可见 · '+missing+' 段无数据';
}
function trendData(){
 const mode=$('trendMode').value,enabled=controls.map(id=>$(id).checked);
 const key=[view.start,view.end,lower,upper,mode,enabled[7],askLower,askUpper].join('|');
 // Only a minute that has changed since is counted again.
 const old=trend?.key===key?trend.hours:null,rowAt=t=>rows[byTime.get(t)];
 if(!old||old.some(h=>h.r!==rowAt(h.t))){
  const hours=[];
  for(let t=view.start;t<=view.end;t+=SLOT){
   const r=rowAt(t),missing={reason:'缺测'},same=old?.[hours.length];
   if(same&&same.r===r){hours.push(same);continue}
   const z=r?stats(r):missing;
   const ref=r?stats(r,askLower,askUpper):missing;
   const pair=direction(z,mode),asks=direction(ref,'ask');
   const sales=[...asks,ref.reason?null:sum(asks)];
   const values=[...pair,z.reason?null:sum(pair),enabled[7]?sales[6]:null];
   hours.push({t,r,z,ref,values,sales});
  }
  trend={key,mode,hours};
  coverageSummary(hours);
 }
 trend.enabled=enabled;
 return trend;
}
function describeTrend(h,isSale){
 const z=isSale?h.ref:h.z,info=[(isSale?askTitle():bandTitle())+' · '+condition(z)];
 const values=isSale?h.sales:h.values;
 values.forEach((v,k)=>{if(trend.enabled[k])info.push(labelsT[k]+'  '+(v==null?'—':'$'+num(v)))});
 return info.join('\n');
}
const panelStep=520;
function describe(r,j){
 const v=r.grid[j];
 if(!v)return level(lows[j])+'   未覆盖';
 return [level(lows[j])+'  '+(full(v)?'合计':'可见')+' $'+num(total(v))+(r.live?' · 即时':' · '+r.n+'/'+(SLOT/60)+' 次'),
  '买单 '+amount(v[0])+'　卖单 '+amount(v[2])+' 美元',
  ...r.markets.map((m,i)=>{const a=band(m,lows[j]);return NAMES[i]+'  '+(!a?'—':(a.full?'':'* ')+'$'+num(a.buy+a.sell))})].join('\n');
}
// While the slider moves, only follow with the cursor and the figures. The
// charts and rankings are redrawn once it rests.
let settleTimer;
function scrub(i){
 const r=rows[i];
 if(!r||!view||r.t<view.start||r.t>view.end){show(i);return}
 clearTimeout(settleTimer);
 settleTimer=setTimeout(()=>show(),120);
 if(i!==idx)inspected=i===rows.length-1?null:r.t;
 idx=i;
 syncZones(r);
 syncHourTools();
 $('stamp').textContent=stamp(r)+'  GMT+8';
 summary(r);
 tip.hidden=true;
 placeGuide(r.t);
}
function placeGuide(t){
 const guide=$('guide');
 guide.hidden=false;guide.style.left=view.X((t-view.start)/SLOT+.5)*100/W+'%';
 guide.style.top=T*100/H+'%';guide.style.height=(trendBottom+panelStep-T)*100/H+'%';
}
function show(i=idx,j=focus,reset=false,at){
 clearTimeout(settleTimer);
 const prior=idx;
 idx=Math.max(0,Math.min(rows.length-1,i));
 const r=rows[idx];
 if(at!==undefined)inspected=at;
 else if(prior!==idx)inspected=idx===rows.length-1?null:r.t;
 if(reset||!view||r.t<view.start||r.t>view.end)anchor=idx;
 syncZones(r);
 view=layout();
 focus=inside(r,j);
 tip.hidden=$('guide').hidden=true;
 $('time').value=idx;
 $('tier').value=focus;
 syncHourTools();
 $('linkMsg').textContent='';
 $('prev').disabled=idx===0;
 $('next').disabled=idx===rows.length-1;
 $('end').className=inspected==null?'active':'';
 $('rkLatest').disabled=inspected==null;
 figures(r);
 draw();
 renderRanks();
 syncLink106();
 if($('phoneBlock').clientWidth)drawPhone();
}
// A price level that can be seen in the picture, the largest if there was none.
function inside(r,j){
 if(j>=view.j0&&j<view.j1&&j>=0&&j<lows.length)return j;
 j=r.grid.reduce((best,v,k)=>v&&(best<0||total(v)>total(r.grid[best]))?k:best,-1);
 return j<0?Math.max(0,Math.min(lows.length-1,Math.floor((r.mid-lows[0])/500))):j;
}
const put=(id,text)=>{const el=$(id);if(el.textContent!==text)el.textContent=text};
function figures(r){
 const v=r.grid[focus];
 put('stamp',stamp(r)+'  GMT+8');
 put('read',v?(full(v)?'合计 $':'可见 $')+num(total(v))+'　'+v[4]+'/6 所有覆盖':'此档未覆盖');
 put('sides',v?'买单 '+amount(v[0])+'　卖单 '+amount(v[2])+' 美元':'');
 summary(r);
}
// The running minute has changed. The chart and its figures follow each time, the
// curves and lists once a second. A list waits while somebody points at it, since
// the row under a finger must not change. What is out of sight waits as well.
const inSight={};
if(typeof IntersectionObserver!=='undefined')for(const id of ['frame','phoneBlock','brief106','linked106','rankings']){
 inSight[id]=true;
 new IntersectionObserver(list=>{inSight[id]=list.at(-1).isIntersecting},{rootMargin:'300px'}).observe($(id));
}
const busy=el=>el.contains(document.activeElement)&&/^(BUTTON|SELECT)$/.test(document.activeElement.tagName)||globalThis.matchMedia?.('(hover:hover)').matches&&el.matches(':hover');
let slow=0,pointer=null;
function tick(row){
 rows[rows.length-1]=row;
 const now=Date.now(),all=now-slow>=1000||now<slow;
 if(all)slow=now;
 if(idx!==rows.length-1){
  // Somebody looks back. Only the last column of the picture goes on.
  if(all&&inSight.frame&&row.t<=view.end){view={...view,...layout()};draw(canvas,null,true)}
  return;
 }
 syncZones(row);
 // What only drawing works out stays as it was until the next drawing.
 view={...view,...layout()};focus=inside(row,focus);
 figures(row);
 const small=$('phoneBlock').clientWidth;
 if(small?all&&inSight.phoneBlock:inSight.frame){draw(canvas,null,!all);if(small)drawPhone()}
 if(pointer&&!tip.hidden)canvas.onpointermove(pointer);
 if(!all)return;
 if(inSight.rankings&&!busy($('rankings')))renderRanks(true);
 else renderPressure(true);
 if(inSight.brief106||inSight.linked106)syncLink106();
}
const phone=$('phoneChart'),pLeft=134,pRight=866;
for(const c of [canvas,phone,$('deltaPlot')])theme?.pen(c);
// Between day and night only the pictures have to be made again.
theme?.on(()=>{
 if(!view)return;
 draw();
 if($('phoneBlock').clientWidth)drawPhone();
 if($('change113').open&&pressureView)drawPressure();
});
phone.onclick=e=>{
 const box=phone.getBoundingClientRect(),x=(e.clientX-box.left)*900/box.width,y=(e.clientY-box.top)*1550/box.height;
 if(x<pLeft||x>=pRight||![[140,664],[843,1073],[1233,1463]].some(([a,b])=>y>=a&&y<=b))return;
 const h=trend.hours[Math.floor((x-pLeft)/(pRight-pLeft)*view.count)],i=byTime.get(h.t);
 if(i==null){$('phoneValues').textContent=mark(h.t)+' 缺测，当前选择未变';return}
 if(y>=140&&y<664){
  const j=view.j1-1-Math.floor((y-140)*(view.j1-view.j0)/524);
  show(i,j);
 }else show(i);
};
$('fullView').onclick=()=>{
 const opened=$('frame').classList.toggle('expanded');
 $('fullView').setAttribute('aria-expanded',String(opened));
 $('fullView').textContent=opened?'收起完整图':'展开完整图与右侧分布';
};
if(typeof window!=='undefined')window.addEventListener('resize',()=>{if(view&&$('phoneBlock').clientWidth)drawPhone()});
function point(e){
 const q=canvas.getBoundingClientRect(),sx=e.clientX-q.left,sy=e.clientY-q.top,x=sx*W/q.width,y=sy*H/q.height;
 const isSale=y>=trendTop+panelStep&&y<=trendBottom+panelStep;
 if(x>=L&&x<R&&(y>=trendTop&&y<=trendBottom||isSale)){
  const n=Math.floor((x-L)/(R-L)*view.count),h=trend.hours[n];
  return {i:byTime.get(h.t),t:h.t,j:focus,h,isSale,x:sx,y:sy,q};
 }
 if(x<L||x>W-45||y<T||y>=B||x>=R&&x<A)return null;
 if(x>2360){
  const a=view.callouts.find(d=>Math.abs(d.y-y)<42);
  if(a)return {i:idx,t:rows[idx].t,j:focus,hint:a.id==='price'?'六所中间价 $'+num(a.value):a.title+'  '+a.band+'\n'+(a.missing?a.reason:(a.partial?'可见部分 ':'')+'$'+num(a.value)+'\n区间全部挂单 $'+num(a.data.all)),x:sx,y:sy,q};
 }
 const j=view.j1-1-Math.floor((y-T)/view.step);
 if(j<0||j>=lows.length)return null;
 const t=x>=A?rows[idx].t:view.start+SLOT*Math.floor((x-L)/(R-L)*view.count);
 return {i:byTime.get(t),t,j,x:sx,y:sy,q};
}
canvas.onpointermove=e=>{
 pointer=e;
 const u=point(e),guide=$('guide');guide.hidden=true;
 if(!u){tip.hidden=true;return}
 if(u.x*W/u.q.width<R){
  placeGuide(u.t);
 }
 tip.textContent=(u.i==null?mark(u.t):stamp(rows[u.i]))+'   GMT+8\n'+(u.hint?u.hint:u.h?describeTrend(u.h,u.isSale):u.i==null?'此时段数据不全':describe(rows[u.i],u.j));
 tip.hidden=false;
 const frame=$('frame'),left=frame.scrollLeft,right=left+frame.clientWidth;
 const profile=u.x*W/u.q.width>=A;
 const preferred=profile?A*u.q.width/W-tip.offsetWidth-14:u.x>(left+right)/2?u.x-tip.offsetWidth-12:u.x+12;
 tip.style.left=Math.max(left+3,Math.min(right-tip.offsetWidth-3,preferred))+'px';
 tip.style.top=Math.max(3,Math.min(u.q.height-tip.offsetHeight-3,u.y+12))+'px';
};
canvas.onpointerleave=()=>{pointer=null;tip.hidden=$('guide').hidden=true};
canvas.onclick=e=>{const u=point(e);if(u&&u.i!=null)show(u.i,u.j)};
const zoneAuto=[true,true],zoneDirty=[false,false];
function syncZones(r){
 for(const k of [0,1]){
  const side=k?2:0,name=k?'sell':'bid',note=$(name+'Peak'),active=zoneAuto[k];
  const field=$(name+'Width'),n=Number(field.value);
  const best=pressureZone(r,side,n,lows);
  const action=$(name+'Auto');
  action.setAttribute('aria-pressed',String(active));
  action.className=active?'active':'';
  action.textContent=active?'跟随最大档':'恢复自动';
  const peak=best?(k?'卖单':'买单')+'最大档 '+level(best.peak)+' · '+(best.partial?'可见下限 ':'')+compact(best.amount)+' 美元':'六所没有可合计的单侧价档';
  note.textContent=active?peak+(best&&(best.hi-best.lo)/500<n?' · 仅连续 '+(best.hi-best.lo)/500+' 档':''):'区间已固定 · '+peak;
  if(!active)continue;
  const lo=best?.lo??null,hi=best?.hi??null;
  if(k){askLower=lo;askUpper=hi}else{lower=lo;upper=hi}
  const feedback=$(k?'askMessage':'rangeMessage');
  if(zoneDirty[k]&&feedback.textContent.includes('仍显示 ')){
   feedback.textContent=feedback.textContent.split('仍显示 ')[0]+'仍显示 '+(k?askTitle():bandTitle());
  }
  if(!zoneDirty[k]){
   $(k?'askLo':'fromPrice').value=best?usd(lo):'';
   $(k?'askHi':'toPrice').value=best?usd(hi):'';
  }
 }
 $('match').disabled=lower==null;
}
function initZones(){
 for(const k of [0,1]){
  const name=k?'sell':'bid',width=$(name+'Width');
  width.value='3';
  const follow=()=>{
   zoneAuto[k]=true;zoneDirty[k]=false;
   if(!k)$('trendMode').value='bid';
   $(k?'askMessage':'rangeMessage').textContent='';
   show();
  };
  $(name+'Auto').onclick=follow;width.onchange=follow;
  const from=$(k?'askLo':'fromPrice'),to=$(k?'askHi':'toPrice');
  const feedback=$(k?'askMessage':'rangeMessage');
  from.oninput=to.oninput=()=>{
   zoneDirty[k]=true;
   feedback.textContent='点「统计」或按回车应用新价格。当前仍显示 '+(k?askTitle():bandTitle())+'。';
  };
  for(const [suffix,delta] of [['Down',-500],['Up',500]]){
   $(name+suffix).onclick=()=>{
    const lo=parsePrice(from.value),hi=parsePrice(to.value);
    const error=priceError(lo,hi);
    if(error){feedback.textContent='无法移动。'+error;return}
    if(priceError(lo+delta,hi+delta)){
     feedback.textContent=delta<0?'不能再下移，下限最低为 500 美元。':'不能再上移，上限最高为 10,000,000 美元。';
     return;
    }
    from.value=usd(lo+delta);to.value=usd(hi+delta);
    from.oninput();
   };
  }
 }
}
let rkOpen=false,rkPicked=null,rkCache=null;
function rkConfig(){
 return {span:Number($('rkSpan').value),venue:$('rkVenue').value,min:Number($('rkMin').value)};
}
function syncLink106(){
 link106({rows,lows,idx,view,slot:SLOT,inspected,...rkConfig()});
}
const rkNames={all:'六所合计',...Object.fromEntries(VENUES.map((id,i)=>[id,NAMES[i]]))};
const rkShort=x=>Math.abs(x)<10000?'$'+num(Math.abs(x)):compact(Math.abs(x));
const rkDelta=x=>(x>0?'+':x<0?'−':'')+rkShort(x);
const rkDuration=a=>(a.limited?'至少 ':'')+a.hours*SLOT/60+' 分钟';
const rkText=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el};
const rkDate=t=>date(t)+' '+rangeLabel(t);
function rkPanel(target,summary,side,result,cfg){
 const host=$(target);
 host.replaceChildren();
 $(summary).textContent='可比 '+result.pairs+' 档 · 当前部分可见 '+result.partialCount+' 档';
 const group=(name,key,empty)=>{
  const duration=key==='walls',items=result[key],biggest=duration?items[0]?.hours:Math.abs(items[0]?.delta);
  const heading=document.createElement('div');
  heading.className='rkHeading';
  heading.append(rkText('b',name),rkText('span','当前金额'),rkText('span',duration?'连续达标':'变化金额'));
  host.appendChild(heading);
  if(!items.length){
   const message=rkText('p',!duration&&!result.hasBase?'该对比时段没有记录':!duration&&!result.pairs?'没有两端齐全的同侧价档':empty);
   message.className='rkEmpty';host.appendChild(message);return;
  }
  for(const a of items.slice(0,rkOpen?items.length:3)){
   const button=document.createElement('button');
   button.type='button';button.className='rkRow';
   button.setAttribute('aria-pressed',String(rkPicked?.side===side&&rkPicked.j===a.j));
   button.setAttribute('aria-controls','rkInspect');
   const label=level(lows[a.j]),right=duration?rkDuration(a):rkDelta(a.delta);
   const money=rkShort(a.now)+(a.partial?' *':'');
   button.append(rkText('span',label),rkText('span',money),rkText('span',right));
   button.style.setProperty('--fill',Math.max(1,100*(duration?a.hours:Math.abs(a.delta))/biggest)+'%');
   button.title=label+' · '+(a.partial?'可见下限 ':'')+'$'+num(a.now)+(a.prev===null?'':' · '+spanLabel(cfg.span)+'前 $'+num(a.prev));
   button.onclick=()=>{
    rkPicked={side,j:a.j};rkDetail();
    host.parentElement?.parentElement?.querySelectorAll('.rkRow').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    $('rkInspect').scrollIntoView({block:'nearest'});
   };
   host.appendChild(button);
  }
 };
 group('增加最多','up','没有可比档位增加');
 group('减少最多','down','没有可比档位减少');
 group('持续最久','walls','暂无可确认超过门槛的价档');
}
function rkDetail(){
 const detail=$('rkInspect');
 detail.hidden=!rkPicked;
 if(!rkPicked)return;
 const {side,j}=rkPicked,p=lows[j],cfg=rkConfig(),t=rows[idx].t;
 const check=s=>rankValue(rows[byTime.get(s)],p,side,cfg.venue);
 const current=check(t),prior=check(t-cfg.span*HOUR);
 const wall=rkCache.results[side===0?0:1].walls.find(a=>a.j===j);
 detail.style.setProperty('--trace',side===0?'var(--buy)':'var(--sell)');
 $('rkDetailTitle').textContent=rkNames[cfg.venue]+' · '+(side===0?'买单':'卖单')+' '+level(p);
 const metric=q=>!q?'无同侧可用数据':(q.partial?'可见下限 ':'')+'$'+num(q.value);
 const delta=current&&prior&&!current.partial&&!prior.partial?' · 变化 '+rkDelta(current.value-prior.value):' · 不计算增减';
 $('rkDetailText').textContent='当前 '+metric(current)+' · '+spanLabel(cfg.span)+'前 '+metric(prior)+delta+(wall?' · 已连续 '+rkDuration(wall)+' 超过 '+compact(cfg.min)+'美元':'');
 const paired=samePriceChange(rows[idx],rows[byTime.get(t-cfg.span*HOUR)],p,side,cfg.venue,$('deltaPolicy').value==='paired');
 if(paired?.partial)$('rkDetailText').textContent+='（整档） · 共同覆盖 '+paired.coverage+'，从 $'+num(paired.prev)+' 到 $'+num(paired.now)+'，变化 '+rkDelta(paired.delta)+' 美元';
 const trace=$('rkTrace');trace.replaceChildren();
 const count=24*HOUR/SLOT,begin=t-(count-1)*SLOT;
 trace.classList.toggle('minute',SLOT===60);
 const values=Array.from({length:count},(_,i)=>check(begin+i*SLOT));
 const top=Math.max(1,...values.map(v=>v?.value||0));
 const descriptions=[];
 values.forEach((z,i)=>{
  const column=document.createElement('i');
  column.title=rkDate(begin+i*SLOT)+' · '+metric(z);descriptions.push(column.title);
  if(!z)column.className='rkGap';
  else{
   column.style.height=100*z.value/top+'%';
   if(z.partial)column.className='rkPart';
  }
  trace.appendChild(column);
 });
 trace.setAttribute('aria-label',descriptions.join('；'));
 $('rkEnds').replaceChildren(rkText('span',date(begin)+' '+hour(begin)),rkText('span','每柱 '+(SLOT/60)+' 分钟 · 斜纹无同侧数据 · 橙边部分可见'),rkText('span',date(t+SLOT)+' '+hour(t+SLOT)));
 $('rkApply').textContent='上图查看六所'+(side===0?'买单':'卖单');
}
const changes=$('deltaPlot'),nearColor='#00765f',farColor='#b21850';
let pressureView,changeRows=[];
function pressureViewFor(cfg){
 const t=rows[idx].t,at=h=>strength(rows[byTime.get(t-Math.round(h*HOUR))],cfg.venue);
 const count=24*HOUR/SLOT;
 const history=Array.from({length:count+1},(_,k)=>at((count-k)*SLOT/HOUR));
 const now=history[count],base=history[count-Math.round(cfg.span*HOUR/SLOT)];
 const score=now.score,delta=score==null||base.score==null||base.span!==now.span?null:score-base.score;
 const limit=Number($('deltaScope').value),paired=$('deltaPolicy').value==='paired';
 const sides=[0,2].map(side=>{
  const list=[];
  for(let j=0;j<lows.length;j++){
   const point=samePriceChange(rows[idx],rows[byTime.get(t-cfg.span*HOUR)],lows[j],side,cfg.venue,paired);
   if(point)list.push({j,side,...point});
  }
  const sorted=list.slice().sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)||a.j-b.j);
  return {count:list.length,items:(limit?sorted.slice(0,limit):sorted).sort((a,b)=>b.j-a.j)};
 });
 const change=delta==null?'无可比分数':Math.abs(delta)<.05?'基本持平':(delta>0?'+':'−')+Math.abs(delta).toFixed(1)+' 分';
 const label=score==null?'覆盖不足':Number(score.toFixed(1))===50?'买卖均衡':score>50?'买单较多':'卖单较多';
 return {t,now,base,history,cfg,score,change,label,sides,limit,paired,venue:rkNames[cfg.venue]};
}
const signedWan=v=>Math.abs(v)<.01?'0':(v>0?'+':'−')+(Math.abs(v)<100?'＜0.01':num(Math.abs(v)/1e4));
function renderPressure(light=false){
 const cfg=rkConfig();
 pressureView=pressureViewFor(cfg);
 const {score,venue,label,change,sides}=pressureView;
 if(!light)$('topSpan').value=String(cfg.span);
 put('topMove',change);
 if(light&&(!inSight.rankings||document.activeElement===$('deltaPick')))return;
 if($('change113').open)drawPressure();
 const menu=$('deltaPick');
 menu.replaceChildren(rkText('option','选择价档看明细'));
 changeRows.forEach((a,i)=>{
  const el=rkText('option',(a.side===0?'买 ':'卖 ')+level(lows[a.j])+(a.partial?' * ':'   ')+signedWan(a.delta)+' 万');
  el.value=i;menu.appendChild(el);
 });
 menu.disabled=!changeRows.length;menu.selectedIndex=0;
 changes.setAttribute('aria-label',venue+'买卖盘强弱 '+(score==null?'—':score.toFixed(1))+'，'+label+'，较 '+spanLabel(cfg.span)+'前 '+change+'。下方列表可按价档查看增减金额。');
}
function drawPressure(){changeRows=drawChanges(changes,$('deltaBox').clientWidth>0&&$('deltaBox').clientWidth<820)}
function selectChange(a){
 if(!a)return;
 rkPicked={j:a.j,side:a.side};rkCache=null;renderRanks();
 $('rkInspect').scrollIntoView({block:'nearest'});
 $('rkApply').focus?.({preventScroll:true});
}
function initPressure(){
 $('deltaPolicy').value='paired';$('deltaPolicy').onchange=()=>{renderPressure();rkDetail();refreshAnalysis()};
 $('deltaScope').value='8';$('deltaScope').onchange=renderPressure;
 $('deltaPick').onchange=()=>selectChange(changeRows[$('deltaPick').selectedIndex-1]);
 changes.onclick=e=>{
  const box=changes.getBoundingClientRect(),x=(e.clientX-box.left)*changes.width/box.width,y=(e.clientY-box.top)*changes.height/box.height;
  selectChange(changeRows.find(a=>x>=a.x0&&x<=a.x1&&y>=a.y&&y<a.y+a.h));
 };
 if(typeof window!=='undefined')window.addEventListener('resize',()=>{
  const width=$('deltaBox').clientWidth;
  if(pressureView&&$('change113').open&&(width>0&&width<820)!==(changes.width===850))renderPressure();
 });
 // Everything in the picture has to be of the same moment.
 $('saveBook').onclick=$('saveChange').onclick=()=>{draw();rkCache=null;renderRanks(true);savePicture()};
}
// Closed minutes stay readable for about a day, ten-minute means for a week.
async function copyLink(){
 const t=rows[idx].t,note=$('linkMsg'),kept=(SLOT===60?24:168)*HOUR;
 const url=location.origin+location.pathname+'?at='+t+'&step='+SLOT;
 const left=Math.floor((t+kept-Date.now()/1000)/HOUR);
 try{
  await navigator.clipboard.writeText(url);
  note.textContent='已复制 '+date(t)+' '+rangeLabel(t)+' 的链接，'+(rows[idx].live?'打开后看到的是这一分钟的快照，':'')+
   (left<1?'不到 1 小时后':'约 '+(left<48?left+' 小时':Math.floor(left/24)+' 天')+'后')+'失效。';
 }catch{
  const link=rkText('a',url);link.href=url;
  note.replaceChildren('没能自动复制，请手动复制 ',link);
 }
}
// A minute asked for by a link on this page.
function goto(t){show(locate106(rows,SLOT,t),-1,true,t)}
function jumpToHour(index,price){
 const j=price==null?-1:lows.indexOf(price);
 if(j>=0)$('wide').checked=true;
 show(index,j,true);
 $('stamp').scrollIntoView({block:'start'});
}
const renderLens=createLens($('obLens'),{rankValue,strength,samePriceChange,onPick:jumpToHour});
const renderWallLog=createWallHistory($('obRecords'),{rankValue,strength,onPick:jumpToHour});
function refreshAnalysis(){
 const cfg=rkConfig();
 const selection={rows,lows,idx,span:cfg.span,venue:cfg.venue,threshold:cfg.min,paired:$('deltaPolicy').value==='paired'};
 if($('lens113').open)renderLens(selection);
 if($('log113').open)renderWallLog(selection);
}
function renderRanks(light=false){
 const cfg=rkConfig(),t=rows[idx].t,key=[idx,cfg.span,cfg.venue,cfg.min,rkOpen].join('/');
 if(rkCache?.key===key&&rkCache.row===rows[idx])return;
 const results=[0,2].map(side=>depthRanks(rows,lows,idx,cfg.span,side,cfg.venue,cfg.min));
 rkCache={key,results,row:rows[idx]};
 renderPressure(light);
 // The long histories further down only change with the minute.
 if(!light)refreshAnalysis();
 $('rkTime').textContent=date(t)+' '+clock(rows[idx]);
 $('rkBase').textContent='对比 '+rkDate(t-cfg.span*HOUR)+' · GMT+8 · 金额单位为美元';
 $('rkPrev').disabled=idx===0;$('rkNext').disabled=idx===rows.length-1;
 rkPanel('rkBid','rkBInfo',0,results[0],cfg);
 rkPanel('rkAsk','rkSInfo',2,results[1],cfg);
 $('rkMore').hidden=!results.some(z=>[z.up,z.down,z.walls].some(a=>a.length>3));
 $('rkMore').setAttribute('aria-expanded',String(rkOpen));
 $('rkMore').textContent=rkOpen?'只看各项前三':'展开全部价档';
 rkDetail();
}
function initRanks(){
 $('change113').ontoggle=()=>{if($('change113').open&&pressureView)renderPressure()};
 $('lens113').ontoggle=$('log113').ontoggle=refreshAnalysis;
 $('rkVenue').value='all';$('rkMin').value='15000000';
 for(const id of ['rkSpan','rkVenue','rkMin'])$(id).onchange=()=>{renderRanks();syncLink106()};
 $('rkPrev').onclick=()=>show(idx-1);
 $('rkNext').onclick=()=>show(idx+1);
 $('rkLatest').onclick=()=>show(rows.length-1,-1,true,null);
 $('rkMore').onclick=()=>{rkOpen=!rkOpen;renderRanks()};
 $('rkClose').onclick=()=>{rkPicked=null;rkCache=null;renderRanks()};
 $('rkApply').onclick=()=>{
  if(!rkPicked)return;
  const {side,j}=rkPicked,p=lows[j];
  focus=j;
  if(side===0){$('trendMode').value='bid';choose(p,p+500)}
  else selectAsks(p,p+500);
  $('jump').onclick();
 };
}
// All times refer to the start of an observed window in GMT+8.
function syncHourTools(){
 const r=rows[idx],t=r.t;
 $('pickHour').value=String(idx);
 $('backDay').disabled=!byTime.has(t-24*HOUR);
 $('nextDay').disabled=!byTime.has(t+24*HOUR);
 $('time').setAttribute('aria-valuetext',(r.live?'即时':mark(t))+' GMT+8');
}
function initHourTools(){
 const pick=$('pickHour');
 for(let i=rows.length-1;i>=0;i--){
  const opt=document.createElement('option');opt.value=String(i);
  opt.textContent=rows[i].live?'即时':mark(rows[i].t).slice(5);pick.appendChild(opt);
 }
 pick.onchange=()=>show(+pick.value,focus,true);
 for(const [id,sign] of [['backDay',-1],['nextDay',1]])$(id).onclick=()=>{
  const i=byTime.get(rows[idx].t+sign*24*HOUR);
  if(i!=null)show(i,focus,true);
 };
}


function init(){
 initHourTools();
 $('status').textContent=DATA.status;
 $('budget').textContent=DATA.budget;
 $('generated').textContent='GMT+8 · 每 '+(SLOT/60)+' 分钟自动核对，已完成的时段才计入。';
 lows.forEach((p,j)=>{const el=document.createElement('option');el.value=j;el.textContent=level(p);$('tier').appendChild(el)});
 $('trendMode').value='bid';
 initZones();initPressure();
 for(const id of controls){
  const el=$(id);el.checked=true;
  el.onchange=()=>{
   const none=!controls.slice(0,7).some(k=>$(k).checked);
   if(none)el.checked=true;
   $('curveMessage').textContent=none?'主区间至少保留一条曲线。':'';
   show();
  };
 }
 $('trendMode').onchange=()=>{if($('trendMode').value!=='bid')zoneAuto[0]=false;show()};
 $('askForm').onsubmit=e=>{e.preventDefault();selectAsks(parsePrice($('askLo').value),parsePrice($('askHi').value))};
 $('match').onclick=()=>selectAsks(lower,upper);
 $('jump').onclick=()=>{
  if($('phoneBlock').clientWidth){$('phoneBlock').scrollIntoView({behavior:'smooth'});return}
  const box=canvas.getBoundingClientRect();
  window.scrollBy({top:box.top+box.height*(trendTop-145)/H-16,behavior:'smooth'});
 };
 $('rangeForm').onsubmit=e=>{e.preventDefault();choose(parsePrice($('fromPrice').value),parsePrice($('toPrice').value))};
 $('end').onclick=()=>show(rows.length-1,-1,true,null);
 $('time').max=rows.length-1;
 $('time').oninput=()=>scrub(+$('time').value);
 $('prev').onclick=()=>show(idx-1);
 $('next').onclick=()=>show(idx+1);
 $('span').onchange=()=>show(idx,focus,true);
 $('topSpan').onchange=()=>{$('rkSpan').value=$('topSpan').value;renderRanks();syncLink106()};
 $('wide').onchange=()=>show(idx,focus);
 $('tier').onchange=()=>{const j=+$('tier').value;if(j<view.j0||j>=view.j1)$('wide').checked=true;show(idx,j)};
 $('copyLink').onclick=copyLink;
 initRanks();
 const at=requestedMinute106();
 show(locate106(rows,SLOT,at),-1,false,at);
}
const { layout, draw, drawPhone, drawChanges, savePicture } = createCharts({
 $, rows, lows, byTime, canvas, phone, W, H, L, R, A, Z, T, B, pLeft, pRight,
 ink, muted, line, buy, sell, mixed, gap, nearColor, farColor, trendTop, trendBottom, panelStep,
 colorsT, labelsT, modes, compact, signedWan, askTitle, bandTitle, limits, stats, trendData,
 selection: () => ({idx, anchor, focus, view, trend, lower, upper, askLower, askUpper, pressureView, rkCache})
});
init();
// Keep an original minute cursor when temporarily looking at a wider bucket.
return Object.assign(next=>{
 const price=lows[focus],pickedPrice=rkPicked&&lows[rkPicked.j];
 rows.splice(0,rows.length,...next.rows);
 lows.splice(0,lows.length,...next.lows);
 byTime.clear();rows.forEach((r,i)=>byTime.set(r.t,i));
 DATA.slot=next.slot;DATA.status=next.status;
 DATA.generated=next.generated;DATA.target=next.target;DATA.end=next.end;
 $('pickHour').replaceChildren();initHourTools();
 $('tier').replaceChildren();
 lows.forEach((p,j)=>{const opt=document.createElement('option');opt.value=j;opt.textContent=level(p);$('tier').appendChild(opt)});
 $('time').max=rows.length-1;
 $('generated').textContent='GMT+8 · 每 '+(SLOT/60)+' 分钟自动核对，已完成的时段才计入。';
 rkCache=trend=null;
 if(rkPicked){
  const j=lows.indexOf(pickedPrice);
  rkPicked=j<0?null:{...rkPicked,j};
 }
 show(locate106(rows,SLOT,inspected),lows.indexOf(price),true,inspected);
},{goto,tick});
}
