// What the service does with a closed hour (pack() in its public-ten.cjs), for tests.
export function pack({rows,start,...q}){
 const column=pick=>{
  let last=0;
  return rows.map(r=>{
   const v=r[3]?pick(r[3]):null;
   if(v===null)return null;
   const n=Math.round(v*100),d=n-last;last=n;return d;
  });
 };
 const books=q.venues.map((_,i)=>{
  const prices=[...new Set(rows.flatMap(r=>r[3]?.[i][3].map(l=>l[0])??[]))].sort((a,b)=>a-b);
  return [...[0,1,2].map(k=>column(b=>b[i][k])),
   prices.map(p=>[p,...[1,2].map(k=>column(b=>b[i][3].find(l=>l[0]===p)?.[k]??null))]),
   [0,1,2,3].map(c=>[rows.map(r=>r[3]?.[i][4][c]?.[0]??null),...[1,2].map(k=>column(b=>b[i][4][c]?.[k]??null))])];
 });
 return {...q,start,counts:rows.map(r=>r[1]),books};
}
// An hour in which nothing was recorded.
export function quiet(url){
 const start=Number(new URL(url).searchParams.get('hour')),interval=60000;
 return pack({version:1,interval,step:500,venues:['binance','coinbase','okx','bybit','kraken','upbit'],start,end:start+3600000,
  rows:Array.from({length:60},(_,i)=>[start+i*interval,0,null,null])});
}
