// 存档 -> 清单：队 格 方式（0走占 1飞 2蹭 3建队）
const {engine}=require('../../../verify.cjs');const {March,M}=engine();const fs=require('fs');
const m=new March(M);m.load(JSON.parse(fs.readFileSync(process.argv[2])));const all=[];m.teams.forEach((t,i)=>t&&t.segs.forEach((g,k)=>all.push({g,i,k})));all.sort((a,b)=>a.g.day-b.g.day||a.g.order-b.g.order);
const it=[],pos=[m.teams[0].origin,-1,-1],on=[1,0,0];const pre=[];
const spawnAt=()=>{for(const u of [1,2])if(!on[u]&&m.teams[u]&&m.teams[u].created===1){for(let v=0;v<3;v++)if(on[v]&&pos[v]===m.teams[u].origin){it.push([u,pos[v],3]);on[u]=1;pos[u]=pos[v];break;}}};
spawnAt();
for(const {g,i} of all){ if(!on[i])console.error('队没建',i); if(g.fly){ if(g.expl.length){it.push([i,g.expl[0],1]);} else for(const h of g.new)it.push([i,h,1]); }
 else {for(const h of g.new)if(!it.some(x=>x[1]===h&&x[2]===1))it.push([i,h,0]);for(const h of g.expl)it.push([i,h,2]);} pos[i]=g.end; if(g.day===1)spawnAt(); }
fs.writeFileSync(process.argv[3],it.length+'\n'+it.map(x=>x.join(' ')).join('\n')+'\n');console.log(it.length,'项 分',m.totalReward,'余',m.food,'建队',on.join());
