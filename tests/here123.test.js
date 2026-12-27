import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';

const script=readFileSync(new URL('../js/here123.js',import.meta.url),'utf8'),HOME='https://nisen0808-web.github.io';
// A page whose clock is turned by hand. The service answers as visits123.cjs does.
function open({origin=HOME,webdriver=false,kept=new Map(),at=Date.UTC(2026,11,27,2),blocked=false}={}){
 const p={now:at,sent:[],up:true,kept,tab:'live',looks:null},heard={};
 const document={hidden:false,documentElement:{dataset:{get tab(){return p.tab}}},addEventListener:(e,f)=>{heard[e]=f}};
 const store={getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,v)};
 const answer=body=>({day:new Date(p.now+28800000).toISOString().slice(0,10),seen:body.seen|1<<['live','history','futures'].indexOf(body.tab),stayed:body.stayed});
 const scope={location:{origin},navigator:{webdriver},document,crypto:webcrypto,AbortSignal:{timeout:()=>undefined},Date:Object.assign(function(x){return new Date(x)},{now:()=>p.now}),
  fetch:async(url,o)=>{const body=JSON.parse(o.body);p.sent.push({url,o,body,t:p.now});if(!p.up)throw Error('down');return {ok:true,json:async()=>answer(body)}},
  setInterval:(f,ms)=>{p.look=f;p.every=ms}};
 if(blocked)Object.defineProperty(scope,'localStorage',{get(){throw Error('denied')}});else scope.localStorage=store;
 vm.runInNewContext(script,scope);
 p.pass=async s=>{for(let i=0;i<s/5;i++){p.now+=5000;await p.look()}};
 p.hide=yes=>{document.hidden=yes;heard.visibilitychange()};
 p.times=()=>p.sent.map(x=>(x.t-at)/1000);
 return p;
}

test('only the published page counts, and only for people',()=>{
 assert.equal(open({origin:'http://localhost:8080'}).look,undefined);
 assert.equal(open({webdriver:true}).look,undefined);
 assert.equal(open().every,5000);
});

test('once a minute while in sight, and nothing personal goes out',async()=>{
 const p=open();await p.pass(130);
 assert.deepEqual(p.times(),[5,65,125]);
 const [first,second]=p.sent;
 assert.equal(first.url,'https://btc-spot-minute-sg-0qlf.onrender.com/public-orders/here');
 assert.deepEqual(Object.keys(first.body),['id','day','tab','seen','stayed','open']);
 assert.equal(first.o.credentials,'omit');assert.equal(first.o.referrerPolicy,'no-referrer');assert.equal(first.o.headers,undefined,'no question asked beforehand');
 assert.match(first.body.id,/^[a-z0-9]{12}$/);assert.equal(second.body.id,first.body.id);
 assert.deepEqual([first.body.day,first.body.open,first.body.seen],[null,true,0]);
 assert.deepEqual([second.body.day,second.body.open,second.body.seen],['2026-12-27',false,1]);
});

test('a tab opened for the first time that day is told soon, known ones with the next minute',async()=>{
 const p=open();await p.pass(10);p.tab='futures';await p.pass(10);p.tab='live';await p.pass(55);
 assert.deepEqual(p.times(),[5,15,75]);assert.deepEqual(p.sent.map(x=>x.body.tab),['live','futures','live']);
});

test('leaving is told at once, coming back too',async()=>{
 const p=open();p.hide(true);assert.equal(p.sent.length,0,'left before it was counted');p.hide(false);
 await p.pass(10);p.hide(true);assert.deepEqual(p.sent.at(-1).body,{id:p.sent[0].body.id,bye:true});assert.equal(p.sent.at(-1).o.keepalive,true);
 await p.pass(300);assert.equal(p.sent.length,2,'silent while out of sight');
 p.hide(false);await p.pass(5);assert.equal(p.sent.length,3);assert.equal(p.sent[2].body.open,false);
});

test('a browser that was here before says goodbye although no report got through',async()=>{
 const kept=new Map(),first=open({kept});await first.pass(5);
 const p=open({kept});p.up=false;await p.pass(5);p.hide(true);
 assert.deepEqual(p.sent.at(-1).body,{id:first.sent[0].body.id,bye:true});
});

test('a service that is down is asked once a minute, and the opening is told later',async()=>{
 const p=open();p.up=false;await p.pass(65);p.tab='history';p.hide(true);p.hide(false);await p.pass(30);
 assert.deepEqual(p.sent.filter(x=>!x.body.bye).map(x=>(x.t-p.sent[0].t)/1000),[0,60]);
 p.up=true;await p.pass(60);assert.equal(p.sent.at(-1).body.open,true);await p.pass(60);assert.equal(p.sent.at(-1).body.open,false);
});

test('the name changes every day, the day last counted stays',async()=>{
 const kept=new Map(),p=open({kept,at:Date.UTC(2026,11,27,15,58)});await p.pass(200);
 const names=[...new Set(p.sent.map(x=>x.body.id))];assert.equal(names.length,2);
 const first=p.sent.find(x=>x.body.id===names[1]);assert.equal(first.body.day,'2026-12-27');
 // Tomorrow, in a new window.
 const q=open({kept,at:Date.UTC(2026,11,29,2)});await q.pass(5);
 assert.ok(!names.includes(q.sent[0].body.id));assert.equal(q.sent[0].body.day,'2026-12-28');
 // A note that was tampered with is replaced.
 for(const bad of ['x','null','{"id":"<b>"}']){const r=open({kept:new Map([['here123',bad]])});await r.pass(5);assert.equal(r.sent[0].body.day,null)}
});

test('a browser that keeps nothing is still counted',async()=>{
 const p=open({blocked:true});await p.pass(70);
 assert.equal(p.sent.length,2);assert.equal(p.sent[1].body.id,p.sent[0].body.id);assert.equal(p.sent[1].body.day,'2026-12-27');
});
