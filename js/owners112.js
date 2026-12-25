// The open orders of a few Hyperliquid addresses, straight from the exchange.
// It sends them about every five seconds and allows ten addresses per visitor.
// The collector finds the addresses, but gets to each only once in a while.
function owners112(change){
 const URL='wss://api.hyperliquid.xyz/ws',MOST=10,QUIET=25000;
 let socket=null,ready=false,due=0,errors=0,seen=0,wanted=new Set(),asked=new Set();
 const held=new Map();
 const send=x=>{try{socket.send(JSON.stringify(x))}catch{hang()}};
 function hang(){
  const s=socket;socket=null;ready=false;asked=new Set();held.clear();
  due=Date.now()+Math.min(120000,3000*2**Math.min(6,errors++));
  try{s?.close()}catch{}
 }
 function sync(){
  if(!ready)return;
  const say=(method,user)=>{for(const type of ['openOrders','clearinghouseState'])if(ready)send({method,subscription:{type,user}})};
  for(const u of asked)if(!wanted.has(u)){asked.delete(u);held.delete(u);say('unsubscribe',u)}
  for(const u of wanted)if(!asked.has(u)){asked.add(u);say('subscribe',u)}
 }
 function tick(){
  const now=Date.now();
  if(!wanted.size){if(socket){hang();due=errors=0}return}
  if(socket&&now-seen>QUIET)hang();
  if(socket||now<due)return;
  seen=now;
  const s=socket=new WebSocket(URL);
  s.onopen=()=>{if(s===socket){ready=true;sync()}};
  s.onclose=s.onerror=()=>{if(s===socket)hang()};
  s.onmessage=e=>{
   if(s!==socket)return;
   try{
    if(typeof e.data!=='string'||e.data.length>8000000)return hang();
    const {channel,data:d}=JSON.parse(e.data),user=d?.user;
    if(channel!=='openOrders'&&channel!=='clearinghouseState'||!asked.has(user))return;
    const part=channel==='openOrders'?{rows:whales112.parseOrders(d.orders)}:{position:whales112.parsePosition(d.clearinghouseState)};
    if(Object.values(part)[0]===null)return hang();
    seen=Date.now();errors=0;
    held.set(user,{...held.get(user),...part,at:seen});change();
   }catch{hang()}
  };
 }
 return {tick,watch(list){wanted=new Set(list.slice(0,MOST));sync();tick()},
  read(user){const h=held.get(user);return h?.rows&&h.position&&Date.now()-h.at<QUIET?h:null}};
}
