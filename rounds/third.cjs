const fs=require('fs'),html=fs.readFileSync(fs.readdirSync('.').find(x=>x.endsWith('.html')),'utf8'),data=JSON.parse(html.split('id="mapdata">')[1].split('</script>')[0])
const [M,Game]=Function("data",html.split('\n').slice(457,1327).join('\n')+'; return [new MarchMap(data.rows.map(x=>x.split(",")),data.info),March]'.replace('return','return').replaceAll('data.', 'data.'))(data)
const nb=M.nb.map(a=>a.filter(i=>M.pass(i))),N=nb.length
function run(seed){
let r=seed+1;let m=new Game(M),d=new Float64Array(N),prev=new Int32Array(N),warp=new Uint8Array(N)
function choose(){
let start=m.pos(),best=-1,target,queue=[start],t=m.team
d.fill(1e6);d[start]=0
for(let j=0;j<queue.length;j++){
let u=queue[j]
if(d[u]>22)continue
for(let v of nb[u]){
let old=m.taken.has(v),x=d[u]+(old?.105:1)
if(x>=d[v])continue
d[v]=x;prev[v]=u;warp[v]=0;queue.push(v)
let w=M.pair.get(v)
if(w!=null&&x+.25<d[w]){d[w]=x+.25;prev[w]=u;warp[w]=1;queue.push(w)}
}}
for(let v of queue){
if(m.taken.has(v)||v===start||M.portal(v))continue
let k=M.tok[v],a=M.ter[v].award,f=M.food(v,m.day)
let bonus=M.G.has(v)?1300:k==='Z2'?350:k==='B3'?290:0
let val=(a*(t.z>=d[v]?1.4:1)+bonus-(.18+.025*(seed%9))*(f+50)*(m.allG()?.8:1)+22)/(d[v]+4)
r=(Math.imul(r,1664525)+1013904223)>>>0;val*=1+.025*r/4294967296;if(val>best){target=v;best=val}
}
if(target==null)return
let path=[]
for(let v=target;v!==start;v=prev[v])path.push([warp[v]?M.pair.get(v):v,!!warp[v]])
return path.reverse()
}
for(let day=1;day<=90;day++){
m.setDay(day)
for(let i=0;i<3;i++){
m.selectTeam((i+seed)%3)
for(let j=0;j<30&&m.stepsOn(m.active)>0;j++){
let path=choose();if(!path)break
let ok=true
for(let [v,portal] of path){
let p=m.plan(v).plan
if(!p||p.seg.expl.length){ok=false;break}
m.commit(p,{portal})
}
if(!ok)break
}
}}
let s=m.scoreAt(90);console.log(seed,s,m.food,m.gTaken.size,m.taken.size)
if(s>best){best=s;let save=m.toSave(null),check=new Game(M);check.load(JSON.parse(JSON.stringify(save)));check.setDay(90);console.log('reload',check.scoreAt(90),check.food);fs.writeFileSync('rounds/round3-codex.json',JSON.stringify(save))}
}
let best=60922;for(let i=0;i<24;i++)run(i)
