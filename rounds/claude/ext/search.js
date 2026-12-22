// 外层搜索：(1+1) 爬山/退火，变异关键点分配与顺序、行走权重、随机种子
const fs = require('fs');
const { run, M, at, HEX, AW, FOOD, TOK, rng } = require('./sim');
const SEED = +process.argv[2] || 1, MIN = +process.argv[3] || 5;
const rand = rng(SEED * 7919);
const G = [...M.G];
const byTok = k => HEX.filter(h => TOK[h] === k);
const Z = byTok('Z2'), Bf = byTok('B3'), X = byTok('X1'), T = byTok('T');
const HIGH = [...byTok('B'), ...byTok('b'), ...byTok('L')];
const POOL = [...G, ...Z, ...Bf, ...X, ...T];
const reserveMap = on => { const r = new Uint8Array(3600); if (on) for (const h of HIGH) r[h] = 1; return r; };

function valueTable(p) {
  const v = new Float32Array(3600);
  for (const h of HEX) {
    const t = TOK[h], cost = t === 'T' ? -200 : 40 + .8 * FOOD[h];
    v[h] = (AW[h] - p.lam * cost) * p.wv;
    if (AW[h] >= 500) v[h] *= p.whi;
  }
  return v;
}
const PR = { // 名称: [下限, 上限]
  kj: [8, 40], kb: [0, 250], kl: [0, 2], kn: [0, .6], wj: [1, 30], lam: [.2, .4], wv: [0, 4], whi: [0, 1], wn: [0, 15], noise: [0, 8], wz: [0, 1], wb: [0, .4], ws: [0, 5], maxv: [100, 800], flyd: [6, 40], rday: [20, 90]
};
function randomGenome() {
  const p = { kj: 12, kb: 30, kl: .5, kn: .1, wj: 10, lam: .31, wv: 1, whi: .2, wn: 4, noise: 2, wz: .2, wb: .05, ws: 1, maxv: 300, flyd: 15, rday: 60 };
  const keys = [[], [], []];
  const list = [...G, ...Z, ...T.filter(() => rand() < .5), ...Bf.filter(() => rand() < .5)];
  // 按方位分给三队，再就近排序
  list.sort((a, b) => (a % 60) - (b % 60));
  list.forEach((h, i) => keys[Math.min(2, Math.floor(i * 3 / list.length))].push(h));
  for (const k of keys) { let cur = M.origin; const rest = k.splice(0); while (rest.length) { rest.sort((a, b) => M.dist(cur, a) + rand() * 6 - M.dist(cur, b)); cur = rest.shift(); k.push(cur); } }
  return { p, keys, seed: 1 + Math.floor(rand() * 1e9), spawnFrom: [0, 1], res: rand() < .5 };
}
const clone = g => ({ p: { ...g.p }, keys: g.keys.map(k => k.slice()), seed: g.seed, spawnFrom: g.spawnFrom.slice(), res: g.res });
function mutate(g) {
  const n = clone(g), m = 1 + Math.floor(rand() * rand() * 4);
  for (let i = 0; i < m; i++) {
    const r = rand(), k = Math.floor(rand() * 3), K = n.keys[k];
    if (r < .35) { const names = Object.keys(PR), nm = names[Math.floor(rand() * names.length)], [a, b] = PR[nm]; n.p[nm] = Math.max(a, Math.min(b, n.p[nm] + (rand() - .5) * (b - a) * .3)); }
    else if (r < .45) n.seed = 1 + Math.floor(rand() * 1e9);
    else if (r < .65) { if (K.length) { const x = K.splice(Math.floor(rand() * K.length), 1)[0], K2 = n.keys[Math.floor(rand() * 3)]; K2.splice(Math.floor(rand() * (K2.length + 1)), 0, x); } }
    else if (r < .73) { if (K.length > 1) { const a = Math.floor(rand() * K.length), b = Math.floor(rand() * K.length); const s = K.slice(Math.min(a, b), Math.max(a, b) + 1).reverse(); K.splice(Math.min(a, b), s.length, ...s); } }
    else if (r < .83) { const all = n.keys.flat(), c = POOL.concat(HIGH).filter(h => !all.includes(h)); if (c.length) { const x = c[Math.floor(rand() * c.length)]; K.splice(Math.floor(rand() * (K.length + 1)), 0, x); } }
    else if (r < .92) { if (K.length) { const j = Math.floor(rand() * K.length); if (!M.G.has(K[j]) || rand() < .1) K.splice(j, 1); } }
    else if (r < .95) n.res = !n.res;
    else n.spawnFrom = [0, rand() < .5 ? 0 : 1];
  }
  return n;
}
function evalG(g) {
  const x = { ...g, p: { ...g.p }, val: valueTable(g.p), reserve: g.res ? reserveMap(true) : null };
  const r = run(x);
  return r.score - 0;
}
let cur = null, cs = -1e9;
const file = `best_${SEED}.json`;
if (fs.existsSync(file)) { cur = JSON.parse(fs.readFileSync(file)).g; cs = evalG(cur); }
else for (let i = 0; i < 150; i++) { const g = randomGenome(), s = evalG(g); if (s > cs) { cs = s; cur = g; } }
let best = cur, bs = cs, it = 0, t0 = Date.now(), last = t0;
console.log('init', cs);
while (Date.now() - t0 < MIN * 60000) {
  const g = mutate(cur), s = evalG(g); it++;
  const frac = (Date.now() - t0) / (MIN * 60000), T0 = 150 * Math.pow(.05, frac);
  if (s > cs || rand() < Math.exp((s - cs) / T0)) { cur = g; cs = s; }
  if (s > bs) { bs = s; best = g; }
  if (Date.now() - last > 30000) { last = Date.now(); fs.writeFileSync(file, JSON.stringify({ score: bs, g: best })); console.log(it, bs, Math.round(cs)); if (cs < bs - 600) { cur = best; cs = bs; } }
}
fs.writeFileSync(file, JSON.stringify({ score: bs, g: best }));
console.log('done', it, bs);
