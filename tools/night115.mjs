// Makes the night colours of a style sheet: every rule that says something about
// colours is repeated for the dark theme with the colours turned over. A rule that
// takes a colour away (border:0, background:none) is repeated as well, so that the
// rules stand in the same order of precedence as by day.
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const dark=':root[data-theme=dark]';
const about=/^(?:--[\w-]+|color|background(?:-color|-image)?|background-(?:size|position|repeat|clip)|border(?!-(?:radius|collapse|spacing|top-(?:left|right)-radius|bottom-(?:left|right)-radius))[\w-]*|outline[\w-]*|fill|stroke|accent-color|caret-color|text-decoration(?:-color)?|box-shadow|text-shadow|scrollbar-color)$/;
const colour=/#[0-9a-f]{3,8}\b|rgba?\(|\b(?:white|black|transparent|currentcolor|none)\b/i;

// The rule itself lives in the page's theme module.
export function nightOf(file){
 const context={document:{documentElement:{dataset:{}},addEventListener(){}},
  matchMedia:()=>({matches:false,addEventListener(){}}),addEventListener(){},localStorage:{getItem:()=>null}};
 context.globalThis=context;
 runInNewContext(readFileSync(file,'utf8'),context);
 return context.theme115.night;
}

// Top level parts of a text: split at a character outside of brackets and quotes.
function parts(text,at){
 const out=[];let depth=0,quote='',from=0;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quote){if(c===quote&&text[i-1]!=='\\')quote='';continue}
  if(c==='"'||c==="'")quote=c;
  else if(c==='('||c==='[')depth++;
  else if(c===')'||c===']')depth--;
  else if(c===at&&!depth){out.push(text.slice(from,i));from=i+1}
 }
 return [...out,text.slice(from)].map(v=>v.trim()).filter(Boolean);
}
function blocks(css){
 const out=[];let i=0;
 while(i<css.length){
  const open=css.indexOf('{',i);if(open<0)break;
  const head=css.slice(i,open).trim();
  let depth=1,j=open+1;
  while(depth&&j<css.length){if(css[j]==='{')depth++;if(css[j]==='}')depth--;j++}
  if(depth)throw Error('Unclosed rule '+head.slice(0,60));
  out.push([head,css.slice(open+1,j-1)]);i=j;
 }
 return out;
}
function put(selector){
 if(/^:root\b/.test(selector))return selector.replace(':root',dark);
 if(/^html\b/.test(selector))return selector.replace('html','html[data-theme=dark]');
 return dark+' '+selector;
}
// A soft shadow stays dark, deeper than by day. One with hard edges is a line or a
// ring and changes like a border.
function shadow(text,night){
 const lengths=text.replace(/#[0-9a-f]+|rgba?\([^)]*\)|var\([^)]*\)|inset/gi,'').trim().split(/\s+/);
 return parseFloat(lengths[2]||0)?text.replace(/#[0-9a-f]+\b|rgba?\([^)]*\)/gi,'#00000080'):night(text);
}
export function nightSheet(css,night){
 return blocks(css.replace(/\/\*[\s\S]*?\*\//g,'')).map(([head,body])=>{
  if(/^@(?:media|container|supports)/.test(head)){
   const inside=nightSheet(body,night);
   return inside&&head+'{\n'+inside+'\n}';
  }
  if(head.startsWith('@'))return '';
  if(body.includes('{')){
   if(/:[^;{}]*(?:#[0-9a-f]{3,8}\b|rgba?\(|var\(--)/i.test(body))throw Error('Colours in a nested rule under '+head);
   return '';
  }
  const said=parts(body,';').map(text=>{
   const k=text.indexOf(':'),name=text.slice(0,k).trim(),value=text.slice(k+1).trim();
   if(!about.test(name)||name.startsWith('--')&&!colour.test(value))return '';
   return name+':'+(name.endsWith('shadow')?parts(value,',').map(v=>shadow(v,night)).join(','):night(value));
  }).filter(Boolean);
  return said.length?parts(head,',').map(put).join(',')+'{'+said.join(';')+'}':'';
 }).filter(Boolean).join('\n');
}
