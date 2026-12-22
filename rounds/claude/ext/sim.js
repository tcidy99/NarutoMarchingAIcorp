// 快速仿真：按“关键点序列 + 行走权重”生成路线，输出动作列表供原引擎回放
const { builtin } = require('./load');
const M = builtin();
const N = 3600, D = 90;
const TOK = M.tok, AW = [], FOOD = [], STEP = [], PASS = [], ISTENT = [], PORT = [], NB = M.nb;
for (let h = 0; h < N; h++) { const t = M.ter[h]; AW[h] = t.award || 0; FOOD[h] = t.food || 0; STEP[h] = t.step ?? 1; PASS[h] = t.name !== 'empty'; ISTENT[h] = t.name === 'Tent'; PORT[h] = /^P\d+$/.test(TOK[h]) ? M.pair.get(h) : -1; }
const HEX = []; for (let h = 0; h < N; h++) if (PASS[h]) HEX.push(h);
const GSET = [...M.G], NG = GSET.length;
const tentFood = d => d >= 57 ? -100 : d >= 36 ? -150 : d >= 22 ? -200 : d >= 15 ? -250 : -300;
const BUF = {}; for (let h = 0; h < N; h++) { const m = /^([XBZ])([123])$/.exec(TOK[h]); if (m) BUF[h] = [m[1], [0, 5, 8, 10][+m[2]]]; }
const R = h => Math.floor(h / 60), C = h => h % 60;
const at = (r, c) => r * 60 + c;

/* 随机数 */
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* 可复用的搜索缓冲 */
const dist = new Float64Array(N), par = new Int32Array(N), via = new Int32Array(N), stamp = new Int32Array(N); let tick = 0;

function run(g, keepActs) {
  const P = g.p, rand = rng(g.seed);
  const taken = new Uint8Array(N); taken[M.origin] = 1;
  let gCount = 0, food = 6800, score = 0, fly = 1, caps = 0, jumps = 0, merch1 = 0, spentPreG = 0, gDay = 0;
  const acts = keepActs ? [] : null;
  const teams = [];
  const mk = (i, pos) => ({ i, pos, bank: 0, x: 0, b: 0, z: 0, keys: g.keys[i].slice(), done: false, path: null });
  teams.push(mk(0, M.origin));
  const noise = new Float32Array(N); for (const h of HEX) noise[h] = rand();

  const gOn = () => gCount === NG;
  const mv = () => gOn() ? 40 : 50;
  const jc = () => gOn() ? 8 : 10;
  const chall = (h, d, t) => {
    let f = ISTENT[h] ? tentFood(d) : FOOD[h];
    if (f <= 0) return f;
    let k = 0; if (t.b > 0) k += .4; if (gOn() && !ISTENT[h]) k += .2;
    return k ? Math.round(f * (1 - k)) : f;
  };
  const price = (h, d, t) => mv() + chall(h, d, t);

  /* 占一格（新占）。fly=true 时免移动粮 */
  function capture(t, h, day, isFly) {
    const raw = ISTENT[h] ? tentFood(day) : FOOD[h];
    const c = (isFly && !(TOK[h] === 'B') ? 0 : mv()) + chall(h, day, t);
    let aw = AW[h]; if (t.z > 0) aw = Math.round(aw * 1.4);
    if (t.b > 0 && raw >= 0) t.b--; if (t.z > 0) t.z--;
    let st = STEP[h];
    if (isFly) st = st < 0 ? st : st > 0 ? 1 : 0; else if (t.x > 0 && st > 0) { st = 0; t.x--; } else if (t.x > 0) { t.x--; if (st < 0) st = st; }
    food -= c; score += aw; t.bank = Math.min(18, t.bank - st);
    taken[h] = 1; caps++; if (M.G.has(h)) { gCount++; if (gCount === NG) gDay = day; }
    if (TOK[h] === 'B') fly++;
    if (day === 1 && TOK[h] === 'M') merch1++;
    const bf = BUF[h]; if (bf) { if (bf[0] === 'X') t.x = bf[1]; else if (bf[0] === 'B') t.b = bf[1]; else t.z = bf[1]; }
    return c;
  }

  /* 走到相邻格 h（h 是传送门时 tp 决定是否传送） */
  function step(t, h, tp, day) {
    if (!taken[h]) { capture(t, h, day, false); } else { food -= jc(); jumps++; }
    let end = h;
    if (PORT[h] >= 0) { if (tp) { end = PORT[h]; taken[end] = 1; } if (t.b > 0) t.b--; if (t.z > 0) t.z--; }
    t.pos = end;
    if (acts) acts.push([t.i, day, 'walk', h, !!tp]);
  }

  /* Dijkstra：已占格代价 1（跳步），未占格代价 = w(h)；从 t.pos 出发 */
  const heapK = [], heapV = [];
  function push(k, v) { let i = heapK.length; heapK.push(k); heapV.push(v); while (i) { const p = (i - 1) >> 1; if (heapK[p] <= k) break; heapK[i] = heapK[p]; heapV[i] = heapV[p]; i = p; } heapK[i] = k; heapV[i] = v; }
  function pop() { const k0 = heapK[0], v0 = heapV[0], k = heapK.pop(), v = heapV.pop(); const n = heapK.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && heapK[c + 1] < heapK[c]) c++; if (heapK[c] >= k) break; heapK[i] = heapK[c]; heapV[i] = heapV[c]; i = c; } heapK[i] = k; heapV[i] = v; } return [k0, v0]; }

  function pathTo(end) { const p = []; for (let x = end; par[x] >= 0; x = par[x]) p.push([via[x], via[x] !== x]); return p.reverse(); }

  /* 去指定关键点的最省路线 */
  function keyPath(t, goal, day) {
    tick++; heapK.length = 0; heapV.length = 0;
    stamp[t.pos] = tick; dist[t.pos] = 0; par[t.pos] = -1; push(0, t.pos);
    while (heapK.length) {
      const [k, u] = pop(); if (k > dist[u]) continue;
      if (u === goal) return pathTo(u);
      for (const v of NB[u]) {
        if (!PASS[v]) continue;
        let w;
        if (taken[v]) w = P.kj;
        else {
          if (g.reserve && g.reserve[v] && v !== goal) w = 400;
          else w = Math.max(5, P.kb + price(v, day, t) - P.kl * AW[v]) * (1 + P.kn * noise[v]);
          if (day === 1 && TOK[v] === 'M' && merch1 >= 1) continue;
        }
        const ends = PORT[v] >= 0 ? [v, PORT[v]] : [v];
        for (const e of ends) { const nd = k + w; if (stamp[e] !== tick || nd < dist[e]) { stamp[e] = tick; dist[e] = nd; par[e] = u; via[e] = v; push(nd, e); } }
      }
    }
    return null;
  }

  /* 自由扫地：从已占区域里找下一个要占的格 */
  function pick(t, day) {
    tick++; heapK.length = 0; heapV.length = 0;
    stamp[t.pos] = tick; dist[t.pos] = 0; par[t.pos] = -1; push(0, t.pos);
    let best = null, bs = 1e18, bjump = 0, bfirst = false;
    const zmode = t.z > 0;
    while (heapK.length) {
      const [k, u] = pop(); if (k > dist[u]) continue;
      if (k * P.wj - P.maxv > bs) break;
      for (const v of NB[u]) {
        if (!PASS[v]) continue;
        if (taken[v]) {
          const ends = PORT[v] >= 0 ? [v, PORT[v]] : [v];
          for (const e of ends) { const nd = k + 1; if (stamp[e] !== tick || nd < dist[e]) { stamp[e] = tick; dist[e] = nd; par[e] = u; via[e] = v; push(nd, e); } }
          continue;
        }
        const tok = TOK[v];
        if (day === 1 && tok === 'M' && merch1 >= 1) continue;
        if (g.reserve && g.reserve[v] && !zmode && day < P.rday && zLeft > 0) continue;
        let nbu = 0; for (const x of NB[v]) if (PASS[x] && !taken[x] && g.val[x] > 0) nbu++;
        let s = k * P.wj - g.val[v] + P.wn * nbu + P.noise * noise[v];
        if (zmode) s -= P.wz * AW[v];
        if (t.b > 0) s -= P.wb * Math.max(0, FOOD[v]);
        for (const o of teams) if (o !== t) { const dr = R(v) - R(o.pos), dc = C(v) - C(o.pos), dd = Math.abs(dr) + Math.abs(dc); if (dd < 8) s += P.ws * (8 - dd); }
        if (P.dir) s += P.dir[t.i][0] * R(v) + P.dir[t.i][1] * C(v);
        if (s < bs) {
          bs = s; best = v; bjump = k;
          const tp = false;
          bfirst = [u, v];
        }
      }
    }
    if (best == null) return null;
    const path = pathTo(bfirst[0]); path.push([bfirst[1], false]);
    return { path, jumps: bjump, target: best };
  }

  let zLeft = 2;
  const zTaken = new Set();
  function need(t, h, day) { // 走到 h 需要的粮和步
    if (taken[h]) return [jc(), 0];
    let st = STEP[h]; if (t.x > 0 && st > 0) st = 0;
    return [price(h, day, t), st];
  }

  /* 推进一队：返回是否做了动作 */
  function act(t, day) {
    // 关键点
    while (t.keys.length && taken[t.keys[0]]) { t.keys.shift(); t.path = null; }
    let path = null, target = -1;
    if (t.keys.length) {
      if (!t.path) t.path = keyPath(t, t.keys[0], day);
      path = t.path; target = t.keys[0];
      if (!path) { t.keys.shift(); return true; }
    } else {
      if (t.path && t.path.length && !taken[t.path[t.path.length - 1][0]]) path = t.path;
      else { const q = pick(t, day); if (!q) return false; path = t.path = q.path; if (fly > 0 && q.jumps >= P.flyd && STEP[q.target] > 0 && PORT[q.target] < 0) {
            const h = q.target, c = price(h, day, t) - mv() + (TOK[h] === 'B' ? mv() : 0);
            if (food >= c && t.bank >= 1 && adjTerritory(h)) { fly--; capture(t, h, day, true); t.pos = h; t.path = null; if (acts) acts.push([t.i, day, 'fly', h]); return true; }
          } }
    }
    const [h, tp] = path[0];
    const [c, st] = need(t, h, day);
    if (food < c) return false;
    if (st > 0 && t.bank < st) return false;
    step(t, h, tp, day); path.shift(); if (!path.length) t.path = null;
    if (BUF[h] && BUF[h][0] === 'Z' && !zTaken.has(h)) { zTaken.add(h); }
    zLeft = 2 - zTaken.size + teams.reduce((a, o) => a + (o.z > 0 ? 1 : 0), 0);
    return true;
  }
  function adjTerritory(h) { return NB[h].some(x => taken[x]); }

  let spawned = 1;
  for (let day = 1; day <= D; day++) {
    if (day > 1) food += 1600;
    for (const t of teams) t.bank = Math.min(18, t.bank + 6);
    if (day === 1) {
      teams[0].bank = 6;
      for (let i = 0; i < 3; i++) {
        if (i > 0) { const t = mk(i, teams[g.spawnFrom[i - 1]].pos); t.bank = 6; teams.push(t); if (acts) acts.push([i, 1, 'spawn', g.spawnFrom[i - 1]]); }
        const t = teams[i]; let guard = 0; while (guard++ < 200 && act(t, day)) if (t.bank <= 0) break;
      }
    }
    let go = true, guard = 0;
    while (go && guard++ < 400) {
      go = false;
      const order = day % 3;
      for (let k = 0; k < 3; k++) { const t = teams[(k + order) % 3]; if (act(t, day)) go = true; }
    }
    if ((day - 1) % 7 === 3 || day === 1) score += 500;
  }
  return { score, food, caps, jumps, gDay, fly, acts };
}
module.exports = { run, M, at, HEX, AW, FOOD, TOK, rng };
