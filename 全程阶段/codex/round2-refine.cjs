#!/usr/bin/env node
// 从本轮自行生成的 66,983 分样本复现最后的改动。全程使用地图下标和模拟器核价。
'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { engine, replay } = require('../../verify.cjs');
const { build, audit } = require('./round2.cjs');
const eng = engine(), { March, M } = eng;
const { steps } = require('./round2-base.json');
const pos = h => String(Math.floor(h / M.C) * 100 + h % M.C).padStart(4, '0');

// 算法包的动作队号从 0 开始，输出的每日队号从 1 开始。
function original() {
  const m = new March(M);
  for (const [k, [d, i, op, h, from]] of steps.entries()) {
    m.setDay(d);
    if (op === 'team') {
      m.selectTeam(from);
      assert.equal(m.pos(), h);
      m.selectTeam(i);
      continue;
    }
    m.selectTeam(i);
    if (op === 'gate') { assert.equal(m.pos(), h); continue; }
    if (op === 'settle' && m.settled(h)) continue;
    m.flyMode = op === 'fly';
    const r = m.plan(h);
    m.flyMode = false;
    assert(r.plan, r.msg);
    m.commit(r.plan, { portal: steps[k + 1]?.[2] === 'gate' });
    if (r.plan.defer) m.commit(m.plan(h).plan);
  }
  const a = replay(m.toSave(), eng);
  assert(a.ok && a.same);
  assert.deepEqual([a.score, a.food, a.jumps], [66983, 12, 172]);
}

// 将第二次建队移到试探点。保留原来的两段后续行动。
function fork() {
  assert.equal(steps[8][2], 'team');
  assert.equal(steps[17][3], steps[30][3]);
  return [...steps.slice(0, 8), ...steps.slice(9, 17).map(([, ...rest]) => [1, ...rest]),
    [1, 1, 'hover', steps[17][3]], [1, 2, 'team', steps[17][3], 1],
    ...steps.slice(18, 23), ...steps.slice(31)];
}
function convert(list, tail, exchange) {
  const a = [];
  for (const [k, [d, i, op, h]] of list.entries()) {
    if (op === 'gate' || op === 'team') continue;
    let t = pos(h);
    if (op === 'settle') t = '=';
    if (op === 'hover') t += '?';
    if (op === 'fly') t = '^' + t + (M.ter[h].step > 0 ? ' =' : '');
    if (list[k + 1]?.[2] === 'gate') t += '>';
    if (tail && i === 0 && d === 82)
      t = ({2945:'2946',3045:'3046',3046:'3045'})[t] || t;
    if (tail && i === 0 && d === 90) {
      if (t === '2845') continue;
      if (t === '2946') t = '2945';
    }
    if (exchange && i === 1) {
      if (['5123','4418'].includes(t)) continue;
      t = ({'73-4137':'4136 4137','86-4751':'4851 4751','87-4651':'4652 4651'})[d+'-'+t] || t;
    }
    a.push([d, i + 1, t]);
  }
  if (exchange) for (const day of [88,89]) {
    const k = a.findLastIndex(([d,j]) => d === day && j === 2);
    const [r] = a.splice(k, 1);
    r[0]++;
    a.splice(a.findIndex(([d]) => d > day), 0, r);
  }
  const rows = [];
  for (const [d,j,t] of a) {
    if (rows.at(-1)?.[0] === d && rows.at(-1)[1] === j) rows.at(-1)[2] += ' ' + t;
    else rows.push([d,j,t]);
  }
  return rows;
}
original();
for (const [tail,exchange,expected] of [[false,false,[66983,82,165]], [true,false,[66983,90,164]], [true,true,[67013,2,164]]]) {
  const rows = convert(fork(), tail, exchange);
  const a = audit(build(rows, true)).result;
  assert.deepEqual([a.score, a.food, a.jumps], expected);
  console.log(a.score, a.food, a.jumps);
  if (!exchange) continue;
  const file = path.join(__dirname,'round2-seed.json');
  const output = '[\n  ' + rows.map(r => JSON.stringify(r)).join(',\n  ') + '\n]\n';
  if (process.argv.includes('--write')) fs.writeFileSync(file,output);
  else assert.equal(fs.readFileSync(file,'utf8'),output);
}
