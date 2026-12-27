// The day of liquidations both pages share.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=['client/liqs129.js','../js/liqs129.js'].map(f=>new URL(f,import.meta.url)).flatMap(f=>{try{return [readFileSync(f,'utf8')]}catch{return []}})[0];
const drawn=[],pen=new Proxy({},{get:(_,k)=>k==='fillText'?s=>drawn.push(s):()=>{},set:()=>true});
class Element{
 constructor(tag){Object.assign(this,{tag,children:[],dataset:{},hidden:false,own:'',on:{},clientWidth:1016,clientHeight:300});this.classList={add(){}}}
 set textContent(v){this.own=String(v)}
 get textContent(){return this.own}
 setAttribute(){}
 appendChild(n){this.children.push(n)}
 replaceChildren(){this.children=[]}
 addEventListener(e,f){this.on[e]=f}
 getContext(){return pen}
 getBoundingClientRect(){return {left:0,width:1016}}
}
const all=x=>[x,...x.children.flatMap(all)],text=x=>x.hidden?'':[x.own,...x.children.map(text)].filter(Boolean).join(' ');
const ctx=vm.createContext({document:{createElement:t=>new Element(t)},ResizeObserver:class{observe(){}},matchMedia:()=>({matches:true}),Date});
vm.runInContext(code+'\nglobalThis.api=liqs129',ctx);
const {copy,init}=ctx.api,M=60000,H=60*M,end=Date.UTC(2026,11,27,16,50);let now=end+20000;
const answer=()=>({version:129,start:end-24*H,end,hours:Array.from({length:25},(_,i)=>({t:Date.UTC(2026,11,26,16)+i*H,minutes:i===0?10:i===24?50:60,full:i===3?55:i===0?10:i===24?50:60,long:i===5?2e6:1000,short:i===9?35000:0,n:2})),
 venues:[['binance',1.5e6,30000,30],['hyperliquid',8501,0,1],['okx',4e5,0,9],['bybit',123499,5000,9],['deribit',0,0,0],['kraken',0,0,1]].map(([id,long,short,n])=>({id,long,short,n,full:id==='hyperliquid'?0:1440}))});
copy(answer(),now);
for(const x of [null,{version:1},{hours:[]},{hours:Array(26).fill(answer().hours[0])},{hours:[...answer().hours].reverse()},{end:end+1},{end:end+H},{venues:answer().venues.slice(1)},{venues:answer().venues.map(v=>({...v,id:'x'}))},{hours:[{...answer().hours[0],full:11}]},{hours:[{...answer().hours[0],long:null}]}])
 assert.throws(()=>copy(x&&{...answer(),...x},now),undefined,JSON.stringify(x));
const root=new Element('section');let reply=null,asked=0,beat;
const settle=()=>new Promise(r=>setImmediate(r)),step=async ms=>{now+=ms;beat();await settle()};
const panel=init(root,async()=>{asked++;if(!reply)throw Error('down');return reply},{now:()=>now,every:f=>{beat=f}});await settle();
assert.match(text(root),/近 24 小时强平 暂时读不到，稍后会自动再试/);assert.doesNotMatch(text(root),/没有接入/);
reply=answer();await step(11000);assert.equal(asked,2);
const said=text(root);
assert.match(said,/六所合计 · 12\/27 00:50 至 12\/28 00:50 GMT\+8/);
assert.match(said,/多单被强平 203 万美元 最多的一小时 12\/27 05:00，200 万美元 空单被强平 3\.5 万美元 最多的一小时 12\/27 09:00，3\.5 万美元/);
assert.match(said,/Binance 150 万美元 3\.0 万美元 30 1,440 \/ 1,440 成交金额 OKX 40\.0 万美元 0 美元 9 .* Hyperliquid 8,501 美元 0 美元 1 — 逐张单核实/);
assert.match(said,/六所合计 203 万美元 3\.5 万美元 50 1,435 \/ 1,440 五所推送同时收全才算/);
assert.ok(drawn.includes('200 万美元'));
const picture=panel.picture();assert.deepEqual([...picture.cards[0].lines[1]],['strong','203 万美元']);assert.equal(picture.table.length,8);assert.ok(picture.total&&picture.table[7][0]==='六所合计');
drawn.length=0;picture.plot(pen,900,300);assert.ok(drawn.includes('200 万美元'));
const c=all(root).find(x=>x.tag==='canvas'),tip=()=>all(root).find(x=>x.className==='l129-tip').textContent;
assert.match(tip(),/浅色底是有分钟没收全的小时/);
c.on.pointermove({clientX:8+3.5*40});assert.match(tip(),/12\/27 03:00 至 04:00　多单 1,000 美元　空单 0 美元　2 笔　60 分钟里收全 55 分钟/);
c.on.pointerleave({pointerType:'mouse'});c.on.keydown({key:'ArrowLeft',preventDefault(){}});assert.match(tip(),/12\/28 00:00 至 00:50/);
// The next minute is closed twelve seconds after its end, no use in asking before.
await step(20000);assert.equal(asked,2);await step(24000);assert.equal(asked,3);
reply=null;await step(20000);assert.equal(asked,4);assert.match(text(root),/203 万美元/);assert.doesNotMatch(text(root),/没有更新/);
await step(11*M);assert.match(text(root),/已经 13 分钟没有更新/);
console.log('PASS liqs129 field checks, totals, venues, hours, pointer and keys, missing and old data');
