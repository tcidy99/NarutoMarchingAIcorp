'use strict';
const assert = require('node:assert/strict');
const {engine} = require('../../verify.cjs');
const {M, March} = engine();

function load(save) {
  const m = new March(M);
  assert(!m.load(save).over);
  return m;
}

// The windows exclude portals, buff activations and cells other walks rely on.
// Captures are exchanged within the same team. The number of moves per day stays fixed.
function compact(input, save, widths, stride, firstDay = 22, lastDay = 81) {
  const m = load(save);

  const owned = new Set([M.origin]), jumps = new Set(), good = new Set();
  for (let r of input) {
    const [d, t, k, h] = r;
    if (k===2 || k===3) continue;
    if (owned.has(h)) {
      jumps.add(h);
      continue;
    }
    owned.add(h);
    if (M.pair.has(h)) owned.add(M.pair.get(h));
    if (!(t===2 && d>=83) && k===0 && /^(?:[1-6]|T[2-6]|M)$/.test(M.tok[h])) good.add(r);
  }
  const slack = m.rec.map(x => x.food);
  const cost = h => 40+M.ter[h].food*.8;
  // Only exact point-to-point paths in the simulator can form a single click.
  const memoPath = new Map();
  function astar(h, x) {
    const key = h*3600+x;
    if (!memoPath.has(key)) memoPath.set(key, M.astar(h, x).slice(1));
    return memoPath.get(key);
  }

  function search(seq, lo, hi, pre) {
    const q = seq.slice(lo, hi), n = q.length;
    const first = pre, orig = q.map(r => r[3]);
    const index = new Map(orig.map((h, i) => [h, i]));
    const all = (1 << n)-1, last = 1<<(n-1), changes = [0], limits = [];
    let budget = 0;
    for (let i = 0; i<n; i++) {
      budget+=cost(orig[i]);
      if (i===n-1 || q[i][0]!==q[i+1][0]) {
        const stop = i+1<n ? q[i+1][0]-1 : q[i][0];
        limits[i+1] = budget + Math.min(...slack.slice(q[i][0]-1, stop));
        changes.push(i+1);
      }
    }
    let links = [];
    for (let i = 0; i<=n; i++) {
      let start = i===n?first:orig[i];
      const arcs = links[i] = [];
      for (let j = 0; j<n; j++) {
        if (i===j) continue;
        const v = astar(start, orig[j]);
        if (!v.length || v.length>17 || !v.every(h => index.has(h))) continue;
        let mask = 0, f = 0;
        for (const h of v) {
          mask |= 1 << index.get(h);
          f += cost(h);
        }
        arcs.push({mask, f, w:v.length, v, j});
      }
      arcs.sort((a, b) => b.w-a.w);
    }

    // Each visited set has a fixed cumulative cost and a fixed action count.
    // Keep the end tile fixed so this window cannot move the next starting point.
    const cache = new Map();
    function dp(i, mask, k, food) {
      if (mask===all) return {n:i===n-1?0:1000};
      if (mask&last) return {n:1000};
      const key = (mask << 5)+i;
      if (cache.has(key)) return cache.get(key);
      const rem = changes.find(x => x>k)-k;
      let ans = {n:1000};
      for (let a of links[i]) {
        if ((a.mask&mask) || a.w>rem || food+a.f>(limits[k+a.w] ?? 1e9)) continue;
        let tail = dp(a.j, mask|a.mask, k+a.w, food+a.f);
        if (tail.n+1<ans.n) ans = {n:tail.n+1, a, tail};
      }
      cache.set(key, ans);
      return ans;
    }
    const z = dp(n, 0, 0, 0);
    assert(z.n<1000, JSON.stringify({lo, first, orig, limits, q}));
    const path = [];
    for (let u = z; u.a; u = u.tail) path.push(...u.a.v);
    const initial = Array(n+1).fill(100);
    initial[0] = 0;
    for (let i = 0; i<n; i++) for (let j = i; j<n && q[i][0]===q[j][0]; j++) {
      const v = astar(i===0?first:orig[i-1], orig[j]);
      if (v.length<=17 && v.length===j-i+1 && v.every((h, l) => h===orig[i+l])) {
        initial[j+1] = Math.min(initial[j+1], 1+initial[i]);
      }
    }
    if (z.n>=initial[n]) return 0;
    // Charge changes to the available balance on every intervening day.
    let diff = 0;
    for (let i = 0; i<n; i++) {
      diff+=cost(orig[i])-cost(path[i]);
      q[i][3] = path[i];
      if (i+1<n && q[i][0]!==q[i+1][0]) {
        for (let j = q[i][0]; j<q[i+1][0]; j++) slack[j-1]+=diff;
      }
    }
    assert(diff===0);
    return initial[n]-z.n;
  }

  for (let t = 0; t<3; t++) {
    let seq = input.filter(r => r[1]===t);
    function ok(r) {
      return r && good.has(r) && !jumps.has(r[3]) && r[0]>=firstDay && r[0]<=lastDay;
    }
    for (let x = 0; x<seq.length; ) {
      if (!ok(seq[x])) {
        x++;
        continue;
      }
      let y = x+1; while (ok(seq[y])) y++;
      if (y-x>2) {
        for (let round = 0; round<3; round++) {
          let i = x;
          for (; i<y; ) {
            let j = Math.min(y, i+widths[round]);
            if (j-i>2) {
              let p = seq[i-1], pr = p[4]?M.pair.get(p[3]):p[3];
              search(seq, i, j, pr);
            }
            if (j===y) break;
            i+=stride[round];
          }
        }
      }
      x = y;
    }
  }
}

// After the camps and before the second group of buffs, vary the dates
// while holding the sequence within each team fixed. Ties go to the lower team index.
function schedule(rows, save) {
  const m = load(save);

  const food = m.rec.map(r => r.food), squads = [0, 1, 2].map(i => rows.filter(r => r[1]===i));
  const deps = [], from = new Map([[M.origin, null]]), info = new Map();
  for (let row of rows) {
    const [d, t, k, h] = row;
    if (k>1) continue;
    let jump = from.has(h);
    if (jump) {
      if (from.get(h)) deps.push([from.get(h), row]);
    } else {
      from.set(h, row);
      if (M.portal(h)) from.set(M.pair.get(h), row);
    }
    if (d>=22 && d<=81) {
      assert(k===0 && (jump || !m.buffKind(h) && !M.tents.has(h)));
      const cost = jump?8:40+M.ter[h].food*.8;
      info.set(row, [cost, +(jump || M.portal(h)?0:1), +jump]);
    }
  }

  // A state after day d retains the consumed prefix and unused step balance.
  function optimize(team) {
    let i0 = squads[team].findIndex(x => x[0]>=22), q = squads[team].filter(r => info.has(r)), n = q.length;
    const idx = new Map(q.map((r, i) => [r, i]));
    let lower = Array(n).fill(22), upper = Array(n).fill(81);
    for (let [a, b] of deps) {
      if (a[1]===b[1]) continue;
      if (idx.has(a)) upper[idx.get(a)] = Math.min(upper[idx.get(a)], b[0]-(a[1]>b[1]));
      if (idx.has(b)) lower[idx.get(b)] = Math.max(lower[idx.get(b)], a[0]+(a[1]>b[1]));
    }
    const base = [0], steps = [0], hops = [0], at = [];
    for (let [i, r] of q.entries()) {
      let [f, s, j] = info.get(r);
      base.push(base[i]+f); steps.push(steps[i]+s); hops.push(hops[i]+j);
      let p = squads[team][i0+i-1]; at.push(p[4]?M.pair.get(p[3]):p[3]);
    }
    // Check exact A* segments up to our 17-edge search limit.
    const edges = q.map((r, i) => {
      let js = [i+1];
      for (let j = i+1; j<Math.min(i+17, n); j++) {
        if (M.portal(q[j-1][3])) break;
        const p = M.astar(at[i], q[j][3]);
        if (p.length===j-i+2 && p.slice(1).every((v, k) => v===q[i+k][3])) js.push(j+1);
      }
      return js;
    });
    // Cap shared food by subtracting all other teams’ fixed commitments.
    let pool = new Map([[0, {i:0, bank:m.rec[20].steps[team], v:0}]]), local = [];
    for (let d = 22; d<=81; d++) {
      let prev = q.filter(r => r[0]<=d).length, cap = food[d-1]+base[prev];
      let others = rows.filter(r => r[0]===d && r[1]!==team), jumps = others.reduce((s, r) => s+info.get(r)[2], 0);
      let next = new Map();
      for (let state of pool.values()) {
        const {i, bank, v} = state, c = Math.min(18, bank+6);
        let dist = new Map([[i, 0]]);
        for (let j = i; j<=n; j++) {
          if (base[j]>cap || steps[j]-steps[i]>c || hops[j]-hops[i]+jumps>12) break;
          if (j>i && lower[j-1]>d) break;
          if (!dist.has(j)) break;
          const length = dist.get(j);
          if (j<n) for (let z of edges[j]) dist.set(z, Math.min(dist.get(z) ?? 1e5, length+1));
          if ((j===i && !others.length) || j<n && upper[j]<=d) continue;
          let b = c-steps[j]+steps[i];
          // Prefer fewer clicks, then fewer switches and less concentrated days.
          const val = v + length*1e6 + Number(j>i)*2000 + length*length*10 + Math.abs(prev-j);
          let key = j*19+b;
          if (val<(next.get(key)?.v ?? Infinity)) next.set(key, {i:j, bank:b, v:val, p:state, d});
        }
      }
      pool = next; local[d] = cap;
    }
    let sol = [...pool.values()].filter(x => x.i===n && x.bank>=m.rec[80].steps[team]).sort((a, b) => a.v-b.v)[0];
    if (!sol) return;
    for (let a = sol; a.p; a = a.p) {
      food[a.d-1] = local[a.d]-base[a.i];
      for (let j = a.p.i; j<a.i; j++) q[j][0] = a.d;
    }
  }

  for (const i of [0, 2, 1, 2, 0, 1]) optimize(i);
  rows.sort((a, b) => a[0]-b[0]);
}

module.exports = {compact, schedule};
