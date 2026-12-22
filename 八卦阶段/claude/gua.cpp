// 八卦阶段搜索：求“离理想差多少粮”（差距）最小，算到八卦集齐那天结束。一张有先后的目标清单（八个八卦必拿，其余可选），逐日模拟，退火改清单
// 差距 = 花掉的亏损 + 战勋没拿到的 + 兵粮、飞雷神没用好的 + 80×(集齐天数−8)
//   花掉的亏损 = 八卦前溢价(10+地块粮×20%) + 低级地少分(1级32/2级16，只算八卦前) + 跳步(10/8) + 开传送门(50/40) + 营地(八卦前10，每座再−40) − 兵粮省 − 飞雷神省
//   战勋 = 理想值 − 已得加分折粮 − 留存（没用的塔以后去收剩下的 boss、历练，按真实距离每跳 8 粮，取最划算的走法，见 chain.h）
//   兵粮 = 1120 − 剩余次数×56；飞雷神 = 600 − 200×(手里的 + 没拿的大 boss)
// 用法 ./gua 种子 秒数 输出.txt [起始方案.txt]
#include "coreg.h"
#include <cstring>
struct Item{int8_t t;int16_t h;int8_t m;};           // 队、目标格、方式 0走 1飞 2等八卦集齐 3等这一格被占（谁占都行）
struct Gen{vector<Item> it;int src[3],k[3];int cz[3];int wp;};
struct Act{int8_t day,t,kind;int16_t h;int8_t tp;};  // kind 0走 1飞并落脚 2建队
struct Res{double loss;int gday,tday,food,jumps,fly,miss;double war;};
static int gTot=8;
static int cid[N],nc=0; static vector<uint8_t> DM_; // 压缩编号的步数表（含传送门）
inline int DD(int a,int b){return DM_[cid[a]*nc+cid[b]];}
void buildD(){ vector<int> v; for(int h=0;h<N;h++){cid[h]=-1;if(PS[h]){cid[h]=nc++;v.push_back(h);}} DM_.assign(nc*nc,255); vector<int> q(N); for(int s:v){ uint8_t*d=&DM_[cid[s]*nc]; int a=0,b=0;q[b++]=s;d[cid[s]]=0; while(a<b){int u=q[a++]; for(int i=0;i<nn[u];i++){int x=nb[u][i]; if(d[cid[x]]==255){d[cid[x]]=d[cid[u]]+1;q[b++]=x;} if(TY[x]==PT){int e=PR[x]; if(d[cid[e]]==255){d[cid[e]]=d[cid[u]]+1;q[b++]=e;}}}} } }
#include "chain.h"
static Chain CH; static double WAR0=0; // 理想：两座塔打完 7 个目标，另 3 次带上 3 个大卦
static vector<int> LOCK; static double LP=0; // 先锁定“战勋必须打中”的目标，没打中就罚，后期放开
struct Sim{
  int hit[N],hk=0;
  uint8_t own[N]; int food,G,fly,day,merch,jumps; double loss,war;
  struct Tm{int pos,bank,x,b,z,on,d1; int idx,pn,pi; int16_t ph[400];int8_t pt[400];}T[3];
  int16_t resv[N]; int dist[N],par[N],stamp[N],tick=0;int8_t via[N]; vector<pair<int,int>> hp; vector<Act>*log=nullptr; vector<int> rs;
  Sim(){memset(hit,0,sizeof hit);memset(stamp,0,sizeof stamp);memset(resv,0,sizeof resv);}
  bool g()const{return G==gTot;}
  void grant(Tm&t,int h){ if(TY[h]==X1)t.x=5; else if(TY[h]==B3)t.b=10; else if(TY[h]==Z2)t.z=8; }
  // 占一格。fl=飞过去的（不付移动粮）
  void take(int ti,int h,bool fl){
    Tm&t=T[ti]; int rf=rawFood(h,day); bool bb=t.b>0; int c=(fl?0:(g()?40:50))+chal(rf,bb,g(),TY[h]==TT); int a=bonus(AW[h],t.z>0);
    if(t.z>0){war+=a-AW[h];t.z--;hit[h]=hk;} if(t.b>0&&rf>=0)t.b--;
    int st=ST[h]; if(!fl&&t.x>0){st=0;t.x--;} t.bank=min(18,t.bank-st);
    food-=c; { bool on=!g(); int mv=on?50:40; double q=0; if(TY[h]==PT)q=mv; else if(TY[h]==TT)q=(on?10:0)+(day>=57?200:day>=36?150:day>=22?100:day>=15?50:0)-40; else { if(on)q+=10+.2*rf+(TY[h]==L1?32:TY[h]==L2?16:0); if(bb&&rf>0)q-=.4*rf; q-=(a-AW[h])*IM; } if(fl)q-=mv; loss+=q; } own[h]=1; if(TY[h]==SG||TY[h]==BG)G++; if(TY[h]==BB)fly++; if(day==1&&TY[h]==MC)merch++;
  }
  // 桶队列 A*：下界 = 步数 × 当前最便宜的一步
  static const int BK=2048; int hd[BK]; int nx[12000],nv[12000],nd_[12000],cnt_;
  void path(int ti,int goal,int cz,int wp){
    Tm&t=T[ti]; tick++; bool gg=g(); int jc=gg?8:10; bool z=t.z>0; int mw=gg?min(8,wp):10; if(z)mw=min(mw,1);
    // 反向距离：对称图，直接用 D(goal,·)
    const uint8_t*dg=&DM_[cid[goal]*nc]; memset(hd,-1,sizeof hd); cnt_=0; int base=0; auto push=[&](int f,int v,int d){ nx[cnt_]=hd[f&(BK-1)];nv[cnt_]=v;nd_[cnt_]=d;hd[f&(BK-1)]=cnt_++; };
    stamp[t.pos]=tick;dist[t.pos]=0;par[t.pos]=-1; int f0=mw*dg[cid[t.pos]]; push(f0,t.pos,0); base=f0; int idle=0; bool ok=false;
    while(idle<BK){
      int e=hd[base&(BK-1)]; if(e<0){base++;idle++;continue;} idle=0; hd[base&(BK-1)]=nx[e]; int u=nv[e],d=nd_[e]; if(d>dist[u])continue; if(u==goal){ok=true;break;}
      for(int i=0;i<nn[u];i++){ int v=nb[u][i]; int w;
        if(own[v]) w=jc; else {
          if(day==1&&TY[v]==MC&&merch>=1) continue;
          w=gg?lowpen[v]+wp:lossPre[v];
          if(v!=goal){ if(TY[v]==Z2||TY[v]==B3)w+=300; w+=resv[v]; }
          if(z){ w+=cz-(int)(0.4*AW[v]*IM); if(w<1)w=1; }
        }
        if(TY[v]==PT){ if(z)w+=cz; int x=PR[v]; int nd=d+w; if((stamp[x]!=tick||nd<dist[x])&&cnt_<11990){stamp[x]=tick;dist[x]=nd;par[x]=u;via[x]=1;push(max(base,nd+mw*dg[cid[x]]),x,nd);} }
        int nd=d+w; if((stamp[v]!=tick||nd<dist[v])&&cnt_<11990){stamp[v]=tick;dist[v]=nd;par[v]=u;via[v]=0;push(max(base,nd+mw*dg[cid[v]]),v,nd);}
      }
    }
    t.pn=t.pi=0; if(!ok)return; static int tmp[400];int n=0; for(int x=goal;x!=t.pos&&n<399;x=par[x])tmp[n++]=x; if(n>=399)return;
    for(int i=n-1;i>=0;i--){int x=tmp[i]; t.ph[t.pn]=via[x]?PR[x]:x; t.pt[t.pn++]=via[x];}
  }
  bool flyOK(int p,int h){ if(fly<=0||own[h])return false; tick++; static int q[N];int a=0,b=0;q[b++]=p;stamp[p]=tick;dist[p]=0; while(a<b){int u=q[a++]; for(int i=0;i<nn[u];i++){int v=nb[u][i]; if(v==h)return true; if(own[v]&&stamp[v]!=tick){stamp[v]=tick;dist[v]=0;q[b++]=v;}}} return false; }
  void spawn(int u,int p){ Tm&t=T[u]; t.on=1;t.pos=p;t.bank=6;t.x=t.b=t.z=0;t.d1=0;t.idx=-1; if(log)log->push_back({(int8_t)day,(int8_t)u,2,(int16_t)p,0}); }
  enum{DONE,FOOD,STEPS,WAIT};
  int adv(const Gen&ge,int idx){
    const Item&it=ge.it[idx]; int ti=it.t; Tm&t=T[ti];
    if(it.m==2) return g()?DONE:WAIT;
    if(it.m==3) return own[it.h]?DONE:WAIT;
    if(own[it.h]) return DONE;
    if(it.m==1&&flyOK(t.pos,it.h)){
      int st=ST[it.h]; if(st>0&&t.bank<1) return STEPS; int c=chal(rawFood(it.h,day),t.b>0,g(),TY[it.h]==TT); if(food<c)return FOOD;
      fly--; take(ti,it.h,true); t.pos=it.h; if(log)log->push_back({(int8_t)day,(int8_t)ti,1,it.h,0}); if(TY[it.h]==PT){if(t.b>0)t.b--;if(t.z>0)t.z--;} else grant(t,it.h); return DONE;
    }
    if(t.idx!=idx||t.pi>=t.pn){ path(ti,it.h,ge.cz[ti],ge.wp); t.idx=idx; if(!t.pn) return WAIT; }
    while(t.pi<t.pn){
      int h=t.ph[t.pi]; bool tp=t.pt[t.pi]; bool gg=g();
      if(own[h]){ int c=gg?8:10; if(food<c)return FOOD; food-=c;loss+=c;jumps++; }
      else { if(day==1&&TY[h]==MC&&merch>=1){t.idx=-1;return adv(ge,idx);} if(ST[h]>0&&t.x==0&&t.bank<1)return STEPS; int c=(gg?40:50)+chal(rawFood(h,day),t.b>0,gg,TY[h]==TT); if(food<c)return FOOD;
        take(ti,h,false); if(!tp&&TY[h]!=PT)grant(t,h); }
      if(log)log->push_back({(int8_t)day,(int8_t)ti,0,(int16_t)h,(int8_t)tp});
      t.pos=tp?PR[h]:h; if(TY[h]==PT){ if(tp)own[PR[h]]=1; if(t.b>0)t.b--; if(t.z>0)t.z--; }
      t.pi++;
      if(day==1&&ST[h]>0){ t.d1++; for(int u=1;u<3;u++)if(!T[u].on&&ge.src[u]==ti&&ge.k[u]==t.d1)spawn(u,t.pos); }
      if(g()&&!gg){ for(auto&x:T)x.idx=-1; if(!own[it.h]) return adv(ge,idx); }
      if(own[it.h]) return DONE;
    }
    t.idx=-1; return adv(ge,idx);
  }
  Res run(const Gen&ge,vector<Act>*lg=nullptr,int DM=10){
    log=lg; hk++; memset(own,0,sizeof own); own[ORG]=1; food=6800;G=0;fly=1;merch=0;jumps=0;loss=0;war=0; for(auto&t:T){t.on=0;t.idx=-1;} day=1; T[0].on=1;T[0].pos=ORG;T[0].bank=6;T[0].x=T[0].b=T[0].z=0;T[0].d1=0;
    for(int h:rs)resv[h]=0; rs.clear(); for(auto&i:ge.it)if(i.m<2&&(TY[i.h]==LL||TY[i.h]==MB||TY[i.h]==BB||TY[i.h]==BG)){resv[i.h]=150;rs.push_back(i.h);}
    int n=ge.it.size(); static thread_local vector<char> dn; dn.assign(n,0); int left=n,lo=0,gday=0,tday=0; Res r;
    for(;day<=DM&&left&&!(gday&&gday<day);day++){
      if(day>1){food+=1600; for(auto&t:T)if(t.on)t.bank=min(18,t.bank+6);}
      for(;;){ bool pro=false; int seen=0; while(lo<n&&dn[lo])lo++;
        for(int i=lo;i<n&&seen!=7;i++){ if(dn[i])continue; int t=ge.it[i].t; if(seen>>t&1)continue; seen|=1<<t; if(!T[t].on)continue; int e=adv(ge,i); if(e==DONE){dn[i]=1;left--;pro=true;  break;} if(e==FOOD)break; }
        if(g()&&!gday)gday=day;
        if(pro)continue;
        if(day==1){ bool c=false; for(int u=1;u<3;u++)if(!T[u].on&&T[ge.src[u]].on){spawn(u,T[ge.src[u]].pos);c=true;} if(c)continue; }
        break; }
    }
    if(!gday)gday=99; int miss=gTot-G; tday=0; int nB=0,bc=0; for(int h=0;h<N;h++){ int t=TY[h]; if(t==TT&&own[h])tday++; if(own[h])continue; if(t==B3)bc+=10; else if(t==BB)nB++; }
    static thread_local vector<pair<int,int>> tm; tm.clear(); for(auto&t:T)if(t.on){bc+=t.b; if(t.z>0)tm.push_back({t.pos,t.z});} double F=CH.keep(own,tm)+56.0*bc+200.0*(fly+nB);
    double L=loss-F+WAR0+1720+80*(min(gday,DM+1)-8)+miss*4000; if(LP>0)for(int h:LOCK)if(hit[h]!=hk)L+=LP; if(miss){double far=0; for(int h=0;h<N;h++)if((TY[h]==SG||TY[h]==BG)&&!own[h]){int b=99;for(auto&t:T)if(t.on)b=min(b,DD(t.pos,h));far+=b;} L+=far*30;}
    r={L,gday,tday,food,jumps,fly,miss,war}; return r;
  }
};
vector<int> must,opt_,ways; int near_[N][8];
void save(const Gen&g,const Res&r,const char*f){ FILE*p=fopen(f,"w"); fprintf(p,"loss %.1f gday %d tday %d food %d jumps %d fly %d miss %d war %.0f\n",r.loss,r.gday,r.tday,r.food,r.jumps,r.fly,r.miss,r.war); fprintf(p,"%d %d %d %d %d %d %d %d\n",g.src[1],g.k[1],g.src[2],g.k[2],g.cz[0],g.cz[1],g.cz[2],g.wp); fprintf(p,"%zu\n",g.it.size()); for(auto&i:g.it)fprintf(p,"%d %d %d\n",i.t,i.h,i.m); fclose(p); }
bool load(Gen&g,const char*f){ FILE*p=fopen(f,"r"); if(!p)return false; char b[400]; if(!fgets(b,400,p))return false; if(fscanf(p,"%d%d%d%d%d%d%d%d",&g.src[1],&g.k[1],&g.src[2],&g.k[2],&g.cz[0],&g.cz[1],&g.cz[2],&g.wp)!=8)return false; int n; if(fscanf(p,"%d",&n)!=1)return false; g.it.clear(); for(int i=0;i<n;i++){int a,h,m; if(fscanf(p,"%d%d%d",&a,&h,&m)!=3)return false; g.it.push_back({(int8_t)a,(int16_t)h,(int8_t)m});} fclose(p); return true; }
#ifndef LIB
int main(int c,char**v){
  loadMap(); buildD(); CH.init(); WAR0=CH.W12[(1<<CH.nt)-1]+3*(120*IM-Chain::SIX);
  if(c>3&&!strcmp(v[1],"dump")){ static Sim S; Gen g; if(!load(g,v[2])){puts("读不了");return 1;} vector<Act> lg; Res z=S.run(g,&lg); FILE*o=fopen(v[3],"w"); for(auto&a:lg)fprintf(o,"%d %d %d %d %d\n",a.day,a.t,a.kind,a.h,a.tp); fclose(o); printf("模型：差距 %.1f 八卦 %d 天 营地 %d 余粮 %d 跳 %d\n",z.loss,z.gday,z.tday,z.food,z.jumps); return 0; }
  int seed=atoi(v[1]); double sec=atof(v[2]); const char*out=v[3]; Rng r(seed);
  for(int h=0;h<N;h++){ if(!PS[h])continue; int t=TY[h]; if(t==SG||t==BG)must.push_back(h); else if(t==Z2||t==LL||t==MB||t==BB||t==B3||t==X1||t==TT){opt_.push_back(h); if(t==Z2)opt_.push_back(h);} if(h!=ORG)ways.push_back(h); }
  static Sim S; Gen cur; bool warm=c>4&&load(cur,v[4]);
  if(!warm){ // 随机起点：按就近把必拿的目标串起来
    double bl=1e18; Gen bg; for(int q=0;q<300;q++){ Gen g; g.src[0]=0;g.k[0]=0;g.src[1]=0;g.k[1]=r.n(2)?99:r.n(7);g.src[2]=r.n(2);g.k[2]=r.n(2)?99:r.n(7); for(int&i:g.cz)i=150+r.n(300); g.wp=1+r.n(6);
        vector<int> G1,T1; for(int h:must)G1.push_back(h); for(int h:opt_)if((TY[h]==Z2&&r.n(3)==0)||(TY[h]!=X1&&TY[h]!=Z2&&r.n(4)==0))G1.push_back(h);
        int p[3]={ORG,ORG,ORG}; for(auto*V:{&G1,&T1}) while(!V->empty()){ int bi=0,bt=0;double bd=1e9; for(int i=0;i<(int)V->size();i++)for(int t=0;t<3;t++){double d=hexd(p[t],(*V)[i])*(0.7+0.9*r.f()); if(d<bd){bd=d;bi=i;bt=t;}} g.it.push_back({(int8_t)bt,(int16_t)(*V)[bi],0}); p[bt]=(*V)[bi]; V->erase(V->begin()+bi); }
        double l=S.run(g).loss; if(l<bl){bl=l;bg=g;} } cur=bg; }
  double cl=S.run(cur).loss; Gen best=cur; double bl=cl; auto t0=chrono::steady_clock::now(); auto el=[&]{return chrono::duration<double>(chrono::steady_clock::now()-t0).count();};
  double Ta=getenv("TA")?atof(getenv("TA")):(warm?40:160),Tb=getenv("TB")?atof(getenv("TB")):5,T=Ta; long it=0; double lastp=0;
  double F0=getenv("F0")?atof(getenv("F0")):0,F1=getenv("F1")?atof(getenv("F1")):1; string curf=string(out)+".cur"; { Gen g; if(F0>0&&load(g,curf.c_str())){cur=g;cl=S.run(cur).loss; Gen b; if(load(b,out)){double x=S.run(b).loss; if(x<cl){best=b;bl=x;}else{best=cur;bl=cl;}} else {best=cur;bl=cl;}} }
  if(getenv("LOCK")){ int a,b; const char*p=getenv("LOCK"); while(sscanf(p,"%d,%d",&a,&b)==2){LOCK.push_back(at(a,b)); p=strchr(p,';'); if(!p)break; p++;} LP=600; cl=bl=S.run(cur).loss; best=cur; }
  while(true){
    if(LP>0&&(it&1023)==0){ double x=F0+(F1-F0)*el()/sec, np=x<.55?600:x<.75?600*(.75-x)/.2:0; if(np!=LP){LP=np; cl=S.run(cur).loss; if(LP==0){best=cur;bl=cl;} else bl=S.run(best).loss;} }
    if((it&15)==0){ double e=el(); if(e>sec)break; static int cyc=getenv("CYC")?atoi(getenv("CYC")):1,cn=0; double fr=e/sec*cyc; if((int)fr>cn){cn=(int)fr; cur=best; cl=bl;} fr-=(int)fr; T=Ta*pow(Tb/Ta,cyc>1?fr:F0+(F1-F0)*e/sec); if(e-lastp>sec/6){lastp=e; fprintf(stderr,"[%d] %.0fs it %ld cur %.0f best %.0f\n",seed,e,it,cl,bl);} }
    it++; Gen g=cur; int reps=1+(r.n(4)==0)+(r.n(8)==0);
    for(int q=0;q<reps;q++){ int n=g.it.size(); int o=r.n(100);
      if(o<26){ int i=r.n(n); Item x=g.it[i]; g.it.erase(g.it.begin()+i); int j=max(0,min(n-1,i+(r.n(2)?1:-1)*(1+r.n(r.n(3)?6:20)))); g.it.insert(g.it.begin()+j,x); }
      else if(o<50){ // 挪到一个离得近的目标旁边，跟它同队
        int i=r.n(n); Item x=g.it[i]; if(x.m>=2){ g.it.erase(g.it.begin()+i); if(r.n(3)==0)x.t=r.n(3); int j=r.n(n); g.it.insert(g.it.begin()+j,x); continue; } g.it.erase(g.it.begin()+i); int bj=-1;double bd=1e9; for(int j=0;j<n-1;j++)if(g.it[j].m<2){double d=hexd(x.h,g.it[j].h)*(0.5+1.5*r.f());if(d<bd){bd=d;bj=j;}} if(bj<0){g.it.push_back(x);continue;} x.t=g.it[bj].t; g.it.insert(g.it.begin()+bj+r.n(2),x); }
      else if(o<56){ int i=r.n(n); g.it[i].t=r.n(3); }
      else if(o<62){ int i=r.n(n),j=r.n(n); swap(g.it[i],g.it[j]); }
      else if(o<66){ int i=r.n(n),j=r.n(n); swap(g.it[i].t,g.it[j].t); }
      else if(o<70){ // 一队的一段反过来
        int t=r.n(3); vector<int> id; for(int i=0;i<n;i++)if(g.it[i].t==t)id.push_back(i); if(id.size()>2){int a=r.n(id.size()),b=min((int)id.size()-1,a+1+r.n(5)); while(a<b){swap(g.it[id[a]],g.it[id[b]]);a++;b--;}} }
      else if(o<76){ // 加一个可选目标
        int h=opt_[r.n(opt_.size())]; bool has=false; for(auto&i:g.it)if(i.m<2&&i.h==h)has=true; if(!has){int bj=0;double bd=1e9; for(int j=0;j<n;j++)if(g.it[j].m<2){double d=hexd(h,g.it[j].h)*(0.5+1.5*r.f());if(d<bd){bd=d;bj=j;}} g.it.insert(g.it.begin()+bj+r.n(2),{g.it[bj].t,(int16_t)h,0});} }
      else if(o<86){ // 加途经点：某个目标附近、或两个目标之间
        int i=r.n(n); if(g.it[i].m>=2)continue; int h; int t=g.it[i].t; int j=i-1; while(j>=0&&(g.it[j].t!=t||g.it[j].m>=2))j--; int a=g.it[i].h,b=j>=0?g.it[j].h:ORG; int k=0; do{ double f=r.f(); int rr=(int)lround(R(a)*f+R(b)*(1-f)+(r.f()-.5)*12),cc=(int)lround(K(a)*f+K(b)*(1-f)+(r.f()-.5)*12); h=(rr<0||cc<0||rr>59||cc>59)?0:at(rr,cc);}while(++k<20&&!PS[h]); if(PS[h]&&h!=ORG&&!(TY[h]>=SG&&TY[h]<=LL)&&TY[h]!=Z2&&TY[h]!=B3)g.it.insert(g.it.begin()+i,{(int8_t)t,(int16_t)h,0}); }
      else if(o<92){ // 去掉一个可选目标或途经点
        for(int k=0;k<8;k++){int i=r.n(n); int t=TY[g.it[i].h]; if(g.it[i].m>=2||!(t==SG||t==BG)){g.it.erase(g.it.begin()+i);break;}} }
      else if(o<94){ int i=r.n(n); if(g.it[i].m<2)g.it[i].m^=1; }
      else if(o<97){ // 加一个“等”：等别队占到某格，或等八卦集齐
        if(r.n(5)==0)g.it.insert(g.it.begin()+r.n(n+1),{(int8_t)r.n(3),0,2});
        else { int i=r.n(n),j=r.n(n); if(g.it[i].m<2&&g.it[j].m<2&&g.it[i].t!=g.it[j].t)g.it.insert(g.it.begin()+i,{g.it[i].t,g.it[j].h,3}); } }
      else if(o<99){ int u=1+r.n(2); g.src[u]=u==1?0:r.n(2); g.k[u]=r.n(3)?1+r.n(7):99; }
      else { int k=r.n(4); if(k<3)g.cz[k]=max(0,min(900,g.cz[k]+r.n(201)-100)); else g.wp=max(1,min(12,g.wp+r.n(5)-2)); }
    }
    if(g.it.size()>140)continue; double l=S.run(g).loss; if(l<=cl||r.f()<exp((cl-l)/T)){cur=move(g);cl=l; if(l<bl-1e-9){bl=l;best=cur;}}
  }
  save(cur,S.run(cur),curf.c_str());
  // 去掉没用的条目，再存
  for(bool ch=true;ch;){ch=false; for(int i=0;i<(int)best.it.size();i++){Gen g=best;g.it.erase(g.it.begin()+i); double l=S.run(g).loss; if(l<=bl){bl=l;best=g;ch=true;break;}}}
  Res z=S.run(best); save(best,z,out); printf("[%d] 差距 %.0f 八卦 %d 天 营地 %d 座 余 %d 跳 %d 飞剩 %d 战勋 +%.0f 漏 %d  次数 %ld\n",seed,z.loss,z.gday,z.tday,z.food,z.jumps,z.fly,z.war,z.miss,it);
}
#endif
