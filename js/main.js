import './comments.js';
import { loadSnapshot, nextHours } from './data.js?v=40';
import { mount } from './dashboard.js?v=40';

const main = document.querySelector('main');
const loading = document.getElementById('loading');
const label = document.getElementById('loadingText');
const retry = document.getElementById('retry');

retry.onclick = () => location.reload();
try {
  const snapshot = await loadSnapshot((done, count) => {
    if (!retry.hidden) return;
    label.textContent = '正在载入小时挂单… ' + done + ' / ' + count;
  },true);
  loading.hidden = true;
  main.hidden = false;
  const apply=mount(snapshot);
  const button=document.getElementById('checkHour'),status=document.getElementById('status');
  let due=0,busy=false,archiveCheck=Date.now()+600000;
  async function sync(manual=false){
    if(busy||document.hidden||(!manual&&Date.now()<due))return;
    busy=true;button.disabled=true;
    const last=()=>snapshot.rows.at(-1).t;
    try{
      // Prefer the incremental tail. A freshly published archive is an independent fallback.
      const delta=await nextHours(snapshot);
      if(delta)apply(delta);
      if(manual||Date.now()>=archiveCheck){
        archiveCheck=Date.now()+600000;
        try{
          const archived=await loadSnapshot(undefined,true);
          if(archived.rows.at(-1).t>last())apply(archived);
        }catch{ /* The live tail is usable even if Pages is publishing. */ }
      }
      status.textContent='双所小时已核对 · '+new Date().toLocaleTimeString('zh-CN',{timeZone:'Asia/Singapore',hour12:false})+' GMT+8';
    }catch{
      status.textContent='同步暂不可用 · 保留已保存小时';
      if(manual||Date.now()>=archiveCheck){
        archiveCheck=Date.now()+600000;
        try{
          const archived=await loadSnapshot(undefined,true);
          if(archived.rows.at(-1).t>last())apply(archived);
        }catch{}
      }
    }finally{
      due=Date.now()+55000;button.disabled=false;busy=false;
    }
  }
  button.onclick=()=>sync(true);
  document.getElementById('end').addEventListener('click',()=>sync());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
  window.addEventListener('pageshow',()=>sync());
  window.addEventListener('online',()=>sync(true));
  window.setInterval(()=>sync(),60000);
  sync();
} catch (error) {
  main.hidden = true;
  loading.hidden = false;
  label.textContent = '小时数据暂未加载完整，请稍后重试。';
  retry.hidden = false;
  console.error('Hourly snapshot unavailable', error);
}
