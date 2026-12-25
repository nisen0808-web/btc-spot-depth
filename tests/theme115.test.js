import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {make} from '../tools/make-night.mjs';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const pages=['index.html','orders.html','perpetual.html'];

test('the night colours are made from the style sheets as they are now',()=>{
  assert.equal(read('styles/night115.css'),make(),'run node tools/make-night.mjs');
});
test('the theme is set before the first style can be painted, and outranks the others',()=>{
  const page=read('index.html'),links=[...page.matchAll(/<link rel="stylesheet" href="\.\/styles\/([\w-]+)\.css/g)].map(m=>m[1]);
  assert.deepEqual(links.slice(-2),['night115','theme115']);
  const scripts=[...page.matchAll(/<script([^>]*)src="\.\/js\/([\w-]+)\.js/g)];
  assert.equal(scripts[0][2],'theme115');assert.doesNotMatch(scripts[0][1],/defer|async|module/);
  assert.ok(page.indexOf('theme115.js')<page.indexOf('<body'));
  assert.equal(page.split('class="theme115"').length,2);
});
test('one version for every file, so that no page mixes an old copy with a new one',()=>{
  const files=[...pages,...readdirSync(new URL('../js',import.meta.url)).map(f=>'js/'+f)];
  const found=files.flatMap(f=>[...read(f).matchAll(/(?:from |import |import\(|src=|href=)["'](\.[^"']+\.(?:js|css))(\?v=\d+)?["']/g)].map(m=>[f,m[1],m[2]]));
  assert.ok(found.length>60);
  assert.deepEqual([...new Set(found.map(v=>v[2]))].length,1,JSON.stringify(found.filter(v=>v[2]!==found[0][2])));
});
