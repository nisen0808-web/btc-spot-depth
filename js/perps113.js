import {patience} from './newer134.js?v=139';

// The futures minutes, read once for the whole page. The day summary, the linked
// chart and the futures chart all look at this copy.
const endpoint='https://btc-spot-minute-sg-0qlf.onrender.com/public-minute/perps';
// The latest bucket needs its reference 24 hours earlier, so read and keep 20
// minutes beyond one day.
const full=1460;

export function merge106(minutes,rows,end){
 for(const r of rows)minutes.set(r.t,r);
 for(const t of minutes.keys())if(t<end-full*60000||t>=end)minutes.delete(t);
}

export function createPerps113(calm=patience()){
 const minutes=new Map(),raw=new Map(),listeners=[];
 const state={minutes,end:0,oldest:0,busy:false,failed:false,read,poll,
  subscribe(changed){listeners.push(changed);poll()}};
 // held: the end of the answer that raw comes from, 0 before the first one.
 let job=null,timer,held=0;
 // The day once, then only what is new or was corrected since. Closed minutes are
 // published 12 seconds after each end.
 async function load(missing){
  try{
   const signal=AbortSignal.timeout(24000),asked=calm.ask();
   const get=query=>fetch(endpoint+query,{credentials:'omit',cache:'no-cache',redirect:'error',
    referrerPolicy:'no-referrer',signal});
   let res=await get('?after='+held);
   // A service that was put back to an earlier version sends the last hours only.
   if(res.status===400)res=await get('?count='+([60,240,720].find(n=>n>missing)??full));
   if(!res.ok)throw Error('minute unavailable');
   const body=await res.json();
   const all=new Map(raw);
   let rows,lacks=false;
   try{
    merge106(all,body.rows,body.end);
    lacks=!!held&&all.size!==full;
    if(!lacks){
     globalThis.validateMinute90({...body,rows:[...all.values()]},full);
     rows=globalThis.modelFast86(body,'six',100,'all');
    }
   }catch(error){calm.unread(asked,body);throw error}
   // With a hole in it the record is no use. The next question is for all of it.
   if(lacks){held=0;raw.clear();throw Error('incomplete minutes')}
   calm.read(asked);
   if(body.end<state.end)throw Error('stale minutes');
   merge106(raw,body.rows,body.end);
   merge106(minutes,rows,body.end);
   held=state.end=body.end;state.oldest=Math.min(...minutes.keys());state.failed=false;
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
