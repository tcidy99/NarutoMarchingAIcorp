#!/usr/bin/env node
// 从单步指令重建全季。先验证原顺序，再核对按日合并后的每笔路径和日结。
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { engine } = require('../../verify.cjs');
const { audit } = require('./round2.cjs');
const { M, March } = engine();
const dest = path.join(__dirname, '../private/codex/round3-codex.json');
const summary = path.join(__dirname, 'round3-audit.json');
const [WALK, FLY, SPAWN, PROBE, SETTLE] = [0, 1, 2, 3, 4];

function read(file) {
  const days = Array.from({length: M.total}, () => []);
  let last = 1;
  for (const row of fs.readFileSync(file, 'utf8').trim().split(/\r?\n/)) {
    const parts = row.trim().split(/\s+/).map(Number);
    const [day, t, op, h, gate] = parts;
    assert(parts.length === 5 && parts.every(Number.isInteger), row);
    assert(day >= last && day <= M.total && t >= 0 && t < 3 && op >= WALK && op <= SETTLE, row);
    assert(h >= 0 && h < M.R*M.C && M.pass(h), row);
    assert(gate === 0 || (gate === 1 && M.pair.has(h) && op === WALK), row);
    days[day - 1].push({day, t, op, h, gate});
    last = day;
  }
  assert(days.every(d => d.length > 0));
  return days;
}

// 只合并 A* 能精确还原的连续动作。每段在门、增益或特殊操作处截断。
// 按最少点击数做动态规划，省下一笔时也不能改变路径。
function partition(m, moves) {
  const n = moves.length;
  const dist = Array(n + 1).fill(0), cut = [];
  for (let i = n - 1; i >= 0; --i) {
    const start = i === 0 ? m.pos() : moves[i-1].gate ? M.pair.get(moves[i-1].h) : moves[i-1].h;
    cut[i] = i + 1;
    dist[i] = 1 + dist[i+1];
    for (let j = i + 1; j < n && j < i + 18; j++) {
      const prev = moves[j-1];
      if (M.portal(prev.h) || m.buffKind(prev.h)) break;
      if (dist[j+1] + 1 >= dist[i]) continue;
      const p = M.astar(start, moves[j].h);
      if (p.length !== j - i + 2 || !p.slice(1).every((h,k) => moves[i+k].h === h)) continue;
      dist[i] = 1 + dist[j+1];
      cut[i] = j + 1;
    }
  }
  return cut;
}

function build(days, group, compact) {
  const m = new March(M);
  let blocks = 0;
  for (const [i, day] of days.entries()) {
    m.setDay(i + 1);
    // 营地全部收齐后，在日内按队归并，保留每队的动作次序。
    const queue = group && i >= 21 ? [...day].sort((a,b) => a.t - b.t) : day;
    for (let p = 0; p < queue.length;) {
      const {day, t, op, h} = queue[p];
      const where = 'D' + day + ' T' + (t+1) + ' #' + (p+1);
      if (op === SPAWN) {
        const j = m.teams.findIndex(a => a && m.pos(a) === h);
        assert(j >= 0 && m.live.length === t, where);
        m.selectTeam(j);
        m.selectTeam(t);
        assert.equal(m.pos(), h);
        p++;
        continue;
      }
      assert(m.teams[t], where);
      m.selectTeam(t);
      if (!p || queue[p-1].t !== t || queue[p-1].op === SPAWN) blocks++;
      let end = p + 1;
      if (op === WALK) while (end < queue.length && queue[end].t === t && queue[end].op === WALK) end++;
      const moves = queue.slice(p, end);
      const cut = op === WALK && compact ? partition(m, moves) : moves.map((_,j) => j+1);
      for (let j = 0; j < moves.length; j = cut[j]) {
        const last = moves[cut[j]-1];
        if (op === SETTLE) assert.equal(m.pos(), h);
        m.flyMode = op === FLY;
        const r = m.plan(last.h);
        m.flyMode = false;
        assert(r.plan, where + ' ' + r.msg);
        assert.deepEqual(r.plan.seg.nodes, op === SETTLE ? [] : moves.slice(j,cut[j]).map(a => a.h), where);
        if (op !== FLY) assert.equal(!!r.plan.seg.expl.length, op === PROBE, where);
        m.commit(r.plan, {portal: !!last.gate});
        if (op === FLY && r.plan.defer) {
          const settle = m.plan(h);
          assert(settle.plan && settle.plan.seg.nodes.length === 0, where);
          m.commit(settle.plan);
        }
      }
      p = end;
    }
  }
  assert(!m.shortage(), m.shortage());
  return { m, blocks, report: audit(m) };
}

function compare(a,b) {
  for (const k of ['rec','taken','fly']) assert.deepEqual(a.m[k], b.m[k], k);
  assert.deepEqual(a.m.captureDays(), b.m.captureDays());
  assert.deepEqual(a.m.live.map(t=>a.m.pos(t)), b.m.live.map(t=>b.m.pos(t)));
  for (const k of ['result','stats','counts','bonus','high','flights','by14']) {
    assert.deepEqual(a.report[k], b.report[k], k);
  }
}

function run(file) {
  const days = read(file);
  const original = build(days, false, false);
  const grouped = build(days, true, false);
  const compact = build(days, true, true);
  compare(original, grouped);
  compare(grouped, compact);
  const report = {rawClicks: original.report.clicks, rawBlocks: original.blocks,
    blocks: compact.blocks, ...compact.report};
  return {data: JSON.stringify(compact.m.toSave()) + '\n', report};
}
module.exports = { read, build, run };
if (require.main === module) {
  const {data, report} = run(path.join(__dirname, 'round3-actions.txt'));
  const log = JSON.stringify(report, null, 2) + '\n';
  for (const [file, content] of [[dest, data],[summary, log]]) {
    if (process.argv.includes('--write')) fs.writeFileSync(file, content);
    else assert.equal(fs.readFileSync(file, 'utf8'), content, '文件与重建结果不同 ' + file);
  }
  process.stdout.write(log);
}
