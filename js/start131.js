// What the alerts take from this page: where the records are and how to get to a tab.
document.addEventListener('DOMContentLoaded',()=>{
 const tab={Orders:'#live',Perp:'#futures'};
 initAlarm131(id=>document.getElementById(id),{
  async ask(what){
   const r=await fetch('https://btc-spot-minute-sg-0qlf.onrender.com/public-orders/'+what,{credentials:'omit',cache:'no-cache',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
   if(!r.ok)throw Error('unavailable');
   return r.json();
  },
  go:name=>document.querySelector('#tabs113 a[href="'+tab[name]+'"]').click(),
  fresh:300000
 });
},{once:true});
