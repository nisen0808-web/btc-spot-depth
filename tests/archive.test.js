import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSnapshot, parseBatch, mergeBatch, nextBatch } from '../js/data.js';
import { SLOT, VENUES, rangeLabel, spanLabel } from '../js/format.js';
import { stats, rankValue, samePriceChange, depthRanks, strength, pressureZone } from '../js/metrics.js';
import { readFileSync } from 'node:fs';
import { setSlot, rangeLabel as slotLabel } from '../js/format.js?v=138';
import { bookModel } from '../js/book-model.js';
import { pack, quiet } from './pack125.js';

const MS = 600000;
const start = Date.UTC(2024, 0, 1, 15, 50);
const venues = ['binance','coinbase','okx','bybit','kraken','upbit'];
const endpoint = 'https://btc-spot-minute-sg-0qlf.onrender.com/public-ten/latest';
const minuteEndpoint=endpoint.replace('public-ten','public-minute');
const minute=60000;

function minutes(samples=[1],at=start){
  const q=batch(samples.map(n=>n?10:0),at);
  q.interval=minute;
  q.end=at+samples.length*minute;
  q.rows.forEach((r,i)=>{r[0]=at+i*minute;r[1]=samples[i]});
  return q;
}

// Wire times are milliseconds. The dashboard uses UTC seconds and $500 bins.
function batch(samples = [10], at = start) {
  const rows = samples.map((n, j) => {
    const t = at + j * MS;
    if (n < 8) return [t, n, null, null];
    const markets = [40240,40200,40280,40210,40250,40220].map((mid,i) => [
      mid, 39000, 41500,
      [[39500, 100, 0], [40000, 50 + i, 70], [40500, 0, 200]],
      [.005, .01, .02, .02].map(span => [span, 30 * (i+1), 35])
    ]);
    return [t, n, [.01, markets.map(m => m[4][1].slice(1))], markets];
  });
  return {version:1, interval:MS, step:500, venues:[...venues], start:at, end:at+rows.length*MS, rows};
}

test('closed ten-minute windows, six-venue median, mixed bins and GMT+8 midnight', () => {
  const data = mergeBatch(null, parseBatch(batch([8,7,10,0])));
  assert.equal(SLOT, 600);
  assert.deepEqual(VENUES, venues);
  assert.deepEqual(data.rows.map(r => r.t), [start/1000, start/1000+1200]);
  assert.equal(data.target, start/1000+1800);
  assert.equal(data.end, data.target+SLOT);
  assert.equal(rangeLabel(data.rows[0].t), '23:50–次日 00:00');
  assert.equal(spanLabel(1/6), '10 分钟');
  const [r] = data.rows;
  assert.equal(r.n, 8);
  assert.equal(r.mid, 40230);
  assert.deepEqual(r.markets.map(m => m.id), venues);
  assert.deepEqual(data.lows, [39000,39500,40000,40500,41000]);
  assert.deepEqual(r.grid[2], [315,0,420,6,6]);
  assert.deepEqual(r.grid[0], [0,0,0,6,6]);
  const z = stats(r,39500,40500);
  assert.deepEqual(z.side, [915,0,420]);
  assert.equal(z.all, 1335);
  assert.deepEqual(z.perVenue[5], [155,0,70]);
  assert.equal(z.fullCount, 6);
  assert.ok(stats(r,41500,42000).reason);
  assert.deepEqual(pressureZone(r,0,3,data.lows),
    {lo:39500,hi:40500,peak:39500,amount:600,partial:false});
  assert.equal(pressureZone(r,2,1,data.lows).peak, 40500);
});

test('invalid schemas, unfinished periods, malformed coverage and duplicate price bins fail closed', () => {
  const invalid = [
    q => q.version++, q => q.interval=3600000, q => q.step=10,
    q => q.venues.reverse(), q => q.venues.pop(), q => q.end++,
    q => q.rows[0][0]+=MS, q => q.rows[0][1]=7, q => q.rows[0][1]=11,
    q => q.rows[0][2][1].pop(), q => q.rows[0][3].pop(),
    q => q.rows[0][3][0][1]=40300, q => q.rows[0][3][1][3][0][1]=-1,
    q => q.rows[0][3][2][3][0][0]=39510, q => q.rows[0][3][3][3][0][0]=41500,
    q => q.rows[0][3][4][3].push([40000,2,3]), q => q.rows[0][3][5][4][0][0]=.006,
    q => q.rows[0][3][5][4][1][1]=Infinity
  ];
  for (const mutate of invalid) {
    const q = batch();
    mutate(q);
    assert.throws(() => parseBatch(q), /Invalid public depth/, String(mutate));
  }
  assert.throws(() => parseBatch(batch([10], Math.ceil(Date.now()/MS)*MS)));
  assert.throws(() => parseBatch(batch(Array(1009).fill(0))));
  assert.throws(() => mergeBatch(null, parseBatch(batch([0,7]))));
});

test('rolling seven days expire by time, overlapping corrections replace old rows, grid follows prices', () => {
  const original = mergeBatch(null, parseBatch(batch([10,8,9])));
  const correction = batch([0,10], start+2*MS);
  correction.rows[1][3][0][1] = 38800;
  correction.rows[1][3][0][3].push([38500,10,0]);
  const next = mergeBatch(original, parseBatch(correction));
  assert.deepEqual(next.rows.map(r=>r.t), [0,1,3].map(i=>start/1000+i*SLOT));
  assert.equal(next.lows[0], 38500);
  assert.equal(next.rows[0].grid[0], null);
  assert.deepEqual(next.rows.at(-1).grid[0], [10,0,0,0,1]);
  assert.equal(mergeBatch(next, parseBatch(batch())), null);
  const later = mergeBatch(next, parseBatch(batch([10],start+1008*MS)));
  assert.deepEqual(later.rows.map(r=>r.t), [1,3,1008].map(i=>start/1000+i*SLOT));
});

test('six-venue pressure weights amounts, requires common depth and handles missing tiers', () => {
  const [row] = parseBatch(batch()).rows;
  assert.deepEqual(strength(row), {score:75,buy:630,sell:210,pairs:6,total:6,span:.01});
  assert.equal(strength(row,'upbit').buy, 180);
  assert.equal(strength(row,'all',5).span, .02);
  row.markets[2].extra[1][0] = .009;
  assert.equal(strength(row).score, null);
  row.markets[2].extra[1] = null;
  assert.equal(strength(row).score, null);
  assert.equal(strength(row,'binance').pairs, 1);
  assert.equal(strength(undefined).score, null);
});

test('changes compare equal coverage only, retaining valid zeros and both sides of a mixed bin', () => {
  const q = batch([9,10]);
  const [, , , markets] = q.rows[1];
  markets[0][3][1] = [40000,0,100];
  markets[5][1] = 39900;
  markets[5][3][0][1] = 10;
  const {rows:[before,now]} = parseBatch(q);
  assert.equal(rankValue(now,39000,0,'upbit'), null);
  assert.deepEqual(rankValue(now,40000,0,'binance'), {value:0,partial:false});
  assert.equal(samePriceChange(now,before,40000,0,'all',false).delta, -50);
  assert.equal(samePriceChange(now,before,40000,2,'all',false).delta, 30);
  assert.equal(samePriceChange(now,before,39500,0,'all',false), null);
  const shared = samePriceChange(now,before,39500,0,'all',true);
  assert.equal(shared.partial, true);
  assert.deepEqual([shared.prev,shared.now,shared.delta], [500,500,0]);
  assert.equal(samePriceChange(now,before,39500,0,'upbit',true), null);
  const z = stats(now,39500,40000);
  assert.equal(z.fullCount, 5);
  assert.equal(z.seen, 6);
  assert.equal(z.all, 510);
});

test('ranking uses elapsed time and a missing window breaks wall duration', () => {
  const q = batch([9,7,10,8]);
  q.rows[3][3][0][3][0][1] = 140;
  const {rows,lows} = mergeBatch(null,parseBatch(q));
  const earlier = depthRanks(rows,lows,1,1/6,0,'all',550);
  assert.equal(earlier.hasBase,false);
  assert.equal(earlier.walls[0].hours,1);
  assert.equal(earlier.walls[0].limited,true);
  const current = depthRanks(rows,lows,2,1/6,0,'all',550);
  assert.equal(current.up[0].delta,40);
  assert.equal(current.walls[0].hours,2);
});

test('refresh reads only the public ten-minute endpoint, appends deltas and preserves the last valid data on errors', async t => {
  t.mock.method(Date,'now',()=>start+5*MS);
  const replies = [batch(),batch([8,0],start+MS),batch([],start+3*MS),batch([9],start+3*MS),null];
  replies[3].rows[0][3].pop();
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,opts) => {
    calls.push(String(url));
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.cache,'no-store');
    assert.equal(opts.redirect,'error');
    const q = replies.shift();
    return q ? Response.json(q) : new Response(null,{status:503});
  });
  const first = await loadSnapshot();
  const next = await nextBatch(first);
  assert.deepEqual(next.rows.map(r=>r.t), [start/1000,start/1000+SLOT]);
  assert.equal(next.end, start/1000+3*SLOT);
  assert.equal(await nextBatch(next), null);
  await assert.rejects(nextBatch(next));
  // An answer that can't be read is not asked for again right away.
  await assert.rejects(nextBatch(next));
  assert.equal(calls.length, 4);
  Date.now.mock.mockImplementation(()=>start+5*MS+60000);
  await assert.rejects(nextBatch(next));
  assert.equal(next.rows.length, 2);
  assert.deepEqual(calls, [endpoint, endpoint+'?after='+(start+MS),
    ...Array(3).fill(endpoint+'?after='+(start+3*MS))]);
});

test('minute series validates closed six-venue slots and cannot mix resolutions',()=>{
  assert.throws(()=>parseBatch(minutes(),600));
  assert.throws(()=>parseBatch(batch(),60));
  assert.throws(()=>parseBatch(minutes([2]),60));
  assert.throws(()=>parseBatch(minutes([1],Math.ceil(Date.now()/minute)*minute),60));
  assert.throws(()=>parseBatch(minutes(Array(1442).fill(0)),60));
  const q=minutes([0]);
  q.rows[0][1]=1;
  assert.throws(()=>parseBatch(q,60));
  const incomplete=minutes();
  incomplete.rows[0][3].pop();
  assert.throws(()=>parseBatch(incomplete,60));
  const ten=mergeBatch(null,parseBatch(batch()));
  assert.throws(()=>mergeBatch(ten,parseBatch(minutes(),60)));
  assert.throws(()=>setSlot(5));
});

test('late public rows fill a middle gap and replace a partial mean without reloading the day',async t=>{
  t.mock.method(Date,'now',()=>start+5*MS);
  const calls=[],fresh=minutes([1],start+minute).rows[0];
  const gap=mergeBatch(null,parseBatch(minutes([1,0,1]),60));
  const mean=mergeBatch(null,parseBatch(batch([10,8,10])));
  const replies=[
    {...minutes([],start+3*minute),available:'111',repairs:[fresh]},
    {...minutes([1],start+3*minute),available:'111',repairs:[fresh]},
    {...batch([10],start+3*MS),available:'aaa',repairs:[batch([10],start+MS).rows[0]]},
  ];
  t.mock.method(globalThis,'fetch',async url=>{calls.push(url);return Response.json(replies.shift())});
  const repaired=await nextBatch(gap);
  assert.equal(repaired.end,gap.end);
  assert.deepEqual(repaired.rows.map(r=>r.t),[0,1,2].map(i=>(start+i*minute)/1000));
  assert.deepEqual((await nextBatch(repaired)).rows.map(r=>r.n),[1,1,1,1]);
  assert.deepEqual((await nextBatch(mean)).rows.map(r=>r.n),[10,10,10,10]);
  assert.equal(calls.length,3);
  const valid={...minutes([1],start+3*minute),available:'111',repairs:[fresh]};
  for(const bad of [{available:'1a1'},{available:'101'},{available:'1'},{repairs:[fresh,fresh]},
    {repairs:[minutes([1],start+3*minute).rows[0]]},{repairs:[[fresh[0],1,fresh[2],fresh[3].slice(1)]]}])
    assert.throws(()=>parseBatch({...valid,...bad},60),/Invalid public depth/);
});

test('old cached holes survive neither restart nor an obsolete immutable hour',async t=>{
  const hour=start+10*minute,end=hour+120*minute,stale=minutes(Array(60).fill(1),hour);
  const fixed=structuredClone(stale);
  stale.rows[3]=[hour+3*minute,0,null,null];
  const calls=[];
  t.mock.method(Date,'now',()=>end+1000);
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    calls.push([url,options.cache]);
    if(url.endsWith('?count=60'))return Response.json({...minutes(Array(60).fill(1),hour+60*minute),available:'1'.repeat(60)});
    if(url.endsWith('?hour='+hour))return Response.json(pack(options.cache==='reload'?fixed:stale));
    if(url.includes('?after='))return Response.json({...minutes([],end),available:'1'.repeat(120)});
    return Response.json(quiet(url));
  });
  const data=await loadSnapshot(60);
  assert.equal(data.rows.length,120);
  assert.equal(data.rows[3].t,(hour+3*minute)/1000);
  assert.deepEqual(calls.filter(([,mode])=>mode==='reload'),[[minuteEndpoint+'?hour='+hour,'reload']]);
  const held={...data,rows:data.rows.filter((_,i)=>i!==3)};
  const changed=await nextBatch(held);
  assert.deepEqual(changed.rows,data.rows,'change log was lost but counts still show the gap');
  assert.equal(await nextBatch(changed),null);
  assert.equal(calls.filter(([,mode])=>mode==='reload').length,2,'only the stale hour was reloaded each time');
});

test('minute timeline preserves gaps and wall duration, uses the exact 24h baseline',t=>{
  setSlot(60);t.after(()=>setSlot(600));
  assert.equal(spanLabel(1/60),'1 分钟');
  assert.equal(slotLabel(start/1000+9*60),'23:59–次日 00:00');
  const q=minutes(Array(1441).fill(1));
  q.rows[1438]=[start+1438*minute,0,null,null];
  q.rows.at(-1)[3][0][3][0][1]+=60;
  const data=mergeBatch(null,parseBatch(q,60));
  const {rows,lows}=data,idx=rows.length-1;
  assert.equal(rows.length,1440);
  assert.equal(data.target-rows[0].t,86400);
  const ranks=depthRanks(rows,lows,idx,24,0,'all',550);
  assert.equal(ranks.up[0].delta,60);
  assert.equal(ranks.walls[0].hours,2);
  const model=bookModel({rankValue,strength,samePriceChange});
  const selection={rows,lows,idx,venue:'all',span:1/60,paired:true};
  const {columns}=model.timeline(selection,1);
  assert.equal(columns.length,60);
  assert.equal(columns.at(-3).entry,null);
  assert.equal(columns.at(-2).cells.size,0);
  assert.equal(columns.at(-1).cells.get(39500)[0].delta,60);
  const later=mergeBatch(data,parseBatch(minutes([1],q.end),60));
  assert.equal(later.rows[0].t,start/1000+60);
  assert.equal(later.target-later.rows[0].t,86400);
});

test('a day of minutes is the last hour and closed hours by column, and nothing is lost',async t=>{
  const q=minutes(Array(1441).fill(1)),end=q.end;
  q.rows.forEach((r,i)=>{
    if(i%97===5){r[1]=0;r[2]=r[3]=null;return}
    r[3]=r[3].map(([mid,lo,hi,levels,near],k)=>[mid+i/4,lo+10*(i%3),hi,
      [...levels.map(([p,b,a])=>[p,b&&Math.round((b+i*.07)*100)/100,a]),...(i%9?[]:[[41000,0,12345678.9]])].filter(l=>k||i%4||l[0]!==39500),near.map((e,c)=>c===3&&i%7===0?null:e)]);
    r[2]=[.01,r[3].map(m=>m[4][1].slice(1))];
  });
  t.mock.method(Date,'now',()=>end+5000);
  const calls=[];
  let broken=null;
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    const hour=Number(new URL(url).searchParams.get('hour'));
    calls.push([url,opts.cache]);
    if(!hour)return Response.json({...q,start:end-60*minute,rows:q.rows.slice(-60)});
    if(hour===broken)return new Response('{}',{status:503});
    const rows=Array.from({length:60},(_,i)=>q.rows[(hour-q.start)/minute+i]??[hour+i*minute,0,null,null]);
    return Response.json(pack({...q,start:hour,end:hour+60*minute,rows}));
  });
  assert.deepEqual(await loadSnapshot(60),mergeBatch(null,parseBatch(q,60)));
  assert.deepEqual(calls[0],[minuteEndpoint+'?count=60','no-store']);
  // 15:50 to 15:51 the next day. Whole hours, kept by the browser because they don't change.
  assert.equal(calls.length,25);assert.ok(calls.slice(1).every(c=>c[1]==='default'));
  assert.equal(calls[1][0],minuteEndpoint+'?hour='+(start-50*minute));
  broken=start+10*minute;await assert.rejects(loadSnapshot(60),'never a day with a silent hole');
});

test('minute refresh, temporary ten-minute fallback, switch back, and offline retention',async t=>{
  t.mock.method(Date,'now',()=>start+10*minute+5000);
  const replies=[null,batch(),minutes(Array(10).fill(1)),null,minutes([1],start+10*minute),batch()];
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    if(url.includes('?hour='))return Response.json(quiet(url));
    calls.push(url);
    assert.equal(opts.credentials,'omit');
    const data=replies.shift();
    return data?Response.json(data):new Response(null,{status:503});
  });
  // Exercise the real dashboard, mobile chart and controls without a browser or network.
  const elements=new Map(),labels=[],exports=[];
  const empty=()=>{};
  const element=id=>{
    if(elements.has(id))return elements.get(id);
    const item={
      id,children:[],options:[],dataset:{},textContent:'',href:'',width:2560,height:2520,clientWidth:380,
      style:{setProperty:empty},classList:{toggle:empty},lastElementChild:{setAttribute:empty},
      append(...children){this.children.push(...children)},appendChild(node){this.append(node)},
      replaceChildren(...children){this.children=children},
      setAttribute:empty,addEventListener:empty,querySelectorAll:()=>[],querySelector:selector=>element(selector.slice(1)),
      getBoundingClientRect:()=>({width:380}),
      toBlob(callback,type){exports.push({width:this.width,height:this.height,type});callback(null)},
      getContext(){return new Proxy({canvas:this,fillText:text=>labels.push(text),measureText:()=>({width:500})},
        {get:(ctx,key)=>ctx[key]??empty})}
    };
    elements.set(id,item);return item;
  };
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.match(html,/href="#futures"/);
  for(const id of ['bidDown','bidUp','sellDown','sellUp']){
    const button=html.match(new RegExp('<button\\b[^>]*\\bid="'+id+'"[^>]*>'))?.[0];
    assert.ok(button,id);
    assert.match(button,/\btype="button"/,id);
  }
  for(const [,id,contents] of html.matchAll(/<select id="(\w+)"[^>]*>([^]*?)<\/select>/g)){
    const select=element(id);
    for(const [,value] of contents.matchAll(/<option value="([^"]+)"/g))select.options.push({value});
  }
  element('span').value='24';
  globalThis.document={getElementById:element,querySelector:element,createElement:()=>element(Symbol()),addEventListener:empty};
  globalThis.window={addEventListener:empty,setInterval:empty};
  t.after(()=>{delete globalThis.document;delete globalThis.window;delete globalThis.live115;setSlot(600)});
  // The page has it from a classic script. Its clock would keep this process alive.
  globalThis.live115=new Function('setInterval',readFileSync(new URL('../js/live115.js',import.meta.url),'utf8')+';return live115')(()=>{});
  await import('../js/main.js');
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(element('status').textContent,/1 分钟暂不可用，当前显示 10 分钟均值/);
  assert.match(element('resolutionHint').textContent,/当前显示 10 分钟均值/);
  assert.equal(element('pickHour').children.length,1);
  assert.equal(element('rkSpan').value,String(1/6));
  await element('checkHour').onclick();
  assert.match(element('status').textContent,/1 分钟快照/);
  assert.equal(element('pickHour').children.length,10);
  assert.equal(element('rkSpan').value,String(1/60));
  assert.equal(element('span').options.at(-1).disabled,true);
  assert.ok(labels.some(text=>text.includes('1 分钟快照')));
  labels.length=0;
  element('saveBook').onclick();
  assert.equal(exports.length,1);
  assert.equal(exports[0].type,'image/png');
  assert.ok(labels.includes('@PhyrexNi'));
  assert.ok(labels.some(text=>text.includes('1 分钟快照')));
  assert.ok(labels.every(text=>!text.includes('10 分钟均值')));

  // Shift the two one-bin drafts independently, without applying either one.
  const width=(side,n)=>{
    const select=element(side+'Width');
    select.value=String(n);
    select.onchange();
  };
  const drafts=()=>['fromPrice','toPrice','askLo','askHi'].map(id=>Number(element(id).value.replaceAll(',','')));
  const totals=()=>['bidTotal','sellTotal'].map(id=>element(id).textContent);
  width('bid',1);
  width('sell',1);
  assert.deepEqual(drafts(),[39500,40000,40500,41000]);
  const singleTotals=['$600.00','$1,200.00'];
  assert.deepEqual(totals(),singleTotals);
  element('bidUp').onclick();
  assert.deepEqual(drafts(),[40000,40500,40500,41000]);
  assert.deepEqual(totals(),singleTotals);
  element('sellDown').onclick();
  assert.deepEqual(drafts(),[40000,40500,40000,40500]);
  assert.deepEqual(totals(),singleTotals);
  await element('checkHour').onclick();
  assert.match(element('status').textContent,/保留原有 1 分钟快照/);
  assert.equal(element('pickHour').children.length,10);
  Date.now.mock.mockImplementation(()=>start+11*minute+5000);
  await element('checkHour').onclick();
  assert.equal(element('pickHour').children.length,11);
  assert.deepEqual(drafts(),[40000,40500,40000,40500]);
  assert.deepEqual(totals(),singleTotals);

  element('rangeForm').onsubmit({preventDefault:empty});
  assert.deepEqual(totals(),['$315.00','$1,200.00']);
  element('askForm').onsubmit({preventDefault:empty});
  const fixedTotals=['$315.00','$420.00'];
  assert.deepEqual(totals(),fixedTotals);
  for(const side of ['bid','sell']){
    assert.notEqual(element(side+'Auto').className,'active');
    assert.match(element(side+'Peak').textContent,/最大档/);
  }
  element('bidDown').onclick();
  assert.deepEqual(drafts(),[39500,40000,40000,40500]);
  assert.deepEqual(totals(),fixedTotals);
  element('sellUp').onclick();
  assert.deepEqual(drafts(),[39500,40000,40500,41000]);
  assert.deepEqual(totals(),fixedTotals);
  element('askForm').onsubmit({preventDefault:empty});
  assert.deepEqual(totals(),['$315.00','$1,200.00']);
  element('match').onclick();
  assert.deepEqual(drafts(),[39500,40000,40000,40500],'copy the applied main range, preserving its draft');
  assert.deepEqual(totals(),fixedTotals);

  element('fromPrice').value='500';
  element('toPrice').value='1000';
  element('fromPrice').oninput();
  const pending=element('rangeMessage').textContent;
  element('bidDown').onclick();
  assert.match(element('rangeMessage').textContent,/不能再下移/);
  assert.notEqual(element('rangeMessage').textContent,pending);
  assert.deepEqual(drafts(),[500,1000,40000,40500]);
  assert.deepEqual(totals(),fixedTotals);
  element('fromPrice').value='9999500';
  element('toPrice').value='10000000';
  element('fromPrice').oninput();
  element('bidUp').onclick();
  assert.match(element('rangeMessage').textContent,/不能再上移/);
  assert.deepEqual(drafts(),[9999500,10000000,40000,40500]);
  assert.deepEqual(totals(),fixedTotals);
  width('bid',3);
  assert.equal(element('rangeMessage').textContent,'');
  assert.deepEqual(drafts(),[39500,40500,40000,40500]);
  assert.deepEqual(totals(),['$915.00','$420.00']);
  width('sell',3);
  assert.deepEqual(drafts(),[39500,40500,40000,41000]);
  assert.deepEqual(totals(),['$915.00','$1,620.00']);
  for(const side of ['bid','sell'])assert.equal(element(side+'Auto').className,'active');

  element('resolution').value='600';
  await element('resolution').onchange();
  assert.match(element('status').textContent,/10 分钟均值/);
  assert.equal(element('pickHour').children.length,1);
  assert.equal(element('span').options.at(-1).disabled,false);
  labels.length=0;
  element('saveChange').onclick();
  assert.equal(exports.length,2);
  assert.ok(labels.some(text=>text.includes('10 分钟均值')));
  assert.ok(labels.every(text=>!text.includes('1 分钟快照')));
  assert.deepEqual(calls,[minuteEndpoint+'?count=60',endpoint,minuteEndpoint+'?count=60',
    ...Array(2).fill(minuteEndpoint+'?after='+(start+10*minute)),endpoint]);
});
