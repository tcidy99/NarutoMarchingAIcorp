'use strict';
// Independent Node.js port of the public all-season task-list model. The simulator is authoritative.
const fs = require('node:fs'),path=require('node:path');
const map = fs.readFileSync(path.join(__dirname,'../../工具包/claude/精修/map.txt'),'utf8').trim().split(/\r?\n/).map(l=>l.split(/\s+/).map(Number));
const N = 3600, ty=map.map(a=>a[0]),aw=map.map(a=>a[1]),fd=map.map(a=>a[2]),st=map.map(a=>a[3]),pr=map.map(a=>a[4]);
const must = ty.map(x=> x>=4&&x<=13&&x!==7||x===15||x===16||x>=18&&x<=21);
const need = must.filter(Boolean).length;
const nb = ty.map((v,h)=>[60,1+60*(h&1),1-60+60*(h&1),-60,-61+60*(h&1),-1+60*(h&1)].map(d=>h+d).filter(x=>ty[x]&&Math.abs(x%60-h%60)<2));
const adj = nb.map((a,h)=>pr[h]>=0?a.concat(nb[pr[h]]):a);
const near = new Uint8Array(N*N);
for (let h = 0;h<N;h++)for (let v of adj[h])near[h*N+v]=1;
const q = new Int32Array(N),seen=new Int32Array(N),par=new Int32Array(N),route=new Int32Array(N);
let ts = 0;

// A portal links its paired ends for walking only. Flights use the connected owned region.
function bfs(own,u,h,fly=false) {
  if (near[u*N+h]&&!fly)return 0;
  let i = 0,n=1,found=0;
  for (let b of nb[h])if (own[b]) {
    found=1;
    break
  }
  if (!found)return -1;
  ts++;
  q[0]=u;
  seen[u]=ts;
  if (!fly&&pr[u]>=0)seen[pr[u]]=ts;
  while (i<n) {
    const v = q[i++],a=fly?nb[v]:adj[v];
    for (let j = 0;j<a.length;j++) {
      const b = a[j];
      if (fly&&b===h)return 0;
      if (own[b]&&seen[b]!==ts) {
        par[b]=v;
        seen[b]=ts;
        if (!fly&&near[b*N+h]) {
          let len = 0;
          for (let x = b;x!==u;x=par[x])route[len++]=x;
          return len
        }
        if (!fly&&pr[b]>=0)seen[pr[b]]=ts;
        q[n++]=b;
      }
    }
  }
  return -1;
}
// Low 12 bits: tile. Next two: team. Remaining: capture (0), fly (1), probe (2), spawn (3).
const pack = (t,h,m=0)=>h|(t<<12)|(m<<14), H=x=>x&4095,T=x=>(x>>12)&3,M=x=>x>>14;

function read(f) {
  let a = fs.readFileSync(f,'utf8').trim().split(/\r?\n/);
  const n = +a.shift();
  if (a.length!==n)throw Error(f);
  return a.map(r=>pack(...r.split(/\s+/).map(Number)))
}

function write(f,L) {
  fs.writeFileSync(f,L.length+'\n'+L.map(x=>[T(x),H(x),M(x)].join(' ')).join('\n')+'\n')
}

function fromActions(file) {
  const own = new Set([809]),a=[],pos=[];
  for (const row of fs.readFileSync(file,'utf8').trim().split(/\r?\n/)) {
    const [d,t,k,h,g]=row.split(' ').map(Number);
    if (k===2) {
      a.push(pack(t,pos.includes(h)?h:pr[h],3))
    }
    else if (k===3)a.push(pack(t,h,2));
    else if (!own.has(h)) {
      a.push(pack(t,h,k===1?1:0));
      own.add(h);
      if (pr[h]>=0)own.add(pr[h])
    }
    pos[t]=h;
  }
  return a
}

class Sim {
  constructor() {
    this.own=new Uint8Array(N);
    this.p=[809,-1,-1];
    this.r=[6,0,0];
    this.b=[0,0,0];
    this.z=[0,0,0];
    this.x=[0,0,0];
    this.reset()
  }
  reset() {
    this.own.fill(0);
    this.own[809]=1;
    this.p[0]=809;
    this.p[1]=this.p[2]=-1;
    this.r[0]=6;
    this.r[1]=this.r[2]=0;
    this.b.fill(0);
    this.z.fill(0);
    this.x.fill(0);
    this.day=1;
    this.food=6800;
    this.score=7000;
    this.jump=0;
    this.pre=0;
    this.bonus=0;
    this.save=0;
    this.late=0;
    this.g=0;
    this.gd=0;
    this.fly=1;
    this.mer=0;
    this.miss=need;
    this.tents=0;
    this.skip=0;
    this.jc=0;
    this.bad=0;
  }
  copy(s) {
    this.own.set(s.own);
    for (let t = 0;t<3;t++) {
      this.p[t]=s.p[t];
      this.r[t]=s.r[t];
      this.b[t]=s.b[t];
      this.z[t]=s.z[t];
      this.x[t]=s.x[t]
    }
    this.day=s.day;
    this.food=s.food;
    this.score=s.score;
    this.jump=s.jump;
    this.pre=s.pre;
    this.bonus=s.bonus;
    this.save=s.save;
    this.late=s.late;
    this.g=s.g;
    this.gd=s.gd;
    this.fly=s.fly;
    this.mer=s.mer;
    this.miss=s.miss;
    this.tents=s.tents;
    this.skip=s.skip;
    this.jc=s.jc;
    this.bad=s.bad
  }
  next() {
    this.day++;
    this.food+=1600;
    for (let t = 0;t<3;t++)if (this.p[t]>=0)this.r[t]=Math.min(18,this.r[t]+6)
  }
  left() {
    return this.food+(90-this.day)*1600
  }
  pay(c) {
    while (this.food<c)this.next();
    this.food-=c
  }
  gate(t) {
    if (this.b[t])this.b[t]--;
    if (this.z[t])this.z[t]--
  }
  // Allow overtime for diagnostics. A scored candidate must still pass verify.cjs by day 90.
  step(w,log) {
    const h = H(w),t=T(w),k=M(w),p=this.p[t],y=ty[h];
    if (k===3) {
      if (p>=0||!this.p.includes(h))return false;
      this.r[t]=6;
      this.p[t]=h;
      if (log)log.push([this.day,t,2,h,0]);
      return true
    }
    if (p<0||this.own[h]||!y)return false;
    if (k===2) {
      if (this.r[t]||this.x[t]||!this.own[p]||!near[p*N+h]||this.food<50)return false;
      this.food-=50;
      this.p[t]=h;
      if (y===7)this.mer++;
      if (log)log.push([this.day,t,3,h,0]);
      return true
    }
    const fly = k===1,settle=h===p;
    if (!settle&&!this.own[p]||y===8&&this.b[t])return false;
    if (fly) {
      if (this.fly<=0||bfs(this.own,p,h,true)<0)return false
    }
    else if (!settle) {
      let n = bfs(this.own,p,h);
      if (n<0)return false;
      if (n) {
        const c = this.g<8?10:8;
        this.jump+=n;
        this.jc+=c*n;
        if (this.g<8)this.pre+=n;
        for (let a = n-1;a>=0;a--) {
          this.pay(c);
          const v = route[a];
          if (ty[v]===22)this.gate(t);
          if (log)log.push([this.day,t,0,v,0])
        }
      }
    }
    let step = st[h];
    if (this.x[t]&&!fly) {
      this.x[t]--;
      step=0
    }
    while (this.r[t]<step)this.next();
    if (this.day===1&&y===7&&this.mer&&!settle)this.next();
    let raw = y!==8?fd[h]:this.day>=57?-100:this.day>=36?-150:this.day>=22?-200:this.day>=15?-250:-300;
    const discount = raw>0&&this.b[t]?raw*4/10:0;
    const c = (fly||settle?0:this.g===8?40:50)+raw-discount-(this.g===8&&raw>0?raw/5:0);
    this.pay(c);
    this.save+=discount;
    let b = this.z[t]?aw[h]*4/10:0;
    this.bonus+=b;
    this.score+=aw[h]+b;
    this.gate(t);
    this.r[t]=Math.min(18,this.r[t]-step);
    this.own[h]=1;
    this.p[t]=h;
    if (must[h])this.miss--;
    if (y===9||y===10) {
      if (++this.g===8)this.gd=this.day
    }
    if (y===12)this.fly++;
    if (fly)this.fly--;
    if (y===7)this.mer++;
    if (y===8) {
      this.late+=300+raw;
      this.tents++
    }
    if (y===14)this.x[t]=5;
    if (y===15)this.b[t]=10;
    if (y===16)this.z[t]=8;
    if (y===22) {
      this.own[pr[h]]=1;
      this.gate(t)
    }
    if (log)log.push([this.day,t,fly?1:settle?4:0,h,0]);
    return true
  }
  run(L,log) {
    this.reset();
    for (let i = 0;i<L.length;i++)if (!this.step(L[i],log)) {
      this.skip++;
      if (log)console.log('skip',i,T(L[i]),H(L[i]),M(L[i]))
    }
    return this
  }
  report() {
    return [this.score,this.left(),this.jump,this.jc,this.gd,this.day,this.bonus,this.save,this.late,this.miss,this.skip]
  }
}

function actions(L) {
  const log = [],s=new Sim().run(L,log),last=[-1,-1,-1];
  for (let i = 0;i<log.length;i++) {
    const [d,t,k,h]=log[i],j=last[t];
    if (j>=0&&(k===0||k===3)&&log[j][2]===0&&pr[log[j][3]]>=0&&!nb[log[j][3]].includes(h))log[j][4]=1;
    last[t]=i
  }
  const pos = [];
  for (let a of log) {
    let [d,t,k,h,g]=a;
    if (k===2&&!pos.includes(h)) {
      a[3]=h=pr[h];
      if (!pos.includes(h))throw Error('spawn')
    }
    pos[t]=g?pr[h]:h
  }
  return log.map(a=>a.join(' ')).join('\n')+'\n'
}

module.exports={map,ty,aw,fd,st,pr,nb,adj,near,must,pack,H,T,M,read,write,fromActions,Sim,actions,bfs,route};
if (require.main===module) {
  let L = process.argv[2]?read(process.argv[2]):fromActions(path.join(__dirname,'round3-actions.txt'));
  const a = actions(L);
  console.log(L.length,new Sim().run(L).report());
  if (process.argv[3])fs.writeFileSync(process.argv[3],a);
  if (!process.argv[2])console.log(a===fs.readFileSync(path.join(__dirname,'round3-actions.txt'),'utf8'))
}
