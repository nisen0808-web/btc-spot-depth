// The panel both pages share: what it takes from the collector and what it says.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=['client/levels129.js','../js/levels129.js'].map(f=>new URL(f,import.meta.url)).flatMap(f=>{try{return [readFileSync(f,'utf8')]}catch{return []}})[0];
const drawn=[];
const pen=new Proxy({},{get:(_,k)=>k==='fillText'?(s,x)=>drawn.push([s,x]):()=>{},set:()=>true});
class Element{
 constructor(tag){Object.assign(this,{tag,children:[],dataset:{},hidden:false,own:'',on:{},clientWidth:1000,clientHeight:300});this.classList={add(){}}}
 set textContent(v){this.own=String(v)}
 get textContent(){return this.own}
 setAttribute(){}
 appendChild(n){this.children.push(n)}
 replaceChildren(){this.children=[]}
 addEventListener(e,f){this.on[e]=f}
 getContext(){return pen}
 getBoundingClientRect(){return {left:0,width:1000}}
}
const all=x=>[x,...x.children.flatMap(all)],text=x=>x.hidden?'':[x.own,...x.children.map(text)].filter(Boolean).join(' ');
const ctx=vm.createContext({document:{createElement:t=>new Element(t)},ResizeObserver:class{observe(){}},matchMedia:()=>({matches:true}),Date});
vm.runInContext(code+'\nglobalThis.api=levels129',ctx);
const {copy,find,init}=ctx.api,plain=x=>JSON.parse(JSON.stringify(x));
const M=60000,H=60*M;let now=Date.UTC(2026,11,27,16,42);
const answer=()=>({version:129,at:now,mark:49863,oi:50000,waiting:0,accounts:9,oldest:now-H,found:{long:15500,short:17000},safe:{long:1500,short:0},
 bands:[[34000,116e6,0,5,0],[48000,21e6,0,4,0],[49500,9e8,9e8,1,1],[50500,0,19e6,0,2],[59500,0,82e6,0,1]],
 past:[{hours:1,at:now-H,mark:50100,share:[.3,.33],long:[34000,120e6,5],short:[60000,12e7,4]},{hours:24,at:now-24*H,mark:48000,share:[.3,.33],long:null,short:[61000,2e8,3]}]});
{
 const v=copy(answer(),now);
 assert.deepEqual(plain(find(v,1)),{p:34000,usd:116e6,n:5,move:34500/49863-1});
 // The band that holds the price is left out, however much is in it.
 assert.equal(find(v,2).p,59500);assert.equal(find(v,1,true).p,48000);assert.equal(find(v,2,true).p,50500);assert.equal(find(copy({...answer(),mark:40000},now),2,true),null);
 assert.deepEqual(plain(v.share),[.31,.34]);
 assert.equal(ctx.api.coverage(v,1,now),'持仓覆盖 31.0% · 未覆盖约 17.20 亿美元');
 assert.equal(ctx.api.coverage(v,2,now),'持仓覆盖 34.0% · 未覆盖约 16.45 亿美元');
 const reading=x=>copy({...answer(),...x},now);
 const over=reading({found:{long:51000,short:49999}});
 assert.match(ctx.api.coverage(over,1,now),/已读量超过单边持仓，等待重查/);
 assert.match(ctx.api.coverage(over,2,now),/超过 99.9%/);
 assert.match(ctx.api.coverage(reading({accounts:0}),1,now),/暂无可核对/);
 assert.match(ctx.api.coverage(v,1,now+11*M),/过期/);
 assert.match(ctx.api.coverage(reading({oldest:now-3*H}),1,now),/过期/);
 assert.equal(reading({waiting:2,scan:{mainDone:400,mainLeft:1,subDone:20,subLeft:2}}).progress,null);
 const broken=[null,{version:128},{oi:0},{mark:'49863'},{at:now+H},{bands:[[34010,1,0,1,0]]},{bands:[[34000,-1,0,1,0]]},{bands:[[2000,1,0,1,0],[1000,1,0,1,0]]},{past:[{}]},{past:Array(5).fill({})},{found:{long:1}}];
 for(const x of broken)assert.throws(()=>copy(x&&{...answer(),...x},now),undefined,JSON.stringify(x));
}
// A level across the border of two bands, as the collector finds it.
const across=()=>({...answer(),bands:[[34000,108e6,0,5,0],[43500,83e6,0,4,0],[44000,41e6,0,3,0],[59500,0,82e6,0,1]],
 top:{long:[43800,124e6,7],short:[59500,82e6,1],near:{long:null,short:null}},past:[{...answer().past[0],top:{long:[43700,125e6,7],short:null}}]});
{
 const v=copy(across(),now);
 assert.deepEqual(plain(find(v,1)),{p:43800,usd:124e6,n:7,move:44300/49863-1});assert.equal(find(v,2).p,59500);assert.equal(find(v,1,true),null);
 assert.deepEqual([v.past[0].long.p,v.past[0].short],[43700,null]);
 for(const top of [{},{...across().top,near:null},{...across().top,long:[43850,1,1]},{...across().top,short:[59500,-1,1]}])assert.throws(()=>copy({...across(),top},now),undefined,JSON.stringify(top));
}
{
 const root=new Element('section');let reply=null,asked=0,seen=true,beat;
 const settle=()=>new Promise(r=>setImmediate(r)),step=async ms=>{now+=ms;beat();await settle()};
 const panel=init(root,async()=>{asked++;if(!reply)throw Error('down');return reply},{near:()=>seen,now:()=>now,every:f=>{beat=f}});
 await settle();
 assert.deepEqual(plain(panel.picture()),{title:'已核实样本中的最大清算位置',said:'暂时读不到 Hyperliquid 的仓位，稍后会自动再试。'});
 assert.equal(asked,1);assert.match(text(root),/暂时读不到 Hyperliquid 的仓位，稍后会自动再试/);assert.doesNotMatch(text(root),/至/);
 await step(19000);assert.equal(asked,1);reply=answer();await step(2000);assert.equal(asked,2);
 const said=text(root);
 assert.match(said,/真实仓位 · Hyperliquid · 12\/28 00:42 GMT\+8 · 标记价 49,863 美元/);
 assert.match(said,/空头最大清算位置 59,500 至 60,000 美元 8,200 万美元　再涨 19\.3% 到 只有 1 个仓位，它一动这个位置就变 离现价 10% 以内最大 50,500 至 51,000 美元　1,900 万美元　再涨 1\.3% 到/);
 assert.match(said,/多头最大清算位置 34,000 至 34,500 美元 1\.16 亿美元　再跌 30\.8% 到 共 5 个仓位 离现价 10% 以内最大 48,000 至 48,500 美元　2,100 万美元　再跌 2\.7% 到/);
 assert.match(said,/单边持仓 50,000\.00 BTC 分别计算多空覆盖率/);assert.match(said,/本轮名单已查完/);
 assert.match(said,/1 小时前（12\/27 23:42） 50,100 美元 60,000 至 60,500 美元，1\.20 亿美元 34,000 至 34,500 美元，1\.20 亿美元 多头 30\.0%，空头 33\.0% 24 小时前（12\/27 00:42） 48,000 美元 61,000 至 61,500 美元，2\.00 亿美元 —/);
 assert.ok(['现价 49,863','多头最大 34,000','空头最大 59,500'].every(s=>drawn.some(x=>x[0]===s)));
 // The same for the picture that is saved, whatever the pointer is on.
 const shown=panel.picture(),before=drawn.length;shown.plot(pen,1200,400);const own=drawn.splice(before);
 assert.deepEqual(plain(shown.cards.map(x=>[x.side,x.lines[1][1],x.lines.length])),[['short','59,500 至 60,000 美元',7],['long','34,000 至 34,500 美元',7]]);
 assert.match(shown.cards[0].lines.at(-1)[1],/未覆盖约 16\.45 亿美元/);
 assert.ok(own.some(x=>x[0]==='多头最大 34,000'));assert.equal(shown.table.length,4);assert.equal(shown.table[1][0],'现在');assert.match(shown.note,/不能当作爆仓金额/);assert.doesNotMatch(shown.key,/鼠标/);
 // What is under the pointer, by mouse and by key.
 const c=all(root).find(x=>x.tag==='canvas'),tip=()=>all(root).find(x=>x.className==='l129-tip').textContent;
 const mid=drawn.findLast(x=>x[0]==='空头最大 59,500')[1];
 c.on.pointermove({clientX:mid});assert.match(tip(),/59,500 至 60,000 美元　空头 8,200 万美元，1 个仓位/);
 c.on.keydown({key:'ArrowLeft',preventDefault(){}});assert.match(tip(),/50,500 至 51,000 美元　空头 1,900 万美元，2 个仓位/);
 c.on.pointerleave({pointerType:'mouse'});assert.match(tip(),/每格 500 美元/);
 // Once a minute, and not while nobody can see it.
 seen=false;await step(5*M);assert.equal(asked,2);seen=true;
 reply={...answer(),waiting:4200,past:[],scan:{mainDone:6000,mainLeft:4100,subDone:200,subLeft:100}};await step(0);assert.equal(asked,3);
 assert.match(text(root),/主账户 6,000\/10,100，子账户查询 200\/300/);
 assert.match(text(root),/主账户和子账户还有 4,200 项待核对，位置可能还会变/);assert.match(text(root),/满 1 小时后这里能看到/);
 // What was read stays when the collector is gone, with its age.
 reply=null;await step(M);assert.equal(asked,4);assert.doesNotMatch(text(root),/没有更新/);
 await step(11*M);assert.match(text(root),/已经 12 分钟没有更新/);assert.match(text(root),/34,000 至 34,500 美元/);
 assert.doesNotMatch(text(root),/未覆盖约/);assert.match(text(root),/暂停计算覆盖率/);
 assert.doesNotMatch(text(root),/跨着图上两根柱子/);
 reply=across();await step(2*M);assert.match(text(root),/多头最大清算位置 43,800 至 44,300 美元 1\.24 亿美元　再跌 11\.2% 到 共 7 个仓位 离现价 10% 以内未读到/);
 assert.match(text(root),/从哪个整百美元开始都可以，所以可能跨着图上两根柱子/);assert.match(text(root),/50,100 美元 — 43,700 至 44,200 美元，1\.25 亿美元/);
 assert.ok(drawn.some(x=>x[0]==='多头最大 43,800'));
 reply={...answer(),bands:[[49500,0,1e6,0,1]]};await step(2*M);assert.match(text(root),/空头最大清算位置 没有读到.*离现价 10% 以内未读到/);
 // Nothing found yet is not the same as nothing there.
 for(const waiting of [11700,null]){reply={...answer(),bands:[],past:[],waiting};await step(2*M);assert.match(text(root),/空头最大清算位置 正在读取/);assert.doesNotMatch(text(root),/没有读到|以内没有/)}
}
console.log('PASS levels129 field checks, largest levels, distance, movement, pointer and keys, missing and old data');
