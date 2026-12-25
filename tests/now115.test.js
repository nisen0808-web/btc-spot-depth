import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rowOf,clock,digits,gaps} from '../js/now115.js';
import {VENUES} from '../js/format.js?v=118';
const build=(...args)=>new Function('document','setInterval',readFileSync(new URL('../js/live115.js',import.meta.url),'utf8')+';return live115')(...args);
globalThis.live115=build({addEventListener(){}},()=>{});

const M=60000,t=Date.UTC(2026,11,25,20);
const base={t:t/1000-60,n:1,mid:49000,markets:VENUES.map((id,i)=>({id,mid:49000+i,lo:48000,hi:50000,bins:new Map([[48500,[100,0]],[49000,[0,200]]]),extra:[[.005,10,20],[.01,30,40],[.02,50,60],[.02,50,60]]}))};
const live=(mid,bid,ask)=>({mid,layers:[{step:0,lo:mid-1200,hi:mid+1200,book:[new Map([[mid-5,bid]]),new Map([[mid+5,ask]])]}]});

test('the minute in progress takes the live books and says whose snapshot stands in',()=>{
  const views=[live(49305,2,1),live(49305,1,1),null,live(49305,1,3),live(49305,1,1),live(49305,1,1)];
  const row=rowOf(base,views,t,t+12500,60,[48500,49000]);
  assert.equal(row.t,t/1000);assert.equal(row.mid,49305);
  assert.deepEqual(row.live.late,[2]);assert.equal(row.markets[2],base.markets[2]);
  assert.deepEqual(row.markets[0].bins.get(49000),[2*49300,49310]);
  // Prices a live book sees as empty are empty, whatever the snapshot had there.
  assert.equal(row.markets[0].bins.has(48500),false);
  assert.deepEqual(row.depth[1][3],[49300,3*49310]);assert.deepEqual(row.depth[1][2],[30,40]);
  assert.equal(clock(row),'即时 04:00:12');assert.equal(digits(row),'20261226040012');
  assert.match(gaps(row),/^OKX 用 03:59 的快照$/);
  assert.equal(gaps({...row,live:null}),'');
});
test('without any live book there is no such minute',()=>{
  assert.equal(rowOf(base,VENUES.map(()=>null),t,t+1000,60,[48500,49000]),null);
});
test('books are borrowed only while somebody looks, and shown once they are there or late',t2=>{
  let now=t,tick,near=true,wanted=[];const doc={hidden:false,addEventListener(){}};
  t2.mock.method(Date,'now',()=>now);t2.mock.timers.enable({apis:['setTimeout']});
  const lib=build(doc,f=>{tick=f});
  const open=new Set(),lend=()=>({read:k=>open.has(k)?{view:()=>k,beside:()=>k+' in dollars'}:undefined,want:v=>wanted.push(v)});
  const books=lib.borrow(()=>lend,VENUES,()=>near,()=>{});
  tick();assert.equal(wanted.at(-1),true);assert.equal(books.views(now),null);
  open.add('spot:binance');now+=1000;assert.equal(books.views(now),null);
  now+=3000;assert.deepEqual(books.views(now).map(Boolean),[true,false,false,false,false,false]);
  for(const id of VENUES)open.add('spot:'+id);
  assert.equal(books.views(now)[VENUES.indexOf('upbit')],'spot:upbit in dollars');
  near=false;tick();assert.equal(wanted.at(-1),false);assert.equal(books.views(now),null);
  near=true;doc.hidden=true;tick();assert.equal(books.open(),false);
  doc.hidden=false;tick();assert.equal(books.views(now)?.length,6);
});
