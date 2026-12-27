// The list of parts under a button that saves a picture, the same on both pages.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const file=(...names)=>names.map(f=>new URL(f,import.meta.url)).flatMap(f=>{try{return [readFileSync(f,'utf8')]}catch{return []}})[0];
let focus=null;
class Element{
 constructor(tag){Object.assign(this,{tag,children:[],hidden:false,own:'',said:{},css:new Set()});this.classList={add:c=>this.css.add(c)}}
 set textContent(v){this.own=String(v)}
 get textContent(){return this.own}
 setAttribute(k,v){this.said[k]=v}
 appendChild(n){this.children.push(n)}
 replaceChildren(){this.children=[]}
 focus(){focus=this}
}
const all=x=>[x,...x.children.flatMap(all)],store={};
const load=storage=>{const ctx=vm.createContext({document:{createElement:t=>new Element(t)},localStorage:storage});vm.runInContext(file('client/pick131.js','../js/pick131.js')+'\nglobalThis.api=pick131',ctx);return ctx.api};
const real={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v}};
const page=(storage=real,key='futures',names={a:'一',b:'二',c:'三'})=>{
 const button=new Element('button'),place=new Element('div'),saved=[];
 load(storage).init(button,place,key,()=>Object.entries(names).map(([id,name])=>({id,name})),chosen=>saved.push([...chosen]));
 return {button,place,saved,names,find:t=>all(place).find(x=>x.tag==='button'&&x.own===t),boxes:()=>all(place).filter(x=>x.tag==='input'),
  tick(i,on){const box=this.boxes()[i];box.checked=on;box.onchange()}};
};
{
 const p=page();assert.ok(p.place.hidden);assert.equal(p.button.said['aria-expanded'],'false');
 p.button.onclick();assert.ok(!p.place.hidden);assert.equal(p.button.said['aria-expanded'],'true');
 assert.deepEqual(all(p.place).filter(x=>x.tag==='span').map(x=>x.own),['一','二','三']);
 assert.ok(p.boxes().every(x=>x.checked));assert.ok(p.find('全选').disabled);assert.equal(focus,p.find('保存'),'the enter key saves at once');
 // Nothing at all can't be saved.
 for(const i of [0,1,2])p.tick(i,false);assert.ok(p.find('保存').disabled);p.find('全选').onclick();assert.ok(!p.find('保存').disabled&&p.boxes().every(x=>x.checked));
 p.tick(1,false);p.find('保存').onclick();assert.deepEqual(p.saved,[['a','c']]);assert.ok(p.place.hidden);assert.equal(focus,p.button);
}
{
 // Kept for the next time and for the next visit, for this picture only. A new part is in.
 const p=page(real,'futures',{a:'一',b:'二',c:'三',d:'新的'});p.button.onclick();assert.deepEqual(p.boxes().map(x=>x.checked),[true,false,true,true]);
 const q=page(real,'book');q.button.onclick();assert.ok(q.boxes().every(x=>x.checked));q.tick(0,false);
 // Closed without saving: by the button, by its own button and by a key.
 q.button.onclick();assert.ok(q.place.hidden);q.button.onclick();assert.ok(q.boxes()[0].checked);
 q.find('取消').onclick();assert.ok(q.place.hidden);q.button.onclick();q.place.onkeydown({key:'Escape'});assert.ok(q.place.hidden);assert.equal(q.saved.length,0);
 q.button.onclick();q.find('保存').onclick();assert.deepEqual(q.saved,[['a','b','c']]);assert.deepEqual(JSON.parse(store.png131),{futures:['b'],book:[]});
}
// Storage that is refused or holds something else, and parts that are all gone.
for(const kept of ['[]','{','null','{"futures":7}','{"futures":["a","b","c"]}']){const p=page({getItem:()=>kept,setItem(){throw Error('full')}});p.button.onclick();assert.ok(p.boxes().every(x=>x.checked),kept);p.find('保存').onclick();assert.equal(p.saved.length,1)}
{
 const p=page({getItem(){throw Error('refused')},setItem(){}});p.button.onclick();assert.equal(p.boxes().length,3);
}
{
 // The parts of the order book's picture are cut out of the whole one, its heading and last line stay.
 const made=[];const ctx=vm.createContext({past116:{},document:{createElement:()=>{const c={cuts:[],said:[],getContext:()=>({drawImage:(...a)=>c.cuts.push(a),scale(){},fillText:s=>c.said.push(s)})};made.push(c);return c}},Intl});
 vm.runInContext(file('shared/shot116.js','../js/shot116.js')+'\nglobalThis.api=shot116',ctx);
 const {pieces,trim}=ctx.api,ids=[...pieces].map(p=>p.id),whole=(H,k=2)=>({width:1600*k,height:H*k});
 assert.deepEqual(ids,['score','table','orders']);
 const plain=whole(1096);assert.equal(trim(plain,new Set(ids)),plain,'nothing to leave out');assert.equal(trim(whole(1096),new Set([...ids,'report'])).height,2192);
 const told=whole(1178);assert.equal(trim(told,new Set([...ids,'report'])),told);
 const cuts=(c,...chosen)=>{const out=trim(c,new Set(chosen));assert.equal(out.width,3200);assert.deepEqual(out.said,chosen.includes('score')?[]:['@PhyrexNi']);let y=0;const rows=out.cuts.map(([image,x,from,w,h,x2,to,w2,h2])=>{assert.ok(image===c&&x===0&&x2===0&&w===w2&&h===h2&&to===y);y+=h;return [from/2,(from+h)/2]});assert.equal(out.height,y);return rows};
 assert.deepEqual(cuts(whole(1096),'table'),[[0,80],[194,662],[1052,1096]]);
 assert.deepEqual(cuts(whole(1096),'score','orders'),[[0,80],[80,194],[662,1052],[1052,1096]]);
 // Without the sentence of the AI, and with nothing but that sentence.
 assert.deepEqual(cuts(told,...ids),[[0,80],[80,194],[194,662],[662,1052],[1134,1178]]);
 assert.deepEqual(cuts(told,'report'),[[0,80],[1052,1134],[1134,1178]]);
}
console.log('PASS pick131 list, memory, keyboard, refused storage and the cuts of the order book');
