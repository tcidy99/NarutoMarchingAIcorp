#!/usr/bin/env node
// 从空白地图重建候选。仅输入坐标、日期、队号和特殊动作，粮、分、增益全部由 1.08 计算。
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { engine, replay } = require('../../verify.cjs');
const eng = engine();
const { M, March } = eng;
const dir = path.resolve(__dirname, '../private/codex');
const file = path.join(dir, 'round1-codex.json');

function parse(s) {
  if (s === '=') return { settle: true };
  const a = /^(\^?)(\d\d)(\d\d)([>?]?)$/.exec(s);
  assert(a && +a[2] < M.R && +a[3] < M.C, '坐标无效 ' + s);
  const h = +a[2] * M.C + +a[3];
  assert(M.pass(h) && (a[4] !== '>' || M.pair.has(h)), '目标无效 ' + s);
  return { h, fly: !!a[1], portal: a[4] === '>', probe: a[4] === '?' };
}

// 在一天内做最少点击分段。每笔必须由模拟器点终点自动生成相同的路径。
// 过门、增益、试探和飞雷神都设边界，避免合并改变结算顺序。
function partition(m, moves) {
  const n = moves.length;
  const end = new Array(n);
  const clicks = new Array(n + 1).fill(Infinity);
  clicks[n] = 0;
  let pos = m.pos();
  const start = moves.map(t => {
    const from = pos;
    if (!t.settle) pos = t.portal ? M.pair.get(t.h) : t.h;
    return from;
  });
  for (let i = n - 1; i >= 0; i--) {
    end[i] = i + 1;
    clicks[i] = clicks[i + 1] + 1;
    if (moves[i].fly || moves[i].settle || moves[i].probe) continue;
    for (let j = i + 1; j < n && j < i + 17; j++) {
      const prev = moves[j - 1], curr = moves[j];
      if (M.portal(prev.h) || m.buffKind(prev.h) || curr.fly || curr.settle || curr.probe) break;
      if (clicks[j + 1] + 1 >= clicks[i]) continue;
      const p = M.astar(start[i], curr.h);
      if (p.length !== j - i + 2 || !p.slice(1).every((h, k) => moves[i + k].h === h)) continue;
      clicks[i] = 1 + clicks[j + 1];
      end[i] = j + 1;
    }
  }
  return end;
}

function build(rows, compact) {
  const m = new March(M);
  const used = new Set();
  for (const [d, team, route] of rows) {
    assert(Number.isInteger(d) && d >= m.day && d <= M.total);
    assert([1, 2, 3].includes(team));
    m.setDay(d);
    assert(m.teams[team - 1], '队伍尚未建立');
    m.selectTeam(team - 1);
    const moves = route.split(/\s+/).map(parse);
    const end = compact ? partition(m, moves) : moves.map((_, i) => i + 1);
    for (let i = 0; i < moves.length; i = end[i]) {
      const first = moves[i], last = moves[end[i] - 1];
      m.flyMode = !!first.fly;
      const r = m.plan(first.settle ? m.pos() : last.h);
      m.flyMode = false;
      assert(r.plan, '第 ' + d + ' 天 ' + team + ' 队 ' + r.msg);
      const seg = r.plan.seg;
      assert.deepEqual(seg.nodes, first.settle ? [] : moves.slice(i, end[i]).map(t => t.h));
      assert.equal(!!seg.expl.length, !!(first.probe || first.fly));
      m.commit(r.plan, { portal: last.portal });
      if (first.probe) {
        assert.equal(d, 1);
        assert(m.live.length < 3);
        m.selectTeam(m.live.length);
        m.selectTeam(team - 1);
      }
    }
    used.add(d);
  }
  assert.equal(used.size, M.total);
  assert(!m.shortage(), m.shortage());
  return m;
}

function audit(m) {
  const save = m.toSave(), result = replay(save, eng);
  assert(result.ok && result.same, result.why || '复验不一致');
  const copy = new March(M);
  assert(!copy.load(save).over);
  assert.equal(copy.signature(), m.signature());
  assert.deepEqual(copy.rec, m.rec);
  assert.equal(copy.fly, m.fly);
  assert.deepEqual(copy.taken, m.taken);
  const counts = {};
  for (const key of ['4','5','6','T3','T4','T5','T6','B','b','L','G','g','T','B3','Z2','M','X1']) {
    const tiles = M.tok.flatMap((v, h) => v === key ? [h] : []);
    const n = tiles.filter(h => m.taken.has(h)).length;
    if (!['M','X1'].includes(key)) assert.equal(n, tiles.length, key);
    counts[key] = [n, tiles.length].join('/');
  }
  let bonus = 0, high = 0, flights = 0, clicks = 0;
  const active = m.rec.map(() => new Set());
  for (const [i,t] of m.live.entries()) {
    clicks += t.segs.length;
    for (const [k,s] of t.segs.entries()) {
      active[s.day - 1].add(i);
      if (s.fly) {
        flights++;
        assert.equal(t.segs[k + 1].day, s.day);
        assert(t.segs[k + 1].new.includes(s.end));
      }
      bonus += s.award - s.new.reduce((v,h) => v + M.ter[h].award, 0);
      if (s.new.some(h => ['B','b','G','L'].includes(M.tok[h]))) {
        const lead = s.costs.length - s.nodes.length;
        for (const h of s.new.filter(h => ['B','b','G','L'].includes(M.tok[h]))) {
          const idx = s.nodes.indexOf(h);
          const cost = s.costs[idx < 0 ? 0 : idx + lead];
          assert.equal(cost[1], Math.round(1.4 * M.ter[h].award));
          high++;
        }
      }
    }
  }
  assert.equal(high, 10);
  assert.equal(flights, 3);
  for (const r of m.rec) {
    if (r.day > result.guaDay && r.day !== 14) assert.equal(active[r.day-1].size, 1);
    if (r.day >= 15 && r.day < M.total) {
      assert(r.food >= 200 && r.food <= 800);
      const spent = r.spent.reduce((a,b) => a+b,0);
      assert(spent >= 6 && spent <= 18);
    }
  }
  const jumpDays = m.rec.map(() => 0);
  for (const t of m.live) for (const seg of t.segs) jumpDays[seg.day - 1] += seg.jumps.length;
  const days = [...M.tents].map(h => m.captureDays().get(h));
  const food = m.rec.slice(14, -1).map(r => r.food);
  return { result, clicks, peakJumps: Math.max(...jumpDays), counts, bonus, high, flights, by14: days.filter(d => d <= 14).length,
    minFood: Math.min(...food), maxFood: Math.max(...food), totalFood: m.totalFood };
}

module.exports = { build, audit, file };
if (require.main === module) {
  const all = process.argv.includes('--all');
  const { balance } = require('./balance.cjs');
  const seed = require(all ? './round1-all-seed.json' : './round1-seed.json');
  const rows = balance(seed, all ? 36 : 29);
  const target = all ? path.join(dir, 'round1-all-codex.json') : file;
  const raw = build(rows, false), m = build(rows, true);
  const a = audit(raw), b = audit(m);
  assert.deepEqual(raw.rec, m.rec);
  assert.deepEqual(raw.taken, m.taken);
  assert.deepEqual(raw.captureDays(), m.captureDays());
  assert.deepEqual(a.result, b.result);
  if (all) {
    assert.equal(b.counts.M, '40/40');
    assert.equal(b.counts.X1, '2/2');
  }
  const data = JSON.stringify(m.toSave()) + '\n';
  if (process.argv.includes('--write')) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(target, data);
  } else assert.equal(fs.readFileSync(target, 'utf8'), data);
  console.log(JSON.stringify({ rawClicks: a.clicks, ...b }, null, 2));
}
