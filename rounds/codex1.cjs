const fs=require('fs'),html=fs.readFileSync('S26远征模拟器_1.08_按图施工.html','utf8'),data=JSON.parse(html.split('id="mapdata">')[1].split('</script>')[0])
const {March,MarchMap}=Function(html.slice(html.indexOf('class MarchMap'),html.indexOf('const LAND ='))+';return {March,MarchMap}')()
const M=new MarchMap(data.rows.map(r=>r.split(',')),data.info)
module.exports={March,M}
if(require.main===module){
let m=new March(M)
if(process.argv[2]) m.load(JSON.parse(fs.readFileSync(process.argv[2])))
else {let h=M.nb[m.pos()].find(x=>M.pass(x));m.commit(m.plan(h).plan);console.log(h,M.tok[h],M.total,M.origin)}
let ui={}
Function('m','txt','fmt',html.match(/txt\('final', fmt\(m.totalReward\)\);/)[0])(m,(k,v)=>ui[k]=v,String)
console.log(ui,m.scoreAt(M.total),m.day,m.food,m.gCompleteDay(),m.tentsCompleteDay(),m.shortage())
}
