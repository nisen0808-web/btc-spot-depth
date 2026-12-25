// Writes styles/night115.css from the style sheets that index.html names, in their
// order there. Run it after every change of a style: node tools/make-night.mjs
// With --check it only says whether the file is up to date.
import {readFileSync,writeFileSync} from 'node:fs';
import {nightOf,nightSheet} from './night115.mjs';

const at=file=>new URL('../'+file,import.meta.url),read=file=>readFileSync(at(file),'utf8');
const own=/^styles\/(?:night115|theme115)\.css$/;
export function make(){
 const night=nightOf(at('js/theme115.js'));
 const sheets=[...read('index.html').matchAll(/<link rel="stylesheet" href="\.\/(styles\/[\w-]+\.css)/g)].map(m=>m[1]).filter(file=>!own.test(file));
 return '/* Made by tools/make-night.mjs. Change the other sheets, not this one. */\n'+
  sheets.map(file=>nightSheet(read(file),night)).join('\n')+'\n';
}
if(process.argv[1]===new URL(import.meta.url).pathname){
 const css=make();
 if(process.argv[2]!=='--check'){writeFileSync(at('styles/night115.css'),css);console.log('Written',css.length)}
 else if(read('styles/night115.css')!==css){console.error('styles/night115.css is out of date');process.exitCode=1}
}
