'use strict';
// 坐标用 行*100+列 表示。路径按地图编号运算，只在导出时转为模拟器存档。
const fs = require('fs'), path = require('path'), { engine, replay } = require('../../verify.cjs');
const eng = engine(), {March, M} = eng;
const id = p => Math.floor(p / 100) * M.C + p % 100;
const rc = h => Math.floor(h / M.C) * 100 + h % M.C;
const next = p => M.nb[id(p)].filter(h => M.pass(h)).map(rc);
const token = p => M.tok[id(p)];
const weight = p => {
  const t=token(p), v=M.ter[id(p)];
  if(t==='T') return -30;
  if(M.portal(id(p))) return 50;
  return 10 + v.food / 5 + (t==='1'?32:t==='2'?16:0);
};
const len = p => M.ter[id(p)].step;
const plain = p => 50+M.ter[id(p)].food;
const sum = (a,fn) => a.reduce((s,p)=>s+fn(p),0);
const cache = new Map();
// 六邻接。P7 单独处理。用入点价与出点价的均值重标边，避免营地负权。
// 对本题搜索的路线，营地相邻格的价格不低于 30。静态搜索禁穿未指定的关键格。
const targets=new Set(['G','g','B','b','Z2','B3','L']);
const shortest = (start,end,ban=[]) => {
  if(start===end) return [];
  const key = [start,end,...ban].join('.');
  if(cache.has(key)) return cache.get(key);
  const blocked = new Set(ban), cost = weight;
  const D = new Map([[start,0]]), parent = new Map(), queue=[start];
  while(queue.length){
    let i=0;
    for(let j=1;j<queue.length;j++) if(D.get(queue[j])<D.get(queue[i])) i=j;
    const a=queue[i]; queue[i]=queue[queue.length-1]; queue.pop();
    if(a===end){
      const out=[];
      for(let b=end;b!==start;b=parent.get(b)) out.push(b);
      out.reverse(); cache.set(key,out); return out;
    }
    for(const b of next(a)){
      if(b!==end && (blocked.has(b)||targets.has(token(b))||M.portal(id(b)))) continue;
      let w=cost(a)+cost(b);
      if(w<0)throw Error('检查边权 '+[a,b]);
      const d=D.get(a)+w;
      if(d<(D.get(b)??Infinity)){
        if(!D.has(b)) queue.push(b);
        D.set(b,d);parent.set(b,a);
      }
    }
  }
  cache.set(key,null);return null;
};
const itinerary = (a,ban=[])=>{
  const out=[];
  for(let i=1;i<a.length;i++){
    let p=shortest(a[i-1],a[i],ban); if(!p) throw Error('不连通 '+a);out.push(...p);
  }
  return out;
};
// 重建时每一笔都由 HTML 中的 March 校核。飞雷神落点必须当日结算。
class Run {
  constructor(){this.m=new March(M);this.stats=[];}
  act(day,i,p,kind='walk',portal=false){
    let m=this.m, h=id(p);
    if(day<m.day)throw Error('日期倒退');
    if(day!==m.day)m.setDay(day);
    if(kind==='spawn'){
      const j=m.teams.findIndex(t=>t && m.pos(t)===h);
      if(j<0||m.teams[i-1]) throw Error('建队 '+p);
      m.selectTeam(j);m.selectTeam(i-1);
    }else{
      if(!m.teams[i-1])throw Error('缺队 '+i);
      m.selectTeam(i-1);
      let src=m.pos(),t=m.team;
      if(kind==='fly')m.flyMode=true;
      if(kind==='walk'||kind==='probe'){
        if(!M.nb[src].includes(h)||!M.pass(h))throw Error('非邻接 '+[rc(src),p]);
      }
      const r=kind==='walk'||kind==='probe'?m.planWalk(src,[h]):m.plan(h);
      m.flyMode=false;
      const g=r.plan?.seg;
      if(!g || (kind==='probe'&&!g.expl.length)||(kind==='walk'&&g.expl.length))
        throw Error('D'+day+' 队'+i+' '+kind+' '+rc(src)+'→'+p+' '+(r.msg||'意外蹭步')+' | 粮'+m.food+' 步'+m.stepsOn(i-1));
      if(kind==='settle'&&m.pos()!==h)throw Error('未落地');
      const war=t.z;
      m.commit(r.plan,{portal});
      this.stats.push({d:day,i,p,kind,food:g.food,steps:g.steps,jump:g.jumps.length,war,hit:war>0&&g.new.length>0});
      if(kind==='fly'&&r.plan.defer){
        this.act(day,i,p,'settle');return;
      }
    }
  }
  walk(day,i,L){for(const p of L)this.act(day,i,p);}
  finish(out){
    const m=this.m, s=m.toSave(), v=replay(s,eng);
    if(!v.ok || !v.gua.ok || !v.same || m.day!==v.gua.day || m.food!==v.gua.food || m.totalFood!==v.gua.paid ||
       m.live.length!==3 || m.live.some(t=>t.created!==1)) throw Error(JSON.stringify(v));
    const test=new March(M), {over}=test.load(s);
    if(over || test.food!==m.food || test.gCompleteDay()!==m.gCompleteDay() || test.shortage() ||
       test.totalReward!==m.totalReward || test.live.some(t=>[...t.free].some(h=>!test.settled(h))))throw Error('导入后不一致或有未结算格');
    if(out)fs.writeFileSync(path.join(__dirname,out),JSON.stringify(s)+'\n');
    return {save:s, v, hits:this.stats.filter(x=>x.hit).map(x=>x.i+'@'+x.p),m};
  }
}
module.exports={M,March,eng,replay,id,rc,next,token,weight,len,plain,sum,shortest,itinerary,Run};
