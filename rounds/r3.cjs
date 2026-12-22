const fs=require('fs'),html=fs.readFileSync(fs.readdirSync('.').find(x=>x.endsWith('.html')),'utf8'),data=JSON.parse(html.split('id="mapdata">')[1].split('</script>')[0])
const [M,Game]=Function("data",html.split('\n').slice(457,1327).join('\n')+'; return [new MarchMap(data.rows.map(x=>x.split(",")),data.info),March]'.replace('return','return').replaceAll('data.', 'data.'))(data)
console.log([...new Set(M.tok)],new Game(M).food)
for(let k of new Set(M.tok)){let i=M.tok.indexOf(k); console.log(k,M.ter[i].award,M.food(i,25),M.ter[i].step)}
