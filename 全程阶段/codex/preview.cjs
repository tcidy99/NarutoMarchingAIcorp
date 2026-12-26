#!/usr/bin/env node
// 预载当前分支的候选。只给预览副本加营地状态圈，与原版用不同的本地存储键。
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { file } = require('./round1.cjs');
const { replay } = require('../../verify.cjs');
const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'S26远征模拟器_1.08_按图施工.html'), 'utf8');
const save = JSON.parse(fs.readFileSync(file, 'utf8'));
const out = replay(save);
assert(out.ok && out.same, out.why);
const boot = 'placeTools(); if (opt.photo) loadPhoto(); boot();';
const marker = '  if (G) paintGuide(c, G);';
assert(source.includes(boot) && source.includes(marker) && source.includes("'march26.'"));
const init = `if (!fileName) {
  m.load(${JSON.stringify(save).replaceAll('<', '\\u003c')});
  fileName = 'round1-codex.json'; savedSig = m.signature();
  hello = '已载入 90 天路线。营地绿圈已占，橙圈未占。点击上方里程碑可切换日期。';
  opt.future = false; opt.squeeze = 60;
}
`;
const ring = `  if (!G) for (const [h, x, y, ter, o] of vis) {
    if (!map.tents.has(h)) continue;
    const done = o && o.day <= day;
    c.save();
    hexPath(c, x, y, R * 1.09);
    c.lineWidth = cap(z * .26, 2.6, 6);
    c.strokeStyle = '#132231'; c.stroke();
    c.lineWidth = cap(z * .14, 1.5, 3.8);
    c.strokeStyle = done ? '#08ed9b' : '#ff9b32'; c.stroke();
    c.restore();
  }
`;
const preview = source.replaceAll("'march26.'", "'march26.codex-r1.'")
  .replace(boot, () => init + boot)
  .replace(marker, () => ring + marker);
const dest = path.join(path.dirname(file), 'round1-preview.html');
fs.writeFileSync(dest, preview);
console.log('预览已生成', dest);
