import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {patience} from '../js/newer134.js';
import {createPerps113} from '../js/perps113.js';

const minute=60000,end=Date.UTC(2026,11,28,4);
const api=vm.createContext({});
vm.runInContext(readFileSync(new URL('../js/minute90.js',import.meta.url),'utf8'),api);
const venues=['binance','hyperliquid','okx','bybit','deribit','kraken'];
const payload=(count,until,change)=>{
 const rows=Array.from({length:count},(_,i)=>({t:until-(count-i)*minute,markets:venues.map(id=>({id,price:45000,btc:10,n:12})),force:{n:0,long:0,short:0,covered:12}}));
 change?.(rows);
 return {version:86,step:60,end:until,rows};
};

test('waits longer after each answer that cannot be read, and is over it with the first good one',()=>{
 let now=end,told=0;
 const calm=patience(()=>now,()=>told++),waits=[];
 assert.equal(calm.wait(),0);calm.read(calm.ask());assert.equal(told,0);
 for(let i=0;i<8;i++){calm.ask();calm.unread({end});waits.push(calm.wait()/minute);now+=calm.wait();assert.equal(calm.wait(),0)}
 assert.deepEqual(waits,[1,2,4,8,16,30,30,30]);
 calm.read(calm.ask());assert.equal(told,9);
 calm.unread({end});assert.equal(calm.wait(),minute);
});
test('of several questions at once a good answer does not undo a bad one',()=>{
 const calm=patience(()=>end,()=>{}),[a,b]=[calm.ask(),calm.ask()];
 calm.unread({});calm.read(a);calm.read(b);assert.equal(calm.wait(),minute);
 calm.read(calm.ask());assert.equal(calm.wait(),0);
});
test('a clock that runs behind is no reason to wait or to reload',()=>{
 const calm=patience(()=>end,()=>assert.fail());
 calm.ask();calm.unread({end:end+1});assert.equal(calm.wait(),0);
});
test('the futures minutes: a page that cannot read them asks 6 times in an hour, not 180, and says so',async t=>{
 const made=[],body={append(n){made.push(n)}},timers=[];
 const node=()=>({hidden:false,setAttribute(k,v){this[k]=v},append(...n){this.kids=n}});
 const env={document:{hidden:false,body,addEventListener(){},createElement:node},validateMinute90:api.validateMinute90,modelFast86:api.modelFast86};
 Object.assign(globalThis,env);t.after(()=>{for(const k in env)delete globalThis[k]});
 let now=end+14000,strange=true,asked=[];
 t.mock.method(Date,'now',()=>now);
 t.mock.method(globalThis,'setTimeout',(fn,ms)=>{timers.push([fn,ms]);return timers.length});
 t.mock.method(globalThis,'clearTimeout',()=>{});
 t.mock.method(globalThis,'fetch',async url=>{
  asked.push(Number(new URL(url).searchParams.get('count')));
  // Something this page has never heard of.
  return Response.json(payload(asked.at(-1),Math.floor((now-12000)/minute)*minute,strange?rows=>{rows.at(-1).markets[0].id='newcomer'}:null));
 });
 const store=createPerps113();
 await store.poll();
 for(;;){const [fn,ms]=timers.at(-1);if(now+ms>end+3600000)break;now+=ms;await fn()}
 assert.equal(asked.length,6);assert.equal(store.failed,true);
 // The futures tab asks every 15 seconds on its own account. That must not get through either.
 await assert.rejects(store.read(60),/unavailable/);await assert.rejects(store.read(60),/unavailable/);
 assert.equal(asked.length,6);
 assert.equal(made.length,1);assert.equal(made[0].id,'newer134');assert.equal(made[0].hidden,false);
 assert.match(made[0].kids[0].textContent,/刷新页面/);
 // Readable again: the notice goes, and the page is back to one short question a minute.
 strange=false;now+=30*minute;
 await store.poll();
 assert.equal(asked.at(-1),1460);assert.equal(store.failed,false);assert.equal(made[0].hidden,true);
 now+=timers.at(-1)[1];await timers.at(-1)[0]();
 assert.equal(asked.at(-1),60);
});
test('a service that is down for a moment is asked again after 20 seconds as before',async t=>{
 const timers=[],env={document:{hidden:false,addEventListener(){}},validateMinute90:api.validateMinute90,modelFast86:api.modelFast86};
 Object.assign(globalThis,env);t.after(()=>{for(const k in env)delete globalThis[k]});
 t.mock.method(Date,'now',()=>end+14000);
 t.mock.method(globalThis,'setTimeout',(fn,ms)=>{timers.push(ms)});
 t.mock.method(globalThis,'fetch',async()=>Response.json({},{status:503}));
 await createPerps113().poll();
 assert.equal(timers.at(-1),20000);
});
