// The minute history below the live book. Imported once it comes into sight.
import { loadSnapshot,nextBatch } from './data.js?v=113';
import { mount } from './dashboard.js?v=113';
import { local,SLOT,setSlot,sampling } from './format.js?v=86';

const el=id=>document.getElementById(id),main=document.getElementById('past113');
const status=el('status'),loading=el('loading'),button=el('checkHour'),retry=el('retry');
const resolution=el('resolution');
let data,apply,busy=false,due=0,near=()=>true,ready;
// The page tells whether the charts are in sight. Drawing them takes a third of a
// second, more on a phone, and must not hold up the live book for nobody.
export const watch=f=>{near=f};
export const mounted=new Promise(done=>{ready=done});
export const wake=()=>sync();
export const goto=t=>apply?.goto(t);
resolution.value=new URLSearchParams(globalThis.location?.search).get('step')==='600'?'600':'60';
let requestedCompare=60,requestedHours=Number(el('span').value);
for(const id of ['topSpan','rkSpan'])
 el(id).addEventListener('change',()=>{requestedCompare=Math.round(Number(el(id).value)*3600)});
el('span').addEventListener('change',()=>{requestedHours=Number(el('span').value)});
function display(next){
 if(!next)return;
 if(!data||data.slot!==next.slot){
  setSlot(next.slot);
  for(const option of el('span').options)
   option.hidden=option.disabled=SLOT===60&&Number(option.value)>24;
  el('span').value=String(Math.min(requestedHours,SLOT===60?24:168));
  for(const id of ['topSpan','rkSpan']){
   const select=el(id);
   for(const option of select.options)
    option.hidden=option.disabled=Number(option.value)*3600<SLOT;
   select.value=String(Math.max(SLOT,requestedCompare)/3600);
  }
 }
 main.hidden=false;loading.hidden=true;
 if(!data){apply=mount(next);data=next;ready()}
 else apply(next);
}
function freshness(){
 const last=data.rows.at(-1),behind=Math.max(data.target,Math.floor(Date.now()/1000/SLOT)*SLOT-SLOT)-last.t;
 const stamp=el('dataTime');
 stamp.classList.toggle('stale',behind>0);
 stamp.textContent='数据截至 '+local(last.t+SLOT)+' GMT+8'+(behind>0?' · 待更新 '+behind/SLOT+' 段':'');
}
async function sync(manual=false){
 if(busy||(!manual&&(document.hidden||!near()||Date.now()<due)))return;
 busy=true;button.disabled=retry.disabled=resolution.disabled=true;
 const requested=Number(resolution.value);
 const update=slot=>data?.slot===slot?nextBatch(data):loadSnapshot(slot);
 try{
  let next;
  try{
   next=await update(requested);
  }catch(error){
   // Never replace an open minute chart with longer averages during an outage.
   if(requested!==60||data?.slot===60)throw error;
   if(!data)el('loadingText').textContent='分钟快照暂不可用，正在载入 10 分钟均值…';
   if(!data||Date.now()>=(data.end+600)*1000)next=await update(600);
  }
  display(next);
  freshness();
  const fallback=requested!==SLOT;
  status.textContent=(fallback?'1 分钟暂不可用，当前显示 ':'六所直采 · ')+sampling()+' · 已核对 '+local(Date.now()/1000).slice(-5);
  due=fallback?Date.now()+60000:Math.max(Date.now()+15000,(data.end+SLOT)*1000+4000);
 }catch{
  due=Date.now()+30000;
  if(data){
   freshness();status.textContent=requested/60+' 分钟暂时无法同步 · 保留原有 '+sampling()+'，稍后自动重试';
  }else{
   main.hidden=true;loading.hidden=false;retry.hidden=false;
   el('loadingText').textContent='暂未收到完整的六所挂单数据，稍后自动重试。';
  }
 }finally{
  if(data)el('resolutionHint').textContent=requested!==SLOT?'当前显示 '+sampling()+' · 自动重试 '+sampling(requested):
   SLOT===60?'近 24 小时 · 3 天和 7 天请切到 10 分钟':'近 7 天 · 每段至少 8 次同步观测';
  busy=false;button.disabled=retry.disabled=resolution.disabled=false;
 }
}
resolution.onchange=()=>sync(true);
button.onclick=retry.onclick=()=>sync(true);
el('end').addEventListener('click',()=>sync());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
window.addEventListener('pageshow',()=>sync());
window.addEventListener('online',()=>sync(true));
window.setInterval(()=>sync(),15000);
sync();
