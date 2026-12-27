#!/usr/bin/env node
'use strict';
// Re-evaluate retained search states, then test local changes against the original R4 list.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const {Sim, actions, fromActions, H, T, M, pack, ty, fd, nb, bfs, route} = require('./round4-model.cjs');
const {read, build} = require('./round3.cjs');
const stages = require('./round5-stages.json');
const file = name => path.resolve(__dirname, name);
const base = fromActions(file('round4-actions.txt'));
const ref = new Sim().run(base);

function replayStages() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's26-alts-'));
  const dest = path.join(dir, 'steps.txt');
  const out = {};
  try {
    for (const [name, plan] of Object.entries(stages)) {
      const s = new Sim();
      let bossDay, bossBonus;
      for (const w of plan) {
        const b = s.bonus;
        assert(s.step(w), name);
        if (ty[H(w)] === 12 && !bossDay) {
          bossDay = s.day;
          bossBonus = s.bonus - b;
        }
      }
      assert(!s.miss && s.day === 90 && s.left() >= 0);
      fs.writeFileSync(dest, actions(plan));
      const {report: r} = build(read(dest), false, false);
      const {ok, same, score, food, jumps, guaDay, tentDay, tiles} = r.result;
      assert(ok && same);
      assert.deepEqual([score, food, jumps, guaDay, r.stats.jumpFood, r.bonus],
                       [s.score, s.left(), s.jump, s.gd, s.jc, s.bonus]);
      out[name] = {score, food, jumps, jumpFood:s.jc, guaDay, tentDay, tiles, bossDay,
        bossBonus, bonus:r.bonus, discount:s.save, tentPenalty:s.late};
    }
  } finally {
    fs.rmSync(dest, {force:true});
    fs.rmdirSync(dir);
  }
  return out;
}

// Keep all other task slots fixed. The BFS used by the search returns a single shortest
// path. Reject any walk through a portal here because it would consume a buff charge.
function flights() {
  const team = 2;
  const first = base.findIndex(w => H(w) === 753);
  const last = base.findIndex(w => H(w) === 1605);
  const slots = base.map((_,i)=>i).filter(i => i >= first && i <= last && T(base[i]) === team);
  const goals = slots.map(i => H(base[i]));
  const suffix = base.slice(last + 1).map(H);
  const init = new Sim().run(base.slice(0,first));
  assert.deepEqual([goals.length, init.fly, init.z[team], init.b[team]], [8,0,8,0]);
  assert(base.slice(last+1).every(w => T(w) === team && ty[H(w)] <= 6 && M(w) === 0));
  const tailDiscount = [0];
  for (const h of suffix) tailDiscount.push(tailDiscount.at(-1) + fd[h]*4/10);
  const owned = [...slots,last+1].map(i => new Sim().run(base.slice(0,i)).own);
  const all = (1 << goals.length) - 1;
  const edges = new Map();
  function walk(mask, depth, u, v, fly) {
    const id = ((mask*3600 + u)*3600 + v)*2 + fly;
    if (edges.has(id)) return edges.get(id);
    const own = owned[depth];
    for (const [j,h] of goals.entries()) own[h] = (mask >> j) & 1;
    let d = bfs(own,u,v,fly);
    if (!fly) for (let j=0; j<d; j++) if (ty[route[j]] === 22) d = -1;
    edges.set(id,d);
    return d;
  }

  const results = [];
  for (const extra of [0,1]) {
    let best = -Infinity, count = 0, moves;
    const stack = [];
    function visit(mask, u, f, g, credit) {
      if (mask === all) {
        const d = walk(mask,8,u,suffix[0],0);
        if (d < 0) return;
        count++;
        const value = credit - 8*d + tailDiscount[Math.min(g, suffix.length)];
        if (value > best) {
          best = value;
          moves = stack.slice();
        }
        return;
      }
      for (let j=0; j<8; j++) {
        if ((mask>>j)&1) continue;
        const v = goals[j];
        for (let fly=0; fly<=Math.min(f,1); fly++) {
          const d = walk(mask,stack.length,u,v,fly);
          if (d < 0) continue;
          stack.push(pack(team,v,fly));
          visit(mask | (1<<j), v, f - fly + Number(ty[v] === 12),
                ty[v] === 15 ? 10 : Math.max(0,g-1),
                credit + (g ? fd[v]*4/10 : 0) + 40*fly - 8*d);
          stack.pop();
        }
      }
    }
    visit(0,init.p[team],extra,0,0);
    const test = base.slice();
    const flight = base.findIndex(w => M(w) === 1);
    if (extra) test[flight] = pack(team,H(test[flight]));
    const prefixCost = init.left() - new Sim().run(test.slice(0,first)).left();
    slots.forEach((i,j) => test[i] = moves[j]);
    const s = new Sim().run(test);
    assert(!s.skip && !s.miss && s.bonus === ref.bonus);
    const lateSavings = extra ? best - results[0].credit : 0;
    assert.equal(s.left() - ref.left(), lateSavings - prefixCost);
    results.push({extra, count, credit:best, lateSavings, prefixCost, net:s.left()-ref.left(),
      day:s.day, jumps:s.jump, jumpFood:s.jc, discount:s.save});
  }
  return results;
}

function* swap() {
  for (let i=700; i<=1031; i++) {
    for (let t=0; t<2; t++) {
      if (![2,t].includes(T(base[i]))) continue;
      yield base.map((w,j) => j>=i && [2,t].includes(T(w)) ? pack(2+t-T(w),H(w),M(w)) : w);
    }
  }
}
function* omit() {
  const near = new Set(), s = new Sim();
  for (const w of base) {
    const log = [];
    assert(s.step(w,log));
    if (s.day < 81 || log.length < 9) continue;
    for (const r of log) {
      near.add(r[3]);
      for (const v of nb[r[3]]) near.add(v);
    }
  }
  for (const [i,w] of base.entries()) {
    if (i>114 && near.has(H(w)) && [1,2,3,17].includes(ty[H(w)])) yield base.filter((_,j)=>j!==i);
  }
}
function evaluate(plans) {
  const r = {trials:0, complete:0, feasible:0, improved:0, fewerJumps:0, best:null};
  const s = new Sim();
  for (const plan of plans) {
    r.trials++;
    s.run(plan);
    if (s.skip || s.miss) continue;
    r.complete++;
    if (s.day>90 || s.left()<0) continue;
    r.feasible++;
    if (s.score > ref.score) r.improved++;
    if (s.jump < ref.jump) r.fewerJumps++;
    if (!r.best || s.score > r.best.score || (s.score === r.best.score && s.left() > r.best.food))
      r.best = {score:s.score, food:s.left(), jumps:s.jump};
  }
  return r;
}
const out = {replayed:replayStages(), model:{flights:flights(), swap:evaluate(swap()), omit:evaluate(omit())}};
const dest = file('round5-trials.json'), data = JSON.stringify(out,null,2)+'\n';
if (process.argv.includes('--write')) fs.writeFileSync(dest,data);
else assert.equal(fs.readFileSync(dest,'utf8').replace(/\r/g,''),data);
console.log(JSON.stringify(out));
