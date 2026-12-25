import test from 'node:test';
import assert from 'node:assert/strict';
import {VENUES} from '../js/format.js?v=116';
import {briefModel106,renderBrief106} from '../js/brief106.js';
function row(t,now){
 return {t,mid:41000,markets:VENUES.map((id,i)=>({id,mid:41000,lo:39500,hi:42500,
  bins:new Map([[39500,[now?5:80,0]],[40000,[now?100:60,0]],[41500,[0,40]],[42000,[0,90]]]),
  extra:[null,[.01,i?80:now?10:30,i?20:now?90:70]]}))};
}
const data=()=>({rows:[row(3600,false),row(7200,true)],idx:1,lows:[39500,40000,40500,41000,41500,42000],span:1,slot:60,venue:'binance'});
test('breadth, exact comparison time and migration with complete bands',()=>{
 const {now,delta,walls}=briefModel106(data());
 assert.equal(now.bid,5);assert.equal(now.ask,1);assert.equal(delta,20);
 assert.deepEqual(now.opposite,['Binance']);assert.equal(now.topSell,'Binance');
 assert.equal(walls[0].shift,500);assert.match(walls[0].move,/原档减少 450.00 美元，新档增加 240.00 美元/);
 assert.equal(walls[1].shift,0);
 const cfg=data();cfg.rows[0].t-=60;
 assert.equal(briefModel106(cfg).delta,null);assert.equal(briefModel106(cfg).walls[0].shift,undefined);
});
test('a venue with negligible depth is listed but never sets the spread or votes',()=>{
 const cfg=data();
 for(const r of cfg.rows)r.markets[5].extra[1]=[.01,0,.5];
 const {now,delta}=briefModel106(cfg);
 assert.deepEqual(now.thin,['Upbit']);
 assert.equal(now.list[5].score,0);
 assert.equal(now.bid,4);assert.equal(now.ask,1);
 assert.equal(now.spread,70);assert.equal(delta,20);
 assert.deepEqual(now.opposite,['Binance']);
 cfg.rows[0].markets[5].extra[1]=[.01,80,20];
 assert.equal(briefModel106(cfg).delta,null);
});
test('sub-cent ranking changes never label unchanged amounts as migration',()=>{
 const cfg=data();
 for(const [j,r] of cfg.rows.entries())for(const m of r.markets){
  m.bins.set(39500,[100-.001*j,0]);m.bins.set(40000,[99.999+.001*j,0]);
 }
 const w=briefModel106(cfg).walls[0];
 assert.equal(w.shift,500);assert.match(w.move,/原档不变，新档不变，仅排名变化/);
});
test('a complete band leads and a larger partial one is only mentioned',()=>{
 const cfg=data(),m=cfg.rows[1].markets;
 m[1].hi=42000;m[0].hi=42300;m[2].extra[1]=null;
 const {walls,now}=briefModel106(cfg);assert.equal(now,null);
 assert.equal(walls[1].full,6);assert.equal(walls[1].p,41500);assert.equal(walls[1].amount,240);
 assert.deepEqual(walls[1].wider,{p:42000,amount:450,full:4});
});
test('a far band only one venue covers never becomes a wall that moved',()=>{
 const cfg=data();
 cfg.lows.unshift(33000);
 const [coinbase]=cfg.rows[1].markets.filter(m=>m.id==='coinbase');
 coinbase.lo=33000;coinbase.bins.set(33000,[5000,0]);
 const [bid]=briefModel106(cfg).walls;
 assert.equal(bid.p,40000);assert.equal(bid.shift,500);
 assert.deepEqual(bid.wider,{p:33000,amount:5000,full:1});
 // Without any complete band the visible maximum is kept, but not compared.
 for(const m of cfg.rows[1].markets.slice(2)){m.lo=40900;m.bins.delete(39500);m.bins.delete(40000)}
 const [loose]=briefModel106(cfg).walls;
 assert.equal(loose.p,33000);assert.equal(loose.full,1);
 assert.equal(loose.shift,undefined);assert.match(loose.move,/两期覆盖不同/);
});
test('summary only uses the selected derivatives period, respects zero',()=>{
 const box=()=>({appendChild(){},replaceChildren(){}});
 const nodes={};
 globalThis.document={createElement:box,getElementById:id=>nodes[id]??=box()};
 try{
  const cfg={...data(),perp:{t:7200,oi:101,previousOi:100,full:1,total:1,long:0,short:25}};
  renderBrief106(cfg);
  assert.match(nodes.oi106.textContent,/增加 1.00 BTC.*多单 0.00 美元/);
  assert.match(nodes.scope106.textContent,/六所.*Binance/);
  cfg.perp.full=0;renderBrief106(cfg);
  assert.match(nodes.oi106.textContent,/推送未齐/);
  cfg.idx=0;renderBrief106(cfg);assert.match(nodes.oi106.textContent,/缺少同段/);
 }finally{delete globalThis.document}
});
