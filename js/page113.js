// Puts the one page together. The live book above runs by itself and comes first.
// The minute history and the futures below it are read once they come into sight,
// and stop updating as soon as they are out of it.
import './comments.js?v=86';
import {perps113} from './perps113.js?v=113';
import {startDay} from './day110.js?v=113';
import {requestedMinute106} from './link106.js?v=113';

const el=id=>document.getElementById(id);
const near={history:false,futures:false},part={};
let past=null,futures=null;

const load={
 history:()=>import('./main.js?v=113').then(module=>{
  past=module;module.watch(()=>near.history);
  return module.mounted;
 }).catch(()=>{
  // A module that failed once is not asked for again by every browser.
  el('loadingText').textContent='历史挂单没有载入成功。';
  const again=el('retry');again.hidden=false;again.textContent='刷新页面重试';again.onclick=()=>location.reload();
 }),
 futures:()=>{futures=globalThis.initFast86(el('perps'),60,n=>perps113().read(n),()=>near.futures)}
};
const open=id=>part[id]??=Promise.resolve(load[id]());

// The bar with the links covers the top. A part that only reaches under it is not
// in sight, so that going to the futures does not read the history above them.
const seen=new IntersectionObserver(entries=>{
 for(const {target:{id},isIntersecting} of entries){
  const came=isIntersecting&&!near[id];
  near[id]=isIntersecting;
  if(!came)continue;
  if(!part[id])open(id);
  else if(id==='history')past?.wake();
  else futures?.wake();
 }
},{rootMargin:'-80px 0px 400px 0px'});

// Whatever is above a reader may still grow. Browsers without scroll anchoring
// would push the page away under them.
function steady(node){
 if(CSS.supports('overflow-anchor','auto'))return;
 let tall=node.offsetHeight;
 new ResizeObserver(()=>{
  const more=node.offsetHeight-tall;tall+=more;
  if(more&&node.getBoundingClientRect().bottom-more<innerHeight/2)scrollBy(0,more);
 }).observe(node);
}

// Goes to one place on the page: opens what it is folded into, reads the part it
// belongs to, and stays on it while that part fills up, unless the reader moves.
let release=()=>{};
function aim(id){
 const node=el(id);
 if(!node)return;
 for(let box=node.closest('details');box;box=box.parentElement.closest('details'))box.open=true;
 const home=node.closest('#history,#futures'),ready=home?open(home.id):null;
 const go=()=>(node.getClientRects().length?node:home??node).scrollIntoView({block:'start'});
 release();
 const size=new ResizeObserver(go),moves=['wheel','touchstart','pointerdown','keydown'];
 const stop=()=>{size.disconnect();for(const e of moves)removeEventListener(e,stop)};
 release=stop;
 go();size.observe(document.body);
 for(const e of moves)addEventListener(e,stop,{passive:true});
 Promise.resolve(ready).then(()=>setTimeout(stop,1200));
}

document.addEventListener('click',e=>{
 const link=e.target.closest?.('a[href]');
 if(!link?.hash||link.target||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 if(link.origin!==location.origin||link.pathname!==location.pathname)return;
 e.preventDefault();
 const id=link.hash.slice(1),at=requestedMinute106(link.search),step=new URLSearchParams(link.search).get('step');
 // A part that is not there yet reads the minute from the address.
 history.pushState(null,'',link.href);
 if(at!=null&&id==='history')past?.goto(at);
 if(at!=null&&id==='futures')futures?.at(at,step);
 aim(id);
});

const tabs=[...document.querySelectorAll('#tabs113 a')],shown=new Set();
const where=new IntersectionObserver(entries=>{
 for(const {target,isIntersecting} of entries)shown[isIntersecting?'add':'delete'](target.id);
 const now=tabs.findLast(a=>shown.has(a.hash.slice(1)));
 for(const a of tabs)a===now?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current');
},{rootMargin:'-20% 0px -75% 0px'});
for(const a of tabs)where.observe(el(a.hash.slice(1)));
for(const id in near)seen.observe(el(id));
steady(el('live'));steady(el('history'));

const asked=requestedMinute106();
if(location.hash)aim(location.hash.slice(1));
else if(asked!=null)aim('history');
// A phone shows the first sentence only, so that the live book is not far away.
el('dayMore').open=innerWidth>820;
// The live book connects first.
setTimeout(()=>startDay(perps113()),500);
