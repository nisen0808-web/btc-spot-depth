// A page can stay open for days while the collector moves on. An answer that came in
// one piece and still can't be read is most likely written for a newer page. Asking
// again soon won't change that, and each time it is the whole day. So the page waits
// twice as long after each such answer, and offers to reload.
const FIRST=60000,LONGEST=1800000;
const stuck=new Set();
let bar;

function show(){
 if(!globalThis.document?.body||!bar&&!stuck.size)return;
 if(!bar){
  bar=document.createElement('p');bar.id='newer134';bar.setAttribute('role','status');
  const text=document.createElement('span'),again=document.createElement('button');
  text.textContent='数据换了新格式，这一页打开得比较早，读不了，有些内容已经停止更新。请刷新页面；刷新后还看到这句话，过几分钟再试。';
  again.type='button';again.textContent='刷新页面';again.onclick=()=>location.reload();
  bar.append(text,again);document.body.append(bar);
 }
 bar.hidden=!stuck.size;
}

// One for each address. Questions asked together are one attempt, whatever order their
// answers come in: after the first bad one the others change nothing any more.
export function patience(now=Date.now,changed=show){
 let times=0,until=0,last=-1,serial=0;
 const me={
  wait:()=>Math.max(0,until-now()),
  ask:()=>++serial,
  read(asked){
   if(!times||asked<=last)return;
   times=0;until=0;stuck.delete(me);changed();
  },
  // With a clock that runs behind, a good answer seems to come from the future. That
  // passes by itself, and no newer page would help.
  unread(asked,body){
   if(asked<=last||body?.end>now())return;
   last=serial;until=now()+Math.min(LONGEST,FIRST*2**times++);
   stuck.add(me);changed();
  }
 };
 return me;
}
