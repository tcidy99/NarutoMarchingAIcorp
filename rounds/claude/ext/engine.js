
'use strict';
/* 远征规则引擎：hex_core.py + hex_pathfinding_demo.py 的 JS 移植。不依赖界面。
   格子用整数 h = 行*COLS+列（行 0 = 地图最下面一行，与 Python 内部坐标一致）。 */
class MarchMap {
  constructor(rowsTopDown, info) {
    this.raw = rowsTopDown.slice().reverse();
    this.info = info;
    this.R = this.raw.length; this.C = this.raw[0].length;
    this.total = info.season?.duration_days ?? 90;
    this.start = info.season?.start_date ?? '2026-06-12';
    const n = this.R * this.C;
    this.tok = new Array(n); this.ter = new Array(n);
    this.G = new Set(); this.tents = new Set(); this.nb = new Array(n);
    const ends = {};
    let st = -1;
    for (let h = 0; h < n; h++) {
      const t = this.raw[Math.floor(h / this.C)][h % this.C];
      this.tok[h] = t; this.ter[h] = info[t] || info.default;
      if (t === 'G' || t === 'g') this.G.add(h);
      if (this.ter[h].name === 'Tent') this.tents.add(h);
      if (/^P\d+$/.test(t)) (ends[t] ??= []).push(h);
      if (t === 'ST' && st < 0) st = h;
    }
    for (let h = 0; h < n; h++) {
      const r = Math.floor(h / this.C), c = h % this.C, L = [];
      const D = c % 2 === 0 ? [[1,0],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1]] : [[1,0],[1,1],[0,1],[-1,0],[0,-1],[1,-1]];
      for (const [a, b] of D) if (r + a >= 0 && r + a < this.R && c + b >= 0 && c + b < this.C) L.push((r + a) * this.C + c + b);
      this.nb[h] = L;
    }
    this.links = Object.entries(ends).filter(e => e[1].length === 2).map(([t, v]) => [t, v[0], v[1]]).sort((a, b) => a[0].slice(1) - b[0].slice(1));
    this.pair = new Map(); for (const v of Object.values(ends)) if (v.length > 1) v.forEach((h, i) => this.pair.set(h, v[i ? 0 : 1]));
    this.hasStart = st >= 0;
    this.origin = this.near(st >= 0 ? st : (this.R - 53) * this.C + 7);
  }
  near(h) {
    if (this.pass(h)) return h;
    const q = [h], seen = new Set(q);
    for (let i = 0; i < q.length; i++) for (const n of this.nb[q[i]]) { if (seen.has(n)) continue; seen.add(n); if (this.pass(n)) return n; q.push(n); }
    return h;
  }
  pass(h) { return this.ter[h].name !== 'empty'; }
  portal(h) { return /^P\d+$/.test(this.tok[h]); }
  food(h, day) {
    const t = this.ter[h]; let f = t.food ?? 0, best = -1;
    for (const e of t.degrade || []) if (day >= e.day && e.day > best) { best = e.day; f = e.food; }
    return f;
  }
  dist(a, b) {
    const ax = h => { const c = h % this.C; return [c, Math.floor(h / this.C) - (c >> 1)]; };
    const [q0, r0] = ax(a), [q1, r1] = ax(b), dq = q1 - q0, dr = r1 - r0;
    return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
  }
  /* 与 Python heapq 的 (优先级, 格) 顺序一致，所以同价路径也选得一样 */
  astar(s, g) {
    const N = this.R * this.C, heap = [s], came = new Map([[s, -1]]), cost = new Map([[s, 0]]);
    const push = v => { let i = heap.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p] <= v) break; heap[i] = heap[p]; i = p; } heap[i] = v; };
    const pop = () => { const top = heap[0], v = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1] < heap[c]) c++; if (heap[c] >= v) break; heap[i] = heap[c]; i = c; } heap[i] = v; } return top; };
    while (heap.length) {
      const cur = pop() % N;
      if (cur === g) break;
      for (const n of this.nb[cur]) {
        if (!this.pass(n)) continue;
        const c = cost.get(cur) + Math.max(1, this.ter[n].food);
        if (!cost.has(n) || c < cost.get(n)) { cost.set(n, c); push((c + this.dist(n, g)) * N + n); came.set(n, cur); }
      }
    }
    if (!came.has(g)) return [];
    const p = []; for (let x = g; x !== -1; x = came.get(x)) p.push(x);
    return p.reverse();
  }
}

const pyRound = x => { const f = Math.floor(x), d = x - f; return d > .5 ? f + 1 : d < .5 ? f : f % 2 ? f + 1 : f; };
const sum = (a, f = x => x) => { let s = 0; for (const x of a) s += f(x); return s; };
const isWeekly = d => d === 1 || (d - 1) % 7 === 3;

class March {
  constructor(map) { this.map = map; this.reset(); }
  reset() {
    this.teams = [this.newTeam(this.map.origin, 1), null, null];
    this.active = 0; this.day = 1; this.nextOrder = 0; this.fly = 1; this.flyMode = false;
    this.taken = new Set([this.map.origin]); this.gTaken = new Set();
    if (this.map.G.has(this.map.origin)) this.gTaken.add(this.map.origin);
    this.enclosure = false; this.encStart = null; this.edit = null; this.food = 6800; this.way = null; this.mergeSnap = null;
    this.rebuildRecords();
  }
  newTeam(origin, created) {
    return { origin, created, path: [origin], segs: [], visited: new Set([origin]), free: new Set(), peek: new Set(), nodraw: new Set(), x: 0, xn: null, b: 0, bn: null, z: 0, zn: null, maxDay: created, ways: [] };
  }
  get team() { return this.teams[this.active]; }
  get live() { return this.teams.filter(Boolean); }
  pos(t = this.team) { return t.path[t.path.length - 1]; }
  edge(a, b) { return a * 100000 + b; }
  xy(h) { return '(' + Math.floor(h / this.map.C) + ', ' + h % this.map.C + ')'; }
  allG() { return this.map.G.size > 0 && this.gTaken.size === this.map.G.size; }
  isTent(h) { return this.map.ter[h].name === 'Tent'; }
  isBoss(h) { return this.map.ter[h].name === 'bigBoss'; }
  isMerch(h) { return this.map.ter[h].name === 'Merchant'; }
  settled(h) { return this.live.some(t => t.segs.some(s => s.new.includes(h))); }
  stepsOn(i, day = this.day) { const t = this.teams[i]; return !t || day < t.created ? 0 : Math.max(0, this.rec[day - 1].steps[i]); }

  /* ── 折扣 ── */
  gCut(v, g) { return g ? pyRound(v * .8) : v; }
  challenge(food, buf, g, tent) {
    if (food < 0) return food;
    let d = 0;
    if (buf.b > 0) d += this.map.info[buf.bn]?.food_discount_rate ?? .4;
    if (g && !tent) d += .2;
    return d > 0 ? pyRound(food * (1 - d)) : food;
  }
  bonus(award, buf) { return buf.z > 0 ? pyRound(award * (this.map.info[buf.zn]?.reward_bonus_rate ?? 1.4)) : award; }
  buffKind(h) { const t = this.map.tok[h]; return /^[XBZ][123]$/.test(t) && this.map.info[t] ? t : null; }
  grant(buf, h) {
    const k = this.buffKind(h); if (!k) return '';
    const n = this.map.info[k].effective_steps ?? 5, c = k[0].toLowerCase();
    buf[c] = n; buf[c + 'n'] = k;
    return { x: `　迅疾：后 ${n} 格不耗步`, b: `　兵粮：后 ${n} 格挑战粮 −40%`, z: `　战勋：后 ${n} 格积分 +40%` }[c];
  }
  buf(t) { return { x: t.x, xn: t.xn, b: t.b, bn: t.bn, z: t.z, zn: t.zn }; }

  /* 按段重放增益次数。比原版多处理了传送门额外扣次数、帐篷不扣兵粮，使撤销后与走之前完全一致 */
  buffsAt(t, before = null) {
    const f = { x: 0, xn: null, b: 0, bn: null, z: 0, zn: null }, M = this.map;
    for (const s of t.segs) {
      if (before != null && s.day >= before) continue;
      const pre = Math.max(0, s.costs.length - s.nodes.length), dep = (pre > 0 || !s.nodes.length) && s.new.length && !s.nodes.includes(s.new[0]) ? s.new[0] : null;
      if (dep != null) { if (f.b > 0 && (!s.fly && s.nodes.length || M.food(dep, s.day) >= 0)) f.b--; if (f.z > 0) f.z--; }
      let used = 0; const left = new Set(s.new);
      for (const h of s.nodes) {
        if (!left.has(h)) continue; left.delete(h);
        if (f.b > 0 && M.food(h, s.day) >= 0) f.b--;
        if (f.z > 0) f.z--;
        if (!s.fly && used < f.x) used++;
      }
      f.x -= used;
      const raw = s.nodes[s.nodes.length - 1];
      if (raw != null && M.portal(raw)) { if (f.b > 0) f.b--; if (f.z > 0) f.z--; }
      if (dep != null) this.grant(f, dep);
      if (raw != null && s.end === raw && s.new.includes(raw)) this.grant(f, raw);
    }
    return f;
  }
  deriveBuffs(t) { Object.assign(t, this.buffsAt(t)); }

  /* ── 每日账 ── */
  rebuildRecords() {
    const D = this.map.total, rec = [], use = new Map();
    this.teams.forEach((t, i) => t && this.booked(t).forEach(s => {
      let u = use.get(s.day); if (!u) use.set(s.day, u = { f: 0, a: 0, s: [0, 0, 0] });
      u.f += s.food; u.a += s.award; u.s[i] += s.steps;
    }));
    let food = 6800; const bank = [0, 0, 0];
    for (let d = 1; d <= D; d++) {
      const u = use.get(d) || { f: 0, a: 0, s: [0, 0, 0] }; food -= u.f;
      const steps = this.teams.map((t, i) => {
        if (!t) return Math.min(d * 6, 18);
        if (t.created > d) return 0;
        bank[i] = Math.min(bank[i] + 6, 18) - u.s[i];
        return Math.max(0, Math.min(bank[i], 18));
      });
      rec.push({ day: d, used: u.f, award: u.a + (isWeekly(d) ? 500 : 0), food, steps, spent: u.s });
      food += 1600;
    }
    this.rec = rec; this.totalReward = sum(rec, r => r.award);
    this.totalFood = sum(this.live, t => sum(this.booked(t), s => s.food));
    this.syncFood();
  }
  booked(t) { return this.enclosure || !t.ways.length ? t.segs : [...t.segs, ...t.ways.flatMap(w => w.segs)]; }
  syncFood() { this.food = this.rec[this.day - 1].food; }
  scoreAt(d) { return sum(this.rec.slice(0, d), r => r.award); }
  stepsLeft(t, from = this.day) {
    if (!t) return 0;
    const D = this.map.total, u = {}; for (const s of t.segs) u[s.day] = (u[s.day] || 0) + s.steps;
    let b = 0; for (let d = 1; d <= D; d++) { if (t.created > d) continue; b = d <= from ? Math.min(b + 6, 18) - (u[d] || 0) : b + 6 - (u[d] || 0); }
    return b;
  }
  foodLeft(from = this.day) {
    const D = this.map.total;
    return 6800 + 1600 * (D - 1) - sum(this.live, t => sum(t.segs, s => s.day <= D ? s.food : 0));
  }

  /* ── 由段历史重建共享状态 ── */
  rebuildShared() {
    const M = this.map, ts = this.live;
    this.taken = new Set(); this.gTaken = new Set(); this.fly = 1;
    const paid = new Set(); ts.forEach(t => t.segs.forEach(s => s.new.forEach(h => paid.add(h))));
    const open = new Set(); ts.forEach(t => t.segs.forEach(s => s.expl.forEach(h => paid.has(h) || open.add(h))));
    const take = h => { this.taken.add(h); if (M.G.has(h)) this.gTaken.add(h); };
    for (const t of ts) {
      t.path = [t.origin]; t.visited = new Set([t.origin]); t.free = new Set(); t.nodraw = new Set(); t.maxDay = t.created;
      if (open.has(t.origin)) t.free.add(t.origin); else take(t.origin);
    }
    for (const t of ts) {
      let cur = t.origin;
      for (const s of t.segs) {
        const raw = s.nodes.length ? s.nodes[s.nodes.length - 1] : cur, end = s.end;
        t.maxDay = Math.max(t.maxDay, s.day); this.fly += s.delta; t.free.delete(cur);
        if (s.fly) {
          t.path.push(end);
          if (s.nodes.length) t.nodraw.add(this.edge(cur, raw));
          if (end !== raw) t.nodraw.add(this.edge(cur, end));
        } else if (s.nodes.length) {
          const n = s.nodes.slice();
          if (end !== raw) { n[n.length - 1] = end; t.nodraw.add(this.edge(n.length === 1 ? cur : s.nodes[s.nodes.length - 2], end)); }
          t.path.push(...n);
        }
        for (const h of s.new) { t.visited.add(h); take(h); }
        for (const h of s.expl) { t.visited.add(h); t.free.add(h); }
        if (M.portal(raw)) { t.visited.add(raw); take(raw); if (end !== raw) { t.visited.add(end); take(end); } }
        cur = end;
      }
    }
    for (const t of ts) for (const h of t.peek) if (!this.taken.has(h) && !t.free.has(h)) t.visited.delete(h);
    this.fly = Math.max(0, this.fly);
  }

  /* ── 队伍 / 日期 ── */
  selectTeam(i) {
    if (!this.teams[i]) {
      const old = this.team, p = this.pos(), t = this.teams[i] = this.newTeam(p, this.day);
      if (old.free.has(p) && !this.settled(p)) t.free.add(p);
      else { this.taken.add(p); if (this.map.G.has(p)) this.gTaken.add(p); }
      this.active = i; this.way = null; this.rebuildRecords();
      return { created: true, msg: `${i + 1} 队已在当前队伍位置 ${this.xy(p)} 建队` };
    }
    this.active = i; this.way = null;
    return { created: false, msg: `已切换到 ${i + 1} 队，三队共用余粮 ${this.food}` };
  }
  lastDay(t = this.team) { return t.segs.length ? Math.max(...t.segs.map(s => s.day)) : null; }
  setDay(d) { this.day = Math.max(1, Math.min(this.map.total, Math.round(d) || 1)); this.syncFood(); }
  teamNextDay(i) { const t = this.teams[i]; this.setDay(Math.max(t.created, this.lastDay(t) ?? 0, t.maxDay) + 1); }

  /* ── 第一天商人 ── */
  day1Merchants() {
    const s = new Set();
    for (const t of this.live) for (const g of t.segs) if (g.day === 1) for (const h of [...g.new, ...g.expl]) if (!t.peek.has(h) && this.isMerch(h)) s.add(h);
    return s;
  }
  merchantBlock(hs) {
    if (this.day !== 1) return null;
    const a = this.day1Merchants(), n = new Set(hs.filter(h => this.isMerch(h) && !a.has(h)));
    return !n.size || a.size + n.size <= 1 ? null : `第一天三队合计只能占 1 个商人（已占 ${a.size} 个）`;
  }
  isPeek(h) { return this.day === 1 && this.live.some(t => t.peek.has(h)); }

  editing() { return !!this.edit && this.edit.team === this.active; }

  /* 点一格的完整判定，不改任何状态。返回 {msg} 表示拒绝；{plan} 可提交，plan.asks 是要先问用户的问题 */
  plan(h) {
    const M = this.map, t = this.team, no = msg => ({ msg });
    if (h == null) return no('');
    if (this.editing()) this.day = this.edit.from, this.syncFood();
    if (this.enclosure) {
      if (this.day < this.encStart) this.setDay(this.encStart);
      const s = this.stepsLeft(t); if (s <= 0) return no(`圈地：${this.active + 1} 队到第 ${M.total} 天的步数已用完（剩余 ${s}），请切换队伍或退出圈地`);
      const f = this.foodLeft(); if (f <= 0) return no(`圈地：到第 ${M.total} 天的总粮草已用完（剩余 ${f}，三队共用），请退出圈地并减少路线`);
    }
    const last = this.lastDay();
    if (last != null && this.day < last && !this.editing() && !this.enclosure) return no(`不能画：当前是第 ${this.day} 天，${this.active + 1} 队已经走到第 ${last} 天（双击队伍按钮可跳到它的下一天）`);
    if (this.day < t.created) return no(`${this.active + 1} 队第 ${t.created} 天才建队，当前是第 ${this.day} 天`);
    if (!M.pass(h)) return no('这里不是可走的地块');
    if (this.flyMode) return this.planFly(h);
    const cur = this.pos();
    if (h === cur) return this.enclosure ? no('圈地模式中：点其他地块继续画路线') : this.planSettle(cur);
    const path = M.astar(cur, h);
    if (path.length < 2) return no(`走不到 ${this.xy(h)}：中间不连通，要用传送门或飞雷神`);
    if (path.length > 18) return no(`路径太长（${path.length} 格），一笔最多 18 格`);
    return this.planWalk(cur, path.slice(1));
  }
  leaving(cur) { return this.team.free.has(cur) && !this.settled(cur) && !this.isPeek(cur); }
  noFood(need) { return `粮草不够：需要 ${need}，现有 ${this.food}（三队共用）`; }
  loose() { return this.enclosure || (this.editing() && this.day === this.edit.from); }

  planSettle(cur) {
    const t = this.team, M = this.map;
    if (!t.free.has(cur) || this.settled(cur)) return { msg: '队伍就在这一格' };
    if (this.isPeek(cur)) return { msg: '这是第一天蹭上去的第二个商人，第一天不能占领（第二天离开时结算）' };
    if (this.stepsOn(this.active) <= 0) return { msg: '今天没有步数，不能占领脚下的试探地块' };
    const f = this.buf(t), raw = M.food(cur, this.day), ch = this.challenge(raw, f, this.allG(), this.isTent(cur)), aw = this.bonus(M.ter[cur].award ?? 0, f);
    if (this.food < ch) return { msg: this.noFood(ch) };
    if (raw >= 0 && f.b > 0) f.b--; if (f.z > 0) f.z--;
    const note = this.grant(f, cur);
    return { plan: { kind: 'settle', asks: [{ type: 'settle', h: cur, food: ch, award: aw }], buf: f, note, seg: { nodes: [], food: ch, award: aw, steps: 1, day: this.day, new: [cur], expl: [], jumps: [], end: cur, act: [['new', cur]], costs: [[ch, aw, 1]], fly: false, delta: this.isBoss(cur) ? 1 : 0 } } };
  }

  planWalk(cur, add) {
    const M = this.map, t = this.team, day = this.day, f = this.buf(t), asks = [];
    const avail = this.enclosure ? 0 : this.stepsOn(this.active);
    const block = this.merchantBlock(add.filter(h => !this.taken.has(h)));
    let peek = false;
    if (block) {
      if (!this.enclosure && add.length === 1 && !t.free.has(add[0])) peek = true;
      else return { msg: block + '。第二个商人可以单独点一格“蹭”上去：付移动粮、不占领' };
    }
    if (!this.enclosure && this.isPeek(cur)) return { msg: `队伍蹭在第二个商人 ${this.xy(cur)} 上，第一天不能离开；第二天离开时按蹭步结算占领` };
    const leave = this.leaving(cur);
    let probe = peek;
    if (!this.enclosure && avail === 0 && t.x <= 0 && add.length === 1 && !this.taken.has(add[0]) && (M.ter[add[0]].step ?? 1) > 0 && !leave) probe = true;
    const g = new Set(this.gTaken), all = () => M.G.size > 0 && g.size === M.G.size;
    const s = { nodes: add, food: 0, award: 0, steps: 0, day, new: [], expl: [], jumps: [], end: add[add.length - 1], act: [], costs: [], fly: false, delta: 0 };
    const put = (fd, aw, st) => s.costs.push([fd, aw, st]);
    if (leave) {
      const fd = this.challenge(M.food(cur, day), f, all(), this.isTent(cur)); if (f.b > 0) f.b--;
      const aw = this.bonus(M.ter[cur].award, f); if (f.z > 0) f.z--;
      s.new.push(cur); s.act.push(['new', cur]); put(fd, aw, 1); if (M.G.has(cur)) g.add(cur);
    }
    const here = new Set();
    for (const h of add) {
      const ter = M.ter[h], st = ter.step ?? 1;
      if (this.taken.has(h) || here.has(h)) { s.jumps.push(h); s.act.push(['jump', h]); put(this.gCut(10, all()), 0, 0); }
      else if (st > 0 && probe) { s.expl.push(h); here.add(h); put(this.gCut(50, all()), 0, 0); }
      else {
        const raw = M.food(h, day), ch = this.challenge(raw, f, all(), this.isTent(h)); if (raw >= 0 && f.b > 0) f.b--;
        const aw = this.bonus(ter.award, f); if (f.z > 0) f.z--;
        const mv = this.gCut(50, all()); if (M.G.has(h)) g.add(h);
        s.new.push(h); s.act.push(['new', h]); here.add(h); put(mv + ch, aw, st);
      }
    }
    let back = 0;
    if (f.x > 0) {
      let n = 0; const o = leave ? 1 : 0;
      add.forEach((h, i) => { if (s.new.includes(h) && n < f.x) { back += Math.min(0, s.costs[o + i][2]); s.costs[o + i][2] = 0; n++; } });
      f.x -= n;
    }
    s.food = sum(s.costs, c => c[0]); s.award = sum(s.costs, c => c[1]); s.steps = sum(s.costs, c => c[2]);
    /* 原版：迅疾抵扣只减正步数，检查时帐篷返步在被免步的格上仍算数 */
    if (!this.loose()) {
      if (this.food < s.food) return { msg: this.noFood(s.food), seg: s };
      if (!probe && avail < Math.max(0, s.steps + back)) return { msg: `步数不够：需要 ${s.steps}，现有 ${avail}。可以去后一天，或先走已占的地`, seg: s };
    }
    if (peek) asks.push({ type: 'peek', h: add[0], food: s.food }); else if (probe) asks.push({ type: 'probe', h: add[0], food: s.food });
    if (M.portal(s.end)) asks.push({ type: 'portal', h: s.end, to: M.pair.get(s.end), tok: M.tok[s.end] });
    if (s.new.some(h => this.isBoss(h))) s.delta = 1;
    return { plan: { kind: 'walk', asks, buf: f, seg: s, peek, leave, cur } };
  }

  flyRegion() {
    const open = new Set(); for (const t of this.live) for (const h of t.free) if (!this.settled(h)) open.add(h);
    const occ = h => this.taken.has(h) && !open.has(h), start = this.pos(), q = [start], seen = new Set(q), zone = new Set(occ(start) ? q : []);
    while (q.length) for (const n of this.map.nb[q.pop()]) { if (seen.has(n)) continue; seen.add(n); if (occ(n)) { zone.add(n); q.push(n); } }
    const out = new Set(); for (const h of zone) for (const n of this.map.nb[h]) if (!this.taken.has(n) && this.map.pass(n)) out.add(n);
    return out;
  }
  planFly(h) {
    const M = this.map, t = this.team, cur = this.pos(), f = this.buf(t), day = this.day;
    if (h === cur) return { msg: '队伍就在这一格' };
    if (this.fly <= 0) return { msg: '飞雷神次数已用完' };
    if (!this.flyRegion().has(h)) return { msg: '飞雷神只能飞到与队伍所在领地相邻的未占地块' };
    if (this.isPeek(cur)) return { msg: `队伍蹭在第二个商人 ${this.xy(cur)} 上，第一天不能离开（飞雷神也不行）` };
    const bl = this.merchantBlock([h]); if (bl) return { msg: bl };
    const ter = M.ter[h], st = ter.step ?? 1, defer = !this.enclosure && st > 0, leave = this.leaving(cur);
    const s = { nodes: [h], day, new: [], expl: defer ? [h] : [], jumps: [], end: h, act: [['fly', h]], costs: [], fly: true, delta: -1 };
    if (leave) {
      const raw = M.food(cur, day), fd = this.challenge(raw, f, this.allG(), this.isTent(cur)); if (raw >= 0 && f.b > 0) f.b--;
      const aw = this.bonus(M.ter[cur].award, f); if (f.z > 0) f.z--;
      s.new.push(cur); s.costs.push([fd, aw, 1]); if (this.isBoss(cur)) s.delta++;
    }
    let fd = 0, aw = 0, extra = 0;
    if (!defer) {
      const raw = M.food(h, day); fd = this.challenge(raw, f, this.allG(), this.isTent(h)); if (raw >= 0 && f.b > 0) f.b--;
      aw = this.bonus(ter.award, f); if (f.z > 0) f.z--;
      s.new.push(h); extra = st < 0 ? st : this.enclosure && st > 0 ? 1 : 0; if (this.isBoss(h)) s.delta++;
    }
    s.costs.push([fd, aw, 0]); s.new.forEach(x => s.act.push(['new', x]));
    s.food = sum(s.costs, c => c[0]); s.award = sum(s.costs, c => c[1]); s.steps = extra + (leave ? 1 : 0);
    if (!this.loose()) {
      if (this.food < s.food) return { msg: this.noFood(s.food) };
      if (leave && this.stepsOn(this.active) < 1) return { msg: `步数不够：起飞要先结算脚下的 ${this.xy(cur)}，需要 1 步` };
    }
    const asks = M.portal(h) ? [{ type: 'portal', h, to: M.pair.get(h), tok: M.tok[h] }] : [];
    return { plan: { kind: 'fly', asks, buf: f, seg: s, leave, cur, defer } };
  }

  /* 提交一笔。answers.portal = 是否传送。返回状态文字 */
  commit(p, answers = {}) {
    const M = this.map, t = this.team, s = p.seg, cur = p.cur ?? this.pos(), notes = [];
    const snap = t.ways.length && !this.edit ? this.snapshot() : null; this.mergeSnap = null;
    const old = this.buf(t); Object.assign(t, p.buf);
    s.order = this.takeOrder(); t.segs.push(s);
    if (p.kind === 'fly') { t.path.push(s.end); t.nodraw.add(this.edge(cur, s.end)); this.flyMode = false; } else t.path.push(...s.nodes);
    for (const h of s.new) { t.visited.add(h); this.taken.add(h); if (M.G.has(h)) this.gTaken.add(h); }
    for (const h of s.expl) { t.visited.add(h); t.free.add(h); if (p.peek) t.peek.add(h); }
    t.free.delete(cur); t.maxDay = Math.max(t.maxDay, s.day); this.fly += s.delta;
    let msg = p.kind === 'settle' ? `已占领试探地块 ${this.xy(cur)}，用 1 步，积分 +${s.award}` : p.kind === 'fly' ? `飞到 ${this.xy(s.nodes[0])}${p.defer ? '，离开时结算占领' : ''}，飞雷神剩 ${this.fly} 次`
      : p.peek ? `蹭上第一天的第二个商人：移动粮 ${s.food}，不耗步、不占领` : s.expl.length ? `蹭步到 ${this.xy(s.end)}：移动粮 ${s.food}，离开时结算占领` : `${s.nodes.length} 格：粮 ${s.food}，积分 +${s.award}，步数 ${s.steps}`;
    if (p.kind !== 'settle' && M.portal(s.end)) {
      const raw = s.end; t.visited.add(raw); this.taken.add(raw);
      if (answers.portal && M.pair.has(raw)) {
        const to = M.pair.get(raw), prev = t.path[t.path.length - 2]; s.end = to; t.path[t.path.length - 1] = to;
        t.nodraw.add(this.edge(prev, to)); t.visited.add(to); this.taken.add(to); notes.push(`经 ${M.tok[raw]} 传送到 ${this.xy(to)}`);
      } else notes.push(`留在传送门 ${M.tok[raw]}`);
      if (t.b > 0) t.b--; if (t.z > 0) t.z--;
    }
    if (old.b > 0 && !t.b) notes.push('兵粮用完'); if (old.z > 0 && !t.z) notes.push('战勋用完');
    if (p.kind === 'settle') { if (p.note) notes.push(p.note.trim()); }
    else {
      const raw = s.nodes[s.nodes.length - 1];
      if (p.leave) { const n = this.grant(t, cur); n && notes.push(n.trim()); }
      if (s.end === raw && s.new.includes(raw)) { const n = this.grant(t, raw); n && notes.push(n.trim()); }
    }
    /* 不同增益可同时存在，每占一格各扣 1 次 */
    if (s.new.some(h => this.buffKind(h))) { const on = [['迅疾', t.x], ['兵粮', t.b], ['战勋', t.z]].filter(q => q[1] > 0); if (on.length > 1) notes.push(`身上同时有 ${on.map(q => q.join(' ')).join('、')}，每占一格各扣 1 次`); }
    if (s.new.some(h => this.isBoss(h))) notes.push(`拿下大 boss，飞雷神 +1（现有 ${this.fly}）`);
    let join = null;
    if (snap) { join = p.kind === 'settle' ? null : this.joinWay(t, null); this.refresh(); if (join) { this.mergeSnap = { snap, sig: this.signature() }; notes.push(join); } }
    this.rebuildRecords();
    if (notes.length) msg += '。' + notes.join('；');
    if (this.editing() && p.kind !== 'settle') { const r = this.tryFinishEdit(); if (r) return r; }
    if (this.enclosure && p.kind === 'walk' && this.stepsLeft(t) < 0) { const n = this.active + 1, r = this.finishEnclosure(); return { msg: `${n} 队步数已超支，圈地自动结算并退出。${r.msg}`, warn: true }; }
    if (t.ways.length || join) { const w = this.shortage(); if (w) return { msg: msg + '。' + w, warn: true }; }
    return { msg };
  }
  takeOrder() { this.fixOrders(); return this.nextOrder++; }
  fixOrders() {
    let mx = -1; const miss = [];
    this.teams.forEach((t, i) => t && [...t.segs, ...t.ways.flatMap(w => w.segs)].forEach((s, k) => Number.isInteger(s.order) ? mx = Math.max(mx, s.order) : miss.push([s.day, i, k, s])));
    miss.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).forEach(m => m[3].order = ++mx);
    this.nextOrder = mx + 1;
  }

  undo() {
    const t = this.team;
    if (this.way != null) {
      const w = t.ways[this.way]; if (w.segs.length) { const x = w.segs.pop(); this.refresh(); return { msg: `已撤销途径路线第 ${x.day} 天的上一笔` }; }
      return this.removeWay(this.active, this.way);
    }
    if (this.mergeSnap && this.mergeSnap.sig === this.signature()) { const d = this.day, e = [this.enclosure, this.encStart]; this.restore(this.mergeSnap.snap); [this.enclosure, this.encStart] = e; this.setDay(d); this.rebuildRecords(); return { msg: '已撤销接上途径点的那一笔，途径点恢复' }; }
    if (!t.segs.length) return { msg: `${this.active + 1} 队没有可撤销的操作` };
    if (this.editing() && t.segs.length <= this.edit.base) return { msg: '这次编辑里没有可撤销的操作；要放弃编辑请点“取消编辑”' };
    const s = t.segs.pop();
    for (const h of s.expl) t.peek.delete(h);
    this.rebuildShared(); this.deriveBuffs(t); this.refresh();
    return { msg: `已撤销 ${this.active + 1} 队第 ${s.day} 天的上一笔` };
  }

  /* ── 重新分配天数 ── */
  splitSeg(t, i, stepB, foodB) {
    const s = t.segs[i];
    if (!s || (stepB <= 0 && foodB <= 0) || s.fly || s.delta || s.nodes.length <= 1) return false;
    const n = s.nodes.length, C = s.costs, pre = Math.max(0, C.length - n);
    const prefixFood = sum(C.slice(0, pre), c => c[0]);
    let acc = 0, fa = 0, k = 0;
    for (let j = 0; j < n; j++) {
      const c = C[pre + j] || [0, 0, 0], st = c[2] ?? 0;
      if (!((st <= 0 || acc + st <= stepB) && prefixFood + fa + c[0] <= foodB)) break;
      acc += st; fa += c[0]; k++;
    }
    if (!(k > 0 && k < n)) {
      const a = s.steps > 0 ? Math.floor(stepB * n / Math.max(s.steps, 1)) : n - 1, b = s.food > 0 ? Math.floor(foodB * n / Math.max(s.food, 1)) : n - 1, q = Math.min(n - 1, a, b);
      if (q > 0) k = q;
    }
    if (k <= 0 || k >= n) return false;
    const na = s.nodes.slice(0, k), nb = s.nodes.slice(k), A = new Set(na), B = new Set(nb), cut = Math.min(k, s.act.length);
    const half = (nodes, S, act, costs, end) => ({ ...s, nodes, act, costs, end, new: s.new.filter(h => S.has(h)), jumps: s.jumps.filter(h => S.has(h)), expl: s.expl.filter(h => S.has(h)), food: sum(costs, c => c[0]), award: sum(costs, c => c[1]), steps: sum(costs, c => c[2]) });
    const a = half(na, A, s.act.slice(0, cut), C.slice(0, pre + k), na[na.length - 1]);
    const b = half(nb, B, s.act.slice(cut), C.slice(pre + k), nb[nb.length - 1]);
    if (!C.length) {
      const r = k / n; a.food = pyRound(s.food * r); if (s.food > 0 && a.food <= 0) a.food = 1; a.food = Math.min(a.food, Math.max(foodB, 0), s.food); b.food = s.food - a.food;
      a.award = pyRound(s.award * r); b.award = s.award - a.award;
      a.steps = Math.floor(s.steps * r); if (s.steps > 0 && a.steps <= 0) a.steps = 1; a.steps = Math.min(a.steps, Math.max(stepB, 0), s.steps); b.steps = s.steps - a.steps;
    }
    /* 原版拆分时会丢掉离开结算的试探格（它不在 nodes 里）；这里把它留在前半段 */
    if (pre > 0) { const d = s.new.filter(h => !A.has(h) && !B.has(h)); if (d.length) { a.new = [...d, ...a.new]; const c2 = Math.min(k + d.length, s.act.length); a.act = s.act.slice(0, c2); b.act = s.act.slice(c2); } }
    if (s.free) { a.tgt = false; b.tgt = s.tgt; }
    if (s.end !== s.nodes[n - 1]) b.end = s.end;   // 段末经传送门：终点仍是出口
    t.segs.splice(i, 1, a, b);
    return true;
  }
  bankBefore(t, day) {
    let b = 0; for (let d = t.created; d < day; d++) b = Math.min(b + 6, 18) - sum(t.segs, s => s.day === d ? s.steps : 0);
    return b;
  }
  rebalanceTeam(t, start) {
    if (!t.segs.length) return false;
    const D = this.map.total, early = Math.max(start, t.created), other = {};
    const own = new Set(t.segs); for (const o of this.live) for (const s of this.booked(o)) if (!own.has(s)) other[s.day] = (other[s.day] || 0) + s.food;
    const of = d => other[d] || 0;
    let bank = this.bankBefore(t, early), food = 6800;
    for (let d = 1; d <= early; d++) food += (d > 1 ? 1600 : 0) - of(d) - (d < early ? sum(t.segs, s => s.day === d ? s.food : 0) : 0);
    let day = early, over = false; bank = Math.min(bank + 6, 18);
    const next = () => { day++; bank = Math.min(bank + 6, 18); food += 1600 - of(day); };
    const use = (st, fd) => { bank = Math.min(bank - st, 18); food -= fd; };
    const fits = (st, fd) => (st <= 0 || bank >= st) && (fd <= 0 || food >= fd);
    let i = 0;
    while (i < t.segs.length) {
      if (t.segs[i].day < early) { i++; continue; }
      const want = t.segs[i].day; while (day < want) next();
      let e = i, gs = 0, gf = 0; while (e < t.segs.length && t.segs[e].day === want) { gs += t.segs[e].steps; gf += t.segs[e].food; e++; }
      if (e > i + 1 && fits(gs, gf)) { for (let j = i; j < e; j++) t.segs[j].day = day; use(gs, gf); i = e; continue; }
      let s = t.segs[i];
      if (s.steps > 0 || s.food > 0) for (;;) {
        if ((s.steps > 0 && bank > 0 && bank < s.steps) || (s.food > 0 && food > 0 && food < s.food)) { if (this.splitSeg(t, i, Math.max(bank, 0), Math.max(food, 0))) s = t.segs[i]; }
        if (fits(s.steps, s.food)) break;
        if (day >= D) { over = true; break; }
        next();
      }
      s.day = day; use(s.steps, s.food); i++;
    }
    t.maxDay = Math.max(t.created, ...t.segs.map(s => s.day));
    return over;
  }
  stepOver(t, start) {
    if (!t.segs.length) return false;
    const e = Math.max(start, t.created), u = {}; for (const s of t.segs) u[s.day] = (u[s.day] || 0) + s.steps;
    let b = this.bankBefore(t, e);
    for (let d = e; d <= this.map.total; d++) { b = Math.min(b + 6, 18) - (u[d] || 0); if (b < 0) return true; }
    return false;
  }
  foodOver() {
    const u = {}; for (const t of this.live) for (const s of t.segs) u[s.day] = (u[s.day] || 0) + s.food;
    let f = 6800; for (let d = 1; d <= this.map.total; d++) { f -= u[d] || 0; if (f < 0) return true; f += 1600; }
    return false;
  }
  rebalanceAll(start, passes = 8) {
    const S = Math.max(1, start); let over = false;
    const sig = () => this.live.map(t => t.segs.map(s => s.day).join()).join('|');
    for (let k = 0; k < passes; k++) {
      const a = sig(); over = false;
      for (const t of this.live) if (this.rebalanceTeam(t, Math.max(S, t.created))) over = true;
      if (!this.live.some(t => this.stepOver(t, Math.max(S, t.created))) && !this.foodOver()) break;
      if (a === sig()) break;
    }
    return over;
  }
  /* 自动排步：从 start 天起逐格往后排，每天留够 200 粮（最后两天可以花光），放不下的顺延。
     单格最多两百多粮，所以被粮草卡住的那天剩粮会落在 200~500；步数不够时才会剩更多。
     jobs: [{t, segs}]。返回 {segs: [每队新段], over, rich: 剩粮超过 500 的天数, last} */
  schedule(jobs, start) {
    const D = this.map.total, moving = new Set(jobs.flatMap(j => j.segs)), keep = d => d >= D - 1 ? 0 : 200;
    const use = Array(D + 2).fill(0), base = Array(D + 2).fill(0); for (const t of this.live) for (const s of this.booked(t)) if (!moving.has(s)) use[s.day] += s.food;
    for (let d = 1, f = 6800; d <= D; d++) { f -= use[d]; base[d] = f; f += 1600; }
    const room = Array(D + 2).fill(Infinity); for (let d = D; d >= 1; d--) room[d] = Math.min(room[d + 1], base[d] - Math.min(keep(d), Math.max(0, base[d])));
    let spent = 0;
    const J = jobs.map(({ t, segs }) => {
      const fix = {}; for (const s of this.booked(t)) if (!moving.has(s)) fix[s.day] = (fix[s.day] || 0) + s.steps;
      let bank = 0; for (let d = t.created; d < start; d++) bank = Math.min(bank + 6, 18) - (fix[d] || 0);
      const units = []; segs.forEach(s => {
        const n = s.nodes.length, pre = Math.max(0, s.costs.length - n); if (s.fly || n < 2 || s.costs.length < n) return units.push({ s, k: 0, to: n, food: s.food, steps: s.steps });
        for (let k = 0; k < n; k++) { const c = s.costs.slice(k ? pre + k : 0, pre + k + 1); units.push({ s, k, to: k + 1, food: sum(c, x => x[0]), steps: sum(c, x => x[2]) }); }
      });
      return { t, fix, bank, units, i: 0, out: [], need: sum(units, u => u.steps) };
    });
    /* 跨队先后：跳步踩的地若由别的队先占，要等那一格排完 */
    const owner = new Map(); J.forEach(j => j.units.forEach((u, i) => { u.i = i; const N = u.s.nodes.slice(u.k, u.to); for (const h of u.s.new) if ((N.includes(h) || (!u.k && !u.s.nodes.includes(h))) && !owner.has(h)) owner.set(h, { j, i, order: u.s.order }); }));
    const wait = (j, u) => u.s.nodes.slice(u.k, u.to).some(h => { const o = owner.get(h); return o && o.j !== j && o.i >= o.j.i && o.order < u.s.order && !u.s.new.includes(h); });
    const emit = (j, a, b, day) => {   // 同一段里连续排在一起的格合成一段
      const s = a.s, n = s.nodes.length; let q = s;
      if (a.k || b.to < n) {
        const pre = Math.max(0, s.costs.length - n), N = s.nodes.slice(a.k, b.to), S = new Set(N), dep = a.k || !pre ? [] : s.new.filter(h => !s.nodes.includes(h)), C = s.costs.slice(a.k ? pre + a.k : 0, pre + b.to), nw = [...dep, ...s.new.filter(h => S.has(h))], left = new Set(nw);
        const act = dep.map(h => ['new', h]); for (const h of N) { if (left.has(h)) { left.delete(h); act.push(['new', h]); } else if (!s.expl.includes(h)) act.push(['jump', h]); }
        q = { ...s, nodes: N, costs: C, new: nw, jumps: act.filter(x => x[0] === 'jump').map(x => x[1]), expl: s.expl.filter(h => S.has(h)), act, end: b.to < n ? N[N.length - 1] : s.end, food: sum(C, c => c[0]), award: sum(C, c => c[1]), steps: sum(C, c => c[2]), delta: s.delta && nw.some(h => this.isBoss(h)) ? 1 : 0 };
        if (s.free) q.tgt = b.to === n && s.tgt;
      }
      q.day = day; j.out.push(q);
    };
    let day = start, over = false; const seq = [], rich = [];
    const refill = () => J.forEach(j => { if (j.t.created <= day) j.bank = Math.min(j.bank + 6, 18) - (j.fix[day] || 0); }), more = () => J.some(j => j.i < j.units.length);
    refill();
    for (; more(); day++, refill()) {
      for (let go = true; go;) {
        go = false;
        /* 平时三队轮流；哪队到季末的步数快不够用了，就让它先走 */
        const slack = j => j.bank + 6 * (D - day) - j.need, tight = J.some(j => j.i < j.units.length && slack(j) < 40), Q = tight ? [...J].sort((a, b) => slack(a) - slack(b)) : J;
        for (const j of Q) {
          if (go && tight) break;
          if (j.t.created > day || j.i >= j.units.length) continue;
          const first = j.units[j.i]; let last = null;
          while (j.i < j.units.length && j.units[j.i].s === first.s) {
            const u = j.units[j.i]; if (wait(j, u) || (u.steps > 0 && j.bank < u.steps) || (u.food > 0 && room[day] - spent < u.food)) break;
            j.bank = Math.min(j.bank - u.steps, 18); j.need -= u.steps; spent += u.food; j.i++; last = u;
          }
          if (last) { emit(j, first, last, day); seq.push(j.out[j.out.length - 1]); go = true; }
        }
      }
      if (more() && base[day] - spent > 500 && day < D - 1) rich.push(day);
      if (day >= D) { for (const j of J) while (j.i < j.units.length) { const a = j.units[j.i]; let b = a; while (j.i < j.units.length && j.units[j.i].s === a.s) b = j.units[j.i++]; emit(j, a, b, D); seq.push(j.out[j.out.length - 1]); over = true; } break; }
    }
    this.fixOrders(); for (const q of seq) q.order = this.nextOrder++;
    return { segs: J.map(j => j.out), over, rich, last: Math.max(start, ...seq.map(q => q.day)) };
  }
  schedNote(r) { return (r.rich.length ? `；其中 ${r.rich.length} 天因步数不够，剩粮超过 500` : '') + (r.over ? `；到第 ${this.map.total} 天仍放不下，多出的压在最后一天` : ''); }

  /* 重放 start 起的每一段，修正“新占 / 跳步”归类；归类没变的保留原价 */
  recost(start) {
    const M = this.map, ts = this.live; this.fixOrders();
    const cap = new Set([this.teams[0].origin]), vg = new Set([...cap].filter(h => M.G.has(h))), open = new Set();
    const pos = new Map(ts.map(t => [t, t.origin])), buf = new Map(ts.map(t => [t, this.buffsAt(t, start)]));
    if (this.edit) buf.set(this.teams[this.edit.team], { ...this.edit.buf });
    const all = () => M.G.size > 0 && vg.size === M.G.size, note = h => { cap.add(h); if (M.G.has(h)) vg.add(h); };
    const ix = new Map(ts.map(t => [t, 0])), seq = [];
    for (;;) {
      let best = null;
      for (const t of ts) { const s = t.segs[ix.get(t)]; if (s && (!best || s.day < best[0] || (s.day === best[0] && s.order < best[1]))) best = [s.day, s.order, t, s]; }
      if (!best) break; seq.push(best); ix.set(best[2], ix.get(best[2]) + 1);
    }
    for (const [day, , t, s] of seq) {
      const dep = pos.get(t), N = s.nodes;
      if (day < start) { s.new.forEach(note); s.expl.forEach(h => open.add(h)); cap.forEach(h => open.delete(h)); pos.set(t, s.end); continue; }
      const f = buf.get(t), oldNew = new Set(s.new), oldJ = new Set(s.jumps), oldE = new Set(s.expl), pre = Math.max(0, s.costs.length - N.length);
      const E = [], nw = [], jp = [], ex = [], ac = []; let delta = s.fly ? -1 : 0;
      const price = h => { const a = [this.challenge(M.food(h, day), f, all(), this.isTent(h)), this.bonus(M.ter[h].award, f)]; if (f.b > 0) f.b--; if (f.z > 0) f.z--; return a; };
      if ((open.has(dep) || (!N.length && oldNew.has(dep))) && !cap.has(dep)) {
        E.push(pre > 0 && oldNew.has(dep) ? s.costs[0] : [...price(dep), 1]);
        nw.push(dep); ac.push(['new', dep]); note(dep); if (this.isBoss(dep)) delta++;
      } else if (!N.length && oldNew.has(dep)) E.push([0, 0, 0]);
      open.delete(dep);
      if (s.fly && N.length) ac.unshift(['fly', N[N.length - 1]]);
      const seen = new Set();
      N.forEach((h, k) => {
        const old = s.costs[pre + k], kind = oldE.has(h) ? 'explore' : oldNew.has(h) ? 'new' : oldJ.has(h) ? 'jump' : old && old[1] ? 'new' : 'jump';
        if (M.portal(h)) { E.push(old || [0, 0, 0]); if (kind === 'new') { nw.push(h); ac.push(['new', h]); note(h); } else if (kind === 'jump') { jp.push(h); ac.push(['jump', h]); } }
        else if (kind === 'explore' && !cap.has(h) && !seen.has(h)) { E.push(old || [s.fly ? 0 : this.gCut(50, all()), 0, 0]); ex.push(h); open.add(h); }
        else if (cap.has(h) || seen.has(h) || (s.free && kind === 'jump')) { E.push(kind === 'jump' && old ? old : [this.gCut(10, all()), 0, 0]); jp.push(h); ac.push(['jump', h]); }
        else {
          if (kind === 'new' && old) E.push(old);
          else {
            const [c, a] = price(h); let st = M.ter[h].step ?? 1, mv = s.fly ? 0 : this.gCut(50, all()); if (s.fly) st = st < 0 ? st : 0;
            if (f.x > 0 && !s.fly && st > 0) { st = 0; f.x--; }
            E.push([mv + c, a, st]);
          }
          nw.push(h); ac.push(['new', h]); note(h); if (this.isBoss(h)) delta++;
        }
        seen.add(h);
      });
      const flyExtra = s.fly ? s.steps - sum(s.costs, c => c[2]) : 0;   // 飞雷神的返步/圈地加步记在段上、不在逐格里
      Object.assign(s, { costs: E, food: sum(E, c => c[0]), award: sum(E, c => c[1]), steps: sum(E, c => c[2]) + (nw.includes(N[0]) ? flyExtra : 0), new: nw, jumps: jp, expl: ex, act: ac, delta });
      pos.set(t, s.end);
    }
  }

  /* ── 圈地 ── */
  captureDays() {
    const m = new Map();
    for (const t of this.live) for (const s of t.segs) for (const h of s.new) if ((this.isTent(h) || this.map.G.has(h)) && !(m.get(h) <= s.day)) m.set(h, s.day);
    return m;
  }
  enclosureReady() {
    const m = this.captureDays(), need = [...this.map.G, ...this.map.tents], miss = need.filter(h => !m.has(h)).length;
    if (miss) return { msg: `圈地要先拿齐全部帐篷和八卦，还差 ${miss} 个` };
    const d = Math.max(...need.map(h => m.get(h))) + 1;
    return this.day < d ? { msg: `圈地最早从第 ${d} 天开始（帐篷和八卦拿齐后的第二天）` } : { ok: true };
  }
  startEnclosure() {
    if (this.edit) return { msg: '请先完成路径编辑' };
    const r = this.enclosureReady(); if (!r.ok) return r;
    this.enclosure = true; this.encStart = this.day; this.way = null; this.rebuildRecords();
    return { msg: `圈地模式：从第 ${this.day} 天起自由画路线，退出时自动分配到后面各天` };
  }
  finishEnclosure() {
    const S = this.encStart || this.day;
    this.recost(S); this.live.forEach(t => this.deriveBuffs(t));
    const jobs = this.live.map(t => ({ t, segs: t.segs.filter(s => s.day >= S) })), r = this.schedule(jobs, S), over = r.over;
    jobs.forEach((j, i) => { j.t.segs = [...j.t.segs.filter(s => s.day < S || !j.segs.includes(s)), ...r.segs[i]]; }); this.rebuildShared(); this.rebuildRecords();
    const bad = over || this.live.some(t => this.stepOver(t, Math.max(S, t.created))) || this.foodOver();
    this.enclosure = false; this.encStart = null; this.placeWays(S);
    return bad ? { warn: true, msg: '圈地已退出，但后面的步数或粮草仍有超支，请减少路线' + this.schedNote(r) } : { msg: `圈地已退出：从第 ${S} 天自动排步，到第 ${r.last} 天排完` + this.schedNote(r) };
  }

  /* ── 路径编辑 ── */
  beginEdit(a, b) {
    if (a > b) [a, b] = [b, a]; this.way = null;
    const t = this.team, i = t.segs.findIndex(s => s.day >= a && s.day <= b);
    if (i < 0) return { msg: `${this.active + 1} 队第 ${a}–${b} 天没有路线` };
    const snap = this.snapshot(), days = this.captureDays();
    let j = t.segs.findIndex(s => s.day > b); if (j < 0) j = t.segs.length;
    const from = i ? t.segs[i - 1].end : t.origin, tail = t.segs.slice(j), to = tail.length ? (j ? t.segs[j - 1].end : t.origin) : null;
    t.segs = t.segs.slice(0, i); this.rebuildShared(); this.deriveBuffs(t);
    this.edit = { team: this.active, from: a, to: b, anchor: to, start: from, base: i, tail, buf: this.buf(t), snap, days };
    this.day = a; this.rebuildRecords();
    return { msg: to == null ? `已删除第 ${a}–${b} 天，从 ${this.xy(from)} 重画；后面没有路线，画一笔即完成` : `已删除第 ${a}–${b} 天，从 ${this.xy(from)} 重画，接到 ${this.xy(to)} 即完成` };
  }
  cancelEdit() { if (this.edit) this.restore(this.edit.snap); return { msg: '已取消编辑，路线还原' }; }
  editConnected() { const e = this.edit; return !!e && (e.anchor == null || this.pos(this.teams[e.team]) === e.anchor); }
  tryFinishEdit() {
    const e = this.edit; if (!e || !this.editConnected()) return null;
    const t = this.teams[e.team]; t.segs.push(...e.tail);
    this.recost(e.from); this.live.forEach(x => this.deriveBuffs(x));
    const over = this.rebalanceAll(e.from); this.rebuildShared(); this.rebuildRecords();
    const now = this.captureDays(), M = this.map;
    const bad = [...e.days].filter(([h, d]) => { const n = now.get(h); return n == null || (n !== d && !(this.isTent(h) && M.food(h, d) === M.food(h, n))); });
    if (bad.length) { this.restore(e.snap); return { warn: true, alert: true, msg: `编辑被撤回：它会改变 ${bad.length} 个帐篷/八卦的占领天数（例如 ${this.xy(bad[0][0])}），其他路段的价格依赖这些天数。路线已还原。` }; }
    this.edit = null; this.day = e.from; this.syncFood();
    return { warn: over, msg: `第 ${e.from}–${e.to} 天编辑完成，后面的路线已接上` + (over ? `。注意：第 ${M.total} 天前放不下全部路线，多出的压在最后一天` : '') };
  }

  snapshot() {
    const c = structuredClone({ teams: this.teams, active: this.active, day: this.day, fly: this.fly, taken: this.taken, gTaken: this.gTaken, nextOrder: this.nextOrder });
    return c;
  }
  restore(s) { Object.assign(this, structuredClone(s)); this.edit = null; this.enclosure = false; this.encStart = null; this.flyMode = false; this.way = null; this.mergeSnap = null; this.rebuildRecords(); }

  /* ── 存档（与 Python 版互通） ── */
  toSave(through = null) {
    if (through != null) {
      const m = new March(this.map); m.teams = structuredClone(this.teams); m.active = this.active;
      for (const t of m.live) { let k = 0; while (k < t.segs.length && t.segs[k].day <= through) k++; t.segs = t.segs.slice(0, k); for (const w of t.ways) w.segs = w.segs.filter(s => s.day <= through); }
      m.day = Math.max(1, Math.min(through, this.map.total)); m.rebuildShared(); m.live.forEach(t => m.deriveBuffs(t)); m.refresh();
      return m.toSave();
    }
    const C = this.map.C, H = h => [Math.floor(h / C), h % C], L = a => [...a].map(H);
    const T = t => t && {
      full_path: L(t.path), origin: H(t.origin), visited_hexes: L(t.visited), free_exploration_hexes: L(t.free), merchant_peek_hexes: L(t.peek),
      x_bonus_remaining: t.x, x_bonus_name: t.xn, b_discount_remaining: t.b, b_discount_name: t.bn, z_bonus_remaining: t.z, z_bonus_name: t.zn,
      max_day_reached: t.maxDay, created_day: t.created,
      _seg_foods: t.segs.map(s => s.food), _seg_steps: t.segs.map(s => s.steps), _seg_awards: t.segs.map(s => s.award), _seg_days: t.segs.map(s => s.day),
      _seg_new_hexes: t.segs.map(s => L(s.new)), _seg_exploration_hexes: t.segs.map(s => L(s.expl)), _seg_jumps: t.segs.map(s => L(s.jumps)), _seg_path_nodes: t.segs.map(s => L(s.nodes)),
      _seg_end_positions: t.segs.map(s => H(s.end)), _seg_action_sequence: t.segs.map(s => s.act.map(a => [a[0], H(a[1])])), _seg_action_orders: t.segs.map(s => s.order),
      _seg_lengths: t.segs.map(s => s.nodes.length), _seg_hex_costs: t.segs.map(s => s.costs), _seg_is_fly_skill: t.segs.map(s => s.fly), _seg_fly_skill_deltas: t.segs.map(s => s.delta),
      ...(t.segs.some(s => s.free) ? { _seg_web_free: t.segs.map(s => s.free ? 1 : 0) } : {}),
      _no_draw_edges: [...t.nodraw].map(e => [H(Math.floor(e / 100000)), H(e % 100000)])
    };
    return {
      current_day: this.day, current_food: this.food, total_food: this.totalFood, total_reward: this.totalReward, fly_skill_limit: this.fly,
      team1: T(this.teams[0]), team2: T(this.teams[1]), team3: T(this.teams[2]), active_team_num: this.active + 1, all_visited_hexes: L(this.taken), visited_g_lands: L(this.gTaken),
      ...(this.live.some(t => t.ways.length) ? { web_waypoints: this.teams.map(t => t ? t.ways.map(w => ({ origin: H(w.origin), segs: w.segs.map(s => ({ nodes: L(s.nodes), end: H(s.end), day: s.day, order: s.order, tgt: s.tgt })) })) : []) } : {}),
      day_records: this.rec.map(r => ({ day: r.day, food_used: r.used, reward_used: r.award, food_remain: r.food, team1_steps_remain: r.steps[0], team2_steps_remain: r.steps[1], team3_steps_remain: r.steps[2] }))
    };
  }
  load(d) {
    if (!d || !d.team1 || !Array.isArray(d.team1._seg_lengths)) throw new Error(d && d['路线日志'] ? '这是另一款模拟器的存档，格式不同，不能直接读取' : '不是远征模拟器的存档');
    const C = this.map.C, N = this.map.R * C, I = p => { const h = p[0] * C + p[1]; if (!(Number.isInteger(h) && h >= 0 && h < N && p[1] < C)) throw new Error('存档里有地图外的格子'); return h; }, L = a => (a || []).map(I);
    const T = q => {
      if (!q) return null;
      const t = this.newTeam(I(q.origin), q.created_day), path = L(q.full_path), n = q._seg_lengths.length, pn = q._seg_path_nodes;
      const good = pn && pn.length === n && pn.every((s, i) => s.length === q._seg_lengths[i]); let c = 1;
      for (let i = 0; i < n; i++) {
        const len = q._seg_lengths[i], nodes = good ? L(pn[i]) : path.slice(c, c + len); c += len;
        const nw = L(q._seg_new_hexes[i]), fly = !!q._seg_is_fly_skill?.[i];
        t.segs.push({
          nodes, food: q._seg_foods[i], award: q._seg_awards[i], steps: q._seg_steps[i], day: Math.trunc(q._seg_days[i]), new: nw, expl: L(q._seg_exploration_hexes?.[i]), jumps: L(q._seg_jumps?.[i]),
          end: q._seg_end_positions?.length === n && q._seg_end_positions[i] ? I(q._seg_end_positions[i]) : nodes.length ? nodes[nodes.length - 1] : t.segs.length ? t.segs[t.segs.length - 1].end : t.origin,
          act: (q._seg_action_sequence?.[i] || []).map(a => [String(a[0]), I(a[1])]), order: q._seg_action_orders?.[i] ?? null, costs: (q._seg_hex_costs?.[i] || []).map(x => [+x[0] || 0, +x[1] || 0, +x[2] || 0]),
          fly, delta: q._seg_fly_skill_deltas?.[i] ?? 0, ...(q._seg_web_free?.[i] ? { free: true } : {})
        });
      }
      t.peek = new Set(L(q.merchant_peek_hexes));
      Object.assign(t, { x: q.x_bonus_remaining || 0, xn: q.x_bonus_name, b: q.b_discount_remaining || 0, bn: q.b_discount_name, z: q.z_bonus_remaining || 0, zn: q.z_bonus_name });
      return t;
    };
    const ts = [T(d.team1), T(d.team2), T(d.team3)];
    this.reset(); this.teams = ts; this.day = Math.max(1, Math.min(this.map.total, d.current_day || 1));
    this.active = Math.max(0, Math.min(2, (d.active_team_num || 1) - 1)); if (!this.team) this.active = 0;
    this.fixOrders();
    let over = false; if (this.foodOver() || this.live.some(t => this.stepOver(t, t.created))) over = this.rebalanceAll(1);
    this.rebuildShared();
    (d.web_waypoints || []).forEach((ws, i) => { if (this.teams[i]) this.teams[i].ways = (ws || []).map(w => ({ origin: I(w.origin), segs: (w.segs || []).map(s => ({ ...this.waySeg(L(s.nodes), Math.trunc(s.day), !!s.tgt), end: I(s.end), order: s.order ?? null })) })); });
    this.fixOrders(); this.refresh();
    return { over };
  }
  signature() { return JSON.stringify(this.teams.map(t => t && [t.created, t.segs.map(s => [s.day, s.food, s.award, s.steps, s.end, s.nodes.length]), ...(t.ways.length ? [t.ways.map(w => [w.origin, w.segs.map(s => [s.day, s.end, s.nodes.length])])] : [])])); }

  /* ── 途径点 ──
     way = {origin, segs}：一段还没和主路线接上的路线。段只记“怎么走、点了哪格”（nodes/tgt），
     价格由 resolve 按真实先后重算。主路线优先：主路线占过的格，途径路线再点就是跳步。 */
  waySeg(nodes, day, tgt = true) { return { nodes, food: 0, award: 0, steps: 0, day, new: [], expl: [], jumps: [], end: nodes[nodes.length - 1], act: [], costs: [], fly: false, delta: 0, free: true, tgt }; }
  wayPos() { const w = this.team.ways[this.way]; return w.segs.length ? w.segs[w.segs.length - 1].end : w.origin; }
  addWay(i, h) {
    const t = this.teams[i]; if (!t) return { msg: `${i + 1} 队还没建队` };
    if (this.edit) return { msg: '请先完成路径编辑' };
    if (!this.map.pass(h)) return { msg: '这里不是可走的地块' };
    if (h === this.pos(t)) return { msg: `${i + 1} 队已经在这一格，直接画就行` };
    if (t.ways.some(w => w.origin === h)) return { msg: '这一格已经是途径点' };
    if (this.day < t.created) return { msg: `${i + 1} 队第 ${t.created} 天才建队` };
    t.ways.push({ origin: h, segs: [] }); this.active = i; this.way = t.ways.length - 1; this.flyMode = false;
    return { ok: true, msg: `${i + 1} 队途径点 ${this.xy(h)}：从这里继续点格子，点哪格占哪格` };
  }
  removeWay(i, k) { this.teams[i].ways.splice(k, 1); this.way = null; this.refresh(); return { msg: '已删除途径点，回到主路线' }; }
  /* 最短格数；同样短时优先走已占的地 */
  shortest(a, b) {
    const own = new Set(this.taken); for (const t of this.live) for (const w of t.ways) for (const s of w.segs) s.new.forEach(h => own.add(h));
    let ring = [a]; const dist = new Map([[a, 0]]), bad = new Map([[a, 0]]), from = new Map();
    while (ring.length && !dist.has(b)) {
      const next = [];
      for (const x of ring) for (const n of this.map.nb[x]) {
        if (!this.map.pass(n)) continue; const c = bad.get(x) + (own.has(n) || n === b ? 0 : 1);
        if (!dist.has(n)) { dist.set(n, dist.get(x) + 1); next.push(n); } else if (dist.get(n) !== dist.get(x) + 1 || c >= bad.get(n)) continue;
        bad.set(n, c); from.set(n, x);
      }
      ring = next;
    }
    if (!dist.has(b)) return null; const p = []; for (let x = b; x !== a; x = from.get(x)) p.push(x); return p.reverse();
  }
  planWay(h) {
    const t = this.team, w = t.ways[this.way], cur = this.wayPos(), last = w.segs.length ? w.segs[w.segs.length - 1].day : 0;
    if (!this.map.pass(h)) return { msg: '这里不是可走的地块' };
    if (h === cur) return { msg: '已经在这一格' };
    if (this.enclosure && this.day < this.encStart) this.setDay(this.encStart);
    if (this.day < last) return { msg: `不能画：这条途径路线已经走到第 ${last} 天` };
    if (this.day < t.created) return { msg: `${this.active + 1} 队第 ${t.created} 天才建队` };
    const p = this.shortest(cur, h); if (!p) return { msg: `走不到 ${this.xy(h)}：中间不连通，先点传送门` };
    const bl = this.merchantBlock([h]); if (bl) return { msg: bl };
    const s = this.waySeg(p, this.day), next = this.nextOrder; s.order = this.takeOrder(); w.segs.push(s); this.resolve(); w.segs.pop(); this.nextOrder = next; const seg = structuredClone(s); this.resolve();
    if (!this.enclosure) {
      if (this.food < seg.food) return { msg: this.noFood(seg.food), seg };
      if (seg.steps > 0 && this.stepsOn(this.active) < seg.steps) return { msg: `步数不够：需要 ${seg.steps}，现有 ${this.stepsOn(this.active)}。可以去后一天继续`, seg };
    }
    const asks = this.map.portal(h) ? [{ type: 'portal', h, to: this.map.pair.get(h), tok: this.map.tok[h] }] : [];
    return { plan: { kind: 'way', asks, seg } };
  }
  commitWay(p, answers = {}) {
    const t = this.team, w = t.ways[this.way], s = p.seg, n = s.nodes.length; this.mergeSnap = null; s.order = this.takeOrder();
    if (answers.portal && this.map.pair.has(s.end)) s.end = this.map.pair.get(s.end);
    w.segs.push(s); const join = this.joinWay(t, w); this.refresh();
    const warn = this.shortage(), got = s.new.includes(s.nodes[n - 1]);
    return { msg: `途径路线：${n > 1 ? `跳 ${n - (got ? 1 : 0)} 格，` : ''}${got ? '占领 ' : '经过 '}${this.xy(s.nodes[n - 1])}，粮 ${s.food}，积分 +${s.award}，步数 ${s.steps}` + (join ? '。' + join : '') + (warn ? '。' + warn : ''), warn: !!warn };
  }
  /* 刚走完的一笔若停在本队某个途径点上：取消该途径点，把它后面的路线接过来 */
  joinWay(t, lane) {
    const L = lane ? lane.segs : t.segs, last = L[L.length - 1], k = t.ways.findIndex(w => w !== lane && w.origin === last.end); if (k < 0) return null;
    const w = t.ways[k], keep = lane; t.ways.splice(k, 1); if (keep) this.way = t.ways.indexOf(keep);
    let tail = w.segs, res = null; const base = L.length, count = tail.length; let d = last.day;
    if (lane) for (const s of tail) s.day = d = Math.max(d, s.day);
    else for (const s of tail) s.day = this.enclosure ? Math.max(d, this.encStart) : d;   // 日期和先后都从主路线当天接着排
    for (const s of tail) s.order = this.takeOrder();
    L.push(...tail);
    if (!lane) {
      tail.forEach(s => s.fresh = true); this.resolve();
      if (!this.enclosure && tail.length) for (let n = 0; n < 4; n++) {   // 日期变了价格可能变（帐篷、八卦），重排到稳定
        const price = tail.reduce((a, s) => a + s.food, 0); res = this.schedule([{ t, segs: tail }], last.day); tail = res.segs[0]; L.splice(base, L.length - base, ...tail); this.resolve();
        if (price === tail.reduce((a, s) => a + s.food, 0)) break;
      }
      L.forEach(s => delete s.fresh);
      this.rebuildShared(); this.deriveBuffs(t);
      if (this.enclosure) return `接上途径点 ${this.xy(w.origin)}，后面 ${count} 笔的粮草和步数已汇入主路线`;
      const gap = new Set(tail.flatMap(s => s.jumps).filter(h => !this.taken.has(h))).size;
      return `接上途径点 ${this.xy(w.origin)}` + (count ? `，后面 ${count} 笔从第 ${last.day} 天接着排，到第 ${this.lastDay(t)} 天排完` + this.schedNote(res) : '') + (gap ? `；其中 ${gap} 格跳步经过的地还没占` : '');
    }
    return `接上途径点 ${this.xy(w.origin)}`;
  }
  /* 重算途径路线（以及刚接上、标了 fresh 的段）的占领与价格 */
  resolve() {
    const M = this.map, lanes = []; this.live.forEach(t => { lanes.push({ segs: t.segs, pos: t.origin, i: 0 }); t.ways.forEach(w => lanes.push({ segs: w.segs, pos: w.origin, i: 0, way: true })); });
    if (!lanes.some(l => l.way || l.segs.some(s => s.fresh))) return;
    const cap = new Set([this.teams[0].origin]), g = new Set([...cap].filter(h => M.G.has(h))), open = new Set(), all = () => M.G.size > 0 && g.size === M.G.size;
    for (const l of lanes) if (!l.way) for (const s of l.segs) if (!s.fresh) { s.new.forEach(h => cap.add(h)); if (s.nodes.length && M.portal(s.end)) { cap.add(s.end); cap.add(s.nodes[s.nodes.length - 1]); } }
    for (;;) {
      let b = null; for (const l of lanes) { const s = l.segs[l.i]; if (s && (!b || s.day < b[1].day || (s.day === b[1].day && s.order < b[1].order))) b = [l, s]; }
      if (!b) break; const [l, s] = b, dep = l.pos;
      if (l.way || s.fresh) {
        const f = this.buffsAt({ segs: l.segs.slice(0, l.i) }), E = [], nw = [], jp = [], ac = [], N = s.nodes, day = s.day; let delta = 0;
        const get = (h, mv, st) => { const raw = M.food(h, day), ch = this.challenge(raw, f, all(), this.isTent(h)); if (f.b > 0 && (raw >= 0 || !mv)) f.b--; const aw = this.bonus(M.ter[h].award ?? 0, f); if (f.z > 0) f.z--; E.push([(mv ? this.gCut(50, all()) : 0) + ch, aw, st]); nw.push(h); ac.push(['new', h]); cap.add(h); if (M.G.has(h)) g.add(h); if (this.isBoss(h)) delta = 1; };
        if (open.has(dep) && !cap.has(dep)) get(dep, false, 1);
        N.forEach((h, k) => {
          if (s.tgt && k === N.length - 1 && !cap.has(h)) get(h, true, f.x > 0 ? 0 : M.ter[h].step ?? 1);
          else { jp.push(h); ac.push(['jump', h]); E.push([this.gCut(10, all()), 0, 0]); }
        });
        if (s.tgt && M.portal(N[N.length - 1])) { cap.add(N[N.length - 1]); cap.add(s.end); }
        Object.assign(s, { costs: E, new: nw, jumps: jp, act: ac, expl: [], delta, food: sum(E, c => c[0]), award: sum(E, c => c[1]), steps: sum(E, c => c[2]) });
      } else { for (const h of s.new) if (M.G.has(h)) g.add(h); s.expl.forEach(h => open.add(h)); }
      open.delete(dep); l.pos = s.end; l.i++;
    }
  }
  refresh() { this.resolve(); this.rebuildShared(); this.rebuildRecords(); }
  shortage() {
    if (this.enclosure) return ''; const f = this.rec.find(r => r.food < 0); if (f) return `注意：第 ${f.day} 天起粮草不够（${f.food}）`;
    for (const t of this.live) { const u = {}; let b = 0; this.booked(t).forEach(s => u[s.day] = (u[s.day] || 0) + s.steps); for (let d = t.created; d <= this.map.total; d++) { b = Math.min(b + 6, 18) - (u[d] || 0); if (b < 0) return `注意：${this.teams.indexOf(t) + 1} 队第 ${d} 天步数超支 ${-b}`; } }
    return '';
  }
  /* 退出圈地后，没接上的途径路线排到主路线之后的各天 */
  placeWays(start) {
    for (const t of this.live) for (const w of t.ways) if (w.segs.length) w.segs = this.schedule([{ t, segs: w.segs }], Math.max(start, this.lastDay(t) ?? 1)).segs[0];
    this.refresh();
  }
  mainOnly() { const m = new March(this.map); m.load({ ...this.toSave(), web_waypoints: null }); return m; }

  gCompleteDay() {
    const ev = []; for (const t of this.live) for (const s of t.segs) for (const h of s.new) if (this.map.G.has(h)) ev.push([s.day, s.order || 0, h]);
    ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const v = new Set();
    for (const [d, , h] of ev) { v.add(h); if (v.size === this.map.G.size) return d; }
    return null;
  }
  tentsCompleteDay() { const m = this.captureDays(), a = [...this.map.tents].map(h => m.get(h)); return a.length && a.every(Boolean) ? Math.max(...a) : null; }
}

/* 全局统计与分表导出。移植自 hex_core / hex_pathfinding_demo 的同名函数。 */
const LAND = { ...Object.fromEntries([1, 2, 3, 4, 5, 6].flatMap(n => [[String(n), n + '级地'], ['T' + n, '塔' + n]])), B: '大boss', b: '中boss', G: '大卦', g: '3级卦', L: '历练', M: '商人', T: '帐篷' };
const buffTower = t => /^[BXZ][123]$/.test(t) ? 'T' + t[1] : t;

function capturePhases(m) {
  const M = m.map, starts = tentStarts(M), ph = new Map(), g = new Set(); let tents = 0, maxStage = 1, moment = null;
  const take = (h, day, order = null) => {
    if (ph.has(h)) return;
    const bagua = M.G.size && g.size >= M.G.size ? 'after' : 'before'; let tent = 'enclosure';
    if (!(M.tents.size && tents >= M.tents.size)) { const s = Math.max(1, starts.filter(d => day >= d).length); maxStage = Math.max(maxStage, s); tent = 'tent' + s; }
    ph.set(h, { bagua, tent, day });
    if (M.G.has(h)) { g.add(h); if (g.size === M.G.size && !moment) moment = { h, day, order }; }
    if (m.isTent(h)) tents++;
  };
  m.live.slice().sort((a, b) => a.created - b.created).forEach(t => take(t.origin, t.created));
  const ev = m.live.flatMap(t => t.segs.map(s => s)); ev.sort((a, b) => a.day - b.day || (a.order || 0) - (b.order || 0));
  for (const s of ev) if (s.act.length) s.act.forEach(a => a[0] === 'new' && take(a[1], s.day, s.order)); else s.new.forEach(h => take(h, s.day, s.order));
  return { ph, maxStage, moment, starts };
}
function tentStarts(M) { return [1, ...[...new Set((M.info.T?.degrade || []).map(d => d.day))].filter(d => d > 1).sort((a, b) => a - b)]; }
function phaseSnapshots(m, P, keys) {
  const end = {}, out = {}; for (const i of P.ph.values()) for (const k of [i.bagua, i.tent]) end[k] = Math.max(end[k] ?? i.day, i.day);
  for (const k of keys) {
    if (end[k] == null) { out[k] = null; continue; }
    const day = end[k], i = Math.min(Math.max(day, 1), m.rec.length); let food = m.rec[i - 1].food, score = m.scoreAt(i), exact = false;
    if (k === 'before' && P.moment && P.moment.day === day) {
      if (P.moment.order != null) for (const t of m.live) for (const s of t.segs) {
        if (s.day !== day || (s.order || 0) < P.moment.order) continue;
        let from = 0;
        if ((s.order || 0) === P.moment.order) { const pre = Math.max(0, s.costs.length - s.nodes.length), at = s.nodes.indexOf(P.moment.h); if (at >= 0) from = pre + at + 1; else if (pre > 0) from = pre; else continue; }
        for (const c of s.costs.slice(from)) { food += c[0]; score -= c[1]; }
      }
      exact = true;
    }
    out[k] = { day, food, score, exact };
  }
  return out;
}
/* 段末传送门：[入口, 出口] */
function segPortal(m, s) { const M = m.map; if (!M.portal(s.end)) return [null, null]; const raw = s.nodes[s.nodes.length - 1]; return [raw != null && raw !== s.end ? M.pair.get(s.end) : s.end, s.end]; }
function jumpSummary(m) {
  const M = m.map, st = [1, 2, 3].map(() => ({ before: 0, after: 0 })), ev = [], g = new Set(m.live.filter(t => M.G.has(t.origin)).map(t => t.origin)), took = new Set();
  m.teams.forEach((t, i) => t?.segs.forEach((s, k) => { ev.push([s.day, i, k, s]); }));
  /* 原版跳过原地结算的段，最后一个八卦若是原地结算，“八卦后跳步”会一直是 0；这里计入，并按真实先后排序 */
  ev.sort((a, b) => a[0] - b[0] || (a[3].order || 0) - (b[3].order || 0));
  const bk = () => M.G.size && g.size >= M.G.size ? 'after' : 'before';
  for (const [, i, , s] of ev) {
    const [src, dst] = s.nodes.length ? segPortal(m, s) : [null, null];
    for (const [k, h] of s.act) { if (k === 'jump') { if (src == null || h !== src) st[i][bk()]++; } else if (k === 'new' && M.G.has(h)) g.add(h); }
    if (src != null) { if (!s.fly) st[i][bk()] += took.has(src) ? 1 : 5; took.add(src); took.add(dst); }
  }
  return st;
}
function globalStats(m) {
  const M = m.map, P = capturePhases(m), tk = Array.from({ length: P.maxStage }, (_, i) => 'tent' + (i + 1)), keys = ['before', 'after', ...tk, 'enclosure'], rows = {};
  M.tok.forEach((t, h) => {
    if (t === 'ST' || M.portal(h) || !M.info[t] || M.ter[h].name === 'empty') return;
    const k = buffTower(t), r = rows[k] ??= { tok: k, style: M.info[k] || M.info[t], total: 0, taken: 0, ...Object.fromEntries(keys.map(x => [x, 0])) };
    r.total++;
    if (m.taken.has(h)) { r.taken++; const p = P.ph.get(h); if (p) { r[p.bagua]++; r[p.tent]++; } }
  });
  const list = Object.values(rows).sort((a, b) => a.tok < b.tok ? -1 : 1), tot = { total: 0, taken: 0 }; keys.forEach(k => tot[k] = 0); list.forEach(r => Object.keys(tot).forEach(k => tot[k] += r[k]));
  const label = { before: '八卦前', after: '八卦后', enclosure: '圈地阶段' }; tk.forEach((k, i) => label[k] = `帐篷${i + 1}阶段`);
  return { list, keys, label, tot, snaps: phaseSnapshots(m, P, keys), jumps: jumpSummary(m), starts: P.starts, maxStage: P.maxStage };
}

/* ── 分表 ── */
function opLabel(t) {
  if (/^[1-6]$/.test(t)) return t + '级';
  if (/^T[2-6]$/.test(t)) return '草' + t[1]; if (/^[BXZ][123]$/.test(t)) return '草' + t[1];
  return { M: '商人', T: '营地', L: '历练', G: '大卦', g: '3级卦', B: '大boss', b: '中boss' }[t] || '';
}
function mergeJumps(ops) {
  const out = []; let n = 0;
  for (const o of ops) { const k = o && /^跳(\d+)$/.exec(o); if (k) { n += +k[1]; continue; } if (n) { out.push('跳' + n); n = 0; } out.push(o); }
  if (n) out.push('跳' + n); return out;
}
function sheetOps(m, flyPortalFix = true) {
  const M = m.map, gDay = m.gCompleteDay(), refund = {}, ops = {}, ev = [], cols = {}, key = (d, i) => d + '-' + (i + 1);
  const probed = new Set(); m.live.forEach(t => t.segs.forEach(s => s.fly || s.expl.forEach(h => probed.add(h))));
  m.teams.forEach((t, i) => t?.segs.forEach((s, k) => {
    const E = [];
    s.act.forEach(a => { if (a[0] === 'new' && probed.has(a[1]) && !s.nodes.includes(a[1])) refund[s.day] = (refund[s.day] || 0) + 50 * (gDay != null && s.day > gDay ? .8 : 1); });
    if (s.fly) E.push(['飞雷']);
    for (const [a, h] of s.act) {
      if (M.portal(h)) { if (a !== 'fly' || !flyPortalFix) E.push([a === 'new' ? '跳5' : '跳1']); }
      else if (a === 'jump') E.push(['跳1']);
      else if (a === 'new') { const l = opLabel(M.tok[h]); if (l) E.push([l, M.G.has(h) ? h : null]); }
    }
    if (!s.act.length && !M.portal(s.end)) {
      if (s.jumps.includes(s.end)) E.push(['跳1']);
      else if (s.expl.includes(s.end)) { if (!s.fly) E.push(['跳5']); }
      else { const l = opLabel(M.tok[s.end]); if (l && (s.new.includes(s.end) || !s.new.length)) E.push([l, M.G.has(s.end) ? s.end : null]); }
    }
    ev.push({ day: s.day, i, k, order: s.order, E, has: s.act.length > 0, portal: segPortal(m, s) });
  }));
  ev.sort((a, b) => a.day - b.day || (a.order == null) - (b.order == null) || (a.order || 0) - (b.order || 0) || a.i - b.i || a.k - b.k);
  const left = new Set([...M.G].filter(h => !m.live.some(t => t.origin === h))), took = new Set(), len = k => mergeJumps(ops[k] || []).length;
  let day = 0, wall = null;
  for (const e of ev) {
    if (e.day < 1 || e.day > M.total) continue;
    if (e.day !== day) { day = e.day; wall = null; }
    const k = key(day, e.i), L = ops[k] ??= [], pad = () => { for (let n = wall - len(k); n > 0; n--) L.push(null); };
    if (wall != null) pad();
    e.E.forEach(([lab, g], x) => {
      L.push(lab);
      if (g != null && left.has(g)) { left.delete(g); if (!left.size && day === gDay) { wall = Math.max(...[0, 1, 2].map(j => len(key(day, j)))); cols[day] = wall; if (x + 1 < e.E.length) pad(); } }
    });
    const [src, dst] = e.portal;
    if (src != null && !e.has) L.push(took.has(src) ? '跳1' : '跳5');
    if (src != null) { took.add(src); took.add(dst); }
  }
  for (const k in ops) ops[k] = mergeJumps(ops[k]);
  return { ops, cols, refund, gDay };
}
function buffAdjust(m) {
  const M = m.map, food = {}, award = {};
  for (const t of m.live) {
    let b = 0, bk, x = 0, z = 0, zk;
    for (const s of t.segs) {
      for (const h of s.new) {
        const f = M.food(h, s.day), a = M.ter[h].award ?? 0;
        if (b > 0 && f > 0) food[s.day] = (food[s.day] || 0) + pyRound(f * (M.info[bk]?.food_discount_rate ?? .4));
        if (z > 0 && a > 0) award[s.day] = (award[s.day] || 0) + pyRound(a * ((M.info[zk]?.reward_bonus_rate ?? 1.4) - 1));
        if (b > 0 && f >= 0) b--; if (x > 0) x--; if (z > 0) z--;
      }
      for (const h of new Set([...s.new.filter(h => !s.nodes.includes(h)), ...(s.new.includes(s.end) ? [s.end] : [])])) { const k = M.tok[h]; if (!/^[XBZ][123]$/.test(k)) continue; const n = M.info[k].effective_steps ?? 5; if (k[0] === 'B') b = n, bk = k; else if (k[0] === 'X') x = n; else z = n, zk = k; }
      if (M.portal(s.end)) { if (b > 0) b--; if (z > 0) z--; }
    }
  }
  return { food, award };
}

/* 只用浏览器自带的 deflate，读写 zip */
async function pipe(u8, S) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(S)).arrayBuffer()); }
async function unzip(u8) {
  const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), out = []; let e = u8.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('模板损坏');
  let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n--;) {
    const cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true), me = v.getUint16(p + 10, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)), o = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), raw = u8.subarray(o, o + cs);
    out.push([name, me ? await pipe(raw, new DecompressionStream('deflate-raw')) : raw.slice()]); p += 46 + nl + xl + cl;
  }
  return out;
}
const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 8; k--;) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c; } return t; })();
const crc32 = u => { let c = ~0; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
async function zip(files) {
  const parts = [], cd = []; let off = 0;
  for (const [name, data] of files) {
    const n = new TextEncoder().encode(name), z = await pipe(data, new CompressionStream('deflate-raw')), c = crc32(data), h = new DataView(new ArrayBuffer(30)), d = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x04034b50, true); d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true);
    for (const [w, o] of [[h, 4], [d, 6]]) { w.setUint16(o, 20, true); w.setUint16(o + 2, 0x800, true); w.setUint16(o + 4, 8, true); w.setUint16(o + 8, 0x5C21, true); w.setUint32(o + 10, c, true); w.setUint32(o + 14, z.length, true); w.setUint32(o + 18, data.length, true); w.setUint16(o + 22, n.length, true); }
    d.setUint32(42, off, true); parts.push(new Uint8Array(h.buffer), n, z); cd.push(new Uint8Array(d.buffer), n); off += 30 + n.length + z.length;
  }
  const cl = cd.reduce((a, x) => a + x.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cl, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cd, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const colName = n => { let s = ''; while (n) { n--; s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26); } return s; };
const xesc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const xasc = s => xesc(s).replace(/[^\x20-\x7e]/gu, c => `&#${c.codePointAt(0)};`);   // 表里的部件没有编码声明，中文一律转义，和原版一致
const unx = s => s.replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
/* 改写工作表里的单元格，保留样式。set: {C8: 值|null} */
function patchSheet(xml, set) {
  const todo = new Map(Object.entries(set));
  const cell = (ref, st, v) => { const a = `<c r="${ref}"${st ? ` s="${st}"` : ''}`; return v == null ? a + '/>' : typeof v === 'number' ? `${a}><v>${v}</v></c>` : `${a} t="inlineStr"><is><t>${xasc(v)}</t></is></c>`; };
  xml = xml.replace(/<c r="([A-Z]+\d+)"([^>]*?)(\/>|>[\s\S]*?<\/c>)/g, (all, ref, at) => { if (!todo.has(ref)) return all; const v = todo.get(ref); todo.delete(ref); return cell(ref, /\bs="(\d+)"/.exec(at)?.[1], v); });
  const num = r => [...r.replace(/\d/g, '')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0);
  for (const [ref, v] of todo) if (v != null) {
    const row = /\d+/.exec(ref)[0]; let hit = false;
    xml = xml.replace(new RegExp(`(<row r="${row}"[^>]*?)(/>|>([\\s\\S]*?)</row>)`), (a, h, t, body = '') => { hit = true; const cs = body.match(/<c r="[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []; let i = cs.findIndex(c => num(/r="([A-Z]+)/.exec(c)[1]) > num(ref)); if (i < 0) i = cs.length; cs.splice(i, 0, cell(ref, '', v)); return h + '>' + cs.join('') + '</row>'; });
    if (!hit) throw new Error('模板缺少第 ' + row + ' 行');
  }
  return xml;
}
function readCells(xml) {
  const o = {}, un = s => s.replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  for (const c of xml.matchAll(/<c r="([A-Z]+\d+)"((?:[^>\/]|\/(?!>))*)>([\s\S]*?)<\/c>/g)) { if (c[2].endsWith('/')) continue; const s = /<t[^>]*>([\s\S]*?)<\/t>/.exec(c[3]), v = /<v>([\s\S]*?)<\/v>/.exec(c[3]); o[c[1]] = s ? un(s[1]) : v ? +v[1] : null; }
  return o;
}
/* 把公式结果一起写进去：受保护视图和预览不会计算公式，没有结果就是一片空白 */
function fillValues(files, path, days) {
  const dec = new TextDecoder(), enc = new TextEncoder(), S = {}, CELL = /<c r="([A-Z]+)(\d+)"((?:[^>\/]|\/(?!>))*)>([\s\S]*?)<\/c>/g, num = c => [...c].reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0);
  for (const n in path) { const f = files.find(x => x[0] === path[n]); if (!f) continue; const xml = dec.decode(f[1]), val = new Map(), fx = new Map(); for (const [, c, r, at, body] of xml.matchAll(CELL)) { if (at.endsWith('/')) continue; const q = /<f[^>]*>([\s\S]*?)<\/f>/.exec(body); if (q) fx.set(c + r, unx(q[1])); else { const t = /<t[^>]*>([\s\S]*?)<\/t>/.exec(body), v = /<v>([\s\S]+?)<\/v>/.exec(body); if (t) val.set(c + r, unx(t[1])); else if (v) val.set(c + r, +v[1]); } } S[n] = { f, xml, val, fx }; }
  const get = (n, ref) => { ref = ref.replace(/\$/g, ''); const s = S[n]; if (!s) return undefined; if (s.val.has(ref)) return s.val.get(ref); const q = s.fx.get(ref); if (q == null) return null; s.val.set(ref, undefined); const v = calc(n, ref, q); s.val.set(ref, v); return v; };
  const N = v => typeof v === 'number' ? v : 0, range = (n, a) => { const [, c1, r1, c2, r2] = /^\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)$/.exec(a), o = []; for (let r = +r1; r <= +r2; r++) for (let c = num(c1); c <= num(c2); c++) o.push(get(n, colName(c) + r)); return o; };
  const table = {}; for (let r = 2; r <= 27; r++) { const l = get('data', 'A' + r); if (l != null && !(l in table)) table[l] = [N(get('data', 'B' + r)), N(get('data', 'C' + r))]; }
  const camp = {}, date = {}; for (let r = 2; r <= 98; r++) { const d = get('data', 'G' + r); if (typeof d === 'number') { camp[d] ??= N(get('data', 'H' + r)); date[d] ??= get('data', 'I' + r); } }
  const count = {}; for (let d = 1; d <= days; d++) if (S[d]) for (const r of [8, 11, 14]) for (let c = 3; c <= 102; c++) { const v = get(String(d), colName(c) + r); if (v != null) count[v] = (count[v] || 0) + 1; }
  function calc(n, ref, q) {
    let k; const col = ref.replace(/\d/g, ''), row = +ref.replace(/\D/g, '');
    if ((k = /^HYPERLINK\(.*,\s*"([^"]*)"\)$/.exec(q))) return k[1];
    if (/^MID\(CELL\("filename"/.test(q)) return n;
    if (/^INDEX\(data!\$?I/.test(q)) return date[+get(n, /MATCH\((\$?[A-Z]+\$?\d+)/.exec(q)[1])];
    if ((k = /^(?:CONCATENATE\("([^"]*)",)?INDIRECT\("'"&(\$?[A-Z]+\$?\d+)&"'!([A-Z]+\d+)"\)\)?$/.exec(q))) { const v = get(String(get(n, k[2])), k[3]); return k[1] != null ? k[1] + (v ?? '') : v ?? 0; }
    if ((k = /^(MIN\(18,)?INDIRECT\("'"&\$?A\$?2-1&"'!([A-Z]+\d+)"\)(?:\+(\d+))?\)?$/.exec(q))) { const v = N(get(String(n - 1), k[2])) + +(k[3] || 0); return k[1] ? Math.min(18, v) : v; }
    if ((k = /^IF\(MIN\((.*?)\)<0,\s*"(.*?)",\s*""\)$/.exec(q))) return Math.min(...range(n, k[1]).map(N)) < 0 ? k[2] : '';
    if ((k = /^IF\((\$?[A-Z]+\d+)<0,\s*"(.*?)",\s*""\)$/.exec(q))) return N(get(n, k[1])) < 0 ? k[2] : '';
    if ((k = /^_xlfn\.CONCAT\((\w+),(\w+)\)$/.exec(q))) return `${get(n, k[1]) ?? ''}${get(n, k[2]) ?? ''}`;
    if ((k = /^IF\(LEFT\((\w+),1\)="跳"/.exec(q))) { const l = get(n, k[1]), f = get(n, col + 17) === '是' ? .8 : 1; return !l ? 0 : /^跳/.test(l) ? +l.slice(1) * 10 * f : l === '营地' ? -(camp[+n] || 0) + 50 * f : (table[l]?.[0] || 0) * f; }
    if ((k = /^IFERROR\(INDEX\(data!\$C\$2:\$C\$27,MATCH\((\w+),/.exec(q))) return table[get(n, k[1])]?.[1] || 0;
    if ((k = /^SUM\(IFERROR\(VALUE\(MID\(IF\(LEFT\(([A-Z]+\d+:[A-Z]+\d+)/.exec(q))) return range(n, k[1]).reduce((a, v) => a + (/^跳\d/.test(v) ? +v.slice(1) : 0), 0);
    if ((k = /^SUM\((\$?[A-Z]+\$?\d+:\$?[A-Z]+\$?\d+)\)$/.exec(q))) return range(n, k[1]).reduce((a, v) => a + N(v), 0);
    if ((k = /^SUM\(([^*()]+)\*([^*()]+)\)$/.exec(q))) { const a = range(n, k[1]), b = range(n, k[2]); return a.reduce((x, v, i) => x + N(v) * N(b[i]), 0); }
    if ((k = /^COUNTIF\(main![^,]*,data!(\w+)\)$/.exec(q))) return count[get('data', k[1])] || 0;
    if ((k = /^IF\((\w+)="",0,\(?INDEX\(\$([BC])\$2/.exec(q))) { const l = get(n, k[1]); if (l == null || l === '') return 0; const t = table[l]; return !t ? undefined : k[2] === 'B' ? (t[0] - 50) * .4 : t[1] * .4; }
    if ((k = /^IF\((\w+)="",0,\(INDEX/.exec(q))) return undefined;
    if (/^\w+(?:[+-]\w+)+$/.test(q)) return q.match(/[+-]?\w+/g).reduce((a, t) => { const g = t[0] === '-' ? -1 : 1, x = t.replace(/^[+-]/, ''); return a + g * (/^\d+$/.test(x) ? +x : N(get(n, x))); }, 0);
    return undefined;
  }
  for (const n in S) {
    const s = S[n]; if (!s.fx.size) continue;
    s.f[1] = enc.encode(s.xml.replace(CELL, (all, c, r, at, body) => {
      if (!s.fx.has(c + r)) return all; let v = get(n, c + r); if (v == null || (typeof v === 'number' && !Number.isFinite(v))) return all; if (typeof v === 'number') v = Math.round(v * 1e6) / 1e6;
      const f = /<f[^>]*>[\s\S]*?<\/f>/.exec(body)[0]; return `<c r="${c}${r}"${at.replace(/\s+t="[^"]*"/, '')}${typeof v === 'string' ? ' t="str"' : ''}>${f}<v>${typeof v === 'string' ? xasc(v) : v}</v></c>`;
    }));
  }
}
async function buildWorkbook(m, tpl, tick) {
  const files = await unzip(tpl), dec = new TextDecoder(), enc = new TextEncoder(), get = n => dec.decode(files.find(f => f[0] === n)[1]);
  const attr = (s, a) => new RegExp(`\\b${a}="([^"]*)"`).exec(s)?.[1], rel = {}, path = {};
  for (const [r] of get('xl/_rels/workbook.xml.rels').matchAll(/<Relationship [^>]*>/g)) rel[attr(r, 'Id')] = attr(r, 'Target').replace(/^\/?(xl\/)?/, 'xl/');
  let wb = get('xl/workbook.xml'); for (const [s] of wb.matchAll(/<sheet [^>]*>/g)) path[attr(s, 'name')] = rel[attr(s, 'r:id')];
  const data = readCells(get(path.data)), DF = {}, DA = {}, camp = {};
  for (let r = 2; r < 120; r++) { const l = data['A' + r]; if (l != null) { DF[l] = data['B' + r] || 0; DA[l] = data['C' + r] || 0; } if (typeof data['G' + r] === 'number') camp[data['G' + r]] = data['H' + r] || 0; }
  const d1 = readCells(get(path['1'])); let slots = 0; while (typeof d1[colName(3 + slots) + 7] === 'number') slots++; slots ||= 25;
  const { ops, cols, refund, gDay } = sheetOps(m), adj = buffAdjust(m);
  /* 飞雷神落地后隔天才结算：“飞雷”的 −50 应记在结算那天 */
  const stepped = new Set(m.live.flatMap(t => t.segs.filter(q => !q.fly).flatMap(q => q.expl)));
  for (const t of m.live) for (const q of t.segs) if (q.fly) for (const h of q.expl) {
    const f = d => 50 * (gDay != null && d > gDay ? .8 : 1); let e = m.live.flatMap(x => x.segs).filter(x => x.new.includes(h) && (x.day > q.day || (x.day === q.day && x.order > q.order)))[0];
    if (e && !e.fly && e.nodes.includes(h)) e = null;   // 别的队走过去占的，移动粮由那队付，不能退
    if (e?.day === q.day) continue; refund[q.day] = (refund[q.day] || 0) - f(q.day); if (e && !stepped.has(h)) refund[e.day] = (refund[e.day] || 0) + f(e.day);   // 有人蹭过的格，结算时已按蹭步退过
  }
  const disc = (d, i) => gDay != null && (d > gDay || (d === gDay && cols[d] != null && i >= cols[d]));
  const val = (l, c, d) => { if (!l) return [0, 0]; const f = c ? .8 : 1; if (l[0] === '跳') return [+l.slice(1) * 10 * f, 0]; if (l === '营地') return [-(camp[d] || 0) + 50 * f, 0]; return [(+DF[l] || 0) * f, +DA[l] || 0]; };
  for (let d = 1; d <= m.map.total; d++) {
    if (!path[d]) continue; const set = {}; let of = 0, oa = 0;
    for (let i = 0; i < 3; i++) {
      let L = ops[d + '-' + (i + 1)] || [];
      if (L.length > slots) { const tot = A => A.reduce((a, l, k) => { const v = val(l, disc(d, k), d); return [a[0] + v[0], a[1] + v[1]]; }, [0, 0]), w = tot(L); L = L.filter(x => x != null).slice(0, slots); const g = tot(L); of -= w[0] - g[0]; oa += w[1] - g[1]; }
      for (let k = 0; k < slots; k++) set[colName(3 + k) + [8, 11, 14][i]] = L[k] ?? null;
      set['I' + (2 + i)] = m.rec[d - 1].steps[i];
    }
    set.C4 = pyRound((adj.food[d] || 0) + of + (refund[d] || 0)); set.C6 = pyRound((adj.award[d] || 0) + oa) + (isWeekly(d) ? 500 : 0);
    for (let k = 0; k < slots; k++) set[colName(3 + k) + 17] = disc(d, k) ? '是' : '否';   // 模板第 17 天起自带“是”，必须逐格写
    const f = files.find(x => x[0] === path[d]); f[1] = enc.encode(patchSheet(dec.decode(f[1]), set)); if (tick && d % 10 === 0) await tick(d);
  }
  if (tick) await tick('公式'); fillValues(files, path, m.map.total);
  /* 打开时让 Excel 重算全部公式 */
  wb = /<calcPr/.test(wb) ? wb.replace(/<calcPr[^>]*\/>/, '<calcPr calcId="191029" fullCalcOnLoad="1"/>') : wb.replace('</workbook>', '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>');
  files.find(f => f[0] === 'xl/workbook.xml')[1] = enc.encode(wb);
  return zip(files);
}

const $ = id => document.getElementById(id), all = q => [...document.querySelectorAll(q)];
const DATA = JSON.parse($('mapdata').textContent);
const fmt = n => Math.round(n).toLocaleString('zh-CN'), pad = n => String(n).padStart(2, '0'), cap = (v, a, b) => Math.min(b, Math.max(a, v));
const signed = n => n > 0 ? '+' + fmt(n) : n < 0 ? '−' + fmt(-n) : '0', txt = (el, v) => $(el).textContent = v, tap = (id, fn) => $(id).addEventListener('click', fn);
const esc = xesc;
const store = { get(k) { try { return localStorage.getItem('march26.' + k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem('march26.' + k) : localStorage.setItem('march26.' + k, v); return true; } catch { return false; } } };
const b64 = id => Uint8Array.from(atob($(id).textContent.trim()), c => c.charCodeAt(0));
const art = {
 bag:'<path d="M8 2h8l6 6v8l-6 6H8l-6-6V8z"/><circle cx="12" cy="12" r="6"/><path d="M12 6a3 3 0 0 1 0 6 3 3 0 0 0 0 6"/>',camp:'<path d="M3 19 12 5l9 14H3Zm6 0 3-5 3 5m-5-17 2 3 2-3M2 19h20"/>',list:'<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8m-8 4h8m-8 4h5"/>',
 fit:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5"/><path d="M8 12h8M12 8v8"/>',target:'<circle cx="12" cy="12" r="7.6"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',check:'<path d="m4 12 5 5L20 6" stroke-width="3.3"/>',
 sliders:'<path d="M3 7h6m5 0h7M3 17h10m5 0h3"/><circle cx="11" cy="7" r="2.4"/><circle cx="16" cy="17" r="2.4"/>',expand:'<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',shrink:'<path d="M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.8 2.15A3 3 0 0 0 12 14m0 3h.01"/>',
 plus:'<path d="M4 12h16M12 4v16"/>',minus:'<path d="M4 12h16"/>',jump:'<path d="M2 12h19m-7-6 7 6-7 6" stroke-width="2.5"/>',fly:'<path d="M2 12h3m4 0h3m4 0h5m-5-5 5 5-5 5"/>',down:'<path d="m6 9 6 6 6-6"/>',end:'<path d="M4 12h12m-6-6 6 6-6 6m10-13v14"/>',layers:'<path d="m2 8 10-5 10 5-10 5L2 8Zm0 5 10 5 10-5m-20 4 10 5 10-5"/>',
 prev:'<path d="M5 5v14m14-14L9 12l10 7Z" fill="currentColor"/>',next:'<path d="M19 5v14M5 5l10 7-10 7Z" fill="currentColor"/>',left:'<path d="m15 5-7 7 7 7" stroke-width="2.4"/>',right:'<path d="m9 5 7 7-7 7" stroke-width="2.4"/>',play:'<path d="M6 4v16l14-8z" fill="currentColor"/>',pause:'<path stroke-width="4" d="M7.5 5v14m9-14v14"/>',
 cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',bolt:'<path d="M14 2 4 14h7l-1 8 10-13h-7Z"/>',gate:'<path d="M5 21V5h14v16M2 5h20M12 10v10m-4-4 4 4 4-4"/>',
 open:'<path d="M3 19V5h6l2 3h10v3M3 19l3-8h16l-3 8H3Z"/>',save:'<path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/>',sheet:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M10 4v16"/>',cam:'<path d="M3 7h4l2-3h6l2 3h4v13H3Z"/><circle cx="12" cy="13" r="4"/>',undo:'<path d="M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12h-3" transform="translate(0 -2)"/>',flag:'<path d="M6 3v18M6 4h12l-3 4 3 4H6"/>',pen:'<path d="m4 20 1-5L16 4l4 4L9 19l-5 1Z"/>',trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>'
};
const icon = n => `<i data-icon="${n}">${svg(n)}</i>`;
function svg(n) { return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${art[n]}</svg>`; }
all('[data-icon]').forEach(i => i.innerHTML = svg(i.dataset.icon));

/* ── 状态 ── */
const builtin = () => new MarchMap(DATA.rows.map(r => r.split(',')), structuredClone(DATA.info));
let map, m;
function openMap() { map = builtin(); m = new March(map); }
let day = 1, at = -1, onlyTeam = false, fileName = null, savedSig = null, busy = false, picking = null, flyZone = null, placing = null;
const opt = { guide: false, future: true, links: false, buffs: true, photo: false, tint: false, coords: false, dates: false, glyphs: true, preview: true, squeeze: 60, ...JSON.parse(store.get('opt') || '{}') };
const saveOpt = () => store.set('opt', JSON.stringify(opt));
const D = () => map.total, dayStr = n => `第 ${n} 天`, dot = i => `<span class="teamdot" data-team="${i + 1}"></span>`;
const dateOf = d => { const [y, mo, da] = map.start.split('-').map(Number), t = new Date(Date.UTC(y, mo - 1, da + d - 1)); return `${t.getUTCMonth() + 1}/${t.getUTCDate()}`; };
const tentStage = d => 1 + (map.info.T?.degrade || []).filter(e => d >= e.day).length;
const nameOf = h => { const t = map.tok[h]; if (map.portal(h)) return '传送门 ' + t; if (t === 'ST') return '出生点'; const k = m.buffKind(h); if (k) return { X: '迅疾塔', B: '兵粮塔', Z: '战勋塔' }[k[0]] + ' ' + k; return LAND[t] || t; };
const loc = h => `${Math.floor(h / map.C)} 行 ${h % map.C} 列`, sloc = h => `${Math.floor(h / map.C)},${h % map.C}`;

/* 由路线推出的缓存：归属、线段、每日行动 */
let owner, edges, rowCache, guideCache;
function derive() {
  owner = new Map(); edges = []; rowCache = new Map(); guideCache = new Map();
  const segs = []; m.teams.forEach((t, i) => { if (t) for (const s of [...t.segs, ...t.ways.flatMap(w => w.segs)]) segs.push([s, i]); });
  segs.sort((a, b) => a[0].day - b[0].day || (a[0].order ?? 0) - (b[0].order ?? 0));
  owner.set(m.teams[0].origin, { team: 0, day: 1, origin: true });
  for (const [s, i] of segs) for (const h of [...s.new, ...(s.nodes.length && map.portal(s.end) ? [s.nodes[s.nodes.length - 1], s.end] : [])]) if (!owner.has(h)) owner.set(h, { team: i, day: s.day, order: s.order });
  m.teams.forEach((t, i) => {
    if (!t) return;
    for (const w of [null, ...t.ways]) { let cur = w ? w.origin : t.origin, pd = w ? w.segs[0]?.day : t.created;
    for (const s of w ? w.segs : t.segs) {
      let p = cur;
      s.nodes.forEach((h, k) => {
        const adj = map.nb[p].includes(h);
        if (s.fly) edges.push({ team: i, a: p, b: h, day: s.day, seg: s, k, fly: true });
        else if (adj) edges.push({ team: i, a: p, b: h, day: s.day, seg: s, k, jump: !s.new.includes(h) && !s.expl.includes(h), dash: s.day !== pd });
        p = h; pd = s.day;
      });
      cur = s.end;
    } }
  });
  flyZone = m.flyMode ? m.flyRegion() : null;
}
function rows(d = day) {
  if (rowCache.has(d)) return rowCache.get(d);
  const L = [], cnt = [0, 0, 0], segs = []; m.teams.forEach((t, i) => t && [...t.segs, ...(m.enclosure ? [] : t.ways.flatMap(w => w.segs))].forEach((s, k) => s.day === d && segs.push([s, i, k])));
  segs.sort((a, b) => (a[0].order ?? 0) - (b[0].order ?? 0) || a[1] - b[1] || a[2] - b[2]);
  const gd = m.gCompleteDay(), at0 = new Map(), inWay = new Set(m.live.flatMap(t => t.ways.flatMap(w => w.segs)));
  for (const [s, i] of segs) {
    const pre = Math.max(0, s.costs.length - s.nodes.length), idx = []; at0.set(s, idx);
    const add = (kind, h, c, k) => {
      const last = L[L.length - 1];
      if (kind === 'jump' && last && last.team === i && last.kind === 'jump') { last.hs.push(h); last.food += c[0]; last.award += c[1]; idx[k] = L.length - 1; return; }
      const ter = map.ter[h], tag = inWay.has(s) ? ['途径'] : [];
      if (kind === 'new' || kind === 'settle') {
        if (c[1] > (ter.award ?? 0)) tag.push('战勋'); if (kind === 'new' && !s.fly && (ter.step ?? 1) > 0 && c[2] === 0) tag.push('迅疾');
        const raw = map.food(h, s.day), cut = gd != null && s.day > gd ? .2 : 0; if (raw > 0 && c[0] < (kind === 'new' && !s.fly ? pyRound(50 * (1 - cut)) : 0) + pyRound(raw * (1 - cut)) - 1 && c[0] < pyRound(raw * .8)) tag.push('兵粮');
      }
      L.push({ team: i, kind, hs: [h], food: c[0], award: c[1], step: c[2], n: ++cnt[i], seg: s, tag, tele: s.end !== h && k === s.nodes.length - 1 ? s.end : null }); idx[k] = L.length - 1;
    };
    if (pre || !s.nodes.length) { const h = s.new.find(x => !s.nodes.includes(x)) ?? s.new[0]; if (h != null) add('settle', h, s.costs[0] || [s.food, s.award, s.steps], -1); }
    s.nodes.forEach((h, k) => { const c = s.costs[pre + k] || [0, 0, 0]; add(s.fly ? 'fly' : s.expl.includes(h) ? 'probe' : s.new.includes(h) ? 'new' : 'jump', h, c, k); });
    if (s.fly && s.steps - s.costs.reduce((a, c) => a + c[2], 0)) L[L.length - 1].step += s.steps - s.costs.reduce((a, c) => a + c[2], 0);
  }
  const r = { L, idx: at0 }; rowCache.set(d, r); return r;
}
const rowOf = e => rows(e.day).idx.get(e.seg)?.[e.k] ?? 0;

/* ── 按图施工：把一天的行动整理成「编号 + 弧线」──
   nums：落在新格上的每一步（含蹭步、结算），三队按实际先后统一编号；arcs：连续跳步并成一段、飞雷神、传送。
   跳步弧线从起跳格画到目标格：跳完接着占的那一格（to）；当天跳完就停下的，目标就是停下的那一格。
   skip：已经并进弧线、不再单画直线的那一小段。
   at：各队当天出发的位置 */
function guideOf(d = day) {
  if (guideCache.has(d)) return guideCache.get(d);
  const { L, idx } = rows(d), acts = [], arcs = [], skip = new Set(), at = m.teams.map(t => t && t.created <= d ? t.origin : null);
  m.teams.forEach((t, i) => {
    if (!t) return;
    for (const w of [null, ...(m.enclosure ? [] : t.ways)]) {
      let cur = w ? w.origin : t.origin, run = null;
      for (const s of w ? w.segs : t.segs) {
        if (s.day < d && !w) at[i] = s.end;
        if (s.day === d) {
          const ix = idx.get(s) || [], raw = s.nodes[s.nodes.length - 1]; let p = cur;
          if (ix[-1] != null) { run = null; acts.push({ row: ix[-1], k: -1, team: i, h: L[ix[-1]].hs[0] }); }
          s.nodes.forEach((h, k) => {
            const row = ix[k], kind = L[row].kind;
            if (kind === 'jump') { if (run && run.row === row && run.b === p) { run.b = h; run.hs.push(h); } else arcs.push(run = { kind, team: i, a: p, b: h, hs: [h], row }); }
            else { if (run && kind !== 'fly' && run.b === p) { run.to = h; skip.add(m.edge(p, h)); } run = null; if (kind === 'fly') arcs.push({ kind, team: i, a: p, b: h, hs: [h], row }); if (kind !== 'fly' || s.new.includes(h)) acts.push({ row, k, team: i, h }); }
            p = h;
          });
          if (raw != null && s.end !== raw) { run = null; arcs.push({ kind: 'tele', team: i, a: raw, b: s.end, hs: [s.end], row: ix[s.nodes.length - 1] }); }
        }
        cur = s.end;
      }
    }
  });
  acts.sort((a, b) => a.row - b.row || a.k - b.k).forEach((a, i) => { a.n = i + 1; L[a.row].mark = a.n; });
  const r = { nums: acts, arcs, at, skip }; guideCache.set(d, r); return r;
}
const seq = r => !opt.guide ? pad(r.n) : r.mark ?? { jump: '跳', fly: '飞' }[r.kind] ?? '';

/* ── 画布 ── */
const cv = $('board'), g = cv.getContext('2d'), view = $('view'), sq = $('spark'), sg = sq.getContext('2d');
let dy = Math.sqrt(3) * opt.squeeze / 100, z = 1, base = 1, cx = 0, cy = 0, W = 0, H = 0, ratio = 1, fitMode = 'all', hot = null, frame = 0, ghost = null, photoImg = null;
const world = h => { const c = h % map.C, r = Math.floor(h / map.C); return [c * 1.5, -(r + .5 * (c & 1)) * dy]; };
const point = h => { const [u, v] = world(h); return [(u - cx) * z + W / 2, (v - cy) * z + H / 2]; };
const invert = (x, y) => [cx + (x - W / 2) / z, cy + (y - H / 2) / z];
const maxZoom = () => Math.max(110, base * 14);
let landCells = [], home = { x: 0, y: 0 };
const TC = ['#000000', '#FF0000', '#87CEFA'];
const teamColor = i => map.info.team_colors?.[i + 1] || TC[i];
function box(hs) { let l = 1e9, r = -1e9, t = 1e9, b = -1e9; for (const h of hs) { const [u, v] = world(h); l = Math.min(l, u); r = Math.max(r, u); t = Math.min(t, v); b = Math.max(b, v); } return { x: (l + r) / 2, y: (t + b) / 2, w: r - l + 2, h: b - t + dy }; }
function allFit() { const b = box(landCells), bot = 42; base = Math.max(1, Math.min((W - 24) / b.w, (H - 12 - bot) / b.h)); if ((H - base * b.h) / 2 < bot) b.y += (bot - 12) / (2 * base); home = b; return b; }
const redraw = () => { frame ||= requestAnimationFrame(() => { frame = 0; paint(g, W, H, ratio); }); };
const toggle = (id, v) => { $(id).classList.toggle('on', v); $(id).setAttribute('aria-pressed', v); };
const syncFit = () => { toggle('fitDay', fitMode === 'day'); toggle('fit', fitMode === 'all'); };
function fit() { const b = allFit(); cx = b.x; cy = b.y; z = base; fitMode = 'all'; syncFit(); redraw(); }
function focusDay() {
  let hs = rows().L.filter(r => !onlyTeam || r.team === m.active).flatMap(r => r.hs); if (!hs.length) hs = [viewPos(m.active)];
  const see = b => { z = cap(Math.min((W - 60) / (b.w + 2), (H - (opt.guide ? 136 : 120)) / (b.h + 2 * dy)), base, Math.min(maxZoom(), opt.guide ? 52 : 70)); cx = b.x; cy = b.y - (opt.guide ? 14 / z : 0); }, b = box(hs); see(b);
  if (opt.guide) { /* 弧线和标签也要放得进来 */
    let l = b.x - b.w / 2 + 1, r = b.x + b.w / 2 - 1, t = b.y - (b.h - dy) / 2, q = b.y + (b.h - dy) / 2; const add = ([u, v]) => { l = Math.min(l, u); r = Math.max(r, u); t = Math.min(t, v); q = Math.max(q, v); };
    const G = guideOf(), who = i => !onlyTeam || i === m.active; G.at.forEach((h, i) => h != null && who(i) && rows().L.some(x => x.team === i) && add(world(h))); for (const a of guideLayout(g).arcs) if (who(a.team)) add(invert(a.x, a.y));
    see({ x: (l + r) / 2, y: (t + q) / 2, w: r - l + 2, h: q - t + dy });
  }
  fitMode = 'day'; syncFit(); redraw();
}
function keep() { const b = box(landCells); cx = cap(cx, b.x - b.w / 2 - W * .25 / z, b.x + b.w / 2 + W * .25 / z); cy = cap(cy, b.y - b.h / 2 - H * .25 / z, b.y + b.h / 2 + H * .25 / z); }
function focusKey(h) { const [x, y] = point(h); if (x < 36 || x > W - 36 || y < 60 || y > H - 60) { [cx, cy] = world(h); fitMode = 'free'; syncFit(); } redraw(); }
function zoom(f, x = W / 2, y = H / 2) { const [u, v] = invert(x, y); z = cap(z * f, base * .72, maxZoom()); cx = u - (x - W / 2) / z; cy = v - (y - H / 2) / z; fitMode = 'free'; keep(); syncFit(); redraw(); }
function resize() {
  const r = view.getBoundingClientRect(); if (!r.width || !r.height) return;
  W = r.width; H = r.height; ratio = Math.min(3, devicePixelRatio || 1); cv.width = Math.round(W * ratio); cv.height = Math.round(H * ratio);
  const b0 = base; allFit(); if (fitMode === 'all') fit(); else if (fitMode === 'day') focusDay(); else { z = cap(z * base / b0, base * .72, maxZoom()); keep(); redraw(); } spark();
}
function hit(x, y) {
  const [u, v] = invert(x, y), c0 = Math.round(u / 1.5); let best = null, bd = 1e9;
  for (let c = c0 - 1; c <= c0 + 1; c++) { if (c < 0 || c >= map.C) continue; const r0 = Math.round(-v / dy - .5 * (c & 1)); for (let r = r0 - 1; r <= r0 + 1; r++) { if (r < 0 || r >= map.R) continue; const h = r * map.C + c, [a, b] = world(h), dd = (a - u) ** 2 + ((b - v) * Math.sqrt(3) / dy) ** 2; if (dd < bd) { bd = dd; best = h; } } }
  return bd <= 1.05 && map.pass(best) ? best : null;
}
const hexPath = (c, x, y, r) => { const h = r * dy / 2, q = r / 2; c.beginPath(); c.moveTo(x - r, y); c.lineTo(x - q, y - h); c.lineTo(x + q, y - h); c.lineTo(x + r, y); c.lineTo(x + q, y + h); c.lineTo(x - q, y + h); c.closePath(); };
const FONT = '"Segoe UI","Microsoft YaHei UI","Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
const label = (c, t, x, y, s, col, w = 600, max = 300) => { c.font = `${w} ${s}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(t, x, y, max); };
const dark = c => { const n = parseInt(c.slice(1), 16); return ((n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11) < 120; };
const mix = (a, b, k) => { const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), f = s => Math.round((p >> s & 255) * (1 - k) + (q >> s & 255) * k); return `rgb(${f(16)},${f(8)},${f(0)})`; };
const GLY = { T: '帐', M: '商', ST: '起', G: '卦', g: '卦', b: 'b', B: 'B', L: '练' };
const shown = e => at >= 0 ? e.day < day || (e.day === day && rowOf(e) <= at) : opt.future || m.enclosure || e.day <= day;
function viewPos(i) {
  const t = m.teams[i]; if (!t) return null; if (at < 0 && (opt.future || m.enclosure)) return m.pos(t);
  let p = t.origin; for (const s of t.segs) { if (s.day > day) break; if (at >= 0 && s.day === day) { const ix = rows().idx.get(s) || []; if ((ix[0] ?? ix[-1] ?? 0) > at) break; const k = s.nodes.findLastIndex((_, j) => ix[j] <= at); if (k >= 0 && k < s.nodes.length - 1) return s.nodes[k]; } p = s.end; } return p;
}
function curve(a, b, k, lo) { const [x0, y0] = point(a), [x2, y2] = point(b), dx = x2 - x0, d1 = y2 - y0, d = Math.hypot(dx, d1) || 1, bend = Math.max(k * d, lo); return [x0, y0, (x0 + x2) / 2 + d1 / d * bend, (y0 + y2) / 2 - dx / d * bend, x2, y2]; }

function paint(c, W, H, ratio) {
  if (W < 1) return; c.setTransform(ratio, 0, 0, ratio, 0, 0); c.clearRect(0, 0, W, H);
  /* 水印在远处：平移和缩放只跟地图的 30%，看起来有前后层次 */
  { const k = 1 + .3 * (z / base - 1), ox = W / 2 + .3 * (home.x - cx) * z, oy = H / 2 + .3 * (home.y - cy) * z, co = Math.cos(.35), si = Math.sin(.35), us = [], vs = [];
    for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) { const a = (x - ox) / k, b = (y - oy) / k; us.push(a * co - b * si); vs.push(a * si + b * co); }
    c.save(); c.translate(ox, oy); c.rotate(-.35); c.scale(k, k);
    for (let r = Math.floor(Math.min(...vs) / 130) - 1; r <= Math.max(...vs) / 130 + 1; r++) for (let q = Math.floor(Math.min(...us) / 260) - 1; q <= Math.max(...us) / 260 + 1; q++) label(c, '亡夜迫邪', q * 260 + (r & 1) * 130, r * 130, 42, '#b6b6b622', 600);
    c.restore(); }
  const hh = z * dy, R = z * .985, photo = opt.photo && photoImg;
  if (photo) { const E = DATA.extent, f = dy / (Math.sqrt(3) * .6); const x0 = (E[0] / 5 - cx) * z + W / 2, x1 = (E[1] / 5 - cx) * z + W / 2, y0 = (-E[3] / 5 * f - cy) * z + H / 2, y1 = (-E[2] / 5 * f - cy) * z + H / 2; c.imageSmoothingQuality = 'high'; c.drawImage(photoImg, x0, y0, x1 - x0, y1 - y0); }
  const vis = [];
  for (const h of landCells) {
    const [x, y] = point(h); if (x < -z || x > W + z || y < -hh || y > H + hh) continue;
    const ter = map.ter[h], o = owner.get(h), mine = o && (o.day <= day || opt.future) && opt.tint; vis.push([h, x, y, ter, o]);
    if (photo && !mine) continue;
    let f = ter.face === 'none' ? '#22cc55' : ter.face; if (mine) f = mix(f, ['#3c4552', '#ff4d4d', '#5cb8f5'][o.team], photo ? .7 : .55);
    hexPath(c, x, y, R); c.globalAlpha = photo ? .5 : 1; c.fillStyle = f; c.fill(); c.globalAlpha = 1;
    const e = ter.edge; c.strokeStyle = e === 'r' ? '#e02020' : e === 'g' ? '#0a7d0a' : '#1b2430'; c.lineWidth = e === 'r' || e === 'g' ? cap(z * .09, .8, 2.4) : cap(z * .035, .35, 1); c.stroke();
  }
  const G = opt.guide ? guideLayout(c) : null;
  /* 特殊地块标记 */
  for (const [h, x, y, ter, o] of vis) {
    const t = map.tok[h], f = ter.face === 'none' ? '#22cc55' : ter.face, ink = photo ? '#fff' : dark(f) ? '#fff' : '#17202c', no = G?.by.has(h); let s = '';
    if (!photo && opt.glyphs && !no) { if (GLY[t]) s = GLY[t]; else if (map.portal(h)) s = hh > 17 ? t : ''; }
    if (opt.buffs && !no && m.buffKind(h)) { const n = { X: '迅疾', B: '兵粮', Z: '战勋' }[t[0]]; label(c, hh > 26 ? n + t[1] : n[0] + t[1], x, y, cap(hh * .5, 8, 15), photo ? '#fff' : '#b00000', 800); s = ''; }
    if (s && hh > 9) label(c, s, x, y, Math.min(hh * .66, z * .95, 19), ink, 700);
    if (opt.coords && hh > 15) label(c, sloc(h), x, y + (s || no ? hh * .3 : 0), cap(hh * .32, 6, 13), photo ? '#fff' : ink, 600, z * 1.6);
    else if (opt.dates && o && hh > 20 && (o.day <= day || opt.future)) label(c, 'D' + o.day, x, y + hh * .31, cap(hh * .3, 7, 13), ink, 650, z * 1.4);
  }
  if (flyZone) { c.lineWidth = cap(z * .14, 1.4, 4); c.strokeStyle = '#ff1493'; for (const h of flyZone) { const [x, y] = point(h); if (x > -z && x < W + z && y > -hh && y < H + hh) { hexPath(c, x, y, R * .9); c.stroke(); } } }
  if (opt.links) map.links.forEach(([t, a, b], i) => {
    const col = `hsl(${(i * 222.49) % 360} 85% 48%)`, q = curve(a, b, .25, z * 1.6); c.strokeStyle = col; c.lineWidth = cap(z * .13, 1.3, 4); c.setLineDash([7, 5]); c.beginPath(); c.moveTo(q[0], q[1]); c.quadraticCurveTo(...q.slice(2)); c.stroke(); c.setLineDash([]);
    for (const h of [a, b]) { const [x, y] = point(h); c.beginPath(); c.ellipse(x, y, z * 1.15, z * 1.15 * dy / Math.sqrt(3), 0, 0, 7); c.stroke(); }
    const mx = (q[0] + 2 * q[2] + q[4]) / 4, my = (q[1] + 2 * q[3] + q[5]) / 4; c.fillStyle = '#fffffff0'; c.beginPath(); c.roundRect(mx - 13, my - 8, 26, 16, 5); c.fill(); label(c, t, mx, my, 11, `hsl(${(i * 222.49) % 360} 85% 28%)`, 750);
  });
  /* 路线：其他天在下，当天黄边在上 */
  c.lineCap = c.lineJoin = 'round'; const lw = z * .27, groups = new Map();
  const put = (lay, col, w, a, dash, e) => { const k = lay + '|' + col + '|' + w.toFixed(2) + '|' + a + '|' + dash; let v = groups.get(k); if (!v) groups.set(k, v = { lay, col, w, a, dash, es: [] }); v.es.push(e); };
  for (const e of edges) {
    if (!shown(e)) continue; const col = teamColor(e.team), now = e.day === day, dim = !opt.guide || now ? 1 : e.day < day ? .38 : .16; if (opt.guide && now && (e.fly || e.jump || guideOf().skip.has(m.edge(e.a, e.b)))) continue; const w = lw * (e.jump ? .55 : 1), cc = e.jump ? mix(col, '#ffffff', .45) : col;
    if (picking && e.team === m.active && picking.has(e.day)) put(0, '#ffffff', w + lw * 1.5, .95, 0, e);
    if (e.fly) { put(6, col, Math.max(lw * .3, 1.2), .85 * dim, 0, e); if (now) put(5, '#ffee88', Math.max(lw * .3, 1.2) + 2, .9, 0, e); continue; }
    if (e.dash && !(opt.guide && now)) { if (now) put(3, '#ffe95c', Math.max(lw * .8, 3.6), 1, 0, e); put(now ? 5 : 1, cc, lw * .42, dim, 1, e); }
    else if (now) { put(3, '#ffe95c', w + Math.max(lw * .62, 3.4), 1, 0, e); put(4, cc, w, e.jump ? .92 : 1, 0, e); }
    else put(1, cc, w, (e.jump ? .9 : 1) * dim, 0, e);
  }
  if (m.edit && opt.future) { let p = m.edit.anchor; for (const s of m.edit.tail) { for (const h of s.nodes) { if (map.nb[p].includes(h)) put(1, teamColor(m.edit.team), lw * .6, .42, 1, { a: p, b: h }); p = h; } p = s.end; } }
  for (const v of [...groups.values()].sort((a, b) => a.lay - b.lay)) {
    c.strokeStyle = v.col; c.lineWidth = v.w; c.globalAlpha = v.a; if (v.dash) c.setLineDash([v.w * 1.1, v.w * 2.1]); c.beginPath();
    for (const e of v.es) {
      if (e.fly) { const q = curve(e.a, e.b, .22, z * .6); c.moveTo(q[0], q[1]); c.quadraticCurveTo(...q.slice(2)); }
      else { const [x, y] = point(e.a), [x2, y2] = point(e.b); if ((x < -z && x2 < -z) || (x > W + z && x2 > W + z) || (y < -z && y2 < -z) || (y > H + z && y2 > H + z)) continue; c.moveTo(x, y); if (e.jump) { const q = curve(e.a, e.b, .42, 0); c.quadraticCurveTo(...q.slice(2)); } else c.lineTo(x2, y2); }
    }
    c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
  }
  /* 途径点：队伍颜色的六边形，面积是地块的 80% */
  m.teams.forEach((t, i) => t?.ways.forEach((w, k) => {
    const [x, y] = point(w.origin), on = i === m.active && m.way === k, col = teamColor(i); hexPath(c, x, y, z * Math.sqrt(.8)); c.fillStyle = col; c.fill(); c.lineWidth = cap(z * .07, .8, 2.5); c.strokeStyle = on ? '#ffe14d' : dark(col) ? '#ffffffb0' : '#13203790'; c.stroke();
    const l = w.segs.at(-1); if (l && (opt.future || m.enclosure || l.day <= day)) { const [u, v] = point(l.end); c.beginPath(); c.arc(u, v, cap(z * .4, 4, 10), 0, 7); c.fillStyle = col; c.fill(); c.lineWidth = on ? 3 : 1.5; c.strokeStyle = on ? '#ffe14d' : '#fff'; c.stroke(); }
  }));
  if (ghost?.path) { c.strokeStyle = m.active === 0 ? '#222' : teamColor(m.active); c.globalAlpha = .6; c.lineWidth = lw * 1.1; c.setLineDash([lw * 1.3, lw * 1.6]); c.beginPath(); ghost.path.forEach((h, i) => { const p = point(h); i ? c.lineTo(...p) : c.moveTo(...p); }); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
  if (m.edit?.anchor != null) { const [x, y] = point(m.edit.anchor); c.lineWidth = 3; c.strokeStyle = '#ffcf4a'; hexPath(c, x, y, R * 1.12); c.stroke(); tagAt(c, x, y - hh * .75 - 12, '接到这里', '#ffcf4a', '#132037'); }
  const sel = at >= 0 ? rows().L[at] : null; if (sel) for (const h of sel.hs) { const [x, y] = point(h); hexPath(c, x, y, R); c.lineWidth = 4; c.strokeStyle = '#0b1629'; c.stroke(); c.lineWidth = 2.2; c.strokeStyle = '#ffd56b'; c.stroke(); }
  if (hot != null && c === g) { const [x, y] = point(hot); hexPath(c, x, y, R); c.lineWidth = 3; c.strokeStyle = '#0b1629'; c.stroke(); c.lineWidth = 1.6; c.strokeStyle = '#fff'; c.stroke(); }
  if (G) paintGuide(c, G);
  /* 队伍位置（按图施工时是当天出发的位置，有编号的格上往旁边让开） */
  const pins = new Map(); m.teams.forEach((t, i) => { if (!t || (t.created > day && (!opt.future || G))) return; const p = G && at < 0 ? G.at[i] : viewPos(i); pins.set(p, [...(pins.get(p) || []), i]); });
  for (const [h, ts] of pins) {
    const s = pinSize(), w = s * 1.9, o = G?.up.get(h) || [0, 0], p = point(h), x = p[0] + o[0], y = p[1] + o[1];
    ts.forEach((i, k) => { const px = x + (k - (ts.length - 1) / 2) * w, col = teamColor(i); c.beginPath(); c.moveTo(px, y - s); c.lineTo(px + s, y); c.lineTo(px, y + s); c.lineTo(px - s, y); c.closePath(); c.fillStyle = col; c.fill(); c.lineWidth = i === m.active ? 3 : 1.6; c.strokeStyle = i === m.active ? '#ffe14d' : '#fff'; c.stroke(); label(c, i + 1, px, y + .5, s * 1.05, dark(col) ? '#fff' : '#111', 800); });
  }
  if (G) paintTags(c, G);
  if (c === g) { txt('ratio', Math.round(100 * z / base) + '%'); }
}
const FLY = '#e8197f', pinSize = () => cap(z * .62, 7, 17) * (opt.guide ? .82 : 1);
/* 按图施工的排版：编号占格心；弧线在两侧和几种弯度里挑一条，让居中的标签尽量不压编号 */
function guideLayout(c) {
  const G = guideOf(), on = a => at < 0 || a.row <= at, fs = cap(z * .5, 8.5, 19), bh = fs * 1.4, by = new Map(), up = new Map(), nums = [], boxes = [], s = pinSize();
  for (const a of G.nums) if (on(a)) { const v = by.get(a.h) || []; by.set(a.h, v); const o = v.find(x => x.team === a.team); o ? o.t += '·' + a.n : v.push({ team: a.team, t: '' + a.n }); }
  c.font = `750 ${fs}px ${FONT}`;
  for (const [h, v] of by) { const [x, y] = point(h), ws = v.map(q => Math.max(c.measureText(q.t).width + fs * .66, bh)); let l = x - sum(ws) / 2; v.forEach((q, i) => { nums.push({ ...q, x: l + ws[i] / 2, y, w: ws[i], h: bh }); l += ws[i]; }); boxes.push([x, y, sum(ws), bh]); }
  const pos = at < 0 ? G.at : m.teams.map((t, i) => t ? viewPos(i) : null);
  const dots = boxes.slice(), cnt = new Map(); pos.forEach(h => h != null && cnt.set(h, (cnt.get(h) || 0) + 1));
  for (const [h, n] of cnt) { /* 出发格上有编号时，菱形挪到旁边最空的位置 */
    const [x, y] = point(h), w = s * (1.9 * n + .1), own = boxes.find(b => b[0] === x && b[1] === y); let o = [0, 0];
    if (own) { const v = own[3] / 2 + s * .85, u = (own[2] + w) / 2 + 1; let c0 = 1e9; for (const [p, q] of [[0, -v], [0, v], [u, 0], [-u, 0], [u, -v], [-u, -v], [u, v], [-u, v]]) { let k = Math.hypot(p, q) * .2; for (const b of boxes) { const ox = (b[2] + w) / 2 - Math.abs(b[0] - x - p), oy = b[3] / 2 + s - Math.abs(b[1] - y - q); if (b !== own && ox > 0 && oy > 0) k += 10 + ox * oy; } if (k < c0) { c0 = k; o = [p, q]; } } }
    up.set(h, o); boxes.push([x + o[0], y + o[1], w, s * 2]);
  }
  const arcs = [], rank = { fly: 0, tele: 1, jump: 2 }, name = a => a.kind === 'fly' ? '飞' : a.kind === 'tele' ? '传送' : a.hs.length + '跳';
  for (const a of G.arcs.filter(on).sort((p, q) => rank[p.kind] - rank[q.kind] || q.hs.length - p.hs.length)) {
    const f = a.kind === 'fly' ? cap(z * .9, 21, 34) : a.kind === 'tele' ? cap(z * .42, 10.5, 15) : cap(z * .5, 10.5, 18), t = name(a); c.font = `800 ${f}px ${FONT}`;
    const w = c.measureText(t).width + f * (a.kind === 'fly' ? .2 : .8), h = f * (a.kind === 'fly' ? 1.2 : 1.5), end = a.to ?? a.b, [x0, y0] = point(a.a), [x2, y2] = point(end), dx = x2 - x0, d1 = y2 - y0, d = Math.hypot(dx, d1); let best = null;
    const tryOne = (q, x, y, cost) => { for (const b of boxes) { const ox = (b[2] + w) / 2 + 2 - Math.abs(b[0] - x), oy = (b[3] + h) / 2 + 2 - Math.abs(b[1] - y); if (ox > 0 && oy > 0) cost += 40 + ox * oy; } if (q.length === 6) for (const b of dots) { /* 不从别的编号上压过去 */ if ((b[0] === x0 && b[1] === y0) || (b[0] === x2 && b[1] === y2)) continue; for (let t = .06; t < .95; t += .04) { const u = 1 - t; if (Math.abs(u * u * q[0] + 2 * u * t * q[2] + t * t * q[4] - b[0]) < b[2] / 2 + 2 && Math.abs(u * u * q[1] + 2 * u * t * q[3] + t * t * q[5] - b[1]) < b[3] / 2 + 2) { cost += 70; break; } } } if (!best || cost < best.cost) best = { q, x, y, cost }; };
    if (d < 1) { /* 跳出去又跳回原地：画成绕最远一格的环 */
      let far = a.hs[0], fd = -1; for (const k of a.hs) { const [u, v] = point(k), e = Math.hypot(u - x0, v - y0); if (e > fd) { fd = e; far = k; } }
      let [u, v] = point(far); if (fd < 1) v -= z * 1.6; const ax = (u - x0) * 4 / 3, ay = (v - y0) * 4 / 3; tryOne([x0, y0, x0 + ax - ay * .45, y0 + ay + ax * .45, x0 + ax + ay * .45, y0 + ay - ax * .45, x0, y0], u, v, 0);
    } else for (const k of a.kind === 'jump' ? [.5, .65, .38, .85, 1.1, 1.4, .22] : [.3, .4, .22, .55, .75]) for (const sg of [1, -1]) {
      const n = Math.max(k * d, k * z * 1.7, k === 1.4 ? w + bh * 1.4 + 8 : 0) * sg, qx = (x0 + x2) / 2 + d1 / d * n, qy = (y0 + y2) / 2 - dx / d * n; tryOne([x0, y0, qx, qy, x2, y2], (x0 + 2 * qx + x2) / 4, (y0 + 2 * qy + y2) / 4, k * 24 + (sg < 0 ? 5 : 0));
    }
    boxes.push([best.x, best.y, w, h]); arcs.push({ kind: a.kind, team: a.team, q: best.q, x: best.x, y: best.y, t, f, w, h, gap: by.has(end) ? bh * .46 : 0 });
  }
  return { nums, arcs, up, at: G.at, by };
}
function paintGuide(c, G) {
  const lw = z * .27; c.lineCap = c.lineJoin = 'round';
  const line = (q, col, w, a) => {
    c.strokeStyle = col; c.lineWidth = w; c.beginPath();
    if (a) { /* 飞雷神：中间给“飞”字留缺口 */ let pen = false; for (let i = 0; i <= 160; i++) { const [x, y] = on(q, i / 160), ok = Math.hypot(x - a.x, y - a.y) > a.f * .6 + w / 2; if (ok) pen ? c.lineTo(x, y) : c.moveTo(x, y); pen = ok; } return c.stroke(); }
    c.moveTo(q[0], q[1]); q.length > 6 ? c.bezierCurveTo(...q.slice(2)) : c.quadraticCurveTo(...q.slice(2)); c.stroke(); };
  /* 箭头正对目标格中心；中心有编号时尖端贴着编号的边 */
  const on = (q, t) => { const u = 1 - t, f = k => q.length > 6 ? u * u * u * q[k] + 3 * u * u * t * q[k + 2] + 3 * u * t * t * q[k + 4] + t * t * t * q[k + 6] : u * u * q[k] + 2 * u * t * q[k + 2] + t * t * q[k + 4]; return [f(0), f(1)]; };
  const head = (a, col, r, out = 0) => {
    const q = a.q, ex = q[q.length - 2], ey = q[q.length - 1], back = R => { let t = 1; while (t > .5) { const [x, y] = on(q, t); if (Math.hypot(x - ex, y - ey) >= R) return [x, y]; t -= .004; } return on(q, .5); };
    const [bx, by] = back(a.gap + r * .8), k = Math.atan2(ey - by, ex - bx), g = a.gap - out, x = ex - Math.cos(k) * g, y = ey - Math.sin(k) * g;
    c.fillStyle = col; c.beginPath(); c.moveTo(x, y); for (const e of [2.6, -2.6]) c.lineTo(x + Math.cos(k + e) * r, y + Math.sin(k + e) * r); c.closePath(); c.fill();
  };
  for (const a of G.arcs.slice().reverse()) {
    const fly = a.kind === 'fly', tele = a.kind === 'tele', w = fly ? cap(lw * .62, 3, 7) : tele ? cap(lw * .4, 2, 4) : cap(lw * .6, 2.4, 7), halo = fly ? '#fff' : tele ? '#0b1629' : '#ffe95c', col = fly ? FLY : tele ? '#35e0d0' : teamColor(a.team), r = w * 1.7 + cap(z * .16, 3, 7);
    line(a.q, halo, w + (fly ? 2.4 : cap(lw * .55, 2.6, 5)), fly && a); if (tele) c.setLineDash([w * 2.2, w * 2.2]); head(a, halo, r + (fly ? 2.6 : 3.5), fly ? 1.2 : 1.5); line(a.q, col, w, fly && a); c.setLineDash([]); head(a, col, r);
  }
  for (const n of G.nums) {
    const col = teamColor(n.team), dk = dark(col); c.beginPath(); c.roundRect(n.x - n.w / 2, n.y - n.h / 2, n.w, n.h, n.h / 2); c.fillStyle = col; c.fill(); c.lineWidth = cap(z * .05, 1.1, 2); c.strokeStyle = dk ? '#fff' : '#0b1629'; c.stroke(); label(c, n.t, n.x, n.y + n.h * .03, n.h / 1.4, dk ? '#fff' : '#08131f', 750);
  }
}
function paintTags(c, G) {
  for (const a of G.arcs.slice().reverse()) {
    const fly = a.kind === 'fly', col = teamColor(a.team), x = a.x - a.w / 2, y = a.y - a.h / 2; c.beginPath(); c.roundRect(x, y, a.w, a.h, 5);
    if (fly) { c.font = `900 ${a.f}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = a.f * .16; c.strokeStyle = '#2b1a00'; c.strokeText(a.t, a.x, a.y + a.f * .04); c.fillStyle = '#ffc72e'; c.fillText(a.t, a.x, a.y + a.f * .04); continue; }
    c.fillStyle = a.kind === 'tele' ? '#0c4f55' : '#fff'; c.fill(); c.lineWidth = 2; c.strokeStyle = a.kind === 'tele' ? '#35e0d0' : col;
    c.stroke(); label(c, a.t, a.x, a.y + a.f * .05, a.f, a.kind === 'tele' ? '#c9fffa' : dark(col) ? col === '#000000' ? '#000' : '#c40000' : '#0a5c96', 800);
  }
}
function tagAt(c, x, y, t, bg, fg) { c.font = `700 12px ${FONT}`; const w = c.measureText(t).width + 12; c.fillStyle = bg; c.beginPath(); c.roundRect(x - w / 2, y - 9, w, 18, 5); c.fill(); label(c, t, x, y, 12, fg, 700); }

/* ── 右侧与底部 ── */
$('teams').innerHTML = [0, 1, 2].map(i => `<button class="squad" id="tm${i + 1}" data-team="${i + 1}"><b>${dot(i)}${i + 1} 队</b><small></small><span class="bf"></span></button>`).join('');
const visRows = () => { const { L } = rows(); return L.map((r, i) => [r, i]).filter(([r]) => !onlyTeam || r.team === m.active); };
const sw = h => { const f = map.ter[h].face; return `<span class="sw" style="background:${f === 'none' ? '#2c5' : f}${map.ter[h].edge === 'r' ? ';color:#c00' : ''}">${GLY[map.tok[h]] && 'MTL'.includes(map.tok[h]) ? `<span style="color:${dark(f) ? '#fff' : '#132037'}">${GLY[map.tok[h]]}</span>` : ''}</span>`; };
const rowTitle = r => r.kind === 'jump' ? `跳步 ×${r.hs.length}` : r.kind === 'fly' ? '飞雷神 · ' + nameOf(r.hs[0]) : r.kind === 'probe' ? '蹭步 · ' + nameOf(r.hs[0]) : r.kind === 'settle' ? '结算 · ' + nameOf(r.hs[0]) : nameOf(r.hs[0]);
const num = n => `<span class="${n > 0 ? 'add' : n < 0 ? 'neg' : 'zero'}">${n ? signed(n) : '·'}</span>`;
let listKey = '', toEnd = false;
function renderLog() {
  const v = visRows(), key = v.map(([r, i]) => i + r.kind + r.hs + r.food + r.award).join() + day + m.active + opt.guide;
  if (key !== listKey) {
    listKey = key;
    $('list').innerHTML = v.map(([r, i]) => `<button class="item row t${r.team + 1}" data-i="${i}" title="${esc(rowTitle(r))} ${r.hs.map(h => '(' + sloc(h) + ')').join('→')}　粮草 ${signed(-r.food)}　积分 ${signed(r.award)}"><span class="num"><b>${r.team + 1}</b><i>·</i>${seq(r)}</span><span class="tile">${r.kind === 'jump' ? icon('jump') : r.kind === 'fly' ? icon('bolt') : sw(r.hs[0])}<span>${rowTitle(r)}</span>${r.tele != null ? '<em>传送</em>' : ''}${r.tag.map(t => `<em class="boost">${t}</em>`).join('')}</span>${num(r.award)}${num(-r.food)}</button>`).join('')
      || `<div class="empty">${dayStr(day)}${onlyTeam ? `，${m.active + 1} 队` : ''}没有行动。${m.team.segs.length || day > 1 ? '' : '<br>点地图上的格子，开始画 1 队的路线。'}</div>`;
    $('list').scrollTop = toEnd ? $('list').scrollHeight : 0; toEnd = false;
  }
  txt('count', v.length + ' 条');
  for (const b of $('list').querySelectorAll('.item')) { const i = +b.dataset.i; b.classList.toggle('active', i === at); b.classList.toggle('future', at >= 0 && i > at); if (i === at) b.scrollIntoView({ block: 'nearest' }); }
}
function spark() {
  const r = sq.getBoundingClientRect(), w = r.width, h = r.height, n = D(); if (!w || !h) return; sq.width = Math.round(w * ratio); sq.height = Math.round(h * ratio); sg.setTransform(ratio, 0, 0, ratio, 0, 0);
  const mx = Math.max(1, ...m.rec.map(d => d.award)), p = (w - 24) / (n - 1), bw = cap(p * .68, 1.6, 19), key = [m.gCompleteDay(), m.tentsCompleteDay()];
  for (const d of m.rec) { const ht = 2 + (h - 3) * Math.sqrt(Math.max(0, d.award) / mx); sg.fillStyle = d.food < 0 ? '#ff5f78' : d.day === day ? '#ffcf86' : key.includes(d.day) ? '#c8a16e' : d.day < day ? '#557f9d' : '#2f4a66'; sg.beginPath(); sg.roundRect(12 + (d.day - 1) * p - bw / 2, h - ht, bw, ht, Math.min(bw / 2, 2)); sg.fill(); }
  $('timeline').style.setProperty('--pos', (day - 1) * 100 / (n - 1) + '%');
}
function render() {
  if (opt.guide) guideOf();
  const { L } = rows(), sel = at >= 0 ? L[at] : null, r = m.rec[day - 1], prevScore = day > 1 ? m.scoreAt(day - 1) : 0;
  let score = prevScore + r.award, food = r.food, inc = r.award;
  if (sel) { const after = L.slice(at + 1); score -= after.reduce((a, x) => a + x.award, 0); inc = score - prevScore; food += after.reduce((a, x) => a + x.food, 0); }
  txt('season', `S26 · ${D()} 天`);
  const dirty = fileName && m.signature() !== savedSig; txt('file', fileName ? fileName + (dirty ? ' *' : '') : ''); $('file').title = fileName ? fileName + (dirty ? '（有未保存的改动）' : '') : '';
  document.title = '远征模拟器 S26' + (fileName ? ' - ' + fileName + (dirty ? '*' : '') : '');
  txt('final', fmt(m.totalReward));
  const gd = m.gCompleteDay(), td = m.tentsCompleteDay(), cdays = m.captureDays(), cg = [...map.G].filter(h => cdays.has(h)).length, ct = [...map.tents].filter(h => cdays.has(h)).length;
  $('mG').querySelector('b').textContent = gd ? dayStr(gd) : `${cg} / ${map.G.size}`; $('mT').querySelector('b').textContent = td ? dayStr(td) : `${ct} / ${map.tents.size}`; $('mG').disabled = !gd; $('mT').disabled = !td;
  txt('daytitle', `${dayStr(day)}`); txt('part', `${dateOf(day)} · 帐篷${tentStage(day)}阶段` + (sel ? ` · ${at + 1}/${L.length}` : '')); $('endDay').hidden = at < 0;
  txt('badge', `${dayStr(day)}（${dateOf(day)}）`);
  const who = [...new Set(L.map(x => x.team))]; txt('subbadge', m.enclosure ? '圈地模式 · 从第 ' + m.encStart + ' 天起' : m.edit ? `重画第 ${m.edit.from}–${m.edit.to} 天` : sel ? `${sel.team + 1}队 · ${rowTitle(sel)}` : m.way != null ? `正在画 ${m.active + 1} 队途径路线` : opt.guide ? '按图施工　' + (who.map(k => `${k + 1}队 ${r.spent[k]}步`).join(' → ') || '这天没有行动') : `当前 ${m.active + 1} 队` + (who.length ? `　当天：${who.map(k => k + 1 + '队').join(' → ')}` : ''));
  txt('points', fmt(score)); txt('plusxp', signed(inc)); txt('fly', m.fly);
  txt('foodLab', m.enclosure ? '总余粮' : '余粮'); const fd = m.enclosure ? m.foodLeft() : food; txt('food', fmt(fd)); $('food').style.color = fd < 0 ? 'var(--red)' : ''; $('food').classList.toggle('total', m.enclosure);
  m.teams.forEach((t, i) => {
    const b = $('tm' + (i + 1)), n = m.enclosure ? m.stepsLeft(t) : m.stepsOn(i, day); b.classList.toggle('on', i === m.active); b.classList.toggle('busy', who.includes(i)); b.classList.toggle('none', !t); b.setAttribute('aria-pressed', i === m.active);
    b.children[1].innerHTML = !t ? '点此建队' : t.created > day ? `第 ${t.created} 天建队` : `<span>${m.enclosure ? '总剩' : '余'}<b${n < 0 ? ' style="color:var(--red)"' : ''}>${n}</b>步</span>` + (m.enclosure ? '' : `<span>用<b>${r.spent[i]}</b></span>`);
    b.children[2].innerHTML = t ? [[t.x, '迅疾'], [t.b, '兵粮'], [t.z, '战勋']].filter(x => x[0]).map(x => `<em>${x[1]} ${x[0]}</em>`).join('') : '';
    b.title = !t ? `在当前队伍的位置建 ${i + 1} 队（按键 ${i + 1}）` : `${i + 1} 队 在 ${loc(m.pos(t))}。点一下切换，再点一下跳到它最后行动日的下一天（按键 ${i + 1}）`;
  });
  txt('logtitle', onlyTeam ? `${m.active + 1} 队记录` : '行动记录'); $('all').innerHTML = (onlyTeam ? '全部队伍' : '只看当前队') + icon('layers'); $('all').classList.toggle('filtering', onlyTeam);
  wayList(); renderLog();
  if (sel) $('detail').innerHTML = `<div class="statline"><b>${sel.team + 1} 队 · ${esc(rowTitle(sel))}</b><span>${sel.step < 0 ? '返 1 步' : sel.step ? '用 ' + sel.step + ' 步' : '不耗步'}</span></div><div class="statline"><span class="coords">${sel.hs.map(h => '(' + sloc(h) + ')').join(' → ')}${sel.tele != null ? ' ⇒ (' + sloc(sel.tele) + ')' : ''}</span></div>`;
  else $('detail').innerHTML = `<div class="statline"><span>当天用粮 <b>${fmt(r.used)}</b></span><span>步数 <b>${r.spent.join(' / ')}</b></span><span>周常 <b>+${isWeekly(day) ? 500 : 0}</b></span></div><div class="statline"><span>八卦 <b>${cg} / ${map.G.size}</b></span><span>帐篷 <b>${ct} / ${map.tents.size}</b></span><span>已占 <b>${m.taken.size}</b></span></div>`;
  txt('flyN', m.fly); $('flyN').classList.toggle('none', m.fly <= 0); $('flyBtn').disabled = m.fly <= 0 && !m.flyMode; toggle('flyBtn', m.flyMode);
  toggle('enc', m.enclosure); $('enc').querySelector('span').textContent = m.enclosure ? '退出圈地' : '圈地模式'; toggle('edit', !!(picking || m.edit));
  $('undo').disabled = !m.team.segs.length && m.active === 0 && m.way == null; toggle('wayBtn', placing != null || m.way != null);
  for (const k of ['guide', 'future', 'links', 'buffs', 'photo']) toggle(k, opt[k]); $('credit').hidden = !opt.photo;
  all('.leg').forEach(b => b.classList.toggle('on', +b.dataset.team === m.active + 1));
  $('prev').disabled = day === 1; $('next').disabled = day === D(); $('stepPrev').disabled = !nextStep(-1); $('stepNext').disabled = !nextStep(1);
  txt('daycount', `${pad(day)} / ${D()}`); $('slider').max = D(); $('slider').value = day;
  const last = Math.max(1, ...m.live.map(t => m.lastDay(t) || 1));
  const q = [['开局', 1], gd && ['八卦', gd], td && ['全帐', td], last > 1 && last < D() && ['最后行动', last], ['收尾', D()]].filter(Boolean); $('quick').innerHTML = q.map(([n, d]) => `<button data-go="${d}" class="${d === day ? 'on' : ''}">${n} <b>D${d}</b></button>`).join('');
  txt('hint', W < 540 ? '点格子画路线' : placing != null ? `点一格，设为 ${placing + 1} 队途径点` : m.way != null ? '点哪格占哪格 · 中间自动跳步' : m.flyMode ? '粉框是可以飞到的格子' : picking ? '点当前队走过的格子选天' : opt.guide ? '按数字顺序走 · 弧线是跳步' : '点格子画路线 · 拖动平移 · 滚轮缩放');
  editBar(); spark(); redraw();
}
function ticks() { const n = D(); $('ticks').innerHTML = [1, ...Array.from({ length: Math.floor((n - 1) / 15) }, (_, i) => (i + 1) * 15), n].filter((d, i, a) => a.indexOf(d) === i && (d === n || n - d > 5)).map(d => `<span style="left:${(d - 1) * 100 / (n - 1)}%">D${d}</span>`).join(''); }

function wayList() {
  const L = m.teams.flatMap((t, i) => t ? t.ways.map((w, k) => ({ i, k, w })) : []), box = $('ways'); box.hidden = !L.length; if (!L.length) { box.innerHTML = ''; return; }
  const add = (w, f) => w.segs.reduce((a, s) => a + s[f], 0);
  box.innerHTML = `<div class="wh"><b>途径点</b><small>${m.enclosure ? '圈地中，不计入主路线' : '走到途径点会自动接上'}</small>${m.way != null ? '<button data-main>回到主路线</button>' : ''}</div>` + L.map(({ i, k, w }) => `<div class="wr t${i + 1}${i === m.active && k === m.way ? ' on' : ''}"><button data-w="${i},${k}" title="继续画这条途径路线">${dot(i)}${i + 1}队 (${sloc(w.origin)})<small>${w.segs.length ? `粮 ${signed(-add(w, 'food'))}　分 ${signed(add(w, 'award'))}　步 ${add(w, 'steps')}` : '还没画'}</small></button><button data-x="${i},${k}" aria-label="删除途径点" title="删除途径点和它后面的路线">${icon('close')}</button></div>`).join('');
}
$('ways').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || busy) return; live(); placing = picking = null; m.flyMode = false;
  if (b.dataset.main != null) { m.way = null; derive(); say('已回到主路线'); return render(); }
  const [i, k] = (b.dataset.w || b.dataset.x).split(',').map(Number), w = m.teams[i].ways[k];
  if (b.dataset.x) { if (w.segs.length) { const a = await ask('删除途径点', P(`删除 ${i + 1} 队途径点（${sloc(w.origin)}）和它后面的 ${w.segs.length} 笔路线？`), [['取消', false], ['删除', true, 1]]); if (!a.v) return; } m.setDay(day); return changed(m.removeWay(i, k).msg); }
  if (m.edit) return say('请先完成路径编辑', true); m.active = i; m.way = k; m.setDay(Math.max(day, w.segs.at(-1)?.day ?? 0)); changed(`继续画 ${i + 1} 队途径路线，从 (${sloc(m.wayPos())}) 接着点`); focusKey(m.wayPos());
});
tap('wayBtn', async () => {
  if (busy) return; live(); if (m.edit) return say('请先完成路径编辑', true); if (placing != null) { placing = null; say('已取消添加途径点'); return render(); }
  picking = null; m.flyMode = false; derive();
  const a = await ask('添加途径点', P('选择队伍，然后在地图上点一格作为新的起点。'), [...[0, 1, 2].map(i => [`${dot(i)}${i + 1}队${m.teams[i] ? '' : '（未建队）'}`, i]), ['取消', null]]);
  if (a.v == null) return render(); if (!m.teams[a.v]) { say(`${a.v + 1} 队还没建队`, true); return render(); } placing = a.v; say(`在地图上点一格，设为 ${a.v + 1} 队的途径点`); render();
});

/* ── 提示与对话框 ── */
function say(t, bad = false) { txt('status', t || ''); $('status').title = t || ''; $('status').classList.toggle('bad', !!bad); }
let closeCb = null;
function dialog(title, html, wide) { stop(); hideTip(); togglePop(false); txt('modalTitle', title); $('content').innerHTML = html; $('modal').classList.toggle('wide', !!wide); if (!$('modal').open) $('modal').showModal(); $('modal').scrollTop = 0; }
function ask(title, html, buttons) {
  return new Promise(res => {
    dialog(title, html + `<div class="btnrow">${buttons.map(([t, , go], i) => `<button data-b="${i}" class="${go ? 'go' : ''}">${t}</button>`).join('')}</div>`);
    let done = false; const fin = v => { if (done) return; done = true; closeCb = null; const get = {}; $('content').querySelectorAll('[name]').forEach(e => get[e.name] = e.value); if ($('modal').open) $('modal').close(); res({ v, get }); };
    closeCb = () => fin(null); $('content').querySelectorAll('[data-b]').forEach(b => b.onclick = () => fin(buttons[+b.dataset.b][1])); $('content').querySelector('.go')?.focus();
    $('content').onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { const g = buttons.find(b => b[2]); if (g) fin(g[1]); } };
  });
}
$('modal').addEventListener('close', () => closeCb?.());
tap('close', () => $('modal').close());
$('modal').addEventListener('click', e => { if (e.target === $('modal')) { const r = $('modal').getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) $('modal').close(); } });
const P = t => `<p>${t}</p>`;

/* ── 编辑操作 ── */
let saveTimer = 0;
function changed(msg, bad) {
  day = m.day; at = -1; ghost = null; toEnd = true; derive(); if (msg != null) say(msg, bad); render();
  clearTimeout(saveTimer); saveTimer = setTimeout(autosave, 400);
}
function autosave() { if (m.edit || m.enclosure) return; if (!store.set('auto', JSON.stringify({ save: m.toSave(), file: fileName, sig: savedSig }))) say('浏览器不允许自动保存，关闭页面前请手动保存', true); }
addEventListener('pagehide', autosave);
/* 鼠标点过的按钮不留焦点，否则空格会再按一次它 */
document.addEventListener('click', e => { if (e.detail) e.target.closest('.app button')?.blur(); });
const live = () => { stop(); if (at >= 0) at = -1; };
async function clickHex(h) {
  if (busy || h == null) return; live(); hideTip(); m.setDay(day);
  if (picking) { const ds = m.team.segs.filter(s => s.nodes.includes(h) || s.end === h).map(s => s.day); if (!ds.length) return say(`${m.active + 1} 队没有走过这一格`, true), render(); const d = ds.includes(day) ? day : ds[ds.length - 1]; picking.has(d) ? picking.delete(d) : picking.add(d); day = d; m.setDay(d); return render(); }
  if (placing != null) { const r = m.addWay(placing, h); if (!r.ok) return say(r.msg, true); placing = null; return changed(r.msg); }
  const inWay = m.way != null, r = inWay ? m.planWay(h) : m.plan(h); if (!r.plan) { say(r.msg, true); day = m.day; return render(); }
  busy = true;
  try {
    const ans = {}, at1 = h => `${nameOf(h)}（${sloc(h)}）`;
    for (const q of r.plan.asks) {
      if (q.type === 'portal') { const a = await ask('传送门 ' + q.tok, P(`走到 ${at1(q.h)}，要传送到另一端（${sloc(q.to)}）吗？`), [['取消这一笔', 'x'], ['留在这里', false], ['传送', true, 1]]); if (a.v == null || a.v === 'x') return say('已取消'); ans.portal = a.v; }
      else { const a = await ask(q.type === 'settle' ? '占领试探地块' : '蹭步确认', q.type === 'settle' ? P(`占领脚下的 ${at1(q.h)}？用 1 步，粮草 ${signed(-q.food)}，积分 +${q.award}。`) : q.type === 'peek' ? P(`第一天已经占了 1 个商人，${at1(q.h)} 只能蹭上去：扣移动粮 ${q.food}，不耗步数。`) + P('第一天内不能离开；第二天及以后离开时，按蹭步结算占领。') : P(`${m.active + 1} 队今天步数已用完，下一步到 ${at1(q.h)} 是蹭步：先付移动粮 ${q.food}，离开时再结算占领。`), [['取消', false], [q.type === 'settle' ? '占领' : '蹭步', true, 1]]); if (!a.v) return say('已取消'); }
    }
    const was = m.day, o = inWay ? m.commitWay(r.plan, ans) : m.commit(r.plan, ans); changed(o.msg, o.warn); if (r.plan.kind === 'fly' || ans.portal) focusKey(m.way != null ? m.wayPos() : m.pos());
    if (o.alert) await ask('编辑被撤回', P(esc(o.msg)), [['知道了', true, 1]]);
  } catch (e) { console.error(e); say('出错：' + e.message, true); } finally { busy = false; }
}
async function pickTeam(i) {
  if (busy) return; live(); m.setDay(day);
  if (!m.teams[i]) { const a = await ask(`建立 ${i + 1} 队`, P(`在 ${m.active + 1} 队现在的位置（${sloc(m.pos())}）建立 ${i + 1} 队，从${dayStr(day)}开始行动？`), [['取消', false], ['建队', true, 1]]); if (!a.v) return; }
  else if (m.active === i && m.way != null) { m.way = null; placing = null; derive(); say(`已回到 ${i + 1} 队主路线`); return render(); }
  else if (m.active === i) { m.teamNextDay(i); day = m.day; derive(); say(`${i + 1} 队：跳到第 ${day} 天，三队共用余粮 ${fmt(m.food)}`); render(); return focusKey(m.pos()); }
  picking = placing = null; const r = m.selectTeam(i); m.flyMode = false; changed(r.msg); focusKey(m.pos());
}
async function undo() {
  if (busy) return; live();
  if (m.way == null && !m.team.segs.length && !m.team.ways.length && m.active > 0) { const i = m.active, a = await ask(`撤掉 ${i + 1} 队`, P(`${i + 1} 队还没有行动，要撤掉这支队伍吗？`), [['取消', false], ['撤掉', true, 1]]); if (!a.v) return; m.teams[i] = null; m.active = 0; m.rebuildShared(); m.rebuildRecords(); return changed(`已撤掉 ${i + 1} 队`); }
  m.setDay(day); m.flyMode = false; const r = m.undo(); changed(r.msg);
}
function goDay(d, keepAt) { if (busy) return; if (!keepAt) at = -1; m.setDay(d); day = m.day; if (opt.guide ? fitMode !== 'all' && rows().L.length : fitMode === 'day') focusDay(); if (opt.guide) say(`按图施工：${dayStr(day)}（${dateOf(day)}），${guideSay()}`); render(); }
tap('undo', undo);
tap('flyBtn', () => { if (busy) return; live(); if (m.way != null) return say('途径路线里不能用飞雷神，先回到主路线', true); m.flyMode = !m.flyMode && m.fly > 0; picking = placing = null; derive(); say(m.flyMode ? '选择飞雷神目的地（粉框），再点一次“飞雷神”取消' : '已取消飞雷神'); render(); });
tap('enc', async () => {
  if (busy) return; live(); m.setDay(day); picking = placing = null;
  if (m.enclosure) { const r = m.finishEnclosure(); m.setDay(day); return changed(r.msg, r.warn); }
  const r = m.startEnclosure(); say(r.msg + (m.enclosure && m.live.some(t => t.ways.length) ? '；途径路线暂不计入' : ''), !m.enclosure); derive(); render();
});
tap('edit', async () => {
  if (busy) return; live(); if (m.enclosure) return say('请先退出圈地模式', true); m.flyMode = false; m.way = placing = null;
  if (m.edit) { const r = m.tryFinishEdit(); if (r) { changed(r.msg, r.warn); if (r.alert) await ask('编辑被撤回', P(esc(r.msg)), [['知道了', true, 1]]); } else say(`还没接上：当前队尾要走到 (${sloc(m.edit.anchor)})。不想改了就点“取消编辑”`, true); return; }
  if (picking) { picking = null; derive(); say('已退出路径编辑'); return render(); }
  const l = m.lastDay(); if (l == null) return say(`${m.active + 1} 队还没有路线`, true);
  if (!m.team.segs.some(s => s.day === day)) { day = l; m.setDay(l); } picking = new Set([day]); derive(); say(`选要重画的天数：点 ${m.active + 1} 队走过的格子，或直接填起止天`); render();
});
function editBar() {
  const b = $('editbar'), k = picking ? 'p' + [...picking].sort() + m.active : m.edit ? 'e' + m.edit.anchor : ''; if (b.dataset.k === k) return; b.dataset.k = k; b.hidden = !k; if (!k) return;
  if (picking) {
    const a = picking.size ? Math.min(...picking) : day, z0 = picking.size ? Math.max(...picking) : day;
    b.innerHTML = `<span>重画 ${m.active + 1} 队 第 <input id="ea" type="number" min="1" max="${D()}" value="${a}" aria-label="起始天"> 到 <input id="ez" type="number" min="1" max="${D()}" value="${z0}" aria-label="结束天"> 天</span><button class="go" id="ego">删除并重画</button><button id="ex">取消</button>`;
    $('ego').onclick = () => { const r = m.beginEdit(+$('ea').value || a, +$('ez').value || z0); if (!m.edit) return say(r.msg, true); picking = null; changed(r.msg); focusKey(m.pos()); }; $('ex').onclick = () => { picking = null; derive(); say(''); render(); };
  } else { b.innerHTML = `<span>${m.edit.anchor == null ? '画一笔即完成编辑' : `重画中：接到黄框 (${sloc(m.edit.anchor)}) 即完成`}</span><button id="ex">取消编辑</button>`; $('ex').onclick = () => { const r = m.cancelEdit(); changed(r.msg); }; }
}
tap('resetAll', async () => { if (busy) return; const a = await ask('重置', P('清空三队的全部路线，回到第 1 天？这一步不能撤销，需要的话请先保存。'), [['取消', false], ['全部清空', true, 1]]); if (!a.v) return; m.reset(); picking = placing = null; fileName = savedSig = null; changed('已重置三队路线'); fit(); });

/* ── 文件 ── */
async function download(blob, name, desc, ext) {
  if (window.showSaveFilePicker) try { const f = await showSaveFilePicker({ suggestedName: name, types: [{ description: desc, accept: { [blob.type.split(';')[0]]: ['.' + ext] } }] }), w = await f.createWritable(); await w.write(blob); await w.close(); return f.name; } catch (e) { if (e.name === 'AbortError') return null; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); return name;
}
tap('save', async () => {
  if (busy) return; if (m.edit) return say('路径编辑还没完成，先接上或取消编辑再保存', true); live();
  const a = await ask('保存路线', P('选择要保存的范围。存档格式与原版相同，两边可以互相读取。'), [['取消', null], [`只到第 ${day} 天`, 'day'], ['全部路线', 'all', 1]]); if (!a.v) return;
  m.setDay(day); const part = a.v === 'day', s = JSON.stringify(m.toSave(part ? day : null)), n = await download(new Blob([s], { type: 'application/json' }), part ? `game_save_day${day}.json` : fileName || 'game_save.json', '路线存档', 'json');
  if (!n) return say('没有保存'); fileName = n; savedSig = part ? null : m.signature(); changed(`已保存${part ? `到第 ${day} 天的路线` : '全部路线'}：${n}`);
});
async function readFile(f) {
  if (!f || busy) return; const old = m.toSave(), keepName = [fileName, savedSig];
  try {
    if (f.size > 40e6) throw new Error('文件太大'); const d = JSON.parse(await f.text());
    if (d['图块数据']) throw new Error('这是地图文件，本模拟器只用 S26 地图');
    const r = m.load(d); picking = placing = null; fileName = f.name; savedSig = m.signature(); changed(`已读取 ${f.name}：第 ${m.day} 天，总分 ${fmt(m.totalReward)}` + (r.over ? `。注意：有路线在第 ${D()} 天前放不下，压在了最后一天` : ''), r.over); opt.guide ? guideToday() : fit();
  } catch (e) { try { m.load(old); } catch {} [fileName, savedSig] = keepName; changed('读取失败：' + (e instanceof SyntaxError ? '文件不是有效的 JSON' : e.message), true); }
}
tap('load', () => { $('pick').value = ''; $('pick').click(); }); 
$('pick').onchange = e => readFile(e.target.files[0]);
addEventListener('dragover', e => { e.preventDefault(); $('app').classList.add('drop'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) $('app').classList.remove('drop'); });
addEventListener('drop', e => { e.preventDefault(); $('app').classList.remove('drop'); readFile(e.dataTransfer.files[0]); });
const wayCount = () => m.live.reduce((a, t) => a + t.ways.filter(w => w.segs.length).length, 0);
async function exportXlsx() {
  if (busy) return; if (m.edit || m.enclosure) return say('先完成路径编辑或退出圈地，再导出表', true); live(); busy = true; say('正在导出分表…'); await new Promise(r => setTimeout(r, 30));
  try { const b = await buildWorkbook(wayCount() ? m.mainOnly() : m, b64('tpldata'), async d => { say(`正在导出分表… ${d === '公式' ? '计算结果' : d + ' / ' + D()}`); await new Promise(r => setTimeout(r)); }); const n = await download(b, 'S26_分表2.0.xlsx', '分表', 'xlsx'); say(n ? `已导出 ${n}` + (wayCount() ? `（只含主路线，${wayCount()} 条途径路线没接上，未计入）` : '') : '没有保存'); } catch (e) { console.error(e); say('导出失败：' + e.message, true); } finally { busy = false; }
}
tap('xlsx', exportXlsx);

/* ── 全局统计 ── */
async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch { const a = document.createElement('textarea'); a.value = t; $('content').append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } }
tap('stat', () => {
  const S = globalStats(wayCount() ? m.mainOnly() : m), gc = k => k === 'before' || k === 'after' ? 'g1' : 'g2', K = S.keys, sn = (f, plain) => K.map(k => S.snaps[k] ? (plain ? S.snaps[k][f] : fmt(S.snaps[k][f])) : plain ? '' : '-');
  const cell = (k, v) => `<td class="${gc(k)}">${v}</td>`, jr = S.jumps.map((j, i) => [`${i + 1}队`, j.before, j.after, j.before + j.after]);
  const span = S.starts.slice(0, S.maxStage).map((d, i) => `帐篷${i + 1}阶段 第${d}${S.starts[i + 1] ? '–' + (S.starts[i + 1] - 1) + '天' : '天起'}`).join('，');
  dialog('全局统计', `${wayCount() ? P(`有 ${wayCount()} 条途径路线还没接上，这里只统计主路线。`) : ''}<div class="scrollx"><table class="gt"><thead><tr><th>地块</th><th>地形</th><th>总数</th><th>已占领</th><th>剩余</th>${K.map(k => `<th class="${gc(k)}">${S.label[k]}</th>`).join('')}</tr></thead><tbody>${S.list.map(r => `<tr><td><b>${LAND[r.tok] || r.tok}</b></td><td><span class="sw" style="background:${r.style.face}"></span></td><td>${r.total}</td><td>${r.taken}</td><td>${r.total - r.taken}</td>${K.map(k => cell(k, r[k])).join('')}</tr>`).join('')}</tbody>
   <tfoot><tr><td>合计</td><td></td><td>${S.tot.total}</td><td>${S.tot.taken}</td><td>${S.tot.total - S.tot.taken}</td>${K.map(k => cell(k, S.tot[k])).join('')}</tr><tr><td colspan="5">阶段末余粮</td>${sn('food').map((v, i) => cell(K[i], v)).join('')}</tr><tr><td colspan="5">阶段末累计积分</td>${sn('score').map((v, i) => cell(K[i], v)).join('')}</tr><tr><td colspan="5">阶段截至</td>${K.map(k => cell(k, S.snaps[k] ? 'D' + S.snaps[k].day : '-')).join('')}</tr></tfoot></table></div>
   <h3>跳步汇总</h3><div class="scrollx" style="max-width:460px"><table class="gt"><thead><tr><th>队伍</th><th>八卦前跳步</th><th>八卦后跳步</th><th>合计</th></tr></thead><tbody>${jr.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
   ${P('首次占传送门算 5 跳，重复经过算 1 跳，飞雷神到传送门算 0 跳。')}${P(`八卦前后以拿下第 ${map.G.size} 个八卦那一步为界，八卦前的余粮和积分也算到那一步；其余阶段算到当天结束。${span}，拿到最后一个帐篷之后为圈地阶段。`)}<div class="btnrow"><button id="cp" class="go">复制到 Excel</button></div>`, true);
  tap('cp', async () => { const T = [['地块', '总数', '已占领', '剩余', ...K.map(k => S.label[k])], ...S.list.map(r => [LAND[r.tok] || r.tok, r.total, r.taken, r.total - r.taken, ...K.map(k => r[k])]), ['阶段末 余粮', '', '', '', ...sn('food', 1)], ['阶段末 累计积分', '', '', '', ...sn('score', 1)], [], ['跳步汇总（首传送门=5跳，重复传送=1跳，飞雷神到传送=0跳）'], ['队伍', '八卦前跳步', '八卦后跳步', '合计'], ...jr]; txt('cp', await copyText(T.map(r => r.join('\t')).join('\n')) ? '已复制' : '复制失败'); });
});

/* ── 截图：地图 + 当天信息，不含按钮 ── */
function snapshotCanvas() {
  const k = Math.max(2, ratio), side = 300, c = document.createElement('canvas'), mapC = document.createElement('canvas'); mapC.width = Math.round(W * k); mapC.height = Math.round(H * k); paint(mapC.getContext('2d'), W, H, k);
  c.width = Math.round((W + side) * k); c.height = Math.round(H * k); const x = c.getContext('2d'); x.fillStyle = '#121e2e'; x.fillRect(0, 0, c.width, c.height); x.drawImage(mapC, 0, 0); x.setTransform(k, 0, 0, k, W * k, 0);
  const T = (t, px, py, s, col = '#eff5ff', w = 600, al = 'left') => { x.font = `${w} ${s}px ${FONT}`; x.textAlign = al; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(t, px, py); }, r = m.rec[day - 1];
  T(dayStr(day), 18, 30, 24, '#fff', 700); T(`${dateOf(day)} · 帐篷${tentStage(day)}阶段`, 18, 56, 13, '#92a7be', 500); T('余粮', 18, 88, 13, '#92a7be'); T(fmt(m.enclosure ? m.foodLeft() : r.food), 60, 88, 19); T('总分', 150, 88, 13, '#92a7be'); T(fmt(m.scoreAt(day)), 192, 88, 19, '#ffd18a');
  m.teams.forEach((t, i) => { if (!t) return; x.fillStyle = teamColor(i); x.strokeStyle = '#fff'; x.beginPath(); x.roundRect(18 + i * 90, 112, 12, 12, 3); x.fill(); x.stroke(); T(`${i + 1}队 余${m.stepsOn(i, day)}`, 35 + i * 90, 118, 13); });
  const { L } = rows(), top = 146, lh = 20, per = Math.max(1, Math.floor((H - top - 14) / lh)), max = per; L.slice(0, L.length > max ? max - 1 : max).forEach((r, i) => { const y = top + i * lh, h = r.hs[0], f = map.ter[h].face; T(`${r.team + 1}·${seq(r)}`, 18, y, 11, ['#e8eef7', '#ff8080', '#87cefa'][r.team], 650); if (r.kind !== 'jump') { x.fillStyle = f === 'none' ? '#2c5' : f; x.fillRect(56, y - 5, 12, 10); } T(rowTitle(r), 75, y, 12, '#e1ebf6', 500); T(r.award ? signed(r.award) : '', 232, y, 11.5, '#7fe1c1', 500, 'right'); T(r.food ? signed(-r.food) : '', 284, y, 11.5, '#b8c9dc', 500, 'right'); });
  if (L.length > max) T(`… 还有 ${L.length - max + 1} 条`, 75, top + (max - 1) * lh, 12, '#92a7be', 500); return c;
}
tap('shot', async () => {
  live(); hideTip(); render(); const c = snapshotCanvas(), blob = new Promise(r => c.toBlob(r, 'image/png'));
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); say('截图已复制到剪贴板'); } catch { const n = await download(await blob, `远征_第${day}天.png`, '截图', 'png'); say(n ? '浏览器不允许写剪贴板，截图已保存为 ' + n : '没有保存截图'); }
});

/* ── 悬停 ── */
let hoverTimer = 0;
function hideTip() { clearTimeout(hoverTimer); if (hot != null || ghost) { hot = null; ghost = null; redraw(); } $('tip').hidden = true; }
function hover(x, y) {
  const h = hit(x, y), tip = $('tip'); if (h == null) return hideTip();
  if (h !== hot || tip.hidden) {
    hot = h; ghost = null; redraw(); const o = owner.get(h), ter = map.ter[h], all8 = m.allG(), f = map.food(h, day), ch = f < 0 ? f : m.isTent(h) ? f : m.gCut(f, all8), mv = m.gCut(50, all8);
    let s = `<b>${nameOf(h)}</b><small>${loc(h)}</small>`; const own = m.taken.has(h);
    const wt = m.teams.findIndex(t => t?.ways.some(w => w.origin === h)); if (wt >= 0) s += `<div class="ttag t${wt + 1}">${wt + 1} 队途径点</div>`;
    if (o?.origin) s += '<small>出发位置</small>'; else if (o) s += `<div class="ttag t${o.team + 1}">${dayStr(o.day)}　${o.team + 1} 队占领</div>`;
    if (!own) s += `<small>粮草 ${signed(-(mv + ch))}　积分 +${ter.award ?? 0}${m.isTent(h) ? '　返 1 步' : ''}</small>`; else s += `<small>已占，经过 ${m.gCut(10, all8)} 粮</small>`;
    tip.innerHTML = s; tip.hidden = false; clearTimeout(hoverTimer);
    const from = m.way != null ? m.wayPos() : m.pos(); if (opt.preview && !busy && !picking && placing == null && at < 0 && h !== from) hoverTimer = setTimeout(() => {
      m.setDay(day); const r = m.way != null ? m.planWay(h) : m.plan(h), e = r.plan?.seg || r.seg; day = m.day;
      if (e && !e.fly) { ghost = { path: [from, ...e.nodes] }; tip.innerHTML += `<small class="tip2">${m.active + 1} 队走 ${e.nodes.length} 格：粮 ${signed(-e.food)}　分 +${e.award}　步 ${e.steps}${r.plan ? '' : '<br>' + esc(r.msg.split('：')[0])}</small>`; redraw(); place(x, y); }
      else if (e) { tip.innerHTML += `<small class="tip2">飞雷神到这里</small>`; place(x, y); }
    }, 90);
  }
  place(x, y);
}
function place(x, y) { const t = $('tip'), a = t.offsetWidth, b = t.offsetHeight; t.style.left = cap(x + 17 + a > W ? x - a - 15 : x + 17, 4, W - a - 4) + 'px'; t.style.top = cap(y + 18 + b > H ? y - b - 12 : y + 18, 4, H - b - 4) + 'px'; }

/* ── 指针：左键点格画线，左/右键拖动平移 ── */
const local = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
let fingers = new Map(), drag = null, pinch = null;
const dual = () => { const [a, b] = [...fingers.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) }; };
cv.addEventListener('wheel', e => { e.preventDefault(); hideTip(); zoom(Math.exp(cap(-e.deltaY * (e.deltaMode === 1 ? .045 : .0023), -.32, .32)), ...local(e)); }, { passive: false });
cv.oncontextmenu = e => e.preventDefault();
cv.onpointerdown = e => { if (e.button !== 0 && e.button !== 2) return; togglePop(false); cv.setPointerCapture(e.pointerId); const [x, y] = local(e); fingers.set(e.pointerId, [x, y]); if (fingers.size === 1) drag = { x, y, cx, cy, moved: false, b: e.button }; else { drag = null; pinch = dual(); } };
cv.onpointermove = e => {
  const [x, y] = local(e); if (!fingers.has(e.pointerId)) { if (e.pointerType === 'mouse' && !fingers.size && !playing && $('pop').hidden) hover(x, y); return; }
  fingers.set(e.pointerId, [x, y]);
  if (fingers.size === 2) { const q = dual(); if (pinch?.d > 0) { const [a, b] = invert(pinch.x, pinch.y); zoom(q.d / pinch.d, q.x, q.y); cx = a - (q.x - W / 2) / z; cy = b - (q.y - H / 2) / z; keep(); redraw(); } pinch = q; return; }
  if (!drag) return; if (Math.hypot(x - drag.x, y - drag.y) > (e.pointerType === 'mouse' ? 4 : 9)) { if (!drag.moved) hideTip(); drag.moved = true; }
  if (drag.moved) { cx = drag.cx + (drag.x - x) / z; cy = drag.cy + (drag.y - y) / z; fitMode = 'free'; keep(); syncFit(); redraw(); }
};
cv.onpointerup = e => { const [x, y] = local(e), d = drag; fingers.delete(e.pointerId); drag = pinch = null; if (d && !d.moved && d.b === 0) { const h = hit(x, y); if (h != null) clickHex(h); } };
cv.onpointercancel = e => { fingers.delete(e.pointerId); drag = pinch = null; };
cv.onpointerleave = () => { if (!fingers.size) hideTip(); };

/* ── 回放 ── */
let playing = false, timer = 0;
function nextStep(sg) {
  const ok = r => !onlyTeam || r.team === m.active; let d = day, i = at < 0 ? (sg > 0 ? rows(d).L.length : rows(d).L.length) : at;
  for (; d >= 1 && d <= D(); d += sg, i = sg > 0 ? -1 : d >= 1 ? rows(d).L.length : 0) { const L = rows(d).L; for (let k = i + sg; k >= 0 && k < L.length; k += sg) if (ok(L[k])) return [d, k]; } return null;
}
function goStep(p) { m.setDay(p[0]); day = m.day; at = p[1]; if (opt.guide) say(`按图施工：${dayStr(day)}（${dateOf(day)}），${guideSay()}`); if (fitMode !== 'all') focusKey(rows().L[at].hs[0]); render(); }
function step(sg) { if (busy) return; const p = nextStep(sg); p ? goStep(p) : stop(); }
const btnPlay = () => { $('play').innerHTML = icon(playing ? 'pause' : 'play') + `<span>${playing ? '暂停' : '播放'}</span>`; };
function stop() { clearTimeout(timer); if (playing) { playing = false; btnPlay(); } }
const schedule = () => { clearTimeout(timer); if (playing) timer = setTimeout(tickPlay, ($('unit').value === 'day' ? 1000 : 600) / +$('speed').value); };
function tickPlay() { if (!playing) return; if ($('unit').value === 'day') { if (day >= D()) return stop(); goDay(day + 1); } else { const p = nextStep(1); if (!p) return stop(); goStep(p); } schedule(); }
function play() {
  if (playing) return stop(); if (busy || m.edit || m.enclosure) return say('先完成路径编辑或退出圈地，再播放', true); hideTip(); togglePop(false); if (opt.future) { opt.future = false; say('播放时已关闭“显示未来”'); }
  if ($('unit').value === 'day') { if (day >= D()) goDay(1); else { at = -1; render(); } } else if (at < 0) { let d = day >= D() ? 1 : day; while (d <= D() && !rows(d).L.length) d++; if (d > D()) return; goStep([d, 0]); } playing = true; btnPlay(); schedule();
}

/* ── 其他按钮 ── */
function togglePop(v) { $('pop').hidden = !v; $('more').setAttribute('aria-expanded', v); if (v) hideTip(); }
function setHeight(p) { const o = dy; opt.squeeze = p; dy = Math.sqrt(3) * p / 100; cy *= dy / o; $('height').value = p; txt('hval', p + '%'); toggle('flat', p === 60); toggle('regular', p === 100); saveOpt(); resize(); }
function loadPhoto() { if (photoImg) return; const i = new Image(); i.onload = () => { photoImg = i; redraw(); }; i.src = 'data:image/webp;base64,' + $('photodata').textContent.trim(); }
for (const k of ['future', 'links', 'buffs', 'photo']) tap(k, () => { opt[k] = !opt[k]; if (k === 'photo' && opt.photo) loadPhoto(); saveOpt(); render(); });
for (const k of ['tint', 'coords', 'dates', 'glyphs', 'preview']) { $(k).checked = opt[k]; $(k).onchange = e => { opt[k] = e.target.checked; saveOpt(); redraw(); }; }
$('height').oninput = e => setHeight(+e.target.value); tap('flat', () => setHeight(60)); tap('regular', () => setHeight(100));
tap('more', () => togglePop($('pop').hidden)); document.addEventListener('pointerdown', e => { if (!$('pop').hidden && !e.target.closest('#pop,#more')) togglePop(false); });
/* 北京时间（UTC+8）的今天是赛季第几天 */
const beijingDay = (now = Date.now()) => { const [y, mo, d] = map.start.split('-').map(Number); return Math.floor((now + 288e5) / 864e5) - Date.UTC(y, mo - 1, d) / 864e5 + 1; };
function goToday() {
  if (busy) return; stop(); const n = beijingDay(), t = new Date(Date.now() + 288e5), date = `${t.getUTCMonth() + 1}/${t.getUTCDate()}`;
  goDay(cap(n, 1, D())); if (rows().L.length) focusDay();
  say(n < 1 ? `北京时间今天 ${date}，赛季还没开始，已跳到第 1 天` : n > D() ? `北京时间今天 ${date}，赛季已结束，已跳到第 ${D()} 天` : `北京时间今天 ${date}，赛季第 ${n} 天` + (rows().L.length ? '' : '，这天还没有路线'));
}
/* 按图施工：翻到北京时间今天；不在赛季内或还没画路线时停在当前日期 */
function guideToday() {
  const n = beijingDay(), ok = n >= 1 && n <= D() && m.live.some(t => t.segs.length); stop(); at = -1; realDay = n; if (ok) { m.setDay(n); day = m.day; }
  if (rows().L.length) focusDay(); else fit(); render(); return ok ? `北京时间今天 ${dateOf(day)}，赛季第 ${day} 天` : `停在${dayStr(day)}`;
}
const guideSay = () => { const n = guideOf().nums.length; return !rows().L.length ? '没有行动' : n > 1 ? `按 1–${n} 的顺序走` : n ? '只走 1 步' : '只有跳步或飞雷神'; };
let realDay = null;
tap('guide', () => { if (busy) return; opt.guide = !opt.guide; saveOpt(); if (!opt.guide) { say('已退出按图施工'); return render(); } const t = guideToday(); say(`按图施工：${t}，${guideSay()}`); });
/* 页面开着跨过零点时自动翻到新的一天；手动翻到别的日子不会被拉回来 */
const rollDay = () => { const n = beijingDay(); if (n === realDay) return; if (!opt.guide) { realDay = n; return; } if (busy || playing || m.edit || m.enclosure || picking || placing != null || $('modal').open) return; say(`按图施工：${guideToday()}，${guideSay()}`); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) rollDay(); }); setInterval(rollDay, 30000);
tap('today', goToday); tap('fit', fit); tap('zreset', fit); tap('fitDay', focusDay); tap('plus', () => zoom(1.35)); tap('minus', () => zoom(1 / 1.35));
/* 操作按钮放右侧栏底部；侧栏看不到或在地图下面时，放回地图上方 */
const toolsEl = document.querySelector('.tools'), narrow = matchMedia('(max-width:950px)');
function placeTools() { const up = narrow.matches || $('app').classList.contains('expanded'), to = up ? $('stage') : $('side'); if (toolsEl.parentElement === to) return; up ? to.insertBefore(toolsEl, view) : to.append(toolsEl); }
narrow.addEventListener('change', placeTools);
function expand() { const y = $('app').classList.toggle('expanded'); toggle('expand', y); placeTools(); $('expand').innerHTML = icon(y ? 'shrink' : 'expand'); }
tap('expand', expand);
function dayPicker() { const k = [m.gCompleteDay(), m.tentsCompleteDay()]; dialog('选择日期', `<div class="dpick">${m.rec.map(d => `<button data-day="${d.day}" class="${d.day === day ? 'on ' : ''}${k.includes(d.day) ? 'keyday' : ''}" title="${dateOf(d.day)} · 得分 ${fmt(d.award)} · 余粮 ${fmt(d.food)}">${d.day}</button>`).join('')}</div>${P(`当前第 ${day} 天（${dateOf(day)}，帐篷${tentStage(day)}阶段）。金框是八卦、帐篷集齐的日子。`)}`); $('content').onclick = e => { const b = e.target.closest('[data-day]'); if (b) { $('content').onclick = null; $('modal').close(); goDay(+b.dataset.day); } }; }
tap('calendar', dayPicker); tap('cal2', dayPicker);
function help() {
  const G = (a) => `<div class="guide">${a.map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('')}</div>`, seen = new Set(map.tok.filter(t => t !== '0'));
  dialog('图例与快捷键', '<h3>地块</h3><div class="swatches">' + ['1', '2', '3', '4', '5', '6', 'M', 'T', 'g', 'G', 'b', 'B', 'L', 'T2', 'T4', 'P1'].filter(t => seen.has(t)).map(t => { const i = map.info[t]; return `<span><i class="sw" style="background:${i.face}"></i>${LAND[t] || (t === 'P1' ? '传送门' : t)}</span>`; }).join('') + '</div>' + P('红边是塔、增益塔和大卦；塔与同级地同色。坐标是“行,列”，和原版一致。')
    + '<h3>画路线</h3>' + G([['点格子', '当前队伍自动寻路走过去，一笔最多 18 格'], ['点脚下', '占领还没结算的蹭步格'], ['跳步', '细的浅色弧线；当天的路线带黄边，跨天的第一步是虚线'], ['按图施工', '看图模式：翻到今天，换日期时跟着变。数字是当天三队合在一起的先后顺序，连续跳步画成一段弧线并写跳数，箭头落在跳完要占的目标格上，飞雷神是粉色弧线，中间写“飞”，箭头指向落点；菱形是各队当天的出发位置，其他天的路线变淡'], ['途径点', '选队伍后点一格作为新起点，接着点哪格占哪格，隔着的格子自动跳步；主路线走到途径点就自动接上。圈地时先不计入，接上后才并进来'], ['拖动', '左键或右键拖动平移，滚轮或双指缩放'], ['自动保存', '每次改动都记在这个浏览器里，下次打开会恢复；换浏览器请用存档文件']])
    + '<h3>快捷键</h3>' + G([['1 / 2 / 3', '切换队伍；还没建的队会在当前位置建队；再按一次跳到该队下一天'], ['Q / E 或 ← / →', '前一天 / 后一天'], ['Shift + ← / →', '上一步 / 下一步'], ['Ctrl + Z', '撤销当前队伍的上一笔'], ['X', '导出分表'], ['空格', '播放 / 暂停'], ['F / D / T / M', '全图 / 定位当日 / 定位今日（北京时间） / 展开地图'], ['Esc', '取消飞雷神或选择']]));
}
tap('mapHelp', help);
tap('floatPic', () => dialog('图片', `<img alt="" style="width:100%;display:block;border-radius:10px" src="${$('floatPic').firstElementChild.src}">`));
all('.squad,.leg').forEach(b => b.onclick = () => pickTeam(+b.dataset.team - 1));
tap('all', () => { onlyTeam = !onlyTeam; at = -1; render(); });
tap('list', e => { const b = e.target.closest('[data-i]'); if (b && !busy) { stop(); const i = +b.dataset.i; at = at === i ? -1 : i; if (at >= 0) focusKey(rows().L[at].hs[0]); render(); } });
tap('quick', e => { const b = e.target.closest('[data-go]'); if (b) { stop(); goDay(+b.dataset.go); } });
tap('mG', () => { stop(); goDay(m.gCompleteDay()); }); tap('mT', () => { stop(); goDay(m.tentsCompleteDay()); });
tap('prev', () => { stop(); goDay(day - 1); }); tap('next', () => { stop(); goDay(day + 1); }); tap('stepPrev', () => { stop(); step(-1); }); tap('stepNext', () => { stop(); step(1); }); tap('endDay', () => { stop(); goDay(day); }); tap('play', play);
$('speed').onchange = schedule; $('unit').onchange = stop; $('slider').oninput = e => { stop(); goDay(+e.target.value); };
$('slider').onpointermove = e => { const r = $('slider').getBoundingClientRect(), x = e.clientX - r.left, n = cap(Math.round((x - 12) / (r.width - 24) * (D() - 1)) + 1, 1, D()), d = m.rec[n - 1], t = $('timeTip'); t.hidden = false; t.textContent = `${dayStr(n)}　得分 ${signed(d.award)}　余粮 ${fmt(d.food)}`; t.style.left = cap(x - t.offsetWidth / 2, 0, r.width - t.offsetWidth) + 'px'; };
$('slider').onpointerleave = $('slider').onpointerup = () => $('timeTip').hidden = true;
document.addEventListener('keydown', e => {
  if ($('modal').open || e.altKey) return; const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey)) { if (k === 'z' && e.target.tagName !== 'INPUT') { e.preventDefault(); undo(); } return; }
  if (e.key === 'Escape') { stop(); if (!$('pop').hidden) return togglePop(false); if (m.flyMode) { m.flyMode = false; derive(); say('已取消飞雷神'); return render(); } if (placing != null) { placing = null; say('已取消添加途径点'); return render(); } if (picking) { picking = null; say(''); return render(); } if (m.way != null) { m.way = null; derive(); say('已回到主路线'); return render(); } if (at >= 0) { at = -1; return render(); } if ($('app').classList.contains('expanded')) return expand(); return fit(); }
  if (e.target.tagName === 'SELECT' || (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox' && e.target.id !== 'slider')) return;
  if ('123'.includes(k) && k) return e.repeat || pickTeam(+k - 1);
  if (k === 'arrowleft' || k === 'arrowright') { e.preventDefault(); stop(); const s = k === 'arrowleft' ? -1 : 1; return e.shiftKey ? step(s) : goDay(day + s); }
  if (k === 'q') { stop(); goDay(day - 1); } else if (k === 'e') { stop(); goDay(day + 1); } else if (k === 'x') exportXlsx(); else if (e.code === 'Space') { if (e.target.tagName !== 'BUTTON' || e.target.id === 'play') { e.preventDefault(); play(); } } else if (k === 'f') fit(); else if (k === 'd') focusDay(); else if (k === 't') goToday(); else if (k === 'm') expand(); else if (k === '+' || k === '=') zoom(1.25); else if (k === '-') zoom(.8);
});

/* ── 启动 ── */
function boot() { landCells = map.tok.map((_, h) => h).filter(h => map.pass(h)); at = -1; picking = placing = null; day = m.day; ticks(); derive(); }
openMap();
/* 旧版导入过别的地图：那份自动存档不属于 S26，挪到一边，不载入 */
if (store.get('map')) { store.set('auto.other', store.get('auto')); store.set('auto', null); store.set('map', null); }
let hello = '点格子开始画 1 队的路线，或点“读取”打开存档';
try { const a = JSON.parse(store.get('auto') || 'null'); if (a) { m.load(a.save); fileName = a.file; savedSig = a.sig; if (m.live.some(t => t.segs.length)) hello = '已恢复上次的路线'; } } catch (e) { console.warn(e); m.reset(); }
placeTools(); if (opt.photo) loadPhoto(); boot(); setHeight(opt.squeeze); say(hello); render(); realDay = beijingDay(); if (opt.guide) guideToday(); new ResizeObserver(resize).observe(view); new ResizeObserver(spark).observe(sq);

