'use strict';
// Enumerate simple paths with fixed endpoints on each team's list. Keep the other teams in place.
const {Sim,read,write,pack,T,H,M,aw,fd,ty,adj,must,pr}=require('./round4-model.cjs');
const [input,out,step='5',start='0',end='1080']=process.argv.slice(2);
const L = read(input),b=new Sim(),r=new Sim(),c=[],hit=new Set(),ix=new Int32Array(3600).fill(-1);
let best = 0,count=0,good=0,exact=0;
const W = 45/136;
for (let i = 0;i<L.length;i++) {
  if (i%20===0) {
    let s = new Sim();
    s.copy(b);
    c.push(s)
  }
  b.step(L[i]);
  ix[H(L[i])]=i;
  if (pr[H(L[i])]>=0)ix[pr[H(L[i])]]=i
}
console.log('base',b.report());
function value(s) {
  return s.score+W*s.left()
}
const hist = [];
for (let i = +start;i<Math.min(+end,L.length);i++) {
  const t = T(L[i]),h=H(L[i]),slots=[];
  if (M(L[i])!==0)continue;
  for (let j = i+1;j<L.length&&slots.length<=+step;j++)if (T(L[j])===t) {
    if (M(L[j]))break;
    const e = H(L[j]);
    if (slots.length) {
      const n = slots.length,prev=slots.map(k=>H(L[k])),orig=new Set(prev),forced=prev.filter(x=>must[x]||ty[x]===22);
      const allow = new Set(prev),seq=[],seen=new Set([h,809,e]),ca=c[Math.floor(i/20)];
      let ds0 = 0;
      for (let x of prev)ds0+=aw[x]-W*(Math.max(0,fd[x])*.8+40);
      function test() {
        if (seq.every((x,k)=>x===prev[k]))return;
        count++;
        let idx = 0;
        r.copy(ca);
        let ok = true;
        for (let k = i-i%20;k<L.length;k++) {
          let a = L[k];
          if (k===slots[idx])a=pack(t,seq[idx++]);
          if (!r.step(a)) {
            ok=false;
            break
          }
          if (k===j+20&&r.jc>b.jc+60) {
            ok=false;
            break
          }
        }
        if (!ok||r.miss||r.g!==8||r.day>92)return;
        good++;
        const diff = value(r)-value(b);
        if (diff<-0.01||(!diff&&r.jc>=b.jc&&r.bonus===b.bonus))return;
        const key = r.report().join();
        if (hit.has(key))return;
        hit.add(key);
        const X = L.slice();
        slots.forEach((a,k)=>X[a]=pack(t,seq[k]));
        if (r.day<=90&&r.left()>=0&&r.score>b.score) {
          exact++;
          write(out+'-legal'+exact+'.txt',X)
        }
        hist.push({i,j,prev,seq:seq.slice(),report:r.report(),diff});
        console.log(JSON.stringify(hist.at(-1)));
        write(out+'-'+hist.length+'.txt',X);
        if (diff>best) {
          best=diff;
          write(out+'-best.txt',X)
        }
      }
      function dfs(x,left,f,ds) {
        if (f>left)return;
        if (left===0) {
          if (adj[x].includes(e)&&ds>=ds0-22)test();
          return
        }
        for (let y of adj[x]) {
          if (seen.has(y)||ix[y]>=0&&!allow.has(y)||pr[y]>=0&&!allow.has(y))continue;
          if (left===1&&!adj[y].includes(e))continue;
          seq.push(y);
          seen.add(y);
          dfs(y,left-1,f-Number(must[y]||ty[y]===22),ds+aw[y]-W*(Math.max(0,fd[y])*.8+40));
          seen.delete(y);
          seq.pop()
        }
      }
      dfs(h,n,forced.length,0)
    }
    slots.push(j);
  }
}
console.log({count,good,exact,best})
