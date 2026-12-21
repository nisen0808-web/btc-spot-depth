import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=name=>readFileSync(new URL('../js/'+name+'.js',import.meta.url),'utf8');
const context=vm.createContext({});
vm.runInContext(source('minute90'),context);
const {validateMinute90:validate,modelFast86:model,profile90:profile,summarize90:sum}=context;
const end=Date.UTC(2026,11,21,16);
const venues=['binance','hyperliquid','okx','bybit','deribit','kraken'];
function payload(count=60){
  const rows=Array.from({length:count},(_,i)=>({
    t:end-(count-i)*60000,
    markets:[],
    force:{long:null,short:null,n:0,covered:0}
  }));
  Object.assign(rows.at(-1),{
    markets:venues.map((id,i)=>({id,price:45000+i*10,btc:100+i,n:i===5?6:12})),
    force:{long:16.64,short:1352,n:6,covered:8},
    bands:[[45000,553,90100,1,2],[45100,555,45100,1,1],[45200,556,0,1,0]]
  });
  return {version:86,step:60,end,rows};
}
test('only closed, aligned minute windows with unique eligible venues',()=>{
  for(const n of [60,240,720,1440])validate(payload(n),n,end+12000);
  for(const edit of [
    v=>v.step=5,v=>v.rows.pop(),v=>v.rows[5].t+=5000,v=>v.end+=60000,
    v=>v.rows.at(-1).markets[1].id='binance',v=>v.rows.at(-1).markets[0].n=5,
    v=>v.rows.at(-1).markets[0].btc=0,v=>v.rows[0].force.long=0,
    v=>v.rows[1].force.covered=13,v=>v.rows.at(-1).force.long=16.641
  ]){
    const v=payload();edit(v);
    assert.throws(()=>validate(v,60,end+12000),/Invalid minute/);
  }
  assert.throws(()=>validate(payload(),60,end-1));
});
test('six, dual and single marks and OI need all selected venues, independently of Binance fills',()=>{
  const v=payload();
  const last=key=>model(v,key,100).at(-1);
  assert.equal(last('six').price,45025);assert.equal(last('six').btc,615);
  assert.equal(last('six').partial,true);
  assert.equal(last('dual').price,45005);assert.equal(last('dual').btc,201);
  assert.equal(last('dual').partial,false);
  v.rows.at(-1).markets.shift();
  assert.equal(last('dual').price,null);assert.equal(last('six').btc,null);
  assert.equal(last('hyperliquid').btc,101);
  assert.equal(last('hyperliquid').bins.size,3);
});
test('100, 200 and 500 USD groups preserve side cents and counts, including boundaries',()=>{
  const row=payload().rows.at(-1);
  assert.deepEqual([...profile(row,100).get(45100)],[555,45100,1,1]);
  assert.deepEqual([...profile(row,200).get(45000)],[1108,135200,2,3]);
  assert.deepEqual([...profile(row,200).get(45200)],[556,0,1,0]);
  assert.deepEqual([...profile(row,500).get(45000)],[1664,135200,3,3]);
  for(const width of [100,200,500]){
    const a=sum(model(payload(),'six',width));
    assert.equal(a.matched,6);assert.equal(a.long,16.64);assert.equal(a.short,1352);
    assert.equal(a.covered,8);assert.equal(a.full,0);
  }
});
test('unmatched or missing prices retain totals without creating simulated fills',()=>{
  for(const edit of [
    r=>delete r.bands,r=>r.bands.reverse(),r=>r.bands[0][0]=0,r=>r.bands[0][0]++,
    r=>r.bands[1][0]=45000,r=>r.bands[1][1]++,r=>r.bands[1][3]++,
    r=>r.bands[1].push(12345),r=>r.bands[2][1]=-1,
    r=>{r.bands[1][4]=0;r.bands[0][4]++}
  ]){
    const v=payload(),r=v.rows.at(-1);edit(r);
    const a=sum(model(validate(v,60,end+12000),'binance',100));
    assert.equal(a.long,16.64);assert.equal(a.short,1352);
    assert.equal(a.n,6);assert.equal(a.matched,0);assert.equal(a.bins.size,0);
  }
});
test('no samples with gaps stay unknown, complete no-event minutes are zero',()=>{
  const v=payload(),r=v.rows.at(-1);
  delete r.bands;
  r.force={long:null,short:null,n:0,covered:10};
  assert.equal(profile(r,100),null);
  assert.equal(sum(model(v,'six',100)).long,null);
  r.force={long:0,short:0,n:0,covered:12};
  const a=sum(model(validate(v,60,end+12000),'six',100));
  assert.equal(profile(r,100).size,0);assert.equal(a.short,0);assert.equal(a.full,1);
});
test('public entry only requests the minute resource, without credentials',async()=>{
  const requests=[];
  let reader;
  vm.runInNewContext(source('perpetual'),{
    document:{getElementById:id=>id},AbortSignal,
    initFast86:(root,step,read)=>{assert.equal(root,'perps');assert.equal(step,60);reader=read},
    fetch:(url,options)=>{
      requests.push(url);
      assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
      return {ok:true,json:()=>payload()};
    }
  });
  await reader(60);
  assert.deepEqual(requests,['https://btc-spot-minute-sg-0qlf.onrender.com/public-minute/perps?count=60']);
  assert.doesNotMatch(source('fast86')+source('minute90'),/\bfetch\s*\(|glassnode|leverage\s*=/i);
});
