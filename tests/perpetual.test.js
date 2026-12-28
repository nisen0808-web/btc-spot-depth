import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createPerps113} from '../js/perps113.js';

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
  for(const n of [60,240,720,1440,1460])validate(payload(n),n,end+12000);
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
test('one copy of the public minutes serves every chart, without credentials',async t=>{
  const requests=[],timers=[];let down=false;
  const api={document:{hidden:false,addEventListener(){}},validateMinute90:validate,modelFast86:model};
  Object.assign(globalThis,api);
  t.after(()=>{for(const k in api)delete globalThis[k]});
  t.mock.method(Date,'now',()=>end+14000);
  t.mock.method(globalThis,'setTimeout',(fn,ms)=>{timers.push(ms)});
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    requests.push(url);
    assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
    return down?Response.json({},{status:503}):Response.json(payload(1460));
  });
  const store=createPerps113();
  const [day,hour]=await Promise.all([store.read(1440),store.read(60)]);
  assert.deepEqual(requests,['https://btc-spot-minute-sg-0qlf.onrender.com/public-minute/perps?after=0']);
  assert.equal(day.rows.length,1440);assert.equal(hour.rows.length,60);
  assert.equal(hour.end,end);validate(hour,60,end+14000);validate(day,1440,end+14000);
  assert.ok(timers.at(-1)>=45000,'waits for the next closed minute');
  // The next minute cannot be read: say so instead of showing an old window as new.
  down=true;Date.now.mock.mockImplementation(()=>end+74000);
  await assert.rejects(store.read(60),/unavailable/);
  assert.equal(store.minutes.size,1460);
  assert.doesNotMatch(source('fast86')+source('minute90'),/\bfetch\s*\(|glassnode|leverage\s*=/i);
});

function sixSources(count=60){
  const v=payload(count);
  const empty=kind=>({kind,n:0,covered:12,long:0,short:0});
  for(const r of v.rows){
    r.force={n:0,covered:12,long:0,short:0};
    r.liquidations={
      binance:empty('fill'),kraken:empty('fill'),deribit:empty('fill'),
      bybit:empty('bankruptcy'),okx:empty('order'),
      hyperliquid:{kind:'sample',n:0,covered:0,long:null,short:null}
    };
  }
  const r=v.rows.at(-1),d=r.liquidations;
  r.force={long:16.64,short:1352,n:6,covered:8};
  d.binance={...r.force,kind:'fill',bands:r.bands};
  d.deribit={kind:'fill',n:1,long:.23,short:0,covered:12,bands:[[45100,23,0,1,0]]};
  d.kraken={kind:'fill',n:2,long:1.5,short:2.01,covered:12};
  d.okx={kind:'order',n:1,long:0,short:2900,covered:12,bands:[[45200,0,290000,0,1]]};
  d.bybit={kind:'bankruptcy',n:1,long:4000,short:0,covered:12,bands:[[45200,400000,0,1,0]]};
  d.hyperliquid={kind:'sample',n:12,long:3000,short:0,covered:0,bands:[[45200,300000,0,12,0]]};
  return v;
}
test('minute sources cannot relabel orders, estimates or samples as fills or invent coverage',()=>{
  validate(sixSources(),60,end+12000);
  for(const edit of [
    d=>delete d.kraken,d=>d.kraken.id='raw',d=>d.bybit.kind='fill',d=>d.okx.kind='fill',
    d=>d.hyperliquid.covered=1,d=>d.hyperliquid.kind='fill',d=>d.hyperliquid.n=5001,
    d=>d.hyperliquid.kind='unsupported',d=>d.deribit.covered=13,d=>d.binance.n=-1,
    d=>d.deribit.long=.005,d=>d.kraken.short=null,d=>d.binance.short=-1
  ]){
    const v=sixSources();edit(v.rows.at(-1).liquidations);
    assert.throws(()=>validate(v,60,end+12000),/Invalid minute/);
  }
  const v=sixSources();
  for(const r of v.rows)r.liquidations.hyperliquid={kind:'unsupported',covered:0,n:0,long:null,short:null};
  validate(v,60,end+12000);
  assert.equal(context.venueStats91(v.rows,'hyperliquid').kind,'unsupported');
  assert.equal(sum(model(v,'six',100,'hyperliquid')).long,null);
});
test('all six sources aggregate and each venue reconciles its own bands once',()=>{
  const v=validate(sixSources(),60,end+12000);
  for(const width of [100,200,500]){
    const rows=model(v,'six',width,'all'),a=sum(rows);
    assert.equal(a.full,59);assert.equal(a.matched,21);assert.equal(a.n,23);
    assert.equal(a.long,7018.37);assert.equal(a.short,4254.01);
    assert.equal(rows.at(-1).force.covered,56);assert.equal(rows.at(-1).expected,60);
    assert.deepEqual([...rows.at(-1).complete],['okx','bybit','deribit','kraken']);
    assert.equal(rows.at(-1).price,45025);
    assert.deepEqual([...a.bins.get(width===100?45100:45000)],
      width===100?[578,45100,2,1]:width===200?[1131,135200,3,3]:[701687,425200,17,4]);
  }
  const read=id=>sum(model(v,'binance',100,id));
  assert.equal(read('bybit').long,4000);
  assert.equal(read('okx').short,2900);
  assert.equal(read('hyperliquid').long,3000);
  assert.equal(read('hyperliquid').full,0);
  assert.equal(read('kraken').matched,0);
  v.rows.at(-1).liquidations.deribit.bands[0][1]++;
  assert.equal(read('all').matched,20);
  assert.equal(read('all').long,7018.37);
  assert.equal(read('deribit').matched,0);
  assert.equal(read('deribit').long,.23);
});
test('only simultaneous complete minutes count, including in a mixed legacy window',()=>{
  const v=sixSources(),r=v.rows[0];
  const last=()=>model(v,'six',100,'all')[0];
  assert.equal(last().force.long,0);
  r.liquidations.kraken={kind:'fill',covered:11,n:0,long:null,short:null};
  assert.equal(last().force.long,null);assert.equal(last().bins,null);
  assert.equal(sum(model(v,'dual',100,'all')).full,58);
  assert.equal(context.venueStats91(v.rows,'kraken').full,59);
  assert.equal(context.venueStats91(v.rows,'binance').full,59);
  delete r.liquidations;
  assert.equal(last().force.long,null);
  assert.equal(model(v,'binance',100,'binance')[0].force.long,0);
  const old=payload();
  assert.equal(context.venueStats91(old.rows,'deribit').kind,'unsupported');
  assert.equal(sum(model(old,'six',100,'deribit')).long,null);
  assert.equal(sum(model(old,'six',100,'all')).long,16.64);
  assert.equal(sum(model(old,'six',100,'all')).full,0);
});

test('offline chart keeps lock, uses the selected reference and exports that same view',async()=>{
  const plots=[],requests=[],files=[];
  class Element{
    constructor(tag){this.tag=tag;this.children=[];this.classList={add(){}};this.dataset={};this.selectedIndex=0}
    get options(){return this.children}
    get value(){return this.tag==='select'?this.options[this.selectedIndex].value:this._value}
    set value(v){this._value=String(v)}
    setAttribute(k,v){this[k]=v}
    appendChild(n){this.children.push(n)}
    replaceChildren(){this.children=[]}
    closest(){return null}
    click(){files.push(this.download)}
    getContext(){return new Proxy({fillText:v=>plots.push(v)},{get:(o,k)=>o[k]??(()=>{})})}
    getBoundingClientRect(){return {width:this.width,height:this.height,left:0,top:0}}
    toBlob(fn,mime){assert.equal(mime,'image/png');fn(new Blob())}
  }
  const document={createElement:t=>new Element(t),addEventListener(){}};
  const api={document,URL:{createObjectURL:()=>'mock'},setTimeout(){},clearTimeout(){},Date:class extends Date{static now(){return end+13000}}};
  vm.runInNewContext(source('minute90')+'\n'+source('fast86'),api);
  const root=new Element('section');
  const all=x=>[x,...x.children.flatMap(all)];
  const settle=()=>new Promise(r=>setImmediate(r));
  api.initFast86(root,60,async n=>{
    requests.push(n);
    if(n===720)throw Error('offline');
    return n===240?payload(n):sixSources(n);
  });
  await settle();
  const canvas=all(root).find(n=>n.tag==='canvas');
  const picks=all(root).filter(n=>n.tag==='select');
  assert.deepEqual(picks.map(n=>n['aria-label']),['合约','最近','强平分档','强平来源']);
  const [market,length,width,feed]=picks;
  const pick=(el,v)=>{el.selectedIndex=el.options.findIndex(n=>n.value===v);plots.length=0;el.onchange()};
  const read=()=>all(root).map(n=>n.textContent).join(' ');
  const save=()=>all(root).find(n=>n.textContent==='保存 PNG').onclick();
  assert.equal(canvas.hidden,false);assert.equal(feed.value,'all');
  assert.match(read(),/部分采样 Kraken 6\/12/);
  assert.match(read(),/6 \/ 12 部分采样/);
  assert.ok(plots.includes('@PhyrexNi'));
  save();assert.equal(files[0],'BTC-binance-1m-'+(end-60000)+'-100USD-all.png');
  pick(market,'six');pick(width,'500');
  for(const [key,label,price] of [['all','收到的强平相加','Binance'],['okx','强平委托','OKX'],
    ['bybit','强平 · 破产价','Bybit'],['hyperliquid','已核实强平','Hyperliquid'],
    ['kraken','强平成交','Kraken'],['deribit','强平成交','Deribit']]){
    pick(feed,key);
    const ink=plots.join(' ');
    assert.ok(ink.includes(label));assert.ok(ink.includes('深蓝线为 '+price+' 标记价'));
    assert.ok(ink.includes('六所合计'));assert.doesNotMatch(ink,/NaN|undefined/);
    if(key==='all')assert.match(ink,/推送完整 4 \/ 5 所.*完整覆盖 59 \/ 60 分钟/);
    if(key==='hyperliquid')assert.match(ink,/不写覆盖率/);
    if(key==='bybit'||key==='okx')assert.match(ink,/价格不是成交价/);
  }
  assert.match(read(),/六所强平来源与覆盖/);
  canvas.onclick({clientX:1350,clientY:900});
  canvas.onkeydown({key:'ArrowLeft',preventDefault(){}});
  pick(feed,'okx');
  assert.match(read(),/已锁定/);assert.deepEqual(requests,[60]);
  save();assert.equal(files[1],'BTC-six-1m-'+(end-120000)+'-500USD-okx.png');
  canvas.onkeydown({key:'End',preventDefault(){}});
  assert.match(read(),/跟随最新/);
  const comparison=all(root).find(n=>n.className==='same137');
  assert.ok(comparison.children.length);
  pick(length,'720');
  assert.equal(comparison.hidden,true);
  assert.equal(comparison.children.length,0,'clear the previous window before waiting for the next one');
  await settle();
  assert.match(read(),/尚未取得一分钟合约数据/);
  assert.equal(comparison.hidden,true);
  assert.equal(comparison.children.length,0,'a failed window must not show old figures');
  pick(length,'240');await settle();
  assert.equal(comparison.hidden,false);
  assert.ok(comparison.children.length);
  assert.match(read(),/当前接口仅提供 Binance/);
  assert.deepEqual(requests,[60,720,240]);
  assert.equal(feed.value,'okx');assert.equal(canvas.hidden,false);
  assert.match(plots.join(' '),/当前时段无此来源/);
});

test('one amount has one colour, one length and one place, whichever source is on',async()=>{
  const boxes=[],plots=[];let alpha=1;
  class Element{
    constructor(tag){this.tag=tag;this.children=[];this.classList={add(){}};this.dataset={};this.style={};this.selectedIndex=0}
    get options(){return this.children}
    get value(){return this.tag==='select'?this.options[this.selectedIndex].value:this._value}
    set value(v){this._value=String(v)}
    setAttribute(k,v){this[k]=v}
    appendChild(n){this.children.push(n)}
    replaceChildren(){this.children=[]}
    closest(){return null}
    getContext(){return new Proxy({fillText:v=>plots.push(v),fillRect:(x,y,w,h)=>boxes.push({x,y,w,h,alpha})},
      {get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>{if(k==='globalAlpha')alpha=v;return true}})}
    getBoundingClientRect(){return {width:this.width,height:this.height,left:0,top:0}}
  }
  const api={document:{createElement:t=>new Element(t),addEventListener(){}},setTimeout(){},clearTimeout(){},Date:class extends Date{static now(){return end+13000}}};
  vm.runInNewContext(source('minute90')+'\n'+source('fast86'),api);
  // OKX has 100 USD and Bybit 10,000 USD at the same price, in different minutes.
  const v=sixSources(),quiet={n:0,covered:12,long:0,short:0},last=v.rows.at(-1).liquidations;
  for(const id of ['binance','deribit','kraken','okx','bybit'])last[id]={kind:last[id].kind,...quiet};
  last.hyperliquid={kind:'sample',n:0,covered:0,long:null,short:null};
  v.rows[20].liquidations.okx={kind:'order',n:1,long:100,short:0,covered:12,bands:[[45100,10000,0,1,0]]};
  v.rows[30].liquidations.bybit={kind:'bankruptcy',n:1,long:10000,short:0,covered:12,bands:[[45100,1000000,0,1,0]]};
  const root=new Element('section'),all=x=>[x,...x.children.flatMap(all)],text=x=>all(x).map(n=>n.textContent??'').join(' ');
  api.initFast86(root,60,async()=>v);await new Promise(r=>setImmediate(r));
  const feed=all(root).filter(n=>n.tag==='select')[3];
  const see=key=>{feed.selectedIndex=feed.options.findIndex(n=>n.value===key);boxes.length=plots.length=0;feed.onchange();
    // The cells are inside of the plot, above the ground that is as high as all of it.
    const cells=boxes.filter(b=>b.x>=138&&b.x<1368&&b.y>=884&&b.h<100&&b.h>5&&b.w>15&&b.w<30),bars=boxes.filter(b=>b.x===1407&&b.y>884&&b.h<=22);
    return {cells,bars,ticks:plots.filter(t=>/^4\d,\d00$/.test(t)).join()}};
  const six=see('all'),okx=see('okx'),bybit=see('bybit'),kraken=see('kraken');
  assert.equal(six.cells.length,2);assert.equal(okx.cells.length,1);assert.equal(bybit.cells.length,1);assert.equal(kraken.cells.length,0);
  assert.deepEqual([okx.cells[0],bybit.cells[0]],six.cells,'the same cell, as strong and in the same place');
  assert.equal(bybit.cells[0].alpha,1);assert.ok(Math.abs(okx.cells[0].alpha-(.24+.76*.1))<1e-9);
  assert.ok(okx.bars[0].w<bybit.bars[0].w/50);
  assert.ok(six.ticks);for(const x of [okx,bybit,kraken])assert.equal(x.ticks,six.ticks);
  assert.match(plots.join(' '),/最深 1 万美元/);assert.match(plots.join(' '),/没有按杠杆推算/);
  const same=all(root).find(n=>n.className==='same137'),rows=all(same).filter(n=>n.tag==='tr').map(tr=>tr.children.map(td=>td.textContent));
  assert.match(text(same),/45,100 至 45,200 美元/);assert.match(text(same),/交易所的强平数据里没有杠杆倍数/);
  assert.deepEqual(rows.slice(1).map(r=>r.slice(0,2)),[['Binance','0 美元'],['Hyperliquid','—'],['OKX','100 美元'],['Bybit','1 万美元'],['Deribit','0 美元'],['Kraken','0 美元'],['六所合计','1.01 万美元']]);
  assert.deepEqual(rows[2].slice(3),['—','—'],'Hyperliquid has no minute that is known to be complete');
  assert.equal(all(same).filter(n=>n.dataset.selected==='true')[0].children[0].textContent,'Kraken');
  assert.deepEqual(rows[7].slice(3),['0 美元','0 美元']);
  // Nobody can vouch for this minute: not knowing is not the same as nothing.
  for(const id of ['binance','deribit','kraken','okx','bybit'])last[id]={kind:last[id].kind,n:0,covered:0,long:null,short:null};
  const hole=new Element('section');api.initFast86(hole,60,async()=>v);await new Promise(r=>setImmediate(r));
  const sum=all(hole).filter(n=>n.tag==='tr'&&n.children[0]?.textContent==='六所合计')[0].children.map(td=>td.textContent);
  assert.deepEqual(sum,['六所合计','1.01 万美元','0 美元','—','—']);
  // A full feed without trades can establish a venue zero, not a six-venue zero.
  last.binance={kind:'fill',...quiet};
  for(const row of v.rows){
    row.liquidations.kraken={kind:'fill',covered:0,n:0,long:null,short:null};
    row.liquidations.deribit={kind:'fill',covered:12,n:1,long:75,short:0}; // totals only
  }
  const minute=v.rows.at(-1);
  minute.markets=minute.markets.filter(m=>!['okx','bybit'].includes(m.id));
  minute.filled=[{id:'okx',price:45000,btc:95}];
  const mixed=new Element('section');api.initFast86(mixed,60,async()=>v);await new Promise(r=>setImmediate(r));
  const table=all(mixed).find(n=>n.className==='same137');
  const cells=title=>all(table).find(n=>n.tag==='tr'&&n.children[0].textContent===title).children.slice(1).map(td=>td.textContent);
  assert.deepEqual(cells('Kraken'),['—','—','—','—']);
  assert.deepEqual(cells('Deribit'),['—','—','—','—']);
  assert.deepEqual(cells('Binance'),['0 美元','0 美元','0 美元','0 美元']);
  assert.deepEqual(cells('六所合计'),['1.01 万美元','0 美元','—','—']);
  assert.match(text(table),/推送完整 2 \/ 5 所，共收到 1 笔，已分档 0 笔/);
  assert.match(text(mixed),/该分钟持仓缺 Bybit　▲ OKX 事后从交易所历史补回分钟起点读数　部分采样 Kraken 6\/12/);
  assert.match(text(mixed),/OKX 45,000 95 — ▲ 事后补回/);
  assert.match(text(mixed),/Bybit — — — — 缺测/);
  // If no amount was verified, the colour key must not invent a one-cent maximum.
  plots.length=0;
  const empty=new Element('section'),silent=payload();
  silent.rows.at(-1).force={n:0,covered:0,long:null,short:null};
  api.initFast86(empty,60,async()=>silent);await new Promise(r=>setImmediate(r));
  assert.doesNotMatch(plots.join(' '),/最深 0\.01 美元/);
  assert.match(text(empty),/暂无可用于上色的强平金额/);
});

test('the parts of the futures page are picked for the picture',async()=>{
  const plots=[],files=[];
  class Element{
    constructor(tag){this.tag=tag;this.children=[];this.classList={add(){}};this.dataset={};this.selectedIndex=0}
    get options(){return this.children}
    get value(){return this.tag==='select'?this.options[this.selectedIndex].value:this._value}
    set value(v){this._value=String(v)}
    setAttribute(k,v){this[k]=v}
    appendChild(n){this.children.push(n)}
    replaceChildren(){this.children=[]}
    closest(){return null}
    click(){files.push(this.download)}
    getContext(){return new Proxy({fillText:v=>plots.push(v)},{get:(o,k)=>o[k]??(()=>{})})}
    getBoundingClientRect(){return {width:this.width,height:this.height,left:0,top:0}}
    toBlob(fn,mime){assert.equal(mime,'image/png');fn(new Blob())}
  }
  let given,sheet;const whole=new Element('canvas');whole.toBlob=()=>{sheet.saved=true};
  const api={document:{createElement:t=>new Element(t),addEventListener(){}},setTimeout(){},clearTimeout(){},Date:class extends Date{static now(){return end+13000}},
    pick131:{init:(button,place,key,items,save)=>{given={button,place,key,items,save}}},
    sheet131:{make(parts,title){sheet={parts,title};return whole}}};
  vm.runInNewContext(source('minute90')+'\n'+source('fast86'),api);
  const root=new Element('section'),all=x=>[x,...x.children.flatMap(all)];
  api.initFast86(root,60,async n=>sixSources(n),()=>true,()=>({levels:'above',day:'below'}));
  await new Promise(r=>setImmediate(r));
  const canvas=all(root).find(n=>n.tag==='canvas'),save=ids=>{given.save(new Set(ids));return [...sheet.parts].map(p=>p.from?[p.from===canvas,p.marked,...p.cuts.map(c=>c.join())].join(' '):p.title??p)};
  assert.equal(given.button.textContent,'保存 PNG');assert.ok(all(root).includes(given.place));
  const ids=[...given.items()].map(x=>x.id);assert.deepEqual(ids,['levels','trend','bands','venues','day']);
  // Either half of the chart comes with its heading and its last line.
  assert.deepEqual(save(ids),['above','true true 0,96 96,792 792,1432 1432,1510','所选分钟合约持仓','below']);
  assert.ok(sheet.saved);assert.equal(sheet.title,'BTC 合约持仓与清算');
  assert.equal(sheet.parts[2].table.length,7);assert.equal(sheet.parts[2].table[1][0],'Binance');
  assert.deepEqual(save(['trend','venues']),['true false 0,96 96,792 1432,1510','所选分钟合约持仓']);
  assert.deepEqual(save(['day']),['below']);
});

test('a minute read later from history is listed beside the averages and never joins them',()=>{
  const v=payload(),r=v.rows.at(-1),other=v.rows.at(-2);
  r.markets=r.markets.filter(m=>m.id!=='bybit');
  r.filled=[{id:'bybit',price:45030,btc:103}];
  other.filled=[{id:'deribit',price:45000,btc:1},{id:'okx',price:NaN,btc:1},{id:'okx',price:45000,btc:0},null];
  validate(v,60,end+12000);
  let last=model(v,'bybit',100).at(-1);
  assert.equal(last.price,null);assert.equal(last.btc,null);assert.equal(last.mended,true);
  assert.deepEqual(JSON.parse(JSON.stringify(last.filled)),[{id:'bybit',price:45030,btc:103}]);
  assert.equal(model(v,'six',100).at(-1).mended,true);
  last=model(v,'binance',100).at(-1);assert.equal(last.mended,false);assert.equal(last.btc,100);
  assert.deepEqual([...model(v,'okx',100).at(-2).filled],[]);
  // A venue with live readings keeps them.
  r.filled=[{id:'okx',price:1000,btc:1}];
  assert.deepEqual([...model(v,'okx',100).at(-1).filled],[]);
  delete r.filled;delete other.filled;
  assert.ok(model(v,'six',100).every(row=>!row.mended&&!row.filled.length));
});
test('after the first read only new and corrected minutes are asked for, and a hole asks for all',async t=>{
  const minute=60000,asked=[],timers=[],api={document:{hidden:false,addEventListener(){}},validateMinute90:validate,modelFast86:model};
  Object.assign(globalThis,api);
  t.after(()=>{for(const k in api)delete globalThis[k]});
  let now=end+14000,reply;
  const at=n=>end+n*minute,row=(t,price=45000)=>({t,markets:venues.map(id=>({id,price,btc:100,n:12})),force:{long:0,short:0,n:0,covered:12}});
  const some=(until,...rows)=>({version:86,step:60,end:until,rows});
  t.mock.method(Date,'now',()=>now);
  t.mock.method(globalThis,'setTimeout',(fn,ms)=>{timers.push(ms)});
  t.mock.method(globalThis,'fetch',async url=>{const q=new URL(url).search;asked.push(q);return reply(q)});
  const go=async(value,later=minute)=>{now+=later;reply=typeof value==='function'?value:()=>Response.json(value);await store.poll();return asked.at(-1)};
  const store=createPerps113();
  assert.equal(await go({...payload(1460)},0),'?after=0');assert.equal(store.minutes.size,1460);
  // One new minute, and an old one that the venue's history has filled in since.
  assert.equal(await go(some(at(1),row(at(-700),46000),row(at(0)))),'?after='+end);
  assert.equal(store.failed,false);assert.equal(store.end,at(1));assert.equal(store.minutes.size,1460);
  assert.equal(store.minutes.get(at(-700)).price,46000);
  const day=await store.read(1440);validate(day,1440,now);
  assert.equal(day.rows.at(-1).t,at(0));assert.equal(day.rows.find(r=>r.t===at(-700)).markets[0].price,46000);
  // A minute is missing in between: nothing of it is shown, and next time it is the whole day.
  assert.equal(await go(some(at(3),row(at(2))),2*minute),'?after='+at(1));
  assert.equal(store.failed,true);assert.equal(store.end,at(1));assert.equal(store.minutes.size,1460);assert.equal(timers.at(-1),20000);
  assert.equal(await go({...some(at(3)),rows:Array.from({length:1460},(_,i)=>row(at(3-1460+i)))},20000),'?after=0');
  assert.equal(store.failed,false);assert.equal(store.end,at(3));
  // Put back to an earlier version, the service knows the last hours only.
  const before=asked.length;
  await go(q=>q.startsWith('?after=')?Response.json({},{status:400}):Response.json({...some(at(4)),rows:Array.from({length:60},(_,i)=>row(at(4-60+i)))}),minute);
  assert.deepEqual(asked.slice(before),['?after='+at(3),'?count=60']);assert.equal(store.failed,false);assert.equal(store.end,at(4));
  // Nothing new yet is no failure.
  await go(some(at(4)),minute);assert.equal(store.failed,false);assert.equal(store.end,at(4));
});
