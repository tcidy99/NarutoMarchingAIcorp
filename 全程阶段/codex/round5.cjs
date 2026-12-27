#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const {run} = require('./round3.cjs');
const {Sim,fromActions} = require('./round4-model.cjs');
const {compact,schedule} = require('./round5-optimize.cjs');
const file = name => path.resolve(__dirname,name);
const base = file('round4-actions.txt');
const source = JSON.parse(fs.readFileSync(file('../private/codex/round4-codex.json')));
const rows = fs.readFileSync(base,'utf8').trim().split(/\r?\n/).map(x=>x.split(' ').map(Number));
const work = fs.mkdtempSync(path.join(os.tmpdir(),'s26-r5-'));
const test = path.join(work,'actions.txt');
const checkpoints = [];
let data, report, save = source;

function shift(day,t,n,to,start=0) {
  const team = rows.filter(([d,u]) => u===t && d===day);
  if(start<0) start+=team.length;
  assert(start>=0 && start+n<=team.length);
  for(let i=start;i<start+n;i++) team[i][0]=to;
}

// The long crossings may be walked in advance, once their cells are owned.
// Each team's internal order is unchanged. Day 86 onward includes the final buffs.
function balance() {
  shift(3,1,4,2);
  shift(6,2,11,4);
  shift(12,2,7,9);
  shift(12,2,4,10);
  shift(87,1,3,88,-3);
  shift(86,1,1,87,-1);
  const late = rows.filter(([d,u])=>d>=88 && u===2);
  for(let i=0;i<late.length;i++) late[i][0]=i<12?86:i<25?87:i<37?88:i<52?89:90;
  rows.sort((a,b)=>a[0]-b[0]);
}

function spread() {
  shift(12,2,6,11);
  shift(12,2,9,13,-9);
  shift(12,0,12,13,-12);
  shift(14,0,4,15,-4);
  shift(14,2,2,15,-2);
  shift(14,1,1,15,-1);
  shift(90,2,1,89);
  rows.sort((a,b)=>a[0]-b[0] || (a[0]>=13 && a[0]<=21 ? a[1]-b[1] : 0));
}

function checkpoint(label) {
  fs.writeFileSync(test,rows.map(r=>r.join(' ')).join('\n')+'\n');
  ({data,report}=run(test));
  save=JSON.parse(data);
  const r=report.result;
  assert(r.ok && r.same && save.current_day===90 && save.day_records.length===90);
  assert.deepEqual([r.score,r.food,r.jumps,r.guaDay,r.tents,r.tentDay,r.fly,r.tiles],
                   [67077,0,160,12,'15/15',21,0,1086]);
  assert.deepEqual([report.bonus,report.stats.jumpFood,report.by14],[2312,1408,11]);
  assert.deepEqual(new Set(save.all_visited_hexes.map(String)),new Set(source.all_visited_hexes.map(String)));
  const clicks = Array(90).fill(0);
  for (const t of [save.team1,save.team2,save.team3]) for(const d of t._seg_days) clicks[d-1]++;
  checkpoints.push({label,clicks:report.clicks,blocks:report.blocks,
    peakClicks:Math.max(...clicks),peakJumps:report.peakJumps});
}
function emit(name,s) {
  if(process.argv.includes('--write')) fs.writeFileSync(file(name),s);
  else assert.equal(fs.readFileSync(file(name),'utf8').replace(/\r/g,''),s,name);
}
try {
  checkpoint('round4');
  assert.deepEqual(save,source);
  balance();
  checkpoint('split');
  compact(rows,save,[17,15,18],[11,5,3]);
  checkpoint('paths');
  schedule(rows,save);
  checkpoint('dates');
  compact(rows,save,[18,17,16],[9,4,2]);
  checkpoint('paths2');
  schedule(rows,save);
  checkpoint('dates2');
  spread();
  checkpoint('spread');
  compact(rows,save,[19,17,16],[7,4,2],15,90);
  checkpoint('paths3');
  schedule(rows,save);
  checkpoint('final');
  const sim=new Sim().run(fromActions(test));
  assert.deepEqual(sim.report(),[67077,0,160,1408,12,90,2312,1276,200,0,0]);
  const audit={checkpoints,discount:sim.save,tentPenalty:sim.late,...report};
  emit('round5-actions.txt',fs.readFileSync(test,'utf8'));
  emit('../private/codex/round5-codex.json',data);
  emit('round5-audit.json',JSON.stringify(audit,null,2)+'\n');
  console.log(JSON.stringify({checkpoints,score:report.result.score,food:report.result.food}));
} finally {
  fs.rmSync(test,{force:true});
  fs.rmdirSync(work);
}
