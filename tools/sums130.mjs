// Adds to js/dates130.js what the price, the orders and the futures did after each release
// that is over, so that the page need not fetch the minutes of all of them to show one
// table. Run it once a release is a few hours old, after its figures are entered:
//   node tools/sums130.mjs
import {readFileSync,writeFileSync} from 'node:fs';
import vm from 'node:vm';

const at=file=>new URL('../js/'+file,import.meta.url),read=file=>readFileSync(at(file),'utf8');
const {E,dates}=vm.runInNewContext(read('events130.js')+read('dates130.js')+';({E:events130,dates:dates130})',{Intl});
const get=async(url,headers={})=>{const r=await fetch(url,{headers,signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error(r.status+' '+url);return r.json()};
// Six digits are more than the page shows.
const short=x=>x===null?null:Math.abs(x)>=1000?Math.round(x):+x.toPrecision(5);
for(const e of E.calendar(dates.events)){
 const mine=dates.events.find(x=>x.id===e.id);
 if(mine.s||Date.now()<e.t+3*E.H)continue;
 const candles=await get('https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=240&startTime='+(e.t-2*E.H));
 if(candles.length!==240||candles.some((c,i)=>c[0]!==e.t-2*E.H+i*E.MIN))throw Error('candles of '+e.id);
 let x=null;
 if(e.t>=E.SINCE){
  x=E.read(await get('https://btc-spot-minute-sg-0qlf.onrender.com/public-minute/event?t='+e.t,{origin:'https://nisen0808-web.github.io'}),e.t);
  if(!x.done)continue;
 }
 const r=E.priced(E.record(e.t,x),candles);
 mine.s=Object.fromEntries([10,30,60,120].map(m=>[m,E.row(E.compare(r,m)).map(short)]));
 console.log(e.id,JSON.stringify(mine.s[60]));
}
const text=read('dates130.js');
writeFileSync(at('dates130.js'),text.slice(0,text.indexOf('const dates130='))+'const dates130={"checked":'+JSON.stringify(dates.checked)+',"events":[\n'+dates.events.map(e=>JSON.stringify(e)).join(',\n')+'\n]};\n');
