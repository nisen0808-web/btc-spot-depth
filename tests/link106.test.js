import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {quiet} from './pack125.js';
import vm from 'node:vm';
import {aggregate106,locate106,requestedMinute106,merge106,createLink106} from '../js/link106.js';

const source=name=>readFileSync(new URL('../js/'+name+'.js',import.meta.url),'utf8');
const end=Date.UTC(2025,7,4,11);
const empty=kind=>({kind,n:0,long:0,short:0,covered:12});
const venues=['binance','hyperliquid','okx','bybit','deribit','kraken'];
const minutes=(count=60,until=end)=>({
 version:86,step:60,end:until,
 rows:Array.from({length:count},(_,i)=>({
  t:until-(count-i)*60000,
  markets:venues.map(id=>({price:45000,btc:i+1,n:12,id})),
  force:{n:0,long:0,short:0,covered:12},
  liquidations:{
   binance:empty('fill'),deribit:empty('fill'),kraken:empty('fill'),
   okx:empty('order'),bybit:empty('bankruptcy'),
   hyperliquid:{kind:'sample',n:0,long:null,short:null,covered:0}
  }
 }))
});
const api=vm.createContext({});
vm.runInContext(source('minute90'),api);
const from=v=>api.modelFast86(api.validateMinute90(v,v.rows.length,v.end+13000),'six',100,'all');

test('minute selection survives coarser alignment; malformed/future input is ignored',()=>{
 const rows=Array.from({length:30},(_,i)=>({t:end/1000-1800+i*60})),coarse=rows.filter((r,i)=>i%10===0);
 const t=rows[17].t;
 assert.equal(requestedMinute106('?at='+t),t);
 for(const q of ['?at=abc','?at=-60','?at=45','?at=9999999999960',''])assert.equal(requestedMinute106(q),null);
 assert.equal(locate106(rows,60,t),17);
 assert.equal(locate106(coarse,600,t),1);
 assert.equal(locate106(coarse,600,null),2);
 assert.equal(locate106(coarse,600,rows[0].t-60),0);
 assert.equal(locate106(coarse,600,end/1000),2);
 rows.splice(17,1);
 assert.equal(locate106(rows,60,t),16);
});

test('a reported fill with a missing amount is rejected before aggregating',()=>{
 const v=minutes();
 v.rows[12].liquidations.deribit={...empty('fill'),n:1,long:null};
 assert.throws(()=>from(v),/Invalid minute data/);
});
test('ten-minute open interest is a mean, liquidation fills are cumulative cents; missing is not zero',()=>{
 const v=minutes(),at=v.rows[0].t/1000;
 v.rows[0].markets[3].n=6;
 v.rows[7].liquidations.binance={...empty('fill'),n:1,long:.01};
 v.rows[7].liquidations.okx={...empty('order'),n:1,long:1000};
 v.rows[8].liquidations.deribit={...empty('fill'),n:1,long:.07,short:.05,covered:10};
 v.rows[11].markets.pop();
 v.rows[18].liquidations.kraken={kind:'fill',n:0,covered:8,long:null,short:null};
 const cache=new Map();
 merge106(cache,from(v),end);
 const m=aggregate106(cache,60),ten=aggregate106(cache,600);
 assert.equal(m.get(at).oi,6);
 assert.equal(m.get(at+7*60).long,1000.01);
 assert.equal(m.get(at+8*60).full,0);
 const a=ten.get(at),b=ten.get(at+600),c=ten.get(at+1200);
 assert.equal(a.oi,33);assert.equal(a.partialOi,true);
 assert.equal(a.long,1000.08);assert.equal(a.short,.05);assert.equal(a.full,9);
 assert.equal(b.oi,null);assert.equal(b.long,null);assert.equal(b.full,9);
 assert.equal(c.long,0);assert.equal(c.oiCount,10);
 cache.delete(v.rows[29].t);
 assert.equal(aggregate106(cache,600).get(at+1200).long,null);
 const bad=new Map([[at*1000,{t:at*1000,btc:null,force:{n:0}}]]);
 assert.equal(aggregate106(bad,60).get(at).long,null);
 bad.get(at*1000).expected=12;bad.get(at*1000).force.covered=12;
 assert.equal(aggregate106(bad,60).get(at).full,0);
});

test('perpetual minutes are upserted by UTC start, keeping a 24-hour reference for the latest bucket',()=>{
 const history=new Map(),recent=minutes(60,end+120000);
 merge106(history,from(minutes(1440)),end);
 merge106(history,from(recent),recent.end);
 assert.equal(history.size,1442);
 const latest=(recent.end-60000)/1000;
 assert.equal(aggregate106(history,60).get(latest-86400).oi,2*6);
 const later=minutes(60,end+1800000);
 merge106(history,from(later),later.end);
 assert.equal(Math.min(...history.keys()),later.end-1460*60000);
});

const none=()=>{};
class Element{
 constructor(tag){
  this.tag=tag;this.children=[];this.classList={add:none,toggle:none};this.dataset={};this.selectedIndex=0;this.clientWidth=400;
 }
 get options(){return this.children}
 get value(){return this.tag==='select'?this.children[this.selectedIndex]?.value:this._value}
 set value(v){
  if(this.tag==='select')this.selectedIndex=this.options.findIndex(x=>x.value===String(v));
  else this._value=String(v);
 }
 setAttribute(k,v){this[k]=v}
 appendChild(node){this.children.push(node)}
 replaceChildren(){this.children=[]}
 closest(){return null}
 getContext(){return new Proxy({},{get:(o,k)=>o[k]??none})}
 getBoundingClientRect(){return {width:this.clientWidth,left:0,top:0,height:52}}
}
const flatten=x=>[x,...x.children.flatMap(flatten)];
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('linked chart aligns delayed responses to the current cursor without extra reads',async t=>{
 const host=new Element('section'),picks=[],replies=[],calls=[],timers=[];
 const environment={
  modelFast86:api.modelFast86,validateMinute90:api.validateMinute90,
  document:{createElement:tag=>new Element(tag),getElementById:()=>null,addEventListener:none},
  window:{addEventListener:none}
 };
 Object.assign(globalThis,environment);
 t.after(()=>{for(const k of Object.keys(environment))delete globalThis[k]});
 t.mock.method(Date,'now',()=>end+14000);
 t.mock.method(globalThis,'fetch',(url,opts)=>{
  calls.push([url,opts.credentials]);
  return new Promise(r=>replies.push(v=>r(Response.json(v))));
 });
 t.mock.method(globalThis,'setTimeout',(fn,ms)=>{timers.push([fn,ms])});
 const rendered=[],update=createLink106(host,i=>picks.push(i),v=>rendered.push(v.perp));
 const rows=[0,1,3].map(i=>({t:end/1000-240+i*60,n:1,mid:45000,markets:[]}));
 const select=idx=>update({idx,rows,view:{start:rows[0].t,end:rows.at(-1).t,count:4},slot:60,span:1/60});
 select(2);select(1);
 assert.equal(calls.length,1);assert.match(calls[0][0],/public-minute\/perps\?after=0$/);
 assert.equal(calls[0][1],'omit');assert.ok(rendered.at(-1).loading);
 replies[0](minutes(1460));await settle();
 assert.equal(rendered.at(-1).oi,1458*6);
 assert.equal(rendered.at(-1).previousOi,1457*6);
 const jump=flatten(host).find(n=>n.tag==='a');
 assert.equal(jump.href,'./?at='+rows[1].t+'&step=60#futures');
 const plots=flatten(host).filter(n=>n.tag==='canvas');
 assert.equal(plots.length,4);
 for(const chart of plots)chart.onclick({clientX:30});
 assert.deepEqual(picks,[0,0,0,0]);
 plots[2].onclick({clientX:225});
 assert.equal(picks.length,4);
 assert.ok(flatten(host).some(n=>n.textContent?.includes('现货缺测')));
 plots[0].onkeydown({key:'ArrowRight',preventDefault:none});
 assert.equal(picks.at(-1),2);
 Date.now.mock.mockImplementation(()=>end+74000);
 const pending=timers.at(-1)[0]();
 assert.equal(new URL(calls[1][0]).search,'?after='+end);
 replies[1](minutes(1,end+60000));await pending;
 // The chosen minute was not sent again, so it is the one read first.
 assert.equal(rendered.at(-1).oi,1458*6);
 assert.equal(calls.length,2);
});

test('first read covers the 24-hour reference, also from a service that was put back to an earlier version',async t=>{
 const environment={
  modelFast86:api.modelFast86,validateMinute90:api.validateMinute90,
  document:{createElement:tag=>new Element(tag),getElementById:()=>null,addEventListener:none},
  window:{addEventListener:none}
 };
 Object.assign(globalThis,environment);
 t.after(()=>{for(const k of Object.keys(environment))delete globalThis[k]});
 t.mock.method(Date,'now',()=>end+14000);
 t.mock.method(globalThis,'setTimeout',none);
 async function load(reply,slot=60){
  const calls=[],shown=[];
  t.mock.method(globalThis,'fetch',async url=>{
   const query=new URL(url).search;
   calls.push(query);return reply(query);
  });
  const at=Math.floor(end/1000/slot)*slot-slot,host=new Element('section');
  createLink106(host,none,v=>shown.push(v.perp))({idx:0,rows:[{t:at,n:slot/60,mid:45000,markets:[]}],
   view:{start:at,end:at,count:1},slot,span:24});
  await settle();await settle();
  return {calls,perp:shown.at(-1),text:flatten(host).map(n=>n.textContent).join(' ')};
 }
 const fail=status=>Response.json({},{status});
 for(const slot of [60,600]){
  const {calls,perp}=await load(()=>Response.json(minutes(1460)),slot);
  assert.deepEqual(calls,['?after=0']);
  assert.ok(Number.isFinite(perp.oi)&&Number.isFinite(perp.previousOi));
 }
 const old=await load(query=>query==='?after=0'?fail(400):Response.json(minutes(1460)));
 assert.deepEqual(old.calls,['?after=0','?count=1460']);
 assert.ok(Number.isFinite(old.perp.oi)&&Number.isFinite(old.perp.previousOi));
 assert.doesNotMatch(old.text,/暂时未更新/);
 for(const status of [429,503]){
  const down=await load(()=>fail(status));
  assert.deepEqual(down.calls,['?after=0']);
  assert.equal(down.perp.oi,null);assert.match(down.text,/暂时未更新/);
 }
});

test('perpetual chart opens matching minute, combined sources, and linked back navigation',async()=>{
 const host=new Element('section'),back=new Element('a'),requests=[];
 const at=end/1000-9*60;
 const environment={
  document:{createElement:tag=>new Element(tag),getElementById:()=>back,addEventListener:none},
  location:{search:'?at='+at+'&step=600'},URLSearchParams,setTimeout:none,clearTimeout:none,
  Date:class extends Date{static now(){return end+13000}}
 };
 vm.runInNewContext(source('minute90')+'\n'+source('fast86'),environment);
 environment.initFast86(host,60,async count=>{requests.push(count);return minutes(count)});
 await settle();
 assert.deepEqual(requests,[1440]);
 assert.equal(back.href,'./?at='+at+'&step=600#history');
 const all=flatten(host);
 const [market,range,,sourceSelect]=all.filter(n=>n.tag==='select');
 assert.equal(market.value,'six');assert.equal(sourceSelect.value,'all');
 all.find(n=>n.tag==='canvas').onkeydown({key:'ArrowLeft',preventDefault:none});
 assert.equal(back.href,'./?at='+(at-60)+'&step=600#history');
 range.value='60';range.onchange();await settle();
 assert.equal(back.href,'./?at='+(at-60)+'&step=600#history');
});

test('real dashboard keeps custom ranges, original minute and comparison on resolution round-trip',async t=>{
 const nodes=new Map();
 const get=id=>{
  if(!nodes.has(id)){
   const node=new Element(id);
   Object.assign(node,{
    width:2560,height:2520,href:'',style:{setProperty:none},lastElementChild:{setAttribute:none},
    listeners:{},addEventListener(name,fn){this.listeners[name]=fn},
    append(...args){this.children.push(...args)},querySelectorAll:()=>[],querySelector:s=>get(s.slice(1)),
    getContext(){return new Proxy({canvas:this,measureText:()=>({width:320})},{get:(o,k)=>o[k]??none})}
   });
   nodes.set(id,node);
  }
  return nodes.get(id);
 };
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 for(const [,id,content] of html.matchAll(/<select id="(\w+)"[^>]*>([^]*?)<\/select>/g)){
  for(const [,value] of content.matchAll(/<option value="([^"]+)"/g))get(id).children.push({value});
 }
 get('span').value='24';
 const env={
  document:{getElementById:get,querySelector:get,createElement:()=>get(Symbol()),addEventListener:none},
  window:{addEventListener:none,setInterval:none},
  // The page has it from a classic script. Its clock would keep this process alive.
  live115:new Function('setInterval',source('live115')+';return live115')(none)
 };
 Object.assign(globalThis,env);
 t.after(()=>{for(const k of Object.keys(env))delete globalThis[k]});
 t.mock.method(Date,'now',()=>end+15000);
 t.mock.method(globalThis,'fetch',async url=>{
  if(url.includes('?hour='))return Response.json(quiet(url));
  const interval=url.includes('public-ten')?600000:60000;
  const start=end-1800000;
  const rows=Array.from({length:1800000/interval},(_,i)=>[
   start+i*interval,interval/60000,null,Array.from({length:6},()=>[
    42100,41000,43000,[[41500,20,0],[42000,10,10],[42500,0,30]],[.005,.01,.02,.02].map(s=>[s,23,20])
   ])
  ]);
  return Response.json({version:1,interval,step:500,start,end,rows,venues:['binance','coinbase','okx','bybit','kraken','upbit']});
 });
 await import('../js/main.js?v=137');
 await settle();
 assert.match(get('status').textContent,/1 分钟快照/);
 get('time').value='17';get('time').oninput();
 // The figures follow at once. Charts and links settle after the slider rests.
 const jump=()=>flatten(get('linked106')).find(n=>n.textContent?.startsWith('同一时刻看合约')).href;
 const moving=get('stamp').textContent,before=jump();
 assert.match(moving,/18:47/);
 assert.doesNotMatch(before,new RegExp('at='+(end/1000-13*60)+'&'));
 await new Promise(resolve=>setTimeout(resolve,200));
 assert.equal(get('stamp').textContent,moving);
 assert.match(jump(),new RegExp('at='+(end/1000-13*60)+'&'));
 get('topSpan').value='4';get('topSpan').listeners.change();get('topSpan').onchange();
 get('fromPrice').value='41500';get('toPrice').value='42000';
 get('rangeForm').onsubmit({preventDefault:none});
 const stamp=get('stamp').textContent,href=jump();
 const copied=[];
 t.mock.getter(globalThis,'navigator',()=>({clipboard:{writeText:async s=>{copied.push(s)}}}));
 globalThis.location={origin:'https://example.test',pathname:'/book/',search:''};
 await get('copyLink').onclick();
 assert.deepEqual(copied,['https://example.test/book/?at='+(end/1000-13*60)+'&step=60']);
 assert.match(get('linkMsg').textContent,/已复制.*约 23 小时后失效/);
 delete globalThis.location;
 assert.match(href,new RegExp('at='+(end/1000-13*60)+'&step=60'));
 const switchTo=async slot=>{
  get('resolution').value=slot;await get('resolution').onchange();
  assert.equal(get('topSpan').value,'4');assert.equal(get('rkSpan').value,'4');
  assert.equal(get('fromPrice').value,'41,500');assert.equal(get('toPrice').value,'42,000');
  assert.equal(get('bidTotal').textContent,'$120.00');
 };
 await switchTo('600');
 assert.equal(get('time').value,'1');
 assert.notEqual(get('stamp').textContent,stamp);
 assert.equal(jump(),href.replace('step=60','step=600'));
 await switchTo('60');
 assert.equal(get('time').value,'17');
 assert.equal(get('stamp').textContent,stamp);
 assert.equal(jump(),href);
});
