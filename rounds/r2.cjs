const fs=require('fs'),h=fs.readFileSync(fs.readdirSync('.').find(x=>x.endsWith('.html')),'utf8').split(/\r?\n/),DATA=JSON.parse(h[450].split('>')[1].split('<')[0])
const {March,M}=new Function('DATA',h.slice(454,1327).join('\n')+'\n'+h[1605]+'\nreturn {March,M:builtin()}')(DATA)
function run(seed){
let m=new March(M),r=seed,rand=()=>((r=Math.imul(r,1664525)+1013904223>>>0)/4294967296),G=900+rand()*2300,B=200+rand()*350,Z=170+rand()*350,pow=.7+rand()*.65,lambda=.31+rand()*.055
m.selectTeam(1);m.selectTeam(2)
let seen=new Int32Array(3600),id=0
function choose(i){
m.active=i
let t=m.team,start=m.pos(),q=[start],dist=[0],first=[null],best=-Infinity,action
seen[start]=++id
for(let j=0;j<q.length;j++){
let a=q[j],d=dist[j]
for(let b of M.nb[a]){
if(!M.pass(b)||seen[b]==id)continue
seen[b]=id
let old=m.taken.has(b),k=M.tok[b],dd=d+(old?.105:1),f=first[j]||[b,false]
if(!old){
let v=M.ter[b].award*(t.z>d?1.2:1)-lambda*(50+M.food(b,m.day)*(t.b>d?.55:1))
if(M.G.has(b))v+=G
if(k=='T')v+=90
if(k=='B3')v+=B*Math.max(.1,1-Math.max(0,t.b-d)/8)
if(k=='Z2')v+=Z*Math.max(.1,1-Math.max(0,t.z-d)/10)
if(m.allG())v+=14
let score=(v+15)/dd**pow
if(score>best){best=score;action=f}
}
if(dd< (m.allG()?8:42)){q.push(b);dist.push(dd);first.push(f)
if(M.pair.has(b)){let e=M.pair.get(b);if(seen[e]!=id){seen[e]=id;q.push(e);dist.push(dd+.25);first.push(first[j]||[b,true])}}}
}}
return action}
for(let day=1;day<=90;day++){
m.setDay(day)
let blocked=new Set()
for(let n=0;n<100;n++){
let i=(n+seed)%3
if(blocked.has(i)||!m.stepsOn(i))continue
let act=choose(i)
function tryMove([b,portal]){
let {plan}=m.plan(b)
if(!plan||plan.seg.expl.length)return false
m.commit(plan,{portal});return true}
if(!act||!tryMove(act)){
if(day==90&&M.nb[m.pos()].filter(b=>!m.taken.has(b)).sort((a,b)=>M.ter[b].award-M.ter[a].award).some(b=>tryMove([b,false])))continue
blocked.add(i)}
}}
if(m.rec.some(x=>x.food<0||x.steps.some(y=>y<0)))throw Error('invalid')
return m}
let best=0
for(let i=1;i<=+process.argv[2];i++){
let m=run(i),s=m.scoreAt(90)
if(s>best){best=s;console.log(i,s,m.food,m.gCompleteDay(),m.taken.size);fs.writeFileSync('rounds/round2-codex.json',JSON.stringify(m.toSave()))}}
if(process.argv[3]){
let m=run(+process.argv[3]),c=new March(M);c.load(JSON.parse(JSON.stringify(m.toSave())))
console.log(c.totalReward,c.food,c.day,m.totalReward,m.food,m.gCompleteDay(),m.rec.at(-1),m.live.map(t=>t.segs.flatMap(s=>s.jumps).length))
for(let k of ['T','B','b','L','Z2','B3'])console.log(k,M.tok.filter((v,i)=>v==k&&m.taken.has(i)).length,M.tok.filter(v=>v==k).length)
}
if(process.argv[3]){let m=run(+process.argv[3]);console.log([...M.tents].filter(x=>!m.taken.has(x)).map(x=>m.xy(x)))}
