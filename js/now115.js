// The minute in progress for the minute chart. The books come from the live ladder,
// which has them open anyway, and the snapshots of closed minutes stay as published.
import {VENUES,NAMES,local,rangeLabel} from './format.js?v=119';
import {bands} from './data.js?v=119';

const second=t=>new Date(t+28800000).toISOString().slice(11,19);
export const clock=r=>r.live?'即时 '+second(r.live.at):rangeLabel(r.t);
export const stamp=r=>local(r.t).slice(0,10)+'  '+clock(r);
export const digits=r=>r.live?local(r.t).slice(0,10).replaceAll('-','')+second(r.live.at).replaceAll(':',''):local(r.t).replace(/[-: ]/g,'');
// Exchanges out of reach show their latest snapshot, and it says so.
export const gaps=r=>r.live?.late.length?r.live.late.map(i=>NAMES[i]).join('、')+' 用 '+local(r.live.from).slice(-5)+' 的快照':'';

export function rowOf(base,views,t,now,slot,lows){
 const late=[],markets=base.markets.map((m,i)=>live115.market(m,views[i])??(late.push(i),m));
 if(late.length===markets.length)return null;
 const mids=markets.map(m=>m.mid).sort((a,b)=>a-b),near=markets.map(m=>m.extra[1]);
 const row={t:t/1000,n:slot/60,markets,mid:(mids[2]+mids[3])/2,live:{at:now,late,from:base.t},
  depth:near.every(Boolean)?[near[0][0],near.map(v=>[v[1],v[2]])]:null,base:lows[0]};
 row.grid=bands(row,lows);
 return row;
}

export function createNow115({data,near,show}){
 let ring=null,slot=0;
 const books=live115.borrow(()=>globalThis.lend115,VENUES,()=>near()&&!!data(),()=>show());
 function make(t,now){
  const {rows,lows}=data(),views=books.views(now);
  return views&&rowOf(rows.at(-1),views,t,now,slot,lows);
 }
 return {follow:books.follow,rows(){
  const now=Date.now();
  if(slot!==data().slot){slot=data().slot;ring=live115.minutes(slot*1000,make,r=>({...r,live:null}))}
  return books.open()?ring.rows(now,data().end*1000):[];
 }};
}
