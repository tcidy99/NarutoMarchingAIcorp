// 地图、花费与换算。所有“亏损”以粮草计；1 粮 = 45/136 分（卦后 3 级地的性价比，粮草总量下的边际价）
#pragma once
#include <bits/stdc++.h>
using namespace std;
const int N=3600, C=60, ORG=809;
enum {E0=0,L1,L2,L3,L4,L5,L6,MC,TT,SG,BG,MB,BB,LL,X1,B3,Z2,W2,W3,W4,W5,W6,PT,SS};
int TY[N],AW[N],FD[N],ST[N],PR[N],nb[N][6],nn[N]; bool PS[N];
const double MU=45.0/136, IM=136.0/45;
double vplus[N];      // 卦后去拿这格的净值（>=0），留给后面拿就能得到的部分
int lowpen[N];        // 卦后拿它还亏多少（低级地、门）
int lossPre[N];       // 卦前拿它比卦后拿多亏多少（含 lowpen）
inline int tentFood(int d){return d>=57?-100:d>=36?-150:d>=22?-200:d>=15?-250:-300;}
inline int rawFood(int h,int d){return TY[h]==TT?tentFood(d):FD[h];}
inline int chal(int f,bool b,bool g,bool tent){ if(f<0) return f; return f*(10-(b?4:0)-((g&&!tent)?2:0))/10; }
inline int bonus(int a,bool z){return z?a*14/10:a;}
inline int postCost(int h){return TY[h]==TT?40-300:40+FD[h]*8/10;}
inline int R(int h){return h/C;} inline int K(int h){return h%C;}
inline int at(int r,int c){return r*C+c;}
int hexd(int a,int b){ auto q=[](int h){int c=h%C;return make_pair(c,h/C-(c>>1));}; auto [q0,r0]=q(a); auto [q1,r1]=q(b); int dq=q1-q0,dr=r1-r0; return (abs(dq)+abs(dr)+abs(dq+dr))/2; }
void loadMap(const char*f="map.txt"){
  FILE*p=fopen(f,"r"); if(!p){puts("no map");exit(1);} for(int h=0;h<N;h++) if(fscanf(p,"%d%d%d%d%d",&TY[h],&AW[h],&FD[h],&ST[h],&PR[h])!=5) exit(1); fclose(p);
  static const int D[2][6][2]={{{1,0},{0,1},{-1,1},{-1,0},{-1,-1},{0,-1}},{{1,0},{1,1},{0,1},{-1,0},{0,-1},{1,-1}}};
  for(int h=0;h<N;h++){PS[h]=TY[h]!=0;}
  for(int h=0;h<N;h++){nn[h]=0;if(!PS[h])continue;for(auto&d:D[K(h)&1]){int r=R(h)+d[0],c=K(h)+d[1];if(r>=0&&r<60&&c>=0&&c<60&&PS[at(r,c)])nb[h][nn[h]++]=at(r,c);}}
  for(int h=0;h<N;h++){ if(!PS[h])continue; double v=AW[h]*IM-postCost(h); vplus[h]=max(0.0,v); lowpen[h]=(int)lround(max(0.0,-v)); lossPre[h]=(TY[h]==TT?10:(50+FD[h])-postCost(h))+lowpen[h];
    lossPre[h]=TY[h]==PT?50:TY[h]==TT?1:10+FD[h]/5+(TY[h]==L1?32:TY[h]==L2?16:0); if(TY[h]==PT)lowpen[h]=40;
    if(TY[h]==Z2) vplus[h]=500; if(TY[h]==B3) vplus[h]=556; if(TY[h]==SS){vplus[h]=0;lowpen[h]=0;lossPre[h]=0;} }
}
struct Rng{ uint64_t s; Rng(uint64_t x=1):s(x*0x9E3779B97F4A7C15ull+0x1234567){} inline uint32_t u(){ s^=s<<13; s^=s>>7; s^=s<<17; return (uint32_t)(s>>32);} inline int n(int k){return (uint64_t)u()*k>>32;} inline double f(){return u()/4294967296.0;} };
