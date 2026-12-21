'use strict';
initFast86(document.getElementById('perps'),60,async count=>{
 const response=await fetch('https://btc-spot-minute-sg-0qlf.onrender.com/public-minute/perps?count='+count,{credentials:'omit',redirect:'error',cache:'no-cache',signal:AbortSignal.timeout(18000)});
 if(!response.ok)throw Error('minute unavailable');
 return response.json();
});
