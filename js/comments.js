(()=>{
 'use strict';
 const byId=id=>document.getElementById(id);
 const button=byId('loadComments'),status=byId('threadStatus'),list=byId('commentsList');
 const thread=byId('writeComment').href.split('#')[0];
 const endpoint='https://api.github.com/repos/nisen0808-web/btc-spot-depth/issues/1/comments';
 let busy=false,loaded=false;
 function entry(m){
  if(!Number.isSafeInteger(m.id)||m.id<1||typeof m.body!=='string')throw Error('comment');
  const row=document.createElement('article'),meta=document.createElement('div');
  meta.className='threadHead';
  const author=document.createElement('b'),time=document.createElement('time'),body=document.createElement('p');
  author.textContent=m.user?.login?'@'+m.user.login:'已注销用户';
  if(m.user?.id===250879059)author.textContent+=' · 作者';
  const instant=Date.parse(m.created_at);
  if(Number.isFinite(instant)){
   time.dateTime=new Date(instant).toISOString();
   time.textContent=new Date(instant+28800000).toISOString().slice(0,16).replace('T',' ')+' GMT+8';
  }
  const reply=document.createElement('a');
  reply.href=thread+'#issuecomment-'+m.id;
  reply.target='_blank';reply.rel='noopener noreferrer';reply.textContent='查看并回复 ↗';
  meta.append(author,time,reply);
  body.dir='auto';body.textContent=m.body.length>900?m.body.slice(0,900)+'…':m.body;
  row.append(meta,body);
  return row;
 }
 async function page(n,signal){
  const res=await fetch(endpoint+'?per_page=10&page='+n,{
   method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal
  });
  if(!res.ok)throw Error([403,429].includes(res.status)?'rate':'unavailable');
  const data=await res.json();
  if(!Array.isArray(data)||data.length>10)throw Error('invalid');
  const links=res.headers.get('Link')||'';
  const end=links.match(/<([^>]+)>;\s*rel="last"/);
  const last=end?Number(new URL(end[1]).searchParams.get('page')):n;
  if(!Number.isSafeInteger(last)||last<n||(!end&&links.includes('rel="next"')))throw Error('invalid');
  return {data,last};
 }
 async function read(){
  if(busy)return;
  busy=true;button.disabled=true;status.textContent='正在读取公开留言…';
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
  try{
   const first=await page(1,ctrl.signal),last=first.last;
   let recent=first.data;
   if(last>1){
    const finalPage=await page(last,ctrl.signal);
    if(!finalPage.data.length||finalPage.last!==last)throw Error('changed');
    recent=finalPage.data;
    if(recent.length<10){
     const prev=last===2?first:await page(last-1,ctrl.signal);
     if(prev.last!==last)throw Error('changed');
     recent=prev.data.concat(recent);
    }
   }
   const items=Array.from(new Map(recent.map(m=>[m.id,m])).values()).slice(-10).reverse();
   list.replaceChildren(...items.map(entry));
   status.textContent=items.length?'最近 '+items.length+' 条 · 最新在前':'还没有留言，欢迎留下第一条。';
   button.textContent='刷新留言';loaded=true;
  }catch(e){
   status.textContent=(loaded?'未刷新，保留上次结果。':'')+(e.message==='rate'?'GitHub 暂时限制了读取次数。':'暂时无法读取留言。')+'可点「全部留言」查看。';
   button.textContent='重新读取';
  }finally{
   clearTimeout(timer);button.disabled=false;busy=false;
  }
 }
 button.onclick=read;
 byId('toComments').onclick=()=>{if(!loaded)read()};
})();
