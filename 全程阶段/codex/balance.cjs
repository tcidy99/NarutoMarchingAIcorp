#!/usr/bin/env node
// 固定各队的格子顺序，在营地齐备后调整出动日期。候选必须再过完整模拟器。
'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { build, audit } = require('./round1.cjs');

function balance(rows, last = 38, width = 2400) {
  const m = build(rows, false);
  const first = m.tentsCompleteDay() + 1;
  const inWindow = d => first <= d && d <= last;
  const base = m.rec[first - 2];
  const moves = m.live.map((t,i) => {
    const segs = t.segs.filter(s => inWindow(s.day));
    const tokens = rows.filter(([d,j]) => inWindow(d) && j === i + 1).flatMap(r => r[2].split(' '));
    assert.equal(segs.length, tokens.length);
    return segs.map((s,k) => ({ ...s, token: tokens[k] }));
  });
  const remaining = moves.map(q => {
    const rest = new Array(q.length+1);
    rest[q.length] = { steps: 0, jumps: 0 };
    for (let i=q.length-1; i>=0; --i) {
      rest[i] = {steps: rest[i+1].steps + q[i].steps, jumps: rest[i+1].jumps + q[i].jumps.length};
    }
    return rest;
  });
  let beam = [{ k: [0,0,0], steps: base.steps, food: base.food, error: 0, days: [] }];
  for (let day = first; day <= last; day++) {
    const next = new Map();
    for (const b of beam) for (let i = 0; i < 3; i++) {
      const cap = b.steps.map(s => Math.min(18, s + 6));
      const q = moves[i];
      let food = b.food + 1600, spent = 0, jumps = 0;
      for (let j = b.k[i]; j < q.length; j++) {
        const s = q[j];
        food -= s.food;
        spent += s.steps;
        jumps += s.jumps.length;
        if (food < 200 || spent > cap[i]) break;
        if (food > 800 || spent < 6 || s.fly) continue;
        const k = b.k.slice(), steps = cap.slice();
        k[i] = j + 1;
        steps[i] -= spent;
        // 少量跳步影响小。优先减少单日集中回走，再平衡余粮。
        const error = b.error + jumps ** 2 + ((food - 500) / 250) ** 2;
        const rest = remaining.map((q,idx) => q[k[idx]]);
        const left = last - day;
        if (rest.some((r,idx) => (r.steps < 6 && r.steps > 0) || r.steps > steps[idx]+left*6)) continue;
        if (rest.reduce((n, r) => n + Math.ceil(r.steps/18), 0) > left) continue;
        const rank = error + rest.reduce((n,r)=>n + r.jumps ** 2 * 0.50, 0);
        const key = [...k, ...steps, food].join(',');
        if (next.has(key) && next.get(key).error <= error) continue;
        const route = q.slice(b.k[i], j + 1).map(x => x.token).join(' ');
        next.set(key, { k, steps, food, error, rank, days: [...b.days, [day, i + 1, route]] });
      }
    }
    beam = [...next.values()].sort((a,b) => a.rank - b.rank).slice(0,width);
  }
  const original = audit(m).result;
  for (const b of beam) {
    if (moves.some((q,i) => q.length !== b.k[i])) continue;
    const candidate = [...rows.filter(([d]) => d < first), ...b.days, ...rows.filter(([d]) => d > last)];
    try {
      const c = build(candidate, true);
      const checked = audit(c);
      assert.deepEqual(checked.result, original);
      assert.deepEqual(c.taken, m.taken);
      return candidate;
    } catch (e) {
      // 先后顺序若改变飞雷神可达性、战勋或次日可用步数，弃掉此候选。
      if (e.code !== 'ERR_ASSERTION') throw e;
    }
  }
  return rows;
}

if (require.main === module) {
  const rows = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const best = balance(rows, Number(process.argv[3] || 38));
  process.stdout.write('[\n  ' + best.map(x => JSON.stringify(x)).join(',\n  ') + '\n]\n');
}
module.exports = { balance };
