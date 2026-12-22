// 战勋留存价值：还没用的战勋塔（和身上的次数），以后去收剩下的 boss、历练，按真实距离算跳步（每步 8 粮），取最划算的走法
#pragma once
struct Chain{
  int T[7],Z[2],nz=0,nt=0; double V[7]; double W[2][128],W12[128]; int J[9][7]; // J[0..6]=目标间，J[7..8]=塔到目标 的跳步
  static constexpr double SIX=60; // 多出来的次数打 6 级地：73 分折粮，扣掉一点绕路
  double val(const int*js,int cap,double*out){ // js[i]=起点到目标i的跳步；out[mask]=恰好打这些目标的净收益
    static thread_local int dp[128][7]; for(auto&r:dp)for(int&x:r)x=1e9; for(int i=0;i<nt;i++)dp[1<<i][i]=js[i];
    out[0]=cap*SIX; for(int m=1;m<(1<<nt);m++){ int b=1e9; double v=0; int c=0; for(int i=0;i<nt;i++)if(m>>i&1){v+=V[i];c++; int d=dp[m][i]; if(d<b)b=d; if(d<1e9)for(int j=0;j<nt;j++)if(!(m>>j&1))dp[m|1<<j][j]=min(dp[m|1<<j][j],d+J[i][j]);} out[m]=c<=cap&&b<1e9?v-8.0*b+(cap-c)*SIX:-1e9; } return 0; }
  void init(){ for(int h=0;h<N;h++){ if(TY[h]==Z2)Z[nz++]=h; if(TY[h]==BB||TY[h]==LL||TY[h]==MB){T[nt]=h;V[nt++]=(TY[h]==BB?400:TY[h]==LL?208:200)*IM;} }
    for(int i=0;i<nt;i++)for(int j=0;j<nt;j++)J[i][j]=i==j?0:DD(T[i],T[j])-1; for(int z=0;z<nz;z++)for(int j=0;j<nt;j++)J[7+z][j]=DD(Z[z],T[j])-1;
    int F=1<<nt; for(int z=0;z<nz;z++){ double o[128]; val(J[7+z],8,o); for(int s=0;s<F;s++){W[z][s]=-1e9;for(int t=s;;t=(t-1)&s){W[z][s]=max(W[z][s],o[t]);if(!t)break;}} }
    for(int s=0;s<F;s++){W12[s]=-1e9;for(int t=s;;t=(t-1)&s){W12[s]=max(W12[s],W[0][t]+W[1][s^t]);if(!t)break;}} }
  // own：已占；teams：身上还有次数的队 (位置, 次数)
  template<class O> double keep(const O&own,const vector<pair<int,int>>&tm)const{
    int S=0; for(int i=0;i<nt;i++)if(!own[T[i]])S|=1<<i; bool a=!own[Z[0]],b=!own[Z[1]]; static const double*nul=nullptr; (void)nul;
    auto base=[&](int s){return a&&b?W12[s]:a?W[0][s]:b?W[1][s]:0.0;};
    if(tm.empty())return base(S);
    static thread_local double o[3][128]; int k=0; for(auto&[p,z]:tm){ int js[7]; for(int i=0;i<nt;i++)js[i]=max(0,DD(p,T[i])-1); const_cast<Chain*>(this)->val(js,z,o[k++]); if(k==3)break; }
    function<double(int,int)> rec=[&](int i,int s)->double{ if(i==k)return base(s); double r=-1e9; for(int t=s;;t=(t-1)&s){ if(o[i][t]>-1e8)r=max(r,o[i][t]+rec(i+1,s^t)); if(!t)break; } return r; }; return rec(0,S); }
};
