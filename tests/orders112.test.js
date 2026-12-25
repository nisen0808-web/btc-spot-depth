import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import vm from 'node:vm';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const page=read('orders.html'),names=[...page.matchAll(/src="\.\/(js\/\w+\.js)\?v=\d+"/g)].map(m=>m[1]);
const load=files=>{
 const c=vm.createContext({URL,TextDecoder,AbortController,AbortSignal,setTimeout,clearTimeout});
 vm.runInContext(files.map(read).join('\n')+'\nglobalThis.out={walls112,feeds112,hedge112,book112}',c);
 return c.out;
};
const parts=names.filter(n=>n!=='js/orders112.js'),{feeds112,hedge112,book112}=load(parts);
const hidden=eval(read('js/orders112.js').match(/const hidden=(\[[^\]]*\])/)[1]);

test('the page loads its scripts in the order they need each other',()=>{
 assert.deepEqual(names,['js/walls112.js','js/feeds112.js','js/hedge112.js','js/book112.js','js/orders112.js']);
});

test('the page may reach the exchanges it shows and nothing else',()=>{
 const allowed=page.match(/connect-src ([^;]+);/)[1].split(' ').sort();
 for(const key of hidden)assert.ok(feeds112.venues[key],key);
 const wanted=new Set();
 for(const [key,v] of Object.entries(feeds112.venues))if(!hidden.includes(key))
  for(const url of [...v.urls,v.book,v.wide])if(url){const u=new URL(url);wanted.add(u.protocol+'//'+u.hostname)}
 assert.deepEqual(allowed,[...wanted].sort());
 assert.match(page,/default-src 'none'; script-src 'self'; style-src 'self'; img-src 'none'/);
});

test('no private address, key, collector route or AI call is published',()=>{
 const files=['orders.html',...names,...readdirSync(new URL('../styles/',import.meta.url)).filter(n=>/112/.test(n)).map(n=>'styles/'+n)];
 for(const name of files){
  const text=read(name);
  for(const bad of [/onrender\.com/i,/chatgpt\.site/i,/\/analysis\//,/anthropic|openai/i,/AI_KEY|SPOT_READ|OWNER_EMAIL|authorization|bearer/i,/0x[0-9a-f]{6,}/i,/clearinghouseState|frontendOpenOrders/])
   assert.doesNotMatch(text,bad,name);
 }
});

test('every element the scripts look up is on the page, once',()=>{
 const ids=[...page.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length);
 for(const name of ['js/book112.js','js/orders112.js'])
  for(const [,id] of read(name).matchAll(/\bel\('(\w+)'\)/g))assert.ok(ids.includes(id),name+' '+id);
 assert.doesNotMatch(page,/ style="| on\w+="|<style/); // the policy would drop them
});

const view=(mid,bids,asks,step=0,reach=.1)=>({mid,layers:[{step,book:[new Map(bids),new Map(asks)],lo:mid*(1-reach),hi:mid*(1+reach)}]});
test('markets keep their true price on one axis, and what is out of sight is not zero',()=>{
 const spot=view(50000.5,[[50000,2]],[[50001,1]]),perp=view(49980.5,[[49980,3]],[[49981,4]],0,.0005);
 const r=book112.rungs([spot,perp],10,200);
 assert.equal(r.mid,49990.5);
 // The futures offer at 49,981 lies below the middle: shown, but not added to the bids.
 const [k,i]=r.find(49981),low=r.row(k,i);
 assert.equal(k,0);assert.equal(low.price,49980);assert.deepEqual([...low.wrong],[0,4]);assert.deepEqual([...low.cells],[0,3]);
 const far=r.row(1,150);
 assert.deepEqual([...far.cells],[0,null]);assert.equal(far.part,true);
});

test('a pair of exchanges is named only when it clearly beats coincidence',()=>{
 const f=hedge112.finder(),t0=1.8e12;
 for(let i=0;i<12;i++){
  const t=t0+i*3100,btc=1.2345+i*.0317;
  f.add('trade','perp:binance','buy',50000,btc,t,t);f.add('trade','perp:bybit','buy',50003,btc,t+20,t+30);
 }
 const r=f.read(t0+40000);
 assert.equal(r.pairs.length,12);assert.ok(r.pairs.every(p=>p.kind==='same'&&p.gap===20));
 const few=hedge112.finder();
 few.add('trade','perp:binance','buy',50000,1.2345,t0,t0);few.add('trade','perp:bybit','sell',50003,1.2345,t0+20,t0+30);
 assert.equal(few.read(t0+5000).pairs.length,0);
});
