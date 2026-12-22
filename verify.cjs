#!/usr/bin/env node
/* 双方共用的验分工具：把一份路线存档逐笔重放，用模拟器自己的规则重新定价，不采信存档里写的分数。
   用法：node verify.cjs 路线.json [更多.json]            整季总分
        node verify.cjs --gua 路线.json [更多.json]      八卦阶段：离理想差多少粮（VALUE，越小越好），算到八卦集齐那天结束
        加 --json 只输出一行 JSON
   规则来源：本目录的《S26远征模拟器_1.08_按图施工.html》，直接取里面的引擎和地图，没有另写一套。 */
const fs = require('fs'), path = require('path');
const ROOT = __dirname, GUA_DAY = 10;
function engine() {
  const f = fs.readdirSync(ROOT).find(x => /^S26.*1\.08.*\.html$/.test(x));
  if (!f) throw Error('找不到模拟器 HTML');
  const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const data = JSON.parse(html.split('id="mapdata">')[1].split('</script>')[0]);
  const a = html.indexOf('class MarchMap'), b = html.indexOf('/* 全局统计');
  if (a < 0 || b < a) throw Error('模拟器里找不到引擎代码');
  const { March, MarchMap } = new Function(html.slice(a, b) + ';return {March,MarchMap}')();
  const M = new MarchMap(data.rows.map(r => r.split(',')), data.info);
  return { March, MarchMap, M, data };
}
/* 重放。返回 {ok, score, food, ...}；ok=false 时 why 写明第几天、哪队、哪一笔不合法 */
function replay(save, eng = engine()) {
  const { March, M } = eng, C = M.C, H = p => p[0] * C + p[1], xy = h => `(${Math.floor(h / C)},${h % C})`;
  const list = [], born = [];
  [save.team1, save.team2, save.team3].forEach((q, i) => {
    if (!q) return;
    born[i] = { day: q.created_day, at: H(q.origin) };
    let c = 1; const n = q._seg_lengths.length, full = (q.full_path || []).map(H);
    for (let k = 0; k < n; k++) {
      const len = q._seg_lengths[k], pn = q._seg_path_nodes && q._seg_path_nodes[k];
      const nodes = pn && pn.length === len ? pn.map(H) : full.slice(c, c + len); c += len;
      const e = q._seg_end_positions && q._seg_end_positions[k];
      list.push({ i, k, day: q._seg_days[k], ord: (q._seg_action_orders || [])[k] ?? 1e9 + k, nodes, end: e ? H(e) : nodes[nodes.length - 1], fly: !!(q._seg_is_fly_skill || [])[k] });
    }
  });
  list.sort((a, b) => a.day - b.day || a.ord - b.ord || a.i - b.i || a.k - b.k);
  const m = new March(M), mm = m, bad = (s, why) => ({ ok: false, why: `第 ${s.day} 天 ${s.i + 1} 队第 ${s.k + 1} 笔：${why}` });
  if (!born[0] || born[0].at !== M.origin) return { ok: false, why: '1 队起点不对' };
  const spawn = () => { for (let i = 1; i < 3; i++) if (born[i] && !m.teams[i] && born[i].day === m.day) { const j = m.teams.findIndex(t => t && m.pos(t) === born[i].at); if (j >= 0) { m.selectTeam(j); m.selectTeam(i); } } };
  /* 收盘时还留着的东西值多少粮。战勋：没拿的塔（8 次）和身上的次数，以后去收剩下的 boss、历练，按真实距离每跳 8 粮，取最划算的走法 */
  const m0 = { v: null };
  const keep = () => {
    const m = m0.v || mm;
    const free = k => M.tok.map((v, h) => v === k && !m.settled(h) ? h : -1).filter(h => h >= 0), IMU = 136 / 45, SIX = 60;
    const bfs = s0 => { const d = new Int16Array(M.tok.length).fill(-1), q = [s0]; d[s0] = 0; for (const u of q) for (const v of M.nb[u]) { if (!M.pass(v)) continue; for (const e of M.pair.has(v) ? [v, M.pair.get(v)] : [v]) if (d[e] < 0) { d[e] = d[u] + 1; q.push(e); } } return d; };
    const T = [...free('B').map(h => [h, 400]), ...free('L').map(h => [h, 208]), ...free('b').map(h => [h, 200])], n = T.length, F = 1 << n, D = T.map(([h]) => bfs(h));
    const src = [...free('Z2').map(h => [h, 8]), ...m.live.filter(t => t.z > 0).map(t => [m.pos(t), t.z])];
    const tab = src.map(([p, cap]) => { // tab[mask] = 恰好打这些目标的净收益
      const dp = Array.from({ length: F }, () => new Array(n).fill(1e9)), out = new Array(F).fill(-1e9); out[0] = cap * SIX;
      T.forEach((_, i) => dp[1 << i][i] = Math.max(0, D[i][p] - 1));
      for (let k = 1; k < F; k++) { let best = 1e9, v = 0, c = 0; for (let i = 0; i < n; i++) if (k >> i & 1) { v += T[i][1] * IMU; c++; const d = dp[k][i]; if (d < best) best = d; if (d < 1e9) for (let j = 0; j < n; j++) if (!(k >> j & 1)) dp[k | 1 << j][j] = Math.min(dp[k | 1 << j][j], d + D[j][T[i][0]] - 1); } if (c <= cap && best < 1e9) out[k] = v - 8 * best + (cap - c) * SIX; }
      return out; });
    let cur = new Array(F).fill(0); for (const o of tab) { const nx = new Array(F).fill(-1e9); for (let S = 0; S < F; S++) for (let t = S; ; t = (t - 1) & S) { if (o[t] > -1e8) nx[S] = Math.max(nx[S], o[t] + cur[S ^ t]); if (!t) break; } cur = nx; }
    const b = 10 * free('B3').length + m.live.reduce((a, t) => a + t.b, 0), fly = m.fly + free('B').length;
    return { z: src.reduce((a, x) => a + x[1], 0), b, fly, war: cur[F - 1], food: 56 * b, flyFood: 200 * fly };
  };
  let jumps = 0, probes = 0;
  /* 八卦阶段的账（口径见 八卦阶段/题目.md）：差距 = 花掉的亏损 + 战勋、兵粮、飞雷神没用好的 + 80×(集齐天数−8) */
  const A = { paid: 0, std: 0, low: 0, war: 0, tents: 0, jumps: 0, jumpFood: 0, portals: 0, last: 0, left: M.G.size, tiles: 0 }, got = new Set();
  const book = (g, day, cur) => {
    const pre = g.costs.length - g.nodes.length, lead = g.new.filter(h => !g.nodes.includes(h)), left = new Set(g.new);
    g.costs.forEach((q, j) => {
      const h = j < pre ? lead[j] : g.nodes[j - pre]; A.paid += q[0];
      if (h == null || !left.has(h)) { if (g.jumps.includes(h)) { A.jumps++; A.jumpFood += q[0]; } return; }
      left.delete(h); const t = M.ter[h], tent = m.isTent(h); A.tiles++;
      if (tent) { A.tents++; A.std += 40 - 300; } else if (M.portal(h)) A.portals++; else A.std += 40 + .8 * (t.food || 0);
      if (A.left > 0) A.low += { 1: 32, 2: 16 }[M.tok[h]] || 0;
      A.war += q[1] - (t.award || 0);
      if (M.G.has(h) && !got.has(h)) { got.add(h); if (!--A.left) A.last = day; }
    });
  };
  for (const s of list) {
    if (!(s.day >= 1 && s.day <= M.total)) return bad(s, '天数超出赛季');
    if (A.last && !A.keep && s.day > A.last) A.keep = keep();
    for (let d = m.day; d < s.day; d++) { spawn(); m.setDay(d + 1); }
    spawn();
    if (!m.teams[s.i]) return bad(s, '这时还没有队伍站在它的出生点，建不了队');
    m.selectTeam(s.i); const cur = m.pos(); let r;
    if (s.fly) { m.flyMode = true; r = m.plan(s.nodes[0]); m.flyMode = false; }
    else if (!s.nodes.length) r = m.plan(cur);
    else {
      if (s.nodes.length > 17) return bad(s, `一笔走了 ${s.nodes.length} 格，超过上限`);
      let p = cur; for (const h of s.nodes) { if (!M.nb[p].includes(h)) return bad(s, `${xy(p)} 到 ${xy(h)} 不相邻`); if (!M.pass(h)) return bad(s, `${xy(h)} 不能走`); p = h; }
      r = m.planWalk(cur, s.nodes);
    }
    if (!r.plan) return bad(s, r.msg || '不合法');
    const raw = s.nodes.length ? s.nodes[s.nodes.length - 1] : cur, tp = s.nodes.length > 0 && s.end !== raw;
    if (tp && M.pair.get(raw) !== s.end) return bad(s, `终点 ${xy(s.end)} 既不是最后一格，也不是它的传送门出口`);
    const g = r.plan.seg; jumps += g.jumps.length; probes += g.expl.length;
    if (A.left && s.day <= GUA_DAY || s.day === A.last) book(g, s.day, cur);
    m.commit(r.plan, { portal: tp }); spawn();
  }
  m.setDay(M.total);
  const minFood = Math.min(...m.rec.map(r => r.food)), wrong = m.shortage && m.shortage();
  const tents = [...M.tents], days = m.captureDays(), cnt = k => M.tok.filter((v, h) => v === k && m.settled(h)).length;
  const out = { ok: minFood >= 0 && !wrong, score: m.totalReward, food: m.rec[M.total - 1].food, guaDay: m.gCompleteDay(), tents: tents.filter(h => days.has(h)).length + '/' + tents.length, tentDay: m.tentsCompleteDay(), jumps, fly: m.fly, tiles: m.taken.size, claimed: save.total_reward };
  if (A.last && !A.keep) A.keep = keep();
  /* 理想值：空白图上两座塔打完 7 个目标的最好走法，另 3 次带上 3 个大卦 */
  const WAR0 = () => replay.war0 ??= (() => { const e = new March(M), old = m0.v; m0.v = e; const w = keep().war; m0.v = old; return w + 3 * (120 * 136 / 45 - 60); })();
  const k = A.keep || { z: 0, b: 0, fly: 0, war: 0, food: 0, flyFood: 0 }, warGot = A.war * 136 / 45, r1 = x => Math.round(x * 10) / 10;
  const spend = A.paid - A.std + A.low - 40 * A.tents, warMiss = WAR0() - warGot - k.war, other = 1120 - k.food + 600 - k.flyFood, late = 80 * (A.last - 8);
  out.gua = { ok: A.left === 0 && m.rec.slice(0, GUA_DAY).every(r => r.food >= 0), value: r1(spend + warMiss + other + late), day: A.last, spend: r1(spend), warMiss: r1(warMiss), other: r1(other), late, paid: Math.round(A.paid), jumps: A.jumps, jumpFood: A.jumpFood, low: A.low, war: A.war, tents: A.tents, portals: A.portals, tiles: A.tiles, left: { 战勋: k.z, 兵粮: k.b, 飞雷神: k.fly }, food: A.last ? m.rec[A.last - 1].food : null };
  if (A.left) out.gua.why = `第 ${GUA_DAY} 天结束时还差 ${A.left} 个八卦`;
  if (!out.ok) out.why = wrong || `有一天余粮是负数（${minFood}）`;
  out.same = out.score === save.total_reward;
  return out;
}
module.exports = { engine, replay };
if (require.main === module) {
  const args = process.argv.slice(2), js = args.includes('--json'), gua = args.includes('--gua'), eng = engine();
  for (const f of args.filter(a => !a.startsWith('--'))) {
    let r; try { r = replay(JSON.parse(fs.readFileSync(f, 'utf8')), eng); } catch (e) { r = { ok: false, why: '读不了：' + e.message }; }
    if (js) console.log(JSON.stringify({ file: f, ...r }));
    else if (gua && r.ok && r.gua.ok) { const g = r.gua; console.log(`${f}\n  VALUE ${g.value}（离理想差多少粮，越小越好）= 花掉的亏损 ${g.spend} + 战勋没拿到的 ${g.warMiss} + 兵粮飞雷神 ${g.other} + 天数 ${g.late}\n  八卦第 ${g.day} 天集齐，当天余粮 ${g.food}；实付 ${g.paid} 粮，跳步 ${g.jumps} 次共 ${g.jumpFood} 粮，低级地少分 ${g.low}，战勋已多得 ${g.war} 分，营地 ${g.tents} 座，开传送门 ${g.portals} 个；还留着战勋 ${g.left.战勋} 次、兵粮 ${g.left.兵粮} 次、飞雷神 ${g.left.飞雷神} 次`); }
    else if (gua && r.ok) { console.log(`${f}\n  无效：${r.gua.why || '余粮出现负数'}`); process.exitCode = 1; }
    else if (r.ok) console.log(`${f}\n  重放得分 ${r.score}（存档自报 ${r.claimed}${r.same ? '，一致' : '，不一致！以重放为准'}），余粮 ${r.food}，八卦第 ${r.guaDay} 天集齐，营地 ${r.tents}（第 ${r.tentDay} 天齐），跳步 ${r.jumps}，飞雷神剩 ${r.fly}，占地 ${r.tiles}`);
    else { console.log(`${f}\n  无效：${r.why}`); process.exitCode = 1; }
  }
}
