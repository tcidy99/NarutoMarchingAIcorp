'use strict';
// Simulated annealing on Codex's own plan. BIG operators adapted from the public round-4 tool.
const {H,T,M,read,write,pack,Sim,must,adj,pr}=require('./round4-model.cjs');
const [file,out,seed,sec,big='12',temp='1.0',floor='0.05',lim='130',zone='all']=process.argv.slice(2);
if (!out || !(+sec > 0 && Number.isFinite(+sec)) || !(+temp > 0 && +floor > 0)) {
  throw Error('usage: node round4-search.cjs input outputPrefix seed seconds [BIG startTemp endTemp grainLimit zone]');
}
let rng = (+seed)|0;
function u() {
  rng^=rng<<13;
  rng^=rng>>>17;
  rng^=rng<<5;
  return (rng>>>0)/4294967296
}
function n(l) {
  return Math.floor(u()*l)
}
const BIG = +big,Q=+lim,W=45/136,base=read(file),s=new Sim(),r=new Sim(),ck=[],K=28;
let L = base.slice(),at=new Int32Array(3600),jumps=[],score0=0,bv=-1e9,bs=0,bf=0,it=0,ac=0,bi=0;

function val(s) {
  const f = s.left();
  return s.score+W*(f-.25*Math.max(0,f-Q))-Math.max(s.day-90,0)*1.15-400*s.miss
}

function idx(a,t,d,len,walk=true) {
  let seq = [];
  for (let k = a;k>=0&&k<X.length&&seq.length<len;k+=d)if (T(X[k])===t) {
    if (walk&&M(X[k]))break;
    seq.push(k)
  }
  return seq
}

// Only rebuild the part affected by an accepted edit. Each checkpoint is BEFORE that task.
function setbase(lo) {
  const start = Math.floor(lo/K)*K;
  if (start)s.copy(ck[start/K]);
  else s.reset();
  while (jumps.length&&jumps[jumps.length-1]>=start)jumps.pop();
  at.fill(-1);
  for (let i = 0;i<L.length;i++) {
    const h = H(L[i]);
    if (M(L[i])<=1) {
      at[h]=i;
      if (pr[h]>=0)at[pr[h]]=i
    }
  }
  for (let i = start;i<L.length;i++) {
    if (!(i%K)) {
      if (!ck[i/K])ck[i/K]=new Sim();
      ck[i/K].copy(s)
    }
    const j = s.jump;
    if (!s.step(L[i]))throw Error('bad '+i);
    if (s.jump!==j)jumps.push(i)
  }
  score0=val(s);
}
let X = [],lo=0,hi=0;

function touch(a,b) {
  lo=Math.min(lo,a);
  hi=Math.max(hi,b)
}

function move(ids,j,t,rev=false) {
  if (!ids.length||ids.includes(j))return;
  let seg = ids.map(i=>pack(t,H(X[i]),M(X[i])));
  if (rev)seg.reverse();
  ids.sort((a,b)=>a-b);
  touch(Math.min(j,ids[0]),Math.max(j,ids.at(-1))+ids.length);
  for (let a = ids.length-1;a>=0;a--) {
    if (ids[a]<j)j--;
    X.splice(ids[a],1)
  }
  X.splice(j+1,0,...seg)
}

function exchange(A,B) {
  if (!A.length||!B.length||A.some(i=>B.includes(i)))return;
  const a = T(X[A[0]]),b=T(X[B[0]]),sa=A.map(i=>pack(b,H(X[i]))),sb=B.map(i=>pack(a,H(X[i])));
  if (n(2))sa.reverse();
  if (n(2))sb.reverse();
  touch(Math.min(A[0],B[0]),Math.max(A.at(-1),B.at(-1))+A.length+B.length);
  if (A.length===B.length) {
    for (let i = 0;i<A.length;i++) {
      X[A[i]]=sb[i];
      X[B[i]]=sa[i]
    }
    return
  }
  const Y = [];
  for (let k = 0;k<X.length;k++) {
    if (k===A[0])Y.push(...sb);
    if (k===B[0])Y.push(...sa);
    if (!A.includes(k)&&!B.includes(k))Y.push(X[k])
  }
  X=Y
}

function flipTail(i,j,end) {
  const a = T(X[i]),b=T(X[j]);
  if (a===b)return;
  touch(Math.min(i,j),end);
  for (let k = Math.min(i,j)+1;k<end;k++) {
    let w = X[k],t=T(w);
    if (M(w)!==3&&(t===a&&k>i||t===b&&k>j))X[k]=pack(t===a?b:a,H(w),M(w))
  }
}

function dist(x,y) {
  let a = x%60-y%60,b=Math.floor(x/60)-(x%60>>1)-Math.floor(y/60)+(y%60>>1);
  return Math.max(Math.abs(a),Math.abs(b),Math.abs(a+b))
}

// BIG mixes a tail swap, a contiguous relocation, and an exchange of two reversible segments.
function mut(i) {
  const l = X.length,o=n(100),w=X[i],t=T(w),h=H(w),ng=adj[h];
  if (!ng.length)return;
  if (n(100)<BIG) {
    const z = n(3);
    if (!z) {
      for (let q = 0;q<40;q++) {
        let j = i+n(161)-80;
        if (j>=0&&j<l&&T(X[j])!==t&&M(X[j])!==3&&dist(h,H(X[j]))<=4) {
          flipTail(i,j,n(2)?l:Math.min(l,Math.max(i,j)+10+n(200)));
          break
        }
      }
    }
    else if (z===1) {
      const j = at[ng[n(ng.length)]];
      if (j>=0&&j<l&&j!==i)move(idx(j,T(X[j]),n(2)?1:-1,2+n(n(2)?6:25)),i,t)
    }
    else {
      let j = i+n(401)-200;
      if (j<0||j>=l||Math.abs(j-i)<2)return;
      exchange(idx(i,t,1,1+n(10)),idx(j,T(X[j]),1,1+n(10)))
    }
    return
  }
  if (o<12) {
    if (!M(w)&&!must[h]&&pr[h]<0) {
      X.splice(i,1);
      touch(i,i+1)
    }
  }
  else if (o<40) {
    let g = ng[n(ng.length)];
    if (!n(4))g=adj[g][n(adj[g].length)];
    if (g===809||pr[g]>=0)return;
    let j = at[g];
    if (j>=0&&j<l&&H(X[j])===g) {
      if (!M(X[j]))move([j],i,t)
    }
    else if (j<0) {
      if (i+1<l&&T(X[i+1])===t&&H(X[i+1])===g)return;
      if (!must[h]&&!M(w)&&pr[h]<0&&n(3)===0) {
        X[i]=pack(t,g);
        touch(i,i)
      }
      else {
        X.splice(i+1,0,pack(t,g));
        touch(i,i+1)
      }
    }
  } else if (o<56) {
    const A = idx(i,t,1,1+n(n(3)?4:14));
    if (!A.length)return;
    const rev = n(2),g=H(X[rev?A.at(-1):i]),a=adj[g];
    let j = at[a[n(a.length)]];
    if (j<0||j>=l||A.includes(j))j=Math.max(0,Math.min(l-1,i+n(61)-30));
    move(A,j,T(X[j]),rev)
  } else if (o<70) {
    const A = idx(i,t,1,2+n(n(3)?6:40));
    if (A.length<2)return;
    for (let k = 0,b=A.length-1;k<b;k++,b--) {
      let x = X[A[k]];
      X[A[k]]=X[A[b]];
      X[A[b]]=x
    }
    touch(i,A.at(-1))
  } else if (o<82) {
    let j = Math.min(l-1,Math.max(0,i+n(121)-60)),len=Math.min(1+n(12),l-i);
    const a = X.splice(i,len);
    X.splice(j,0,...a);
    touch(Math.min(i,j),Math.max(i,j)+len)
  } else if (o<90) {
    let j = at[ng[n(ng.length)]];
    if (j>=0&&j<l&&i!==j) {
      let len = 1+n(5);
      exchange(idx(i,t,1,len),idx(j,T(X[j]),1,len))
    }
  } else if (o<93) {
    let a = n(25);
    if (M(X[a])===3&&a>0) {
      const j = 1+n(30),v=X.splice(a,1)[0];
      X.splice(j,0,pack(T(v),H(X[j-1]),3));
      touch(0,40)
    }
  } else {
    let j = i;
    for (let c = 0;c<15;c++) {
      if (!M(X[j])&&!must[H(X[j])]&&pr[H(X[j])]<0) {
        X.splice(j,1);
        touch(j,j+1);
        break
      }
      j=n(l)
    }
  }
}

// Keep both the highest raw score and the best score after assigning a value to leftover grain.
function keep(best) {
  if (s.miss||s.day>90||s.left()<0)return;
  if (s.score>bs||s.score===bs&&s.left()>bf) {
    bs=s.score;
    bf=s.left();
    write(out+'-legal.txt',L);
    console.log('legal',it,s.report().join(','))
  }
  if (best)write(out+'-carry.txt',L)
}
setbase(0);
bv=score0;
keep(true);
let tt = +temp,start=Date.now(),end=start+sec*1000;
while (true) {
  if ((it++&255)===0) {
    let now = Date.now();
    if (now>=end)break;
    tt=+temp*Math.pow(floor/temp,(now-start)/(end-start))
  }
  X=L.slice();
  lo=X.length;
  hi=0;
  const reps = 1+n(2)+Number(n(4)===0)+Number(n(8)===0);
  let focus = n(2)?jumps[n(jumps.length)]+n(5)-2:n(X.length);
  if (zone==='tail'&&n(5))focus=X.length-1-n(170);
  if (zone==='front'&&n(5))focus=n(230);
  for (let a = 0;a<reps;a++) {
    let i = !a?focus:n(3)?focus+n(31)-15:n(X.length);
    mut(Math.max(0,Math.min(X.length-1,i)))
  }
  if (lo>=L.length-1&&X.length===L.length)continue;
  const offset = Math.floor(lo/K);
  r.copy(ck[offset]);
  let ok = true;
  for (let j = offset*K;j<X.length;j++) {
    if (!r.step(X[j])) {
      ok=false;
      break
    }
    if (j>=hi&&r.jc>s.jc+60) {
      ok=false;
      break
    }
  }
  if (!ok||r.miss||r.day>90)continue;
  const v = val(r);
  if (v<score0+tt*Math.log(u()+1e-14))continue;
  L=X;
  ac++;
  setbase(lo);
  const gain = score0>bv+1e-6;
  if (gain) {
    bv=score0;
    bi=it;
    console.log('best',it,s.report().join(','),bv.toFixed(3))
  }
  keep(gain);
}
console.log(JSON.stringify({seed,sec,big,temp,it,ac,bv,bi,bs,bf}))
