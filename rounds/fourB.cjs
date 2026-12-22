const fs=require('fs'),l=fs.readFileSync(fs.readdirSync('.').find(x=>x.endsWith('.html')),'utf8').split(/\r?\n/),data=JSON.parse(l[450].split('>')[1].split('<')[0])
const {March,MarchMap}=Function(l.slice(454,1327).join('\n')+';return {March,MarchMap}')()
const M=new MarchMap(data.rows.map(r=>r.split(',')),data.info)
const adj=M.nb.map(a=>a.filter(h=>M.pass(h)).flatMap(h=>M.pair.has(h)?[[h,h],[h,M.pair.get(h)]]:[[h,h]]))
let best=60191
for(let k=10;k<24;k++){
let m=new March(M),price=.21+.025*(k>>2),offset=k&2?4:2
if(!(k%2)){m.selectTeam(1);m.selectTeam(2)}
for(let day=1;day<=90;day++){
m.setDay(day)
for(let i=0;i<3;i++){
m.selectTeam(i)
let seen=new Set();for(let loop=0;loop<60&&m.stepsLeft(m.team)>0;loop++){
if(seen.has(m.pos()))break;seen.add(m.pos());let src=m.pos(),q=[src],d=new Float64Array(3600).fill(999),val=new Float64Array(3600),first=[],cnt=new Int16Array(3600),g=m.allG(),top=-Infinity,pick
d[src]=0
for(let a of q){
for(let e of adj[a]){
let [h,b]=e,old=m.taken.has(h),nd=d[a]+(old?.105:1)+(h===b?0:.25)
if(seen.has(b)||nd>=d[b]||nd>(g?6:25))continue
let f=first[a]||e
if(!first[a]&&m.food<500){let p=m.plan(h).plan;if(!p||p.seg.expl.length)continue}
let t=M.tok[h],n=cnt[a],food=M.food(h,day)
let v=val[a]+(old?-price*(g?8:10):M.ter[h].award*(n<m.team.z?1.4:1)-price*((g?40:50)+food*(food<0?1:(g?.8:1)-(n<m.team.b?.4:0)))+(M.G.has(h)?1300:/^B[123]/.test(t)?290:/^Z[123]/.test(t)?350:0))
d[b]=nd;val[b]=v;first[b]=f;cnt[b]=n+!old;q.push(b)
let rank=v/(nd+offset)
if(!old&&rank>top){top=rank;pick=f}
}}
if(!pick)break
let p=m.plan(pick[0]).plan
if(!p||p.seg.expl.length)break
if(p.seg.new.length)seen.clear();m.commit(p,{portal:pick[0]!==pick[1]})
}
}}
let json=JSON.stringify(m.toSave()),r=new March(M)
r.load(JSON.parse(json));r.setDay(90)
console.log(k,r.scoreAt(90),r.food,r.gCompleteDay(),r.shortage())
if(r.scoreAt(90)>best&&!r.shortage()){best=r.scoreAt(90);fs.writeFileSync('rounds/round4-codex.json',json)}
}

