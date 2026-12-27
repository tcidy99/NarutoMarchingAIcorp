#include "coreg.h"
#include <cstring>
struct It{int8_t t,m;int16_t h;};
struct Tm{int16_t pos;int8_t bank,x,b,z,on;};
struct S0{uint8_t own[N];int food,score,jumps,late;int8_t G,fly,day,merch;Tm T[3];int16_t miss;int pen;uint64_t hs;};
struct Act{int d,t,k,h,tp;};
uint64_t ZB[N];int PN[N];bool must[N];int nmust=0;int BIG=0,XF=0,DL=90;double W=45.0/136,LQ=140;
struct Sim{ S0 s; int st[N],par[N],tk=0,q[N]; vector<Act>*lg=nullptr; int path[400],pn;
 bool g(){return s.G==8;}
 uint64_t key(){uint64_t x=s.hs+s.fly*0x9E37ull;for(auto&t:s.T)x=(x^(uint64_t)(t.pos*4096+t.x*256+t.b*16+t.z+t.on*7777))*0x9E3779B97F4A7C15ull;return x;}
 bool next(){ if(s.day>=DL)return false; s.day++; s.food+=1600; for(auto&t:s.T)if(t.on)t.bank=min(18,t.bank+6); return true; }
 // 走到能一步踏上 h 的自家格；返回途中跳步
 bool route(int p,int h){ pn=0; auto adj=[&](int u){for(int i=0;i<nn[u];i++)if(nb[u][i]==h)return true; if(TY[u]==PT){int e=PR[u];for(int i=0;i<nn[e];i++)if(nb[e][i]==h)return true;} return false;};
  if(adj(p))return true; {bool ok=false;for(int i=0;i<nn[h]&&!ok;i++)ok=s.own[nb[h][i]];if(!ok)return false;} tk++; int a=0,b=0; q[b++]=p;st[p]=tk;par[p]=-1; if(TY[p]==PT)st[PR[p]]=tk;
  while(a<b){int u=q[a++]; for(int z=0;z<(TY[u]==PT?2:1);z++){int e=z?PR[u]:u; for(int i=0;i<nn[e];i++){int v=nb[e][i]; if(!s.own[v]||st[v]==tk)continue; st[v]=tk;par[v]=u; if(adj(v)){ int c=0; for(int x=v;x!=p;x=par[x])path[c++]=x; reverse(path,path+c); pn=c; return true;} if(TY[v]==PT)st[PR[v]]=tk; q[b++]=v; }}}
  return false; }
 bool flyOK(int p,int h){ tk++; int a=0,b=0;q[b++]=p;st[p]=tk; while(a<b){int u=q[a++]; for(int i=0;i<nn[u];i++){int v=nb[u][i]; if(v==h)return true; if(s.own[v]&&st[v]!=tk){st[v]=tk;q[b++]=v;}}} return false; }
 void grant(Tm&t,int h){ if(TY[h]==X1)t.x=5; else if(TY[h]==B3)t.b=10; else if(TY[h]==Z2)t.z=8; }
 bool pay(int c){ while(s.food<c)if(!next())return false; s.food-=c; return true; }
 // 返回 false = 这一项没做成（跳过）
 bool step(const It&it){ Tm&t=s.T[it.t]; int h=it.h;
  if(it.m==3){ if(t.on||s.day>1)return false; for(int v=0;v<3;v++)if(s.T[v].on&&s.T[v].pos==h){t={(int16_t)h,6,0,0,0,1}; if(lg)lg->push_back({s.day,it.t,2,h,0}); return true;} return false; }
  if(!t.on||s.own[h])return false; bool T_=TY[h]==TT; if(T_&&t.b>0)return false; if(s.day==1&&TY[h]==MC&&s.merch>=1&&t.pos!=h)return false;
  if(it.m==2){ if(t.bank>0||t.x>0||s.day>1||s.own[t.pos]==0)return false; if(!route(t.pos,h)||pn)return false; if(s.food<50)return false; s.food-=50; if(TY[h]==MC)s.merch++; t.pos=h; if(lg)lg->push_back({s.day,it.t,3,h,0}); return true; }
  bool fl=it.m==1, settle=t.pos==h;
  if(!settle&&!s.own[t.pos])return false;
  if(fl){ if(s.fly<=0||!flyOK(t.pos,h))return false; }
  else if(!settle){ if(!route(t.pos,h))return false; int jc; int n=pn; static int pp[400]; memcpy(pp,path,n*sizeof(int)); for(int i=0;i<n;i++){ jc=g()?8:10; if(!pay(jc))return false; s.jumps++; s.pen+=PN[pp[i]]; t.pos=pp[i]; if(TY[pp[i]]==PT){if(t.b>0)t.b--;if(t.z>0)t.z--;} if(lg)lg->push_back({s.day,it.t,0,pp[i],0}); } }
  int stp=ST[h]; if(!(t.x>0&&!fl)) while(stp>0&&t.bank<stp)if(!next())return false;
  if(s.day==1&&TY[h]==MC&&s.merch>=1&&!settle)return false;
  for(;;){ bool gg=g(); int rf=rawFood(h,s.day); int c=(fl||settle?0:(gg?40:50))+(rf<0?rf:(int)lround(rf*(1-(t.b>0?.4:0)-(gg?.2:0)))); if(s.food>=c){s.food-=c;break;} if(!next())return false; }
  int a=t.z>0?(AW[h]*14+5)/10:AW[h]; s.score+=a; if(t.z>0)t.z--; if(t.b>0&&!T_)t.b--; if(!fl&&t.x>0){t.x--;stp=0;} t.bank=min(18,t.bank-stp);
  s.own[h]=1; s.pen+=PN[h]; s.hs^=ZB[h]; if(TY[h]==SG||TY[h]==BG)s.G++; if(TY[h]==BB)s.fly++; if(fl)s.fly--; if(s.day==1&&TY[h]==MC&&!settle)s.merch++; if(must[h])s.miss--; if(T_)s.late+=tentFood(1)-tentFood(s.day);
  t.pos=h; if(TY[h]==PT){s.own[PR[h]]=1;if(t.b>0)t.b--;if(t.z>0)t.z--;} else grant(t,h);
  if(lg)lg->push_back({s.day,it.t,fl?1:settle?4:0,h,0}); return true; }
 void init(){ memset(&s,0,sizeof s); s.own[ORG]=1;s.food=6800+XF;s.fly=1;s.day=1;s.T[0]={ORG,6,0,0,0,1}; s.miss=nmust; }
 double val(){ int f=s.food+1600*(90-s.day)-s.pen; return s.score+W*min((double)f,LQ)+W*.75*max(0.0,f-LQ)-400.0*s.miss-(s.T[1].on&&s.T[2].on?0:5000); }
 double raw(){return s.score+W*(s.food+1600*(90-s.day)-s.pen)-400.0*s.miss;}
 int left(){return s.food+1600*(90-s.day);}
};
const int CK=48; vector<S0> ck; vector<char> done; vector<double> Bw; vector<uint64_t> Bh; int BN=0,BSc=0,BM=0; double BV=0,BF=0; vector<int> Bs,Jp;
double evalFrom(Sim&S,const vector<It>&L,int from,bool keep,vector<char>*dn=nullptr){ int c=min(from/CK,(int)ck.size()-1); if(c<0){S.init();c=0; if(keep){ck.clear();ck.push_back(S.s);} } else S.s=ck[c]; if(keep)ck.resize(c+1); if(dn)dn->resize(L.size());
 if(keep){Bw.resize(L.size()+1);Bh.resize(L.size()+1);Bs.resize(L.size()+1);BN=L.size();}
 if(keep){while(!Jp.empty()&&Jp.back()>=c*CK)Jp.pop_back();}
 for(int i=c*CK;i<(int)L.size();i++){ if(keep){Bw[i]=S.raw();Bs[i]=S.s.score;Bh[i]=S.key();} if(keep&&i>c*CK&&i%CK==0)ck.push_back(S.s); int j0=S.s.jumps; bool r=S.step(L[i]); if(keep&&S.s.jumps>j0){Jp.push_back(i);} if(dn)(*dn)[i]=r; } double v=S.val(); if(keep){BV=v;BSc=S.s.score;BF=S.left()-S.s.pen;BM=S.s.miss;} return v; }
// 快算：改动之后局面和原路线一样了就直接加差额；明显变差就早停
double quick(Sim&S,const vector<It>&X,int lo,int hi,double thr){ int c=min(lo/CK,(int)ck.size()-1); S.s=ck[c]; int off=BN-(int)X.size(); for(int i=c*CK;i<(int)X.size();i++){ if(i>hi){ int j=i+off; if(j>=0&&j<BN){ double d=S.raw()-Bw[j]; if(S.key()==Bh[j]){double f=BF+(d-(S.s.score-Bs[j]))/W; return BSc+(S.s.score-Bs[j])+W*min(f,LQ)+W*.75*max(0.0,f-LQ)-400.0*BM;} if(d<thr-60)return -1e9; } } S.step(X[i]); } return S.val(); }
vector<It> load(const char*f){FILE*p=fopen(f,"r");int n;fscanf(p,"%d",&n);vector<It>L(n);for(auto&x:L){int a,b,c;fscanf(p,"%d%d%d",&a,&b,&c);x={(int8_t)a,(int8_t)c,(int16_t)b};}fclose(p);return L;}
void save(const vector<It>&L,const char*f){FILE*p=fopen(f,"w");fprintf(p,"%zu\n",L.size());for(auto&x:L)fprintf(p,"%d %d %d\n",x.t,x.h,x.m);fclose(p);}
void dump(Sim&S,const vector<It>&L,const char*f){ vector<Act>A;S.lg=&A;S.init();for(auto&x:L)S.step(x);S.lg=nullptr; int last[3]={-1,-1,-1}; for(int i=0;i<(int)A.size();i++){auto&a=A[i]; int j=last[a.t]; if(j>=0&&(a.k==0||a.k==3)&&TY[A[j].h]==PT&&(A[j].k==0)){ bool d=false; for(int k=0;k<nn[A[j].h];k++)if(nb[A[j].h][k]==a.h)d=true; if(!d)A[j].tp=1; } last[a.t]=i; } FILE*p=fopen(f,"w");for(auto&a:A)fprintf(p,"%d %d %d %d %d\n",a.d,a.t,a.k,a.h,a.tp);fclose(p); }
int main(int c,char**v){ loadMap(); {Rng z(77);for(auto&x:ZB)x=((uint64_t)z.u()<<32)|z.u();} for(int h=0;h<N;h++)if(PS[h]){int t=TY[h]; must[h]=(t>=L4&&t<=L6)||t==TT||t==SG||t==BG||t==MB||t==BB||t==LL||t==B3||t==Z2||t==W3||t==W4||t==W5||t==W6; nmust+=must[h];}
 vector<It> L=load(v[1]); static Sim S; double cur=evalFrom(S,L,0,true,&done); int skip=0;for(char x:done)skip+=!x; printf("起点 分 %d(+周常) 余 %d 跳 %d 缺必拿 %d 跳过 %d 天 %d 值 %.1f\n",S.s.score,S.left(),S.s.jumps,S.s.miss,skip,S.s.day,cur); fflush(stdout);
 if(c<5){ if(skip)for(int i=0;i<(int)L.size();i++)if(!done[i])printf(" 跳过#%d 队%d %d,%d 式%d\n",i,L[i].t+1,R(L[i].h),K(L[i].h),L[i].m); if(c==4)dump(S,L,v[3]); return 0; }

 if(!strcmp(v[3],"kp")){ LQ=1e9; Rng r(atoi(v[4])); for(int round=0;round<6;round++){ evalFrom(S,L,0,true); int bs0=S.s.score,bf0=S.left(); XF=600; DL=94; evalFrom(S,L,0,true); int bs=S.s.score,bf=S.left(); struct Op{int k,i,h,t,ds,df;}; vector<Op> A,D; map<int,Op> bi;
   for(int i=0;i<(int)L.size();i++){ if(!must[L[i].h]&&L[i].m==0&&TY[L[i].h]!=PT){ vector<It>X=L;X.erase(X.begin()+i); evalFrom(S,X,i,false); if(S.s.miss==0&&S.s.G==8){int ds=S.s.score-bs,df=S.left()-bf; if(ds>=-90&&df>0)D.push_back({0,i,L[i].h,0,ds,df});} }
     for(int e=0;e<(TY[L[i].h]==PT?2:1);e++){int u=e?PR[L[i].h]:L[i].h; for(int z=0;z<nn[u];z++){int g=nb[u][z]; if(must[g]||TY[g]==PT||g==ORG)continue; bool has=false;for(auto&x:L)if(x.h==g){has=true;break;} if(has)continue; vector<It>X=L;X.insert(X.begin()+i+1,{L[i].t,0,(int16_t)g}); evalFrom(S,X,i,false); if(S.s.miss)continue; int ds=S.s.score-bs,df=S.left()-bf; if(ds<=0)continue; auto q=bi.find(g); double w=ds+W*df; if(q==bi.end()||w>q->second.ds+W*q->second.df)bi[g]={1,i,g,L[i].t,ds,df};}} }
   for(auto&x:bi)A.push_back(x.second); sort(A.begin(),A.end(),[](const Op&a,const Op&b){return a.ds+W*a.df>b.ds+W*b.df;}); sort(D.begin(),D.end(),[](const Op&a,const Op&b){return a.ds+W*a.df>b.ds+W*b.df;}); if(A.size()>60)A.resize(60); if(D.size()>90)D.resize(90);
   bs=bs0;bf=bf0; XF=0; DL=90; evalFrom(S,L,0,true); printf("去%zu 补%zu\n",D.size(),A.size()); if(A.empty()||D.empty())break;
   map<vector<int>,int> C; for(int q=0;q<12000000;q++){ int nd=r.n(9),na=1+r.n(9),ds=0,f=bf; vector<int> id; bool ok=true; for(int x=0;x<nd;x++){int k=D.size()*r.f()*r.f();ds+=D[k].ds;f+=D[k].df;id.push_back(k);} for(int x=0;x<na;x++){int k=A.size()*r.f()*r.f();ds+=A[k].ds;f+=A[k].df;id.push_back(1000+k);} if(f<0||ds<=0)continue; sort(id.begin(),id.end()); if(unique(id.begin(),id.end())!=id.end())continue; if(C.size()<200000||ds>20)C[id]=ds; }
   vector<pair<int,vector<int>>> O; for(auto&x:C)O.push_back({x.second,x.first}); sort(O.rbegin(),O.rend()); int bg=0; vector<It> BX; int tr=0; int nf=0; for(auto&o:O){ if(o.first<=bg||++tr>30000)break; vector<pair<int,Op>> e; for(int k:o.second){Op&p=k>=1000?A[k-1000]:D[k]; e.push_back({p.i,p});} sort(e.begin(),e.end(),[](auto&a,auto&b){return a.first!=b.first?a.first>b.first:a.second.k>b.second.k;}); vector<It>X=L; for(auto&p:e){ if(p.second.k)X.insert(X.begin()+p.first+1,{(int8_t)p.second.t,0,(int16_t)p.second.h}); else X.erase(X.begin()+p.first); } evalFrom(S,X,e.back().first,false); if(S.s.miss&&nf<6&&o.first>=20){ char b[99];sprintf(b,"%s.f%d",v[2],nf++);save(X,b);} if(!S.s.miss&&S.left()>=0&&S.s.score-bs>bg){bg=S.s.score-bs;BX=X;} }
   printf("第%d遍 去%zu 补%zu 组合%zu 涨 %d\n",round,D.size(),A.size(),O.size(),bg); if(!bg)break; L=BX; evalFrom(S,L,0,true); printf(" -> 分 %d 余 %d 跳 %d 缺 %d\n",S.s.score,S.left(),S.s.jumps,S.s.miss); } save(L,v[2]); return 0; }
 if(getenv("BIG"))BIG=atoi(getenv("BIG")); if(getenv("LQ"))LQ=atof(getenv("LQ")); int seed=atoi(v[3]); double sec=atof(v[4]),Ta=c>5?atof(v[5]):6,Tb=c>6?atof(v[6]):.05; Rng r(seed); vector<It> best=L; double bv=cur; int bs=0; auto t0=chrono::steady_clock::now(); long it=0,ac=0; double T=Ta,lp=0;
 int PM=getenv("PEN")?atoi(getenv("PEN")):0; bool pon=false; double ps=.45; if(PM){ // 挑几处跳步，把一段里踩过的旧地加价
  int nj=1+r.n(4); for(int q=0;q<nj&&!Jp.empty();q++){ int i=Jp[r.n(Jp.size())]; Sim Z; Z.init(); int lastp=0; vector<int> hs; for(int k=0;k<=i;k++){ vector<Act> A; if(k==i)Z.lg=&A; Z.step(L[k]); if(k==i)for(auto&a:A)if(a.k==0&&a.h!=L[i].h)hs.push_back(a.h); } for(int h:hs){PN[h]=PM/2+r.n(PM);} }
  pon=true; cur=evalFrom(S,L,0,true); }
 vector<It> X; while(true){ if(pon&&chrono::duration<double>(chrono::steady_clock::now()-t0).count()>sec*ps){ pon=false; memset(PN,0,sizeof PN); cur=evalFrom(S,L,0,true); if(cur>bv){bv=cur;best=L;} } if((it&63)==0){double e=chrono::duration<double>(chrono::steady_clock::now()-t0).count(); if(e>sec)break; T=PM?(e<sec*ps?Ta*pow(.35,e/(sec*ps)):Ta*.7*pow(Tb/(Ta*.7),(e-sec*ps)/(sec*(1-ps)))):Ta*pow(Tb/Ta,e/sec); if(e-lp>sec/8){lp=e;printf("%.0fs it %ld 接受 %ld cur %.1f best %.1f\n",e,it,ac,cur,bv);fflush(stdout);} } it++;
  X=L; int n=X.size(),lo=n,hi=0;auto H=[&](int a){hi=max(hi,a);}; int reps=1+(r.n(2)==0)+(r.n(4)==0)+(r.n(8)==0); int foc=r.n(n); bool jf=!Jp.empty()&&r.n(2); if(jf)foc=max(0,min(n-1,Jp[r.n(Jp.size())]+r.n(5)-2));
  for(int q=0;q<reps;q++){ n=X.size(); int o=r.n(100); int i=q==0?(jf?foc:r.n(n)):r.n(3)?max(0,min(n-1,foc+r.n(31)-15)):r.n(n); if(!q)foc=i;
   if(BIG&&r.n(100)<BIG){ int w=r.n(3);
     if(w==0){ // 两队相近处，互换各自后面的任务（可只换一段日程）
       int a=X[i].t; int j=-1; for(int tr=0;tr<40;tr++){int k=max(0,min(n-1,i+r.n(161)-80)); if(X[k].t!=a&&X[k].m!=3&&hexd(X[k].h,X[i].h)<=4){j=k;break;}} if(j<0)continue; int b=X[j].t; int e=r.n(2)?n:min(n,max(i,j)+10+r.n(200)); for(int k=i+1;k<e;k++)if(X[k].m!=3&&X[k].t==a&&k>i)X[k].t=9; for(int k=j+1;k<e;k++)if(X[k].m!=3&&X[k].t==b)X[k].t=a; for(int k=i+1;k<e;k++)if(X[k].t==9)X[k].t=b; lo=min(lo,min(i,j));H(e+1); }
     else if(w==1){ // 邻格所在的一整段搬过来接着走
       int h=X[i].h; int g=nb[h][r.n(max(1,nn[h]))]; int k=-1; for(int q2=0;q2<n;q2++)if(X[q2].h==g&&X[q2].m==0){k=q2;break;} if(k<0||k==i)continue; int len=2+r.n(r.n(2)?6:25),t=X[k].t; vector<int> id; int dir=r.n(2)?1:-1; for(int q2=k;q2>=0&&q2<n&&(int)id.size()<len;q2+=dir)if(X[q2].t==t&&X[q2].m==0&&q2!=i)id.push_back(q2); vector<It> seg; for(int q2:id)seg.push_back(X[q2]); sort(id.begin(),id.end()); int bj=i; for(int q2:id)if(q2<i)bj--; int tt=X[i].t; for(int q2=id.size()-1;q2>=0;q2--)X.erase(X.begin()+id[q2]); for(auto&y:seg)y.t=tt; X.insert(X.begin()+bj+1,seg.begin(),seg.end()); lo=min(lo,min(id[0],bj));H(max(id.back(),bj+(int)seg.size())+2); }
     else { // 两段互换，各自可掉头
       int j=max(0,min(n-1,i+r.n(401)-200)); if(abs(i-j)<2)continue; auto get=[&](int st,int len){vector<int> id;for(int q2=st;q2<n&&(int)id.size()<len;q2++)if(X[q2].t==X[st].t&&X[q2].m==0)id.push_back(q2);return id;}; auto A=get(i,1+r.n(10)),B=get(j,1+r.n(10)); if(A.empty()||B.empty())continue; bool ov=false; for(int x:A)for(int y:B)ov|=x==y; if(ov)continue; vector<It> sa,sb; for(int x:A)sa.push_back(X[x]); for(int y:B)sb.push_back(X[y]); int ta=sa[0].t,tb=sb[0].t; if(r.n(2))reverse(sa.begin(),sa.end()); if(r.n(2))reverse(sb.begin(),sb.end()); for(auto&y:sa)y.t=tb; for(auto&y:sb)y.t=ta; vector<It> Y; Y.reserve(n); for(int q2=0;q2<n;q2++){ if(q2==A[0])Y.insert(Y.end(),sb.begin(),sb.end()); if(q2==B[0])Y.insert(Y.end(),sa.begin(),sa.end()); if(find(A.begin(),A.end(),q2)!=A.end()||find(B.begin(),B.end(),q2)!=B.end())continue; Y.push_back(X[q2]); } X.swap(Y); lo=min(lo,min(A[0],B[0]));H(max(A.back(),B.back())+12); }
     continue; }
   if(o<14){ if(must[X[i].h]||X[i].m==3)continue; lo=min(lo,i);H(i+1); X.erase(X.begin()+i); }
   else if(o<40){ // 插一格：某队走到第 i 项时，旁边的空格
     int h=X[i].h; if(TY[h]==PT&&r.n(2))h=PR[h]; if(!nn[h])continue; int g=nb[h][r.n(nn[h])]; if(r.n(3)==0&&nn[g])g=nb[g][r.n(nn[g])]; if(g==ORG||TY[g]==PT&&r.n(4))continue; bool has=false;int at_=-1; for(int k=0;k<n;k++)if(X[k].h==g&&X[k].m<2){has=true;at_=k;break;} if(has){ // 已占：挪过来
        if(at_==i)continue; It y=X[at_]; if(y.m)continue; X.erase(X.begin()+at_); int j=at_<i?i-1:i; y.t=X[j].t; X.insert(X.begin()+j+1,y); lo=min(lo,min(at_,j));H(max(at_,j)+2); }
     else { X.insert(X.begin()+i+1,{X[i].t,0,(int16_t)g}); lo=min(lo,i);H(i+2); } }
   else if(o<58){ // 一段搬到别处（可换队、可掉头）
     int t=X[i].t,len=1+r.n(r.n(3)?4:16); vector<It> seg; int k=i; vector<int> id; for(;k<n&&(int)seg.size()<len;k++)if(X[k].t==t&&X[k].m!=3){seg.push_back(X[k]);id.push_back(k);} if(seg.empty())continue; int fh=seg[r.n(2)?0:seg.size()-1].h; for(int a=(int)id.size()-1;a>=0;a--)X.erase(X.begin()+id[a]); int m=X.size(); int bj=-1;double bd=1e9; if(r.n(4)){ int tr=60; while(tr--){int j=r.n(m);double d=hexd(X[j].h,fh)*(.7+.6*r.f()); if(d<bd){bd=d;bj=j;}} for(int j=max(0,bj-20);j<min(m,bj+20);j++){double d=hexd(X[j].h,fh)*(.8+.4*r.f());if(d<bd){bd=d;bj=j;}} } else bj=max(0,min(m-1,i+r.n(61)-30)); if(r.n(2))reverse(seg.begin(),seg.end()); for(auto&y:seg)y.t=X[bj].t; X.insert(X.begin()+bj+1,seg.begin(),seg.end()); lo=min(lo,min(id[0],bj));H(max(id.back(),bj+(int)seg.size())+2); }
   else if(o<70){ // 同队一段掉头
     int t=X[i].t; vector<int> id; int len=2+r.n(r.n(3)?6:40); for(int k=i;k<n&&(int)id.size()<len;k++)if(X[k].t==t&&X[k].m!=3)id.push_back(k); if(id.size()<2)continue; for(int a=0,b=id.size()-1;a<b;a++,b--)swap(X[id[a]],X[id[b]]); lo=min(lo,i);H(id.back()+1); }
   else if(o<82){ // 只挪先后，不换队
     int len=1+r.n(12); int j=max(0,min(n-1,i+r.n(121)-60)); len=min(len,n-i); vector<It> seg(X.begin()+i,X.begin()+i+len); X.erase(X.begin()+i,X.begin()+i+len); j=min(j,(int)X.size()); X.insert(X.begin()+j,seg.begin(),seg.end()); lo=min(lo,min(i,j));H(max(i,j)+len+1); }
   else if(o<90){ // 两队从某处起互换后面的任务
     int a=X[i].t,b=r.n(3); if(a==b)continue; int e=r.n(3)?min(n,i+2+r.n(60)):n; for(int k=i;k<e;k++){ if(X[k].m==3)continue; if(X[k].t==a)X[k].t=b; else if(X[k].t==b)X[k].t=a; } lo=min(lo,i);H(e+1); }
   else if(o<93){ H(90);
     int k=-1; for(int j=0;j<min(n,80);j++)if(X[j].m>=2&&r.n(2)){k=j;break;} if(k<0)continue; if(X[k].m==3){ int j=r.n(min(n,40)); It y=X[k]; X.erase(X.begin()+k); y.h=X[max(0,j-1)].h; X.insert(X.begin()+j,y); lo=min(lo,min(j,k)); } else { X[k].h=nb[X[k].h][r.n(nn[X[k].h])]; lo=min(lo,k);} }
   else if(o<96){ H(90);
     int j=r.n(min(n,40)); if(X[j].m==2){X.erase(X.begin()+j);} else { int h=X[j].h; int g=nb[h][r.n(nn[h])]; X.insert(X.begin()+j+1,{X[j].t,2,(int16_t)g}); for(int k=0;k<n&&k<60;k++)if(X[k].m==3&&r.n(2)){It y=X[k];y.h=g;X.erase(X.begin()+k);X.insert(X.begin()+min(j+(k<j?1:2),(int)X.size()),y);lo=min(lo,k);break;} } lo=min(lo,j); }
   else { // 换地：去掉一格便宜的，旁边另插一格
     int j=-1; for(int k=0;k<30;k++){int a=r.n(n);if(!must[X[a].h]&&X[a].m==0&&TY[X[a].h]!=PT){j=a;break;}} if(j<0)continue; X.erase(X.begin()+j); lo=min(lo,j);H(j+1); } }
  if(lo>=(int)X.size()&&X.size()==L.size())continue;
  double thr=T*log(r.f()+1e-12); double e=quick(S,X,lo,hi,thr); if(e>=cur+thr){ L.swap(X); double old=cur; cur=evalFrom(S,L,lo,true); if(cur<old+thr){ L.swap(X); cur=evalFrom(S,L,lo,true); continue; } ac++;
    if(ac%400==0){ vector<char> dn; evalFrom(S,L,0,true,&dn); vector<It> Y; for(int i=0;i<(int)L.size();i++)if(dn[i])Y.push_back(L[i]); L.swap(Y); cur=evalFrom(S,L,0,true); } 
    if(!pon&&cur>bv+1e-6){bv=cur;best=L;} } }
 double z=0; evalFrom(S,best,0,true,&done); vector<It> Y; for(int i=0;i<(int)best.size();i++)if(done[i])Y.push_back(best[i]); z=evalFrom(S,Y,0,true); printf("结果 分 %d 余 %d 跳 %d 缺 %d 值 %.1f it %ld\n",S.s.score,S.left(),S.s.jumps,S.s.miss,z,it); save(Y,v[2]); }
