const fs=require('fs'),html=fs.readFileSync(fs.readdirSync('.').find(x=>x.endsWith('.html')),'utf8')
const data=JSON.parse(html.match(/id="mapdata">([^<]+)/)[1])
const {March,MarchMap}=Function(html.split('<script>')[1].split('/* 全局统计')[0]+';return {March,MarchMap}')()
const M=new MarchMap(data.rows.map(x=>x.split(',')),data.info)
module.exports={M,March}
if(require.main===module){
let m=new March(M)
if(process.argv[2])m.load(JSON.parse(fs.readFileSync(process.argv[2])))
else {for(let [k,v] of Object.entries(data.info))if(!k.startsWith('P'))console.log(k,v.food,v.award,v.step)
m.commit(m.plan(M.nb[M.origin].find(h=>M.pass(h))).plan)}
console.log(m.scoreAt(90),m.rec[m.day-1],m.gTaken.size,M.G.size,m.taken.size,m.shortage())
}
