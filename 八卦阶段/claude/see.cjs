// 把一条路线写成人能看的逐日清单
const fs=require('fs');const {engine}=require('../../verify.cjs');const {M}=engine();
const nm={'1':'1级','2':'2级','3':'3级','4':'4级','5':'5级','6':'6级',M:'商人',T:'营地',g:'小卦',G:'大卦',b:'小boss',B:'大boss',L:'历练',X1:'迅疾塔',B3:'兵粮塔',Z2:'战勋塔'};
const A=fs.readFileSync(process.argv[2],'utf8').trim().split('\n').map(l=>l.split(' ').map(Number));
const own=new Set([M.origin]);let day=0,line={};const z=[0,0,0],b=[0,0,0];
const flush=()=>{for(const t of [0,1,2])if(line[t])console.log(`  ${t+1}队 ${line[t].join(' ')}`);line={}};
for(const [d,t,k,h,tp] of A){if(d!==day){flush();day=d;console.log(`第 ${d} 天`)}
 const xy=`${Math.floor(h/60)},${h%60}`,L=line[t]??=[],tk=M.tok[h];if(k===2){L.push(`[在${xy}建队]`);continue}
 const nw=!own.has(h);own.add(h);let s=nw?`${xy}${nm[tk]?nm[tk].replace(/级$/,'级'):(/^T\d/.test(tk)?'石板'+tk[1]:/^P/.test(tk)?'门':tk)}`:`跳${xy}`;
 if(nw&&z[t]>0)s+='★';if(nw&&b[t]>0&&(M.ter[h].food||0)>0)s+='◇';if(nw){if(z[t])z[t]--;if(b[t]&&tk!=='T')b[t]--}
 if(k===1)s='飞→'+s;if(tp){s+='⇒'+Math.floor(M.pair.get(h)/60)+','+M.pair.get(h)%60;own.add(M.pair.get(h))}if(/^P/.test(tk)){if(z[t])z[t]--;if(b[t])b[t]--}
 if(nw&&tk==='Z2')z[t]=8;if(nw&&tk==='B3')b[t]=10;L.push(s)}
flush();
