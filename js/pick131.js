// A picture is made of parts, and whoever saves one says which. The button opens the list
// under it. What was left out is remembered in this browser, so a part that is new later
// is in the picture until somebody leaves it out.
const pick131=(()=>{
const SLOT='png131';
function read(){try{const v=JSON.parse(localStorage.getItem(SLOT));return v&&typeof v==='object'?v:{}}catch{return {}}}
function keep(key,ids){try{localStorage.setItem(SLOT,JSON.stringify({...read(),[key]:ids}))}catch{}}
// place: an empty element under the button. items(): [{id,name}]. save(chosen) has a Set of ids.
function init(button,place,key,items,save){
 const add=(p,t,s,css)=>{const n=document.createElement(t);if(s!=null)n.textContent=s;if(css)n.className=css;p.appendChild(n);return n};
 place.classList.add('p131');place.hidden=true;place.setAttribute('role','group');place.setAttribute('aria-label','存哪些内容');
 const show=on=>{place.hidden=!on;button.setAttribute('aria-expanded',String(on))};show(false);
 function open(){
  const old=read()[key],gone=new Set(Array.isArray(old)?old:[]);
  place.replaceChildren();add(place,'b','存哪些内容');
  const list=items().map(({id,name})=>{const label=add(place,'label'),box=add(label,'input');box.type='checkbox';box.checked=!gone.has(id);add(label,'span',name);return {id,box}});
  const act=add(place,'div',null,'p131-act'),all=add(act,'button','全选'),close=add(act,'button','取消'),go=add(act,'button','保存');
  for(const b of [all,close,go])b.type='button';
  const count=()=>{const n=list.filter(x=>x.box.checked).length;go.disabled=!n;all.disabled=n===list.length};
  for(const {box} of list)box.onchange=count;
  all.onclick=()=>{for(const {box} of list)box.checked=true;count()};
  close.onclick=()=>{show(false);button.focus()};
  go.onclick=()=>{
   keep(key,list.filter(x=>!x.box.checked).map(x=>x.id));
   show(false);button.focus();return save(new Set(list.filter(x=>x.box.checked).map(x=>x.id)));
  };
  // Everything left out last time can't be: at least one part was saved.
  if(!list.some(x=>x.box.checked))for(const {box} of list)box.checked=true;
  count();show(true);go.focus();
 }
 button.onclick=()=>{if(place.hidden)open();else show(false)};
 place.onkeydown=e=>{if(e.key==='Escape'){show(false);button.focus()}};
}
return {init};
})();
