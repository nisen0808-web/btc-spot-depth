// Day and night. Loaded first in the page, so the right colours are there before
// anything is drawn. A first visit follows the system, a choice is remembered.
//
// The night colours are the day colours with their lightness turned over and the hue
// kept: white becomes the dark ground, ink becomes light, and what stood out as the
// darkest on white stands out as the brightest on black. night115.css is made from the
// other style sheets with the same rule, see night115.mjs. Pictures for saving are
// drawn on canvases of their own and stay as they are by day.
globalThis.theme115=(()=>{
 const root=document.documentElement,system=matchMedia('(prefers-color-scheme: dark)'),slot='theme115';
 const kept=()=>{try{const v=localStorage.getItem(slot);return v==='dark'||v==='light'?v:null}catch{return null}};
 let choice=kept(),dark=false,plain=0;
 const known=new Map(),heard=new Set();

 const linear=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4;
 const coded=v=>v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055;
 // OKLab, after Björn Ottosson.
 function lab(rgb){
  const [r,g,b]=rgb.map(linear);
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];
 }
 function back(L,a,b){
  const l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3;
  return [4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s];
 }
 function turned(rgb){
  let [L,a,b]=lab(rgb);
  // The middle comes out a little lighter, for texts in the colour of a line or a side.
  const to=1.155-.965*L+.035*Math.max(0,1-((L-.55)/.45)**2);
  // Grounds get a touch of blue, so that white and the pale greys stay one family.
  b-=.011*Math.min(1,Math.max(0,(L-.9)/.06));
  // Strong colours look duller on black than on white, so they are made a little stronger.
  const full=1+2*Math.min(.1,Math.hypot(a,b));a*=full;b*=full;
  // The colour is taken back only as far as a screen can show it at the new lightness.
  let low=0,high=1,out=back(to,a,b);
  if(out.some(v=>v<-.0005||v>1.0005)){
   for(let i=0;i<12;i++){
    const k=(low+high)/2;
    if(back(to,a*k,b*k).some(v=>v<0||v>1))high=k;else low=k;
   }
   out=back(to,a*low,b*low);
  }
  return out.map(v=>Math.round(255*coded(Math.min(1,Math.max(0,v)))));
 }
 function read(text){
  if(text==='white')return [255,255,255,null];
  if(text==='black')return [0,0,0,null];
  if(text[0]==='#'){
   const h=text.length<6?[...text.slice(1)].map(v=>v+v).join(''):text.slice(1);
   if(h.length!==6&&h.length!==8)return null;
   const v=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16));
   return [...v,h.length===8?String(Math.round(1000*parseInt(h.slice(6),16)/255)/1000):null];
  }
  const v=text.slice(text.indexOf('(')+1,-1).split(/[\s,/]+/).filter(Boolean);
  return v.length<3||v.slice(0,3).some(n=>!Number.isFinite(+n))?null:[+v[0],+v[1],+v[2],v[3]??null];
 }
 function one(text){
  const old=known.get(text);
  if(old)return old;
  const v=read(text.toLowerCase());
  if(!v)return text;
  const [r,g,b]=turned(v.slice(0,3));
  const out=v[3]==null?'#'+[r,g,b].map(n=>n.toString(16).padStart(2,'0')).join(''):`rgba(${r},${g},${b},${v[3]})`;
  if(known.size>5000)known.clear();
  known.set(text,out);
  return out;
 }
 // Every colour in a text: a single one, a gradient or a piece of SVG.
 const night=text=>known.get(text)??String(text).replace(/#[0-9a-f]{3,8}\b|rgba?\([\d\s.,/%]+\)|(?<![\w-])(?:white|black)(?![\w-])/gi,one);

 function show(){
  const now=choice?choice==='dark':system.matches,changed=now!==dark;
  dark=now;root.dataset.theme=dark?'dark':'light';
  if(changed)for(const draw of heard)try{draw(dark)}catch(error){console.error(error)}
 }
 // A drawing surface on the page takes the colours of the day and shows those of the
 // hour. What is dark by day as well, such as a heat map, sets .plain while it is drawn.
 function pen(canvas){
  const g=canvas.getContext('2d');
  if(!g||Object.hasOwn(g,'plain'))return g;
  g.plain=false;
  for(const name of ['fillStyle','strokeStyle']){
   const own=Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype,name);
   Object.defineProperty(g,name,{configurable:true,get(){return own.get.call(g)},
    set(v){own.set.call(g,dark&&!plain&&!g.plain&&typeof v==='string'?night(v):v)}});
  }
  return g;
 }
 system.addEventListener('change',show);
 addEventListener('storage',e=>{if(e.key===slot){choice=kept();show()}});
 document.addEventListener('click',e=>{
  if(!e.target.closest?.('.theme115'))return;
  choice=dark?'light':'dark';
  try{localStorage.setItem(slot,choice)}catch{}
  show();
 });
 show();
 return {
  get dark(){return dark},
  night,pen,
  // The colours of the hour for a style or a piece of SVG set by a script.
  now:text=>dark&&!plain?night(text):text,
  word:(day,atNight)=>dark&&!plain?atNight:day,
  // Draws by day whatever the hour, for a picture that is taken from the page.
  day(draw){plain++;try{return draw()}finally{plain--}},
  on(draw){heard.add(draw);return()=>heard.delete(draw)}
 };
})();
