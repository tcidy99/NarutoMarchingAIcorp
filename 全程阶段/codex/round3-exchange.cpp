// 依赖公开精修包。由 round3-refine.py 在临时目录中准备允许延后建队的版本。
#include "flex.cpp"

namespace {
using Plan = vector<It>;
Sim sim;
int16_t distAll[N][N];
vector<int> slots[3];

// 只用整季实际到手的格求距离下界。门的两侧合并为一个顶点。
// 用它过滤明显绕远的切点，实际占地时刻、步数和粮食由全季重算。
void makeDistances(const Plan& base) {
    bool used[N] = {};
    used[ORG] = true;
    for (auto x : base) {
        used[x.h] = true;
        if (TY[x.h] == PT) used[PR[x.h]] = true;
    }
    for (int src=0; src<N; ++src) {
        if (!used[src]) continue;
        auto &d = distAll[src];
        fill(d, d+N, 8000);
        queue<int> q;
        auto visit = [&](int h, int n) {
            if (!used[h] || d[h] <= n) return;
            d[h] = n;
            q.push(h);
            if (TY[h]==PT) { d[PR[h]]=n; q.push(PR[h]); }
        };
        visit(src, 0);
        while (!q.empty()) {
            int h=q.front(); q.pop();
            for (int i=0; i<nn[h]; ++i) visit(nb[h][i], d[h]+1);
        }
    }
}

struct Span {int t, pos, n, l, x, y, r;};
bool evaluate(const Plan& p) {
    sim.init();
    for (auto a : p) if (!sim.step(a)) return false;
    return !sim.s.miss && sim.s.day == 90;
}
void show(const char* msg) {
    cout << msg << "  score=" << 7000+sim.s.score << "  food=" << sim.left()
         << "  jumps=" << sim.s.jumps << "  day=" << (int)sim.s.day << '\n';
}

vector<Span> spans(const Plan& p, int n) {
    vector<Span> v;
    for (int t=0; t<3; ++t) {
        const auto& a=slots[t];
        for (int i=1; i+n<(int)a.size(); ++i) {
            bool ok=true;
            for (int j=i-1; j<=i+n; ++j) {
                if (p[a[j]].m != 0) ok=false;
            }
            if (ok) v.push_back({t,i,n,p[a[i-1]].h,p[a[i]].h,p[a[i+n-1]].h,p[a[i+n]].h});
        }
    }
    return v;
}
int cost(const Span& dst,const Span& src,bool rev) {
    return distAll[dst.l][rev ? src.y : src.x]+distAll[rev ? src.x : src.y][dst.r];
}
void transplant(Plan& q,const Plan& p,const Span& dst,const Span& src,bool rev) {
    for (int k=0; k<dst.n; ++k)
        q[slots[dst.t][dst.pos+k]].h=p[slots[src.t][src.pos+(rev?src.n-1-k:k)]].h;
}
}

int main(int argc,char** argv) {
    if (argc<3 || argc>5) return 2;
    const int width=argc>3 ? stoi(argv[3]) : 8;
    const int slack=argc>4 ? stoi(argv[4]) : 0;
    loadMap();
    for (int h=0; h<N; ++h) if (PS[h]) {
        int t=TY[h];
        must[h]=(t>=L4 && t<=L6) || t==TT || t==SG || t==BG || t==MB || t==BB ||
            t==LL || t==B3 || t==Z2 || (t>=W3 && t<=W6);
        nmust+=must[h];
    }
    Plan base=load(argv[1]), best=base, trial;
    if (!evaluate(base)) return 3;
    show("base");
    for (int i=0; i<(int)base.size(); ++i) slots[base[i].t].push_back(i);
    makeDistances(base);
    auto value=[](){return make_tuple(sim.s.score,sim.left(),-sim.s.jumps);};
    auto top=value();
    long long tests=0;
    for (int n=1; n<=width; ++n) {
        const auto v=spans(base,n);
        for (size_t i=0; i<v.size(); ++i) for (size_t j=i+1; j<v.size(); ++j) {
            const auto &a=v[i], &b=v[j];
            if (a.t==b.t && b.pos<=a.pos+n) continue;
            int before=cost(a,a,false)+cost(b,b,false);
            for (int mask=0; mask<(n==1 ? 1 : 4); ++mask) {
                if (cost(a,b,mask&1)+cost(b,a,mask&2)>before+slack) continue;
                trial=base;
                transplant(trial,base,a,b,mask&1);
                transplant(trial,base,b,a,mask&2);
                ++tests;
                if (!evaluate(trial) || value()<=top) continue;
                best=trial; top=value(); show("improved");
            }
        }
    }
    cout << "recalculated=" << tests << '\n';
    save(best,argv[2]);
}
