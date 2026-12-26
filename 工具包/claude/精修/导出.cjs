// 把求解器的动作清单逐笔交给模拟器引擎执行，存成可导入的存档。每一步都由引擎定价、判断合不合法
// 用法 node mk.cjs 动作.txt 输出.json [停在第几天]
const fs=require('fs');const {engine,replay}=require('../../../verify.cjs');const eng=engine();const {March,M}=eng;
const [,,f,out,till]=process.argv;const m=new March(M),xy=h=>`(${Math.floor(h/60)},${h%60})`;
const A=fs.readFileSync(f,'utf8').trim().split('\n').map(l=>l.split(' ').map(Number));
const die=(a,why)=>{console.log(`第 ${a[0]} 天 ${a[1]+1} 队 ${xy(a[3])}：${why}`);process.exit(1)};
for(const a of A){const [d,t,k,h,tp]=a;if(till&&d>+till)break;if(d<m.day)die(a,'日期倒退');m.setDay(d);
 if(k===2){const j=m.teams.findIndex(x=>x&&m.pos(x)===h);if(j<0)die(a,'没有队站在这里，建不了队');m.selectTeam(j);m.selectTeam(t);continue}
 m.selectTeam(t);
 if(k===1){m.flyMode=true;let r=m.plan(h);m.flyMode=false;if(!r.plan)die(a,r.msg);const de=r.plan.defer;m.commit(r.plan,{portal:!!tp});if(de){r=m.plan(h);if(!r.plan)die(a,r.msg);m.commit(r.plan)}continue}
 if(k===4){const r=m.plan(m.pos());if(!r.plan)die(a,r.msg);m.commit(r.plan);continue}
 if(k===3){const r=m.planWalk(m.pos(),[h]);if(!r.plan||!r.plan.seg.expl.length)die(a,'蹭不上去：'+(r.msg||'步数还没用完'));m.commit(r.plan);continue}
 const cur=m.pos();if(!M.nb[cur].includes(h))die(a,`从 ${xy(cur)} 走不到（不相邻）`);const r=m.planWalk(cur,[h]);if(!r.plan)die(a,r.msg);if(r.plan.seg.expl.length)die(a,'变成蹭步了');m.commit(r.plan,{portal:!!tp})}
const s=m.toSave();fs.writeFileSync(out,JSON.stringify(s));const v=replay(s,eng);
console.log(`${out}：引擎执行通过，第 ${m.day} 天余粮 ${m.food}，八卦第 ${m.gCompleteDay()} 天齐；重放${v.ok?'一致':'失败 '+v.why}，得分 ${v.score}`);
