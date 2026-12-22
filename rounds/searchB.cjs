const {March,M}=require('./codex1.cjs'),fs=require('fs')
const adj=M.nb.map(a=>a.filter(h=>M.pass(h))),N=3600
function solve(G,Z,B,K,J){
let m=new March(M),taken=m.taken
function search(i){
let t=m.teams[i],start=m.pos(t),g=m.allG(),dist=new Float64Array(N).fill(Infinity),q=[],best=null,top=-1
function push(x){let j=q.length;while(j&&q[(j-1)>>1].d>x.d){q[j]=q[(j-1)>>1];j=(j-1)>>1}q[j]=x}
dist[start]=0;push({h:start,d:0,a:0,b:t.b,z:t.z,c:0})
while(q.length){
let p=q[0],x=q.pop()
if(q.length){let j=0;while(2*j+1<q.length){let l=2*j+1;if(l+1<q.length&&q[l+1].d<q[l].d)l++;if(q[l].d>=x.d)break;q[j]=q[l];j=l}q[j]=x}
if(p.d>dist[p.h])continue
if(p.d>(g?150:420))break
for(let h of adj[p.h]){
let old=taken.has(h),k=M.tok[h],portal=M.pair.has(h),d=p.d+(old?J:10)
if(d>=dist[h]&&!portal)continue
let b=p.b,z=p.z,a=p.a,c=p.c
if(old)c+=g?8:10
else{
let raw=M.food(h,m.day)
c+=(g?40:50)+m.challenge(raw,{b,bn:'B3'},g,k==='T')
a+=M.ter[h].award*(z?1.4:1)
if(raw>=0&&b)b--;if(z)z--
if(k==='B3'){a+=B*(1-b/10);b=10}
if(k==='Z2'){a+=Z*(1-z/8);z=8}
if(M.G.has(h))a+=G;if(k==="T")a+=120
}
for(let f=0;f<=+portal;f++){
let y=f?M.pair.get(h):h,v=d+f*2
if(v>=dist[y])continue
dist[y]=v
let r={h:y,d:v,b:Math.max(0,b-portal),z:Math.max(0,z-portal),a,c,p,move:h,f}
push(r)
let score=a/Math.max(30,c+K)
if(!old&&score>top){top=score;best=r}
}
}
}
if(!best)return
while(best.p.p&&!taken.has(best.p.move))best=best.p
let path=[];while(best.p){path.push(best);best=best.p}
return {i,path:path.reverse(),top}
}
for(let day=1;day<=90;day++){
m.setDay(day)
let blocked=new Set()
for(let iter=0;iter<80;iter++){
let opts=[]
for(let i=0;i<3;i++)if(m.teams[i]&&!blocked.has(i)&&(m.stepsOn(i)||m.teams[i].x)){
let o=search(i);if(o)opts.push(o)
}
if(!opts.length){
if(m.live.length<3){m.selectTeam(m.live.length);continue}
break
}
let {i,path}=opts.sort((a,b)=>b.top-a.top)[0]
m.selectTeam(i)
let last=path.at(-1)
if(last.c>m.food||day===1&&m.merchantBlock([last.move])){blocked.add(i);continue}
for(let r of path){
let {plan}=m.plan(r.move)
if(!plan||plan.seg.expl.length){blocked.add(i);break}
m.commit(plan,{portal:r.f})
}
}
}
return m
}
let max=0
for(let G of [1300,800])for(let K of [180,270,380])for(let J of [1,1.6]){
let m=solve(G,200,160,K,J)
console.log(G,K,J,m.totalReward,m.food,m.gCompleteDay(),m.tentsCompleteDay())
if(m.totalReward>max){max=m.totalReward;fs.writeFileSync('rounds/Codex_B.json',JSON.stringify(m.toSave()))}
}

