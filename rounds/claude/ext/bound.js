const {builtin}=require('./load');const M=builtin();
const items=[];for(let h=0;h<3600;h++){if(!M.pass(h)||h===M.origin)continue;const t=M.ter[h];const tent=t.name==='Tent';
 const c=tent?40-300+50*0:40+Math.round(t.food*.8);items.push({h,a:t.award,c,tok:M.tok[h]});}
let budget=6800+1600*89;let free=items.filter(i=>i.c<=0);budget-=free.reduce((s,i)=>s+i.c,0);
const rest=items.filter(i=>i.c>0).sort((x,y)=>y.a/y.c-x.a/x.c);
let s=0,n=free.length,used={},last;for(const i of rest){if(budget<i.c)continue;budget-=i.c;s+=i.a;n++;used[i.tok]=(used[i.tok]||0)+1;last=i}
console.log('UB all post-G, no jumps:',s+7000,n,last.tok,used,'budget',6800+1600*89);
