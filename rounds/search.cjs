const {M,March}=require('./codex.cjs'),fs=require('fs')
const adj=M.nb.map(a=>a.filter(h=>M.pass(h)))
function solve(g,b,z,offset){
let m=new March(M)
m.selectTeam(1);m.selectTeam(2)
function choose(){
let start=m.pos(),seen=new Set([start]),q=[[start,[],0,0]],best=-Infinity,path
for(let j=0;j<q.length;j++){
let [u,p,c,n]=q[j]
for(let h of adj[u]){
if(seen.has(h))continue
seen.add(h)
let old=m.taken.has(h),k=M.tok[h],v=M.ter[h],cost=c+(old?10:50+M.food(h,m.day)),a=p.concat(h),l=n+!old
if(!old){
let value=v.award+(M.G.has(h)?g:/^B\d/.test(k)?b:/^Z\d/.test(k)?z:k==='T'?125:0)
let rank=(value+43*(l-1)-.31*cost)/(l+offset+.055*(a.length-l))
if(rank>best){best=rank;path=a}
}
if(l<13&&a.length<32){q.push([h,a,cost,l]);if(M.pair.has(h))q.push([M.pair.get(h),p.concat(~h),cost,l])}
}
}
return path
}
let routes=[[],[],[]]
for(let d=1;d<=90;d++){
m.setDay(d)
for(let i=0;i<3;i++){
m.selectTeam((i+d)%3)
let r=routes[m.active]
while(m.stepsOn(m.active)>0){
if(!r.length||m.taken.has(r.at(-1)))routes[m.active]=r=choose()||[]
if(!r.length)break
let p=m.plan(r[0]<0?~r[0]:r[0]).plan
if(!p||p.seg.expl.length)break
m.commit(p,{portal:r[0]<0});r.shift()
}
}
}
let s=m.toSave(),w=new March(M)
let check=w.load(JSON.parse(JSON.stringify(s)))
if(check.over||w.shortage()||w.scoreAt(90)!==m.scoreAt(90))throw Error(JSON.stringify([check,w.shortage(),m.scoreAt(90),w.scoreAt(90)]))
console.log(g,b,z,offset,w.scoreAt(90),w.food,w.gCompleteDay(),w.taken.size)
return [w.scoreAt(90),s]
}
let best=0
for(let g of [1300,0,4000])for(let o of [1,4])for(let b of [160,290]){
let [score,s]=solve(g,b,b+40,o)
if(score>best){best=score;fs.writeFileSync('rounds/round1-codex.json',JSON.stringify(s))}
}

