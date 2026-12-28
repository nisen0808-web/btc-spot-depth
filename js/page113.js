// Puts the page together: three tabs under one address, and a footer for all.
// The live book runs from the start and is never taken apart, whichever tab is in
// front, because trades missed in between can't be had again. The minute history
// and the futures are read the first time their tab is opened, and only update
// while it is.
import './comments.js?v=139';
import {perps113} from './perps113.js?v=139';
import {startDay} from './day110.js?v=139';
import {requestedMinute106} from './link106.js?v=139';

const el=id=>document.getElementById(id),root=document.documentElement;
const names=['live','history','futures'],bar=el('tabs113'),links=[...bar.querySelectorAll('a')],part={};
let past=null,futures=null,day=null;

const load={
 live:()=>{},
 history:()=>{
  // Holdings and liquidations of the day are a megabyte that the first tab can do without.
  today().perps(perps113());
  return import('./main.js?v=139').then(module=>{
   past=module;module.watch(()=>root.dataset.tab==='history');
   return module.mounted;
  }).catch(()=>{
   // A module that failed once is not asked for again by every browser.
   el('loadingText').textContent='历史挂单没有载入成功。';
   const again=el('retry');again.hidden=false;again.textContent='刷新页面重试';again.onclick=()=>location.reload();
  });
 },
 futures:()=>{
  const near={near:()=>root.dataset.tab==='futures'&&!document.hidden};
  const above=levels129.init(el('levels129'),()=>ask('https://btc-spot-minute-sg-0qlf.onrender.com/public-orders/levels'),near);
  const below=liqs129.init(el('liqs129'),()=>ask('https://btc-spot-minute-sg-0qlf.onrender.com/public-minute/day'),near);
  futures=globalThis.initFast86(el('perps'),60,n=>perps113().read(n),()=>root.dataset.tab==='futures',
   ()=>({levels:above.picture(),day:below.picture()}));
 }
};
// Two answers of the collector that are the same for everybody: real positions by the
// price of their liquidation, and what was liquidated in the last day.
async function ask(url){
 const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('answer '+r.status);
 return r.json();
}
const today=()=>day??=startDay();

// Brings a tab to the front. The others keep their size and their place out of
// sight (see page113.css), so nothing in them has to be measured or found again.
function show(id){
 root.dataset.tab=id;
 for(const name of names)el(name).inert=name!==id;
 for(const a of links)a.hash==='#'+id?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');
 if(part[id]){if(id==='history')past?.wake();if(id==='futures')futures?.wake()}
 return part[id]??=Promise.resolve(load[id]());
}
const holds=id=>names.find(name=>el(name).contains(el(id)));

// Whatever is above a reader may still grow. Browsers without scroll anchoring
// would push the page away under them.
function steady(node){
 if(CSS.supports('overflow-anchor','auto'))return;
 let tall=node.offsetHeight;
 new ResizeObserver(()=>{
  const more=node.offsetHeight-tall;tall+=more;
  if(more&&!held&&!node.closest('[inert]')&&node.getBoundingClientRect().bottom-more<innerHeight/2)scrollBy(0,more);
 }).observe(node);
}

// Stays on one place while the tab around it fills up, unless the reader moves.
let release=()=>{},held=false;
function hold(go,ready){
 release();held=true;
 const size=new ResizeObserver(go),moves=['wheel','touchstart','pointerdown','keydown'];
 const stop=release=()=>{held=false;size.disconnect();for(const e of moves)removeEventListener(e,stop)};
 go();size.observe(document.body);
 for(const e of moves)addEventListener(e,stop,{passive:true});
 ready.then(()=>setTimeout(()=>{if(release===stop)stop()},3000));
}
// Goes to the start of a tab, or to a place inside one and opens what it is folded into.
function aim(id){
 const node=el(id),home=node&&holds(id),ready=show(home??root.dataset.tab);
 if(!node)return;
 if(id===home){release();return top()}
 for(let box=node.closest('details');box;box=box.parentElement.closest('details'))box.open=true;
 hold(()=>(node.getClientRects().length?node:el(home)).scrollIntoView({block:'start'}),ready);
}
// The start of a tab, right below the bar. A page that is not scrolled that far stays.
const top=()=>{const head=bar.parentElement;scrollTo(0,Math.min(scrollY,el('parts113').offsetTop-head.offsetHeight-parseFloat(getComputedStyle(head).top)))};

// Each step back or forward, and each tab, returns to where the reader was. The
// browser can't do this alone, because the tabs differ in height.
history.scrollRestoration='manual';
let places={},entry=history.state?.k;
const mark=tab=>({k:entry=fresh(),tab});
const kept='places113',last={},fresh=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const resume=(y,tab)=>hold(()=>scrollTo(0,y),show(tab));
const keep=()=>{places[entry]=last[root.dataset.tab]=Math.round(scrollY)};
try{places=JSON.parse(sessionStorage.getItem(kept))??{}}catch{}
addEventListener('pagehide',()=>{keep();try{sessionStorage.setItem(kept,JSON.stringify(Object.fromEntries(Object.entries(places).slice(-40))))}catch{}});
addEventListener('popstate',e=>{
 keep();
 entry=e.state?.k;
 if(places[entry]!=null)return resume(places[entry],e.state.tab);
 // Somebody typed another place into the address.
 aim(location.hash.slice(1)||'live');
 history.replaceState(mark(root.dataset.tab),'');
});

document.addEventListener('click',e=>{
 const link=e.target.closest?.('a[href]');
 if(!link?.hash||link.target||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 if(link.origin!==location.origin||link.pathname!==location.pathname)return;
 e.preventDefault();
 const id=link.hash.slice(1),before=root.dataset.tab;
 // Only a link made for one minute changes the minute. The bar just turns the page.
 const at=link.getAttribute('href')[0]==='#'?null:requestedMinute106(link.search),step=new URLSearchParams(link.search).get('step');
 keep();
 // A part that is not there yet reads the minute from the address.
 history.pushState(mark(holds(id)??before),'',link.href);
 if(at!=null&&id==='history')past?.goto(at);
 if(at!=null&&id==='futures')futures?.at(at,step);
 aim(id);
 if(bar.contains(link)&&id!==before&&last[id]!=null)resume(last[id],id);
});

// Reloaded, or back from another site.
if(places[entry]!=null)resume(places[entry],history.state.tab);
else{aim(location.hash.slice(1)||root.dataset.tab);history.replaceState(mark(root.dataset.tab),'')}
steady(el('o112Body'));steady(el('day110'));
// A phone shows the first sentence only, so that the charts are not far away.
el('dayMore').open=innerWidth>820;
// The live book connects first.
setTimeout(today,500);
