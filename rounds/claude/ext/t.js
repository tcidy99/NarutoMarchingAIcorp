const {run,M,HEX,AW,FOOD,TOK}=require('./sim');
const v=new Float32Array(3600);for(const h of HEX)v[h]=AW[h]-.31*(TOK[h]==='T'?-200:40+.8*FOOD[h]);
const G=[...M.G];
const g={p:{kj:12,kb:30,kl:.5,kn:.1,wj:10,lam:.31,wv:1,whi:.2,wn:4,noise:2,wz:.2,wb:.05,ws:1,maxv:300,flyd:15,rday:60},keys:[G.slice(0,3),G.slice(3,6),G.slice(6)],seed:5,spawnFrom:[0,1],val:v};
let t=Date.now();const r=run(g);console.log(r.score,r.food,r.caps,r.jumps,r.gDay,r.fly,Date.now()-t,'ms');
