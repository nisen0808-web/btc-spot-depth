// Tells the site's own service once a minute that the page is in sight, so that it can
// count how many people use it. What goes out is a random name that changes every day,
// the day this browser was last counted, and which tabs it has seen since. The service
// answers with the new state of that note, and keeps totals only.
const here123=(()=>{
const URL='https://btc-spot-minute-sg-0qlf.onrender.com/public-orders/here',SLOT='here123',EVERY=60000,LOOK=5000,TABS=['live','history','futures'];
const today=now=>new Date(now+28800000).toISOString().slice(0,10),isDay=x=>/^\d{4}-\d\d-\d\d$/.test(x);
const name=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>(x%36).toString(36)).join('');
function clean(v){
 const ok=/^[a-z0-9]{12}$/.test(v?.id)&&isDay(v.born)&&(v.day===null||isDay(v.day))&&Number.isInteger(v.seen)&&v.seen>=0&&v.seen<8&&typeof v.stayed==='boolean';
 return ok?{id:v.id,born:v.born,day:v.day,seen:v.seen,stayed:v.stayed}:null;
}
function start({clock=Date.now}={}){
 const root=document.documentElement;
 // Without a store the page still counts, but as somebody new each time.
 let own=null,sent=0,open=true,away=true,busy=false,failed=false;
 const keep=v=>{own=v;try{localStorage.setItem(SLOT,JSON.stringify(v))}catch{}return v};
 // Other windows of this browser write to the same note.
 function note(day){
  let v=own;
  try{v=clean(JSON.parse(localStorage.getItem(SLOT)))??own}catch{}
  return v?.born===day?own=v:keep({day:null,seen:0,stayed:false,...v,id:name(),born:day});
 }
 const post=(body,more)=>fetch(URL,{method:'POST',body:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',...more});
 async function tick(){
  const now=clock(),tab=root.dataset.tab,i=TABS.indexOf(tab);
  if(busy||document.hidden||i<0||now-sent<LOOK)return;
  const {id,born,day,seen,stayed}=note(today(now));
  // At once when somebody comes back or opens a tab that is not counted yet.
  if(now-sent<EVERY&&(failed||!away&&(day!==born||seen&1<<i)))return;
  busy=failed=true;sent=now;away=false;
  try{
   const r=await post({id,day,tab,seen,stayed,open},{signal:AbortSignal.timeout(10000)});
   const v=r.ok?clean({...await r.json(),id,born}):null;
   if(v){keep(v);open=failed=false}
  }catch{}finally{busy=false}
 }
 // Out of sight is out of the count, without waiting for the minute to pass.
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden||away)return;
  away=true;post({id:own.id,bye:true},{keepalive:true}).catch(()=>{});
 });
 setInterval(tick,LOOK);
}
return {start,clean};
})();
// Copies of the page and automatic browsers are not visitors.
if(location.origin==='https://nisen0808-web.github.io'&&!navigator.webdriver)here123.start();
