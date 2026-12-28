import {patience} from './newer134.js?v=134';

// The futures minutes, read once for the whole page. The day summary, the linked
// chart and the futures chart all look at this copy.
const endpoint='https://btc-spot-minute-sg-0qlf.onrender.com/public-minute/perps?count=';
// The latest bucket needs its reference 24 hours earlier, so read and keep 20
// minutes beyond one day. A server that only offers one day answers 400.
const full=1460,older=1440;

export function merge106(minutes,rows,end){
 for(const r of rows)minutes.set(r.t,r);
 for(const t of minutes.keys())if(t<end-full*60000||t>=end)minutes.delete(t);
}

export function createPerps113(calm=patience()){
 const minutes=new Map(),raw=new Map(),listeners=[];
 const state={minutes,end:0,oldest:0,busy:false,failed:false,read,poll,
  subscribe(changed){listeners.push(changed);poll()}};
 let job=null,timer;
 // Fetch history once, then only the shortest public batch that can fill
 // the elapsed time. Closed minutes are published 12 seconds after each end.
 async function load(missing){
  let count=[60,240,720].find(n=>n>missing)??full;
  try{
   const signal=AbortSignal.timeout(24000),asked=calm.ask();
   const get=n=>fetch(endpoint+n,{credentials:'omit',cache:'no-cache',redirect:'error',
    referrerPolicy:'no-referrer',signal});
   let res=await get(count);
   if(res.status===400&&count===full)res=await get(count=older);
   if(!res.ok)throw Error('minute unavailable');
   const body=await res.json();
   let q,rows;
   try{
    q=globalThis.validateMinute90(body,count);
    rows=globalThis.modelFast86(q,'six',100,'all');
   }catch(error){calm.unread(asked,body);throw error}
   calm.read(asked);
   if(q.end<state.end)throw Error('stale minutes');
   merge106(raw,q.rows,q.end);
   merge106(minutes,rows,q.end);
   state.end=q.end;state.oldest=Math.min(...minutes.keys());state.failed=false;
  }catch{state.failed=true}
 }
 async function poll(){
  if(job)return job;
  if(document.hidden||typeof globalThis.validateMinute90!=='function')return;
  clearTimeout(timer);
  const missing=(Math.floor((Date.now()-12000)/60000)*60000-state.end)/60000;
  if(missing>0&&!calm.wait()){
   state.busy=true;
   await(job=load(missing));
   job=null;state.busy=false;
   for(const changed of listeners)changed();
  }
  if(!document.hidden){
   const delay=state.end+60000+13500-Date.now();
   clearTimeout(timer);
   timer=setTimeout(poll,calm.wait()||(state.failed||delay<=0?20000:delay));
  }
 }
 // The same contract as the public batch of that many minutes.
 async function read(count){
  await poll();
  const rows=[...raw.values()].slice(-count);
  if(state.failed||rows.length!==count)throw Error('minute unavailable');
  return {version:86,step:60,end:state.end,rows};
 }
 document.addEventListener('visibilitychange',poll);
 return state;
}
let shared;
export const perps113=()=>shared??=createPerps113();
