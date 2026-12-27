#!/usr/bin/env node
'use strict';
// Deterministic replay of the retained plans. Run with --write only to regenerate the deliverables.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { Sim, actions, fromActions, H, T, pack, ty, aw } = require('./round4-model.cjs');
const { run, read, build } = require('./round3.cjs');
const stages = require('./round4-stages.json');
const out = name => path.resolve(__dirname, name);
const expected = {
  small: [67067, 16, 160], big12: [67072, 0, 164], big15: [67072, 0, 163],
  carry: [67047, 80, 163], polished: [67072, 8, 163]
};

function totals(sim) {
  return [sim.score, sim.left(), sim.jump];
}

// Add 5 T2 cells, 3 ordinary level-2 cells and save 3 jumps, then release 7 ordinary level-3 cells.
function trade(plan) {
  const add = new Map([
    [1288, [1289]], [1347, [1346]], [1329, [1328]], [3328, [3329]],
    [1700, [1760, 1759]], [987, [927, 926]], [745, [925, 986]]
  ]);
  const cut = new Set([2547, 2668, 2671, 2852, 2968, 2913, 1877, 925, 986]);
  const result = [];
  for (const v of plan) {
    if (cut.delete(H(v))) continue;
    result.push(v);
    for (const h of add.get(H(v)) || []) result.push(pack(T(v), h));
    add.delete(H(v));
  }
  assert.equal(cut.size + add.size, 0);
  return result;
}

// Isolate the two 45-point slots. Test one exchange at a time, with all other slots fixed.
// Infeasible cases are diagnostics only, never candidates for a season score.
function checkWar(plan) {
  const base = new Sim(), test = new Sim(), rows = [];
  for (const [i, v] of plan.entries()) {
    if (base.z[T(v)] && aw[H(v)] === 45) rows.push({i, type: ty[H(v)]});
    assert(base.step(v));
  }
  assert.equal(rows.length, 2);
  return rows.map(({i, type}) => {
    const stat = {type, trials: 0, completeWithSix: 0, feasible: 0, best: null};
    for (const [j, v] of plan.entries()) {
      if (![6, 21].includes(ty[H(v)])) continue;
      stat.trials++;
      const x = plan.slice();
      x[i] = pack(T(plan[i]), H(v));
      x[j] = pack(T(v), H(plan[i]));
      test.run(x);
      if (test.skip || test.miss || test.bonus !== base.bonus + 6) continue;
      stat.completeWithSix++;
      if (test.day <= 90 && test.left() >= 0) stat.feasible++;
      if (!stat.best || test.left() > stat.best.food) {
        stat.best = {food: test.left(), day: test.day, jumpCostChange: test.jc - base.jc,
          discountChange: test.save - base.save, tentPenaltyChange: test.late - base.late};
      }
    }
    return stat;
  });
}

// Move complete, contiguous tasks to days 88 and 89. No team visits a different tile.
function balance(text) {
  const rows = text.trim().split('\n').map(line => line.split(' ').map(Number));
  let day = 88;
  for (const row of rows) {
    if (row[0] !== 90 || row[1] !== 2 || day === 90) continue;
    row[0] = day;
    if (row[3] === (day === 88 ? 753 : 1994)) day++;
  }
  assert.equal(day, 90);
  return rows.sort((a,b) => a[0]-b[0]).map(row => row.join(' ')).join('\n') + '\n';
}

function publish(file, text) {
  if (process.argv.includes('--write')) fs.writeFileSync(out(file), text);
  else assert.equal(fs.readFileSync(out(file), 'utf8').replace(/\r/g,''), text, file);
}

function verify(work) {
  const file = path.join(work, 'actions.txt');
  const baseline = fromActions(out('round3-actions.txt'));
  assert.equal(actions(baseline), fs.readFileSync(out('round3-actions.txt'),'utf8').replace(/\r/g,''));
  assert.deepEqual(totals(new Sim().run(baseline)), [67067, 8, 160]);
  for (const [key, tuple] of Object.entries(expected)) {
    const plan = stages[key];
    const sim = new Sim().run(plan);
    assert.equal(sim.skip + sim.miss, 0);
    assert.deepEqual(totals(sim), tuple, key);
    fs.writeFileSync(file, actions(plan));
    const {report: {result: r}} = build(read(file), false, false);
    assert(r.ok && r.same);
    assert.deepEqual([r.score, r.food, r.jumps], tuple, key);
  }
  const plan = trade(stages.polished);
  const sim = new Sim().run(plan);
  assert.deepEqual(totals(sim), [67077, 0, 160]);
  assert.equal(sim.skip + sim.miss, 0);
  const trials = checkWar(plan);
  assert.equal(trials.reduce((n,x) => n + x.feasible, 0), 0);
  const original = actions(plan);
  fs.writeFileSync(file, original);
  const first = run(file);
  const revised = balance(original);
  fs.writeFileSync(file, revised);
  const {data, report} = run(file);
  for (const key of ['result', 'stats', 'counts', 'bonus', 'by14', 'clicks']) {
    assert.deepEqual(first.report[key], report[key], key);
  }
  const r = report.result;
  assert(r.ok && r.same && r.score === 67077 && r.food === 0 && r.jumps === 160);
  assert.equal(report.peakJumps, 29);
  assert.equal(report.bonus, sim.bonus);
  assert.equal(report.stats.jumpFood, sim.jc);
  const audit = {checkpoints: expected, warSwaps: trials, beforePeak: first.report.peakJumps,
    estimatedDiscount: sim.save, tentPenalty: sim.late, ...report};
  publish('round4-actions.txt', revised);
  publish('../private/codex/round4-codex.json', data);
  publish('round4-audit.json', JSON.stringify(audit,null,2)+'\n');
  console.log(JSON.stringify({score:r.score, food:r.food, jumps:r.jumps, clicks:report.clicks,
    peak:report.peakJumps, trials, verified:r.ok && r.same}));
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's26-r4-'));
try { verify(dir); }
finally {
  fs.rmSync(path.join(dir, 'actions.txt'), {force:true});
  fs.rmdirSync(dir);
}
