#!/usr/bin/env node
'use strict';
// Prepare a standalone copy of the shared R5 refiner and Codex inputs for new searches.
// No modification to the shared sources. The public simulator is still the final judge.
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {fromActions, read, write, actions, Sim} = require('./round4-model.cjs');
const {build, read:readDays} = require('./round3.cjs');
const kit = path.resolve(__dirname,'../../工具包/claude/精修');

function prepare(dest) {
  let src = fs.readFileSync(path.join(kit,'精修.cpp'),'utf8').replace(/\r/g,'');
  function replace(a,b) {
    assert(src.includes(a), 'Expected fifth-round public source, missing '+a);
    src = src.replace(a,b);
  }
  // The original parser refused our second-day deployment. Keep the normal in-game checks.
  replace('if(t.on||s.day>1)', 'if(t.on)');
  replace('if(t.bank>0||t.x>0||s.day>1||', 'if(t.bank>0||t.x>0||');
  replace('Sim Z; Z.init()', 'Sim Z{}; Z.init()');
  fs.mkdirSync(dest);
  const out = f => path.join(dest,f);
  for (const f of ['map.txt','coreg.h']) fs.copyFileSync(path.join(kit,f),out(f));
  fs.writeFileSync(out('refine.cpp'),src);

  // Pass a region ID and a short list of penalized tiles after the ordinary arguments.
  const a = src.indexOf('  int nj=1+r.n(4)'), b = src.indexOf('  pon=true;',a);
  assert(a>=0 && b>a);
  src = src.slice(0,a) + `  for(int i=8;i<c;i++){
    const int h=atoi(v[i]); if(h>=0 && h<N)PN[h]=PM;
  }
` + src.slice(b);
  replace('  for(int q=0;q<reps;q++){', `  if(c>7 && n>940 && r.n(100)<60){
    int w=atoi(v[7]); jf=true;
    if(w==0)foc=r.n(185);
    if(w==1)foc=r.n(3)?r.n(160):320+r.n(250);
    if(w==2)foc=r.n(2)?r.n(300):680+r.n(100);
    if(w==3)foc=r.n(2)?940+r.n(n-940):500+r.n(270);
    if(w==4)foc=r.n(3)?100+r.n(245):590+r.n(260);
  }
  for(int q=0;q<reps;q++){`);
  fs.writeFileSync(out('focus.cpp'),src);
  for (const name of ['refine','focus']) {
    execFileSync('g++',['-O3','-march=native','-std=c++17',name+'.cpp','-o',name],{cwd:dest});
  }
  const initial = fromActions(path.join(__dirname,'round4-actions.txt'));
  write(out('base'),initial);
  write(out('polished'),require('./round4-stages.json').polished);
  for (const [name,v] of Object.entries(require('./round5-stages.json'))) write(out(name),v);
  const status = execFileSync(out('refine'), ['base'], {cwd:dest,encoding:'utf8'});
  assert(status.includes('60077') && status.includes('跳过 0') && status.includes('天 90'),status);
  console.log(status.trim());
}

function check(input, dest) {
  const raw = read(input), s = new Sim();
  const plan = raw.filter(w => s.step(w));
  assert(!s.miss && s.day===90 && s.left()>=0);
  const rebuilt = new Sim().run(plan);
  assert.equal(rebuilt.skip,0);
  assert.deepEqual(rebuilt.report(),s.report());
  fs.mkdirSync(dest);
  const act = path.join(dest,'actions.txt');
  fs.writeFileSync(act,actions(plan));
  const {m,report} = build(readDays(act),false,false);
  const r = report.result;
  assert(r.ok && r.same);
  assert.deepEqual([r.score,r.food,r.jumps],[s.score,s.left(),s.jump]);
  write(path.join(dest,'plan.txt'),plan);
  fs.writeFileSync(path.join(dest,'save.json'),JSON.stringify(m.toSave())+'\n');
  console.log(JSON.stringify({removed:raw.length-plan.length,score:r.score,food:r.food,jumps:r.jumps}));
}

const [mode,input,dest] = process.argv.slice(2);
if (mode==='prepare' && input) prepare(path.resolve(input));
else if (mode==='check' && input && dest) check(input,path.resolve(dest));
else throw Error('Usage: round5-search.cjs prepare NEW_DIR | check INPUT NEW_DIR');
