import {NAMES,local,num,usd,spanLabel} from './format.js?v=86';
import {breadth,pressureZone,rankValue,band,samePriceChange} from './metrics.js?v=107';

const label=p=>usd(p)+' 至 '+usd(p+500)+' 美元';
const money=v=>Math.abs(v)<10000?num(v)+' 美元':num(v/10000)+' 万美元';
const change=n=>Math.abs(n)<.01?'不变':(n>0?'增加 ':'减少 ')+money(Math.abs(n));
const valid=Number.isFinite;
const scoreText=n=>valid(n)?n.toFixed(1)+'%':'缺测';

// Never use an individual venue outside the common six-market depth.
function votes(row){
 const all=breadth(row),{near,list,counted}=all;
 if(!valid(near.score)||!valid(all.spread))return null;
 if(!list.every(v=>valid(v.score)&&Math.abs(v.span-near.span)<1e-8))return null;
 const top=k=>list.filter(v=>v[k]===Math.max(...list.map(m=>m[k]))&&v[k]>0).map(v=>v.name).join('、')||'无';
 return {...all,
  opposite:counted.filter(v=>(v.score-50)*(near.score-50)<0).map(v=>v.name),
  topBuy:top('buy'),topSell:top('sell')};
}

function wall(row,prior,lows,side){
 const peak=pressureZone(row,side,1,lows);
 if(!peak)return null;
 const p=peak.peak,parts=row.markets.map(m=>band(m,p));
 const full=parts.filter(v=>v?.full).length,partial=parts.filter(v=>v&&!v.full).length;
 let common=null;
 for(const k of lows){
  const v=rankValue(row,k,side,'all');
  if(v&&!v.partial&&v.value>(common?.amount??0))common={p:k,amount:v.value};
 }
 const old=prior&&pressureZone(prior,side,1,lows);
 const w={p,amount:peak.amount,full,partial,common,old:old?.peak,move:'缺对照时段'};
 if(!old)return w;
 const delta=k=>samePriceChange(row,prior,k,side,'all',true);
 const a=delta(old.peak),b=delta(p);
 const dist=p-old.peak;
 w.shift=dist;
 const nearer=Math.abs(row.mid-p-250)<Math.abs(prior.mid-old.peak-250);
 const shifted=dist===0?'位置不变':(dist>0?'上移 ':'下移 ')+usd(Math.abs(dist))+' 美元';
 const direction=shifted+'，档中心距现价'+(Math.abs(row.mid-p-250)===Math.abs(prior.mid-old.peak-250)?'不变':nearer?'更近':'更远');
 // A change in the set of contributing venues can look like a migration.
 if(!a||!b||a.partial||b.partial){
  w.move=direction+'。两期未完整覆盖，暂不判断资金迁移';
  return w;
 }
 w.move=direction+'。'+(!dist?'同档'+change(a.delta):
  '原档'+change(a.delta)+'，新档'+change(b.delta)+(a.delta<=-.01&&b.delta>=.01?'，符合挂单迁移特征':'，仅排名变化'));
 return w;
}

export function briefModel106({rows,lows,idx,span}){
 const row=rows[idx],at=s=>rows.find(r=>r.t===row.t-s);
 const now=votes(row),prev=votes(at(3600));
 // A different set of counted venues would show up as a change in spread.
 const delta=now&&prev&&now.thin.join()===prev.thin.join()&&Math.abs(now.near.span-prev.near.span)<1e-8?now.spread-prev.spread:null;
 const prior=at(Math.round(span*3600));
 return {now,delta,walls:[0,2].map(side=>wall(row,prior,lows,side))};
}

export function renderBrief106(cfg){
 const get=id=>document.getElementById(id);
 const root=get('brief106'),r=cfg.rows[cfg.idx];
 if(!root||!r)return;
 root.hidden=false;
 const {now,delta,walls}=briefModel106(cfg);
 const {venue,span,perp}=cfg,ref=spanLabel(span)+'前';
 const name=venue==='all'?'六所合计':NAMES[r.markets.findIndex(m=>m.id===venue)];
 get('scope106').textContent=local(r.t)+' GMT+8 · 主图及区间用六所，强弱与增减选用 '+name;
 const diff=!valid(delta)?'与 1 小时前不可比':Math.abs(delta)<.05?'较 1 小时前基本不变':
  '较 1 小时前'+(delta>0?'扩大 ':'缩小 ')+Math.abs(delta).toFixed(1)+' 个百分点';
 get('breadth106').textContent=now?'近价买单占 '+scoreText(now.near.score)+'，'+now.bid+' 家买单多，'+now.ask+
  ' 家卖单多'+(now.counted.length-now.bid-now.ask?'，其余均衡':'')+(now.thin.length?'，'+now.thin.join('、')+' 深度太小未计入':'')+'。'+(now.thin.length?now.counted.length+' 所':'六所')+'分歧 '+now.spread.toFixed(1)+' 个百分点，'+diff+'。':'六所近价数据不足或统计范围不同，暂不比较强弱。';
 const wallName=i=>i?'卖':'买';
 get('wall106').textContent=walls.map((w,i)=>'最大'+wallName(i)+'档'+(w?' '+label(w.p)+'（'+w.full+'/6 所完整）'+
  (w.shift==null?'缺对照':'较'+ref+(!w.shift?'未移位':(w.shift>0?'上移 ':'下移 ')+usd(Math.abs(w.shift))+' 美元')):'暂无可见金额')).join('，')+'。';
 const oi=perp?.t===r.t?perp:null;
 const oiChange=valid(oi?.oi)&&valid(oi.previousOi)?oi.oi-oi.previousOi:null;
 get('oi106').textContent=oi?.loading?'正在核对同一时段的持仓和强平…':
  (!valid(oi?.oi)?'缺少同段六所持仓':('六所永续持仓 '+num(oi.oi)+' BTC'+(valid(oiChange)?
  '，较'+ref+(Math.abs(oiChange)<.005?'持平':(oiChange>0?'增加 ':'减少 ')+num(Math.abs(oiChange))+' BTC'):'，缺少'+ref+'对照')+
  (oi.partialOi||oi.previousPartialOi?'（部分采样）':'')+'，含 Deribit 延迟持仓'))+
  (valid(oi?.long)&&valid(oi?.short)?'。三所已收强平样本中，多单 '+money(oi.long)+'，空单 '+money(oi.short)+
  (oi.full<oi.total?'，推送未齐。':'。'):'。三所强平暂无完整记录。');
 get('detail106').textContent='查看分所占比和最大档覆盖 · 挂单迁移对比'+ref;
 const votesBox=get('votes106'),peaks=get('peaks106');
 votesBox.replaceChildren();peaks.replaceChildren();
 const add=(parent,tag,s,cls)=>{
  const el=document.createElement(tag);el.textContent=s;if(cls)el.className=cls;parent.appendChild(el);return el;
 };
 if(now){
  add(votesBox,'p','共同范围 ±'+num(now.near.span*100)+'% · 买单金额最多 '+now.topBuy+' · 卖单金额最多 '+now.topSell+
   (now.opposite.length?' · 与合计方向相反 '+now.opposite.join('、'):''));
  const line=add(votesBox,'div','','exchange106');
  for(const v of now.list)add(line,'span',v.name+' '+scoreText(v.score)+(v.thin?'（未计入分歧）':''),v.thin||v.score===50?'':v.score>50?'bid106':'ask106');
 }
 walls.forEach((w,i)=>{
  if(!w)return;
  const card=add(peaks,'div','',i?'ask106':'bid106');
  add(card,'strong',wallName(i)+'单 '+label(w.p)+' · '+(w.full===6?'合计 ':'可见至少 ')+money(w.amount));
  add(card,'p','完整 '+w.full+' 所，部分 '+w.partial+' 所，未覆盖 '+(6-w.full-w.partial)+' 所。'+
   (w.full===6?'也是六所完整档中最大的一档。':w.common?'完整档中最大为 '+label(w.common.p)+'，合计 '+money(w.common.amount)+'。':'没有六所完整覆盖的非空档。'));
  add(card,'p',(w.old!=null?'原最大档 '+label(w.old)+'，':'')+w.move+'。');
 });
}
