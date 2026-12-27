// The picture of the whole futures page, the same on both pages.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=['client/sheet131.js','../js/sheet131.js'].map(f=>new URL(f,import.meta.url)).flatMap(f=>{try{return [readFileSync(f,'utf8')]}catch{return []}})[0];
const said=[],images=[],made=[];
class Canvas{
 constructor(){made.push(this);const c=this,pen={font:'',fillStyle:'',measureText:s=>({width:[...s].reduce((n,x)=>n+(x>'\x7f'?1:.55),0)*/ (\d+)px/.exec(pen.font)[1]}),
   fillText(s,x,y,max){said.push({s,x,y,max,font:pen.font,tall:c.height})},drawImage(image,sx,from,sw,cut,x,y,w,h){assert.equal(cut,h);assert.equal(w,1920);images.push({image,from,cut,x,y,tall:c.height})}};
  this.getContext=()=>new Proxy(pen,{get:(o,k)=>o[k]??(()=>{})})}
}
const ctx=vm.createContext({document:{createElement:()=>new Canvas()}});
vm.runInContext(code+'\nglobalThis.api=sheet131',ctx);
const chart=Object.assign(new Canvas(),{width:1920,height:1510}),plots=[];
const note='名单里还有 4,200 个账户没读，位置可能还会变。'.repeat(8);
const parts=[
 {title:'当前最大清算位置',said:'真实仓位',key:'每格 500 美元',cards:[{side:'short',lines:[['b','空头'],['strong','60,000 至 60,500 美元'],['span','1 亿美元']]},{side:'long',lines:[['b','多头'],['strong','没有读到']]}],
  plot:(g,w,h)=>plots.push([w,h]),table:[['时间','价格'],['现在','50,000 美元'],['每小时存一次，满 1 小时后这里能看到位置往哪边移动。']],note},
 {from:chart,cuts:[[96,792],[1432,1510]]},
 {title:'所选分钟合约持仓',said:'12/28 02:01',table:[['所选分钟','持仓 / BTC'],['Binance','119,458.69'],['合计','256,405.79']],total:true},
 {title:'近 24 小时强平',said:'暂时读不到，稍后会自动再试。'}];
const out=ctx.api.make(parts,'BTC 合约持仓与清算','12/28 02:02');
// Measured once, then drawn on a canvas of that height. Nothing falls below its end.
assert.ok(said.some(x=>x.s==='@PhyrexNi'&&/ 250px/.test(x.font)),'a part of a drawing gets a watermark of its own');
const last=said.filter(x=>x.tall===out.height&&x.y),first=said.filter(x=>x.tall===1);
assert.equal(out.width,1920);assert.equal(images.length,4);assert.equal(first.length,said.length-first.length);
const cut=images.slice(2);assert.ok(cut.every(x=>x.image===chart&&x.x===0));assert.deepEqual(cut.map(x=>[x.from,x.cut]),[[96,696],[1432,78]]);assert.equal(cut[1].y,cut[0].y+696);
const at=s=>last.find(x=>x.s===s)?.y,end=Math.max(...last.map(x=>x.y));
assert.ok(end<out.height&&out.height-end<80,String([end,out.height]));
assert.equal(said.find(x=>x.s==='BTC 合约持仓与清算').y,48);assert.ok(at('存图时间 12/28 02:02 GMT+8　·　@PhyrexNi'));
// In the order of the page, the chart between them at its own size.
assert.ok(at('当前最大清算位置')<at('60,000 至 60,500 美元')&&at('60,000 至 60,500 美元')<at('没有读到')&&at('没有读到')<at('每格 500 美元')&&at('每格 500 美元')<at('50,000 美元'));
assert.ok(cut[0].y>at('50,000 美元')&&at('所选分钟合约持仓')>cut[1].y+78&&at('近 24 小时强平')>at('256,405.79'));
assert.ok(at('暂时读不到，稍后会自动再试。'));assert.equal(plots.length,2);assert.ok(plots[0][0]>800&&plots[0][1]>300);
// A row that is one sentence has the whole width and does not widen the first column.
assert.ok(last.find(x=>x.s.startsWith('每小时存一次')).max>1700);assert.ok(last.find(x=>x.s==='50,000 美元').x<1100);
assert.match(last.find(x=>x.s==='256,405.79').font,/^650/);assert.match(last.find(x=>x.s==='119,458.69').font,/^500/);
// The note is broken into lines that fit, no number is split and no line begins with a stop.
const lines=last.filter(x=>x.y>at('50,000 美元')+80&&x.y<cut[0].y&&x.s!=='@PhyrexNi').map(x=>x.s);
assert.ok(lines.length>1);assert.equal(lines.join('').replaceAll(' ',''),note.replaceAll(' ',''));
for(const s of lines)assert.doesNotMatch(s,/^[，。、\d,]*[，。、]/);
assert.ok(lines.every(s=>!/\d,?$/.test(s)||note.includes(s)));
console.log('PASS sheet131 order, height, chart in between, tables, notes, parts without data');
