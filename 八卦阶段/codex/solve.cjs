'use strict';
// 从 P7 开始。三队在西侧分配占领任务，2 队保留战勋，3 队开通南、东两条飞雷神的着陆点。
const {M,id,next,token,weight,len,plain,sum,shortest,itinerary,Run}=require('./route.cjs');
function start(r){
  const a=(...x)=>r.act(...x), w=(...x)=>r.walk(...x);
  w(1,1,[1328,1227,1127,1126,1025,1124]);
  a(1,1,1123,'probe');a(1,2,1123,'spawn');a(1,2,1123,'settle');
  for(const t of [2,1]){w(1,t,[1122,1021,1020,919]);a(1,t,1018,'walk',true);a(1,t,2524);}
  a(1,2,2423,'probe');a(1,3,2423,'spawn');a(2,2,2423,'settle');w(2,2,[2422,2321]);
  w(2,1,[2423,2422,2321,2420,2419,2518,2417,2516,2515]);
}
// 西段把接力点和占领者分开处理。1 队在 (28,13) 分开或多铺一格。
// 2 队打 boss，并在 boss 前、后各自的 6 级地中只选一个，给两个远端大卦留次数。
function west(r,{via=2913,extend=true}={}){
  start(r);
  const common=[2420,2419,2518,2417,2516,2515,2614,2613,2713,2813];
  const paved=extend?[...common,via]:common;
  const side=shortest(paved.at(-1),3120,common.slice(0,-1));
  r.walk(3,1,paved.slice(6));
  const n=r.m.stepsOn(0);
  r.walk(3,1,side.slice(0,n));
  const line=[...common,via,3012,...shortest(3012,3712)];
  const zEnd=paved.length+2;
  r.walk(3,2,line.slice(0,zEnd));
  r.walk(3,3,[2422,2321,...line]);
  r.walk(3,2,[...line.slice(zEnd),3711,3712,3713,3814,3715]);
  r.walk(3,3,[3713,3814,3715]);
  return side.slice(n);
}
// 南段先从 (46,25) 到分叉点，再去 (54,32) 的邻格，折回分叉点后直奔 (42,39)。
// 每条臂选一条加权最短路。三臂相交时换到真实分叉点。只保留费用、步数、余粮非支配的选项。
function forks(){
  const candidates=new Map();
  let attempts=0,simple=0;
  for(let row=46;row<=54;row++)for(let col=25;col<=39;col++){
    const hub=100*row+col;
    if(!M.pass(id(hub))||!['T','T2','T3','T5','3','4','5','6','M','g'].includes(token(hub)))continue;
    const entry=shortest(4625,hub),exit=shortest(hub,4239);
    for(const tip of next(5432)){
      attempts++;
      const arm=shortest(hub,tip);
      if(!entry||!arm||!exit)continue;
      const tiles=[4625,...entry,...arm,...exit];
      if(tiles.length!==new Set(tiles).size)continue;
      simple++;
      const fresh=tiles.slice(1),steps=sum(fresh,len),loss=sum(fresh,weight)+10*arm.length,paid=sum(fresh,plain)+10*arm.length;
      const key=[steps,loss,paid].join();
      const walk=[...entry,...arm,...[hub,...arm].slice(0,-1).reverse(),...exit];
      if(!candidates.has(key))candidates.set(key,{hub,tip,steps,loss,paid,walk});
    }
  }
  const all=[...candidates.values()];
  const front=all.filter(c=>!all.some(o=>o!==c&&o.steps<=c.steps&&o.loss<=c.loss&&o.paid<=c.paid)).sort((a,b)=>a.loss-b.loss);
  return {attempts,simple,unique:all.length,front};
}
function lead(r,side,path){
  let d=3;
  for(const p of path){
    const m=r.m;
    if(!m.taken.has(id(p)) && len(p)>0 && !m.stepsOn(2)){
      d++;m.setDay(d);if(d===4)r.walk(d,1,side);
    }
    r.act(d,3,p);
  }
  return d;
}
// 东段从飞雷神能落脚的三个格子选一格。比较 2 队直接北上，或回跳一格再北上。
function east(){
  const out=[];
  for(const end of next(3549)){
    const path=shortest(4239,end);
    const direct=shortest(3549,2443,path);
    const back=[end,...shortest(end,2443,path.slice(0,-1))];
    const cost=p=>p===end?10:weight(p);
    const tail=sum(back,cost)<=sum(direct,cost)?back:direct;
    out.push({end,path,tail,loss:sum(path,weight)+sum(tail,cost),steps:sum(path,len)});
  }
  return out;
}
const middle=itinerary([3715,4224,4625]);
function run(w,f,e){
  const r=new Run(),side=west(r,w);
  const day=lead(r,side,[...middle,...f.walk,...e.path]);
  r.act(day,2,5432,'fly');
  r.act(day,2,3549,'fly');
  r.walk(day,2,e.tail);
  return r;
}
// 对照实验，1 队飞到东侧取第二座塔，3 队负责铺路和收尾。枚举先打中 boss 或先打大卦。
// k 控制中 boss 前方有多少格让 3 队先占，以便留住 1 队战勋。
function twoTowers(f,first,k){
  const r=new Run(),side=west(r);
  const d=lead(r,side,[...middle,...f.walk,...shortest(4239,3548)]);
  r.act(d,2,5432,'fly');
  r.act(d,1,3448,'fly');
  const up=[3548,3448,...itinerary([3448,2941,2437])],fork=up.indexOf(3042);
  const spur=[2942,2843,2743,2744,2645],reverse=a=>a.slice().reverse();
  r.walk(d,1,up.slice(2));
  if(first==='G')r.walk(d,1,[...reverse(up.slice(0,-1)),3549]);
  else r.walk(d,1,reverse(up.slice(fork,-1)));
  r.walk(d+1,3,[...up.slice(1,fork+1),...spur.slice(0,k)]);
  if(first==='G')r.walk(d+1,1,[...up.slice(0,fork+1),...spur]);
  else r.walk(d+1,1,[...spur,...reverse(spur.slice(0,-1)),...reverse(up.slice(0,fork+1)),3549]);
  r.walk(d+1,3,[...spur.slice(k,3),2643,2543,2443]);
  return r;
}
function solve(write=false){
  const {attempts,simple,unique,front}=forks(), ends=east();
  console.log('南部分叉 搜索/无交叠/去重/非支配',attempts,simple,unique,front.length);
  console.table(front.map(({walk,...v})=>v));
  console.table(ends.map(({end,loss,steps})=>({end,loss,steps})));
  let best,dual;
  const results=[],controls=[],seen=new Set();
  function check(r,tag,group){
    const {v,hits}=r.finish(),g=v.gua;
    if(![3711,5432,3549].every(p=>hits.some(h=>h.endsWith('@'+p))))throw Error('大卦战勋不全');
    if(group===controls&&!['1@2645','1@3549'].every(h=>hits.includes(h)))throw Error('第二塔打偏');
    group.push({tag,value:g.value,day:g.day,food:g.food,jumps:g.jumps,war:g.war,tents:g.tents});
    return {tag,r,g};
  }
  for(const f of front)for(const e of ends)for(const via of [2913,2912])for(const extend of [false,true]){
    const steps=18+(extend?0:1)+f.steps+e.steps;
    if(steps>60)continue;
    const tag=[via,+extend,f.hub,f.tip,e.end].join('/');
    // 等长等价且分队相同的中间格按一条处理。
    const signature=[extend,extend?via:0,f.steps,f.loss,f.paid,e.end].join();
    if(seen.has(signature))continue;
    seen.add(signature);
    const r=run({via,extend},f,e);
    // 有足够余粮且有空余步数时，1 队可沿途回跳一格，在齐卦当日补 (42,13)。
    if(r.m.food>=1792 && r.m.day>=9 && r.m.stepsOn(0)>=13){
      r.walk(r.m.day,1,[3220,3219,3319,3419,3519,3619,3719,3819,3919,4018,4017,4116,4115,4214,4213]);
    }
    const x=check(r,tag,results);
    if(!best||x.g.value<best.g.value)best=x;
  }
  for(const first of ['b','G'])for(let k=0;k<=3;k++){
    const x=check(twoTowers(front[0],first,k),first+'/'+k,controls);
    if(!dual||x.g.value<dual.g.value)dual=x;
  }
  console.table(results.sort((a,b)=>a.value-b.value).slice(0,10));
  console.log('有效单塔方案',results.length);
  console.table(controls);
  for(const [x,file] of [[best,'candidate.json'],[dual,'two-towers.json']]){
    const {v,hits}=x.r.finish(write?file:null);
    console.log(file,x.tag,v.gua,hits.join(' '));
  }
  return {best,dual};
}
if(require.main===module)solve(process.argv.includes('--export'));
module.exports={start,west,forks,east,lead,run,twoTowers,solve};
