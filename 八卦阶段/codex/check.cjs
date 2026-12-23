'use strict';
// 核对提交文件和模拟器重放结果。第 9 天只用于同日比较，不回写正式路线。
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {M,eng,replay,Run,id}=require('./route.cjs');
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8');
function inspect(file,expected){
  const s=JSON.parse(read(file)),r=new Run(),m=r.m;
  assert.equal(m.load(s).over,false);
  const v=replay(s,eng),g=v.gua;
  assert(v.ok&&g.ok&&v.same);
  assert.deepEqual([g.value,g.day,g.paid,g.food,g.tents,g.jumps,g.war],expected);
  assert.equal(m.gCompleteDay(),m.day);
  assert.equal(m.live.length,3);
  assert(m.live.every(t=>t.created===1&&t.segs.every(x=>x.day<=m.day)));
  assert(m.rec.slice(0,m.day).every(d=>d.food>=0));
  assert.equal(m.food,g.food);
  assert.equal(m.totalFood,g.paid);
  assert.equal(replay(m.toSave(),eng).gua.value,g.value);
  console.log(file,'第',m.day,'天累计',m.scoreAt(m.day),'分，余粮',m.food,'差距',g.value);
  return {r,s};
}
const base=inspect('../round1-claude.json',[4710.5,9,18892,708,5,49,1036]);
const one=inspect('../round1-codex.json',[4672.5,8,17370,630,4,49,1036]);
const two=inspect('two-towers.json',[5433.1,9,19480,120,4,80,1300]);
const awarded=(m,i,p)=>m.teams[i-1].segs.some(s=>s.new.includes(id(p))&&s.award>M.ter[id(p)].award);
for(const goal of [3711,5432,3549])assert(awarded(one.r.m,2,goal));
for(const goal of [3549,2645])assert(awarded(two.r.m,1,goal));
assert.equal(one.r.m.scoreAt(8),9081);
assert.equal(one.r.m.fly,0);
assert(!one.r.m.settled(id(3825)));
if(fs.existsSync(path.join(__dirname,'round1-preview.html'))){
  const preset=read('round1-preview.html').split('const preset=')[1].split(';\nm.load(preset)')[0];
  assert.deepEqual(JSON.parse(preset),one.s);
}
one.r.walk(9,1,[3220,3219,3319,3419,3519,3619,3719,3819,3919,4018,4017,4116,4115,4214,4213]);
const m=one.r.m;
assert.equal(m.food,698);
assert.equal(m.captureDays().get(id(4213)),9);
assert.equal(m.scoreAt(9),base.r.m.scoreAt(9));
assert(!m.shortage());
console.log('另测第 9 天补营地，累计',m.scoreAt(9),'分，余粮',m.food,'。正式存档止于第 8 天。');
