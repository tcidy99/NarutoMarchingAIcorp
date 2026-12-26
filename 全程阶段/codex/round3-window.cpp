// 在同一份 90 天清单上比较两种试探格结算方式，重排营地附近的行程。
// 由 round3-refine.py 在临时目录中准备 flex.cpp 和公共地图。
#include "flex.cpp"

namespace {
using Plan = vector<It>;
Sim sim;
struct Result {
    int score, food, negJumps;
    auto key() const { return make_tuple(score, food, negJumps); }
};

Result replay(const Plan &p) {
    sim.init();
    for (auto x : p) if (!sim.step(x)) return {-1, 0, 0};
    if (sim.s.day != 90 || sim.s.G != 8) return {-1, 0, 0};
    return {7000 + sim.s.score, sim.left(), -sim.s.jumps};
}

int indexOf(const Plan &p, int h) {
    for (int i=0; i<(int)p.size(); ++i) if (p[i].h == h) return i;
    throw runtime_error("window anchor missing");
}

// 先让三队都到达本档的营地，暂缓不影响营地的后续动作。
// 只改变队间的先后，队内顺序不变。
void schedule(Plan &p) {
    const int u = indexOf(p, at(17,39)), v = indexOf(p, at(6,7));
    const int a = indexOf(p, at(12,25)), b = indexOf(p, at(36,24));
    if (!(u < v && v < a && a < b)) throw runtime_error("unexpected camp order");
    stable_partition(p.begin()+u+1, p.begin()+v+1, [](It x){return x.t != 1;});
    stable_partition(p.begin()+a+1, p.begin()+b+1, [](It x){return x.t == 0;});
}

void setOwner(Plan &p, int owner) {
    // 保持试探日、建队日和位置不变，只换承担原地结算的队伍。
    if (p.at(6).m!=2 || p.at(7).m!=3 || p.at(8).m!=0 ||
        p[6].h!=p[7].h || p[7].h!=p[8].h) throw runtime_error("unexpected opening");
    p[8].t=owner;
}

struct Search {
    Plan base, best[2];
    Result high[2];
    int begin, end, tested=0, valid[2]{};
    bool blocked[N]{};
    vector<int> segment;
    // 这三个可选的普通 3 级地分别经全季删除测试，不会切断后续通道。
    // 每多走一格就删掉其中一格，整季占地总数不变。
    const int reserve[3] = {at(44,17), at(43,22), at(29,16)};
    explicit Search(Plan p): base(std::move(p)) {
        begin = indexOf(base, at(19,40));
        end = indexOf(base, at(18,38));
        for (int i=0; i<(int)base.size(); ++i) {
            auto x=base[i];
            if (i<=begin || i>=end) blocked[x.h]=true;
        }
        for (int h : reserve) {
            if (TY[h]!=L3 || indexOf(base,h)<=end) throw runtime_error("bad reserve");
        }
        for (int owner=0; owner<2; ++owner) {
            best[owner]=base;
            setOwner(best[owner],owner);
            high[owner]=replay(best[owner]);
        }
    }
    void test() {
        Plan p(base.begin(),base.begin()+begin+1);
        for (int h:segment) p.push_back({1,0,(int16_t)h});
        int extra=int(segment.size())-5;
        for (int i=begin+1; i<(int)base.size(); ++i) {
            auto x=base[i];
            if (i<end && x.t==1) continue;
            if (find(reserve,reserve+extra,x.h)!=reserve+extra) continue;
            p.push_back(x);
        }
        if (p.size()!=base.size()) throw runtime_error("wrong move count");
        schedule(p);
        ++tested;
        for (int owner=0; owner<2; ++owner) {
            setOwner(p,owner);
            auto r=replay(p);
            if (r.score<0) continue;
            ++valid[owner];
            if (r.key()>high[owner].key()) {high[owner]=r; best[owner]=p;}
        }
    }
    void walk(int u) {
        for (int k=0; k<nn[u]; ++k) {
            int v=nb[u][k];
            if (v==base[end].h) {
                if (segment.size()>=5 && blocked[at(17,39)] && blocked[at(16,38)]) test();
                continue;
            }
            if (blocked[v] || segment.size()>=8 || TY[v]==PT) continue;
            if (hexd(v,base[end].h)>8-(int)segment.size()) continue;
            blocked[v]=true;
            segment.push_back(v);
            walk(v);
            segment.pop_back();
            blocked[v]=false;
        }
    }
};
}

int main(int argc,char** argv) {
    if (argc!=3) return 2;
    loadMap();
    Search search(load(argv[1]));
    search.walk(search.base[search.begin].h);
    for (int t:{1,0}) {
        auto r=search.high[t];
        cout<<"settle by team "<<t+1<<": "<<search.valid[t]<<"/"<<search.tested
            <<" feasible, score="<<r.score<<" food="<<r.food<<" jumps="<<-r.negJumps<<"\n";
    }
    int owner=search.high[1].key()>search.high[0].key() ? 1 : 0;
    save(search.best[owner],argv[2]);
}
