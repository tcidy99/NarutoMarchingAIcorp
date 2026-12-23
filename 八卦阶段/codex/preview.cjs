'use strict';
// 从项目已有的模拟器和本轮提交生成本地副本。原始 HTML、原有自动存档都保持不变。
const fs=require('fs'),path=require('path'),vm=require('vm');
const {engine,replay}=require('../../verify.cjs');
const root=path.resolve(__dirname,'../..');
const name='round1-codex.json';
const s=JSON.parse(fs.readFileSync(path.resolve(__dirname,'..',name),'utf8'));
const eng=engine(),v=replay(s,eng),m=new eng.March(eng.M);
if(!v.ok || !v.gua.ok || !v.same || m.load(s).over || m.food!==v.gua.food) throw Error('路线无法原样导入');
const input=fs.readdirSync(root).find(n=>/^S26.*1\.08.*\.html$/.test(n));
let html=fs.readFileSync(path.join(root,input),'utf8');
function change(from,to){
  const pos=html.indexOf(from);
  if(pos<0||html.indexOf(from,pos+1)>=0)throw Error('无法定位模板 '+from.slice(0,40));
  html=html.slice(0,pos)+to+html.slice(pos+from.length);
}
html=html.replaceAll("'march26.' + k","'march26.codex.r1.' + k");
if(html.includes("'march26.' + k")||!html.includes("'march26.codex.r1.' + k"))throw Error('预览存储未隔离');
change('  if (hot != null && c === g)',[
  '  c.save();',
  '  for(const h of map.tents){',
  '    const [x,y]=point(h),o=owner.get(h),got=o && (o.day<day || (o.day===day && (at<0 || rows().L.slice(0,at+1).some(row=>row.hs.includes(h)))));',
  '    hexPath(c,x,y,R*0.96);c.setLineDash([]);c.strokeStyle="#09182c";c.lineWidth=4;c.stroke();',
  '    c.strokeStyle=got?"#59fac8":"#ffd271";c.lineWidth=2.3;if(!got)c.setLineDash([4,2.4]);c.stroke();',
  '  }',
  '  c.restore();',
  '  if (hot != null && c === g)'
].join('\n'));
change("  editBar(); spark(); redraw();",[
  "  if(!opt.guide && placing==null && m.way==null && !m.flyMode && !picking && W>=540){",
  "    $('hint').innerHTML='<span style=\"color:#59fac8\">实线 · 已占营地</span>　<span style=\"color:#ffd271\">虚线 · 未占营地</span>';",
  "  }",
  "  editBar(); spark(); redraw();"
].join('\n'));
const start=html.indexOf('/* 旧版导入过别的地图'),end=html.indexOf('placeTools(); if (opt.photo)',start);
if(start<0||end<=start)throw Error('找不到启动位置');
const message='八卦第 '+v.gua.day+' 天集齐 · 差距 '+v.gua.value+' 粮 · 余粮 '+v.gua.food+' · 营地 '+v.gua.tents+'/'+eng.M.tents.size+' · 按 ← → 逐日查看';
html=html.slice(0,start)+[
  'const preset='+JSON.stringify(s).replaceAll('<','\\u003c')+';',
  'm.load(preset);fileName='+JSON.stringify(name)+';savedSig=m.signature();',
  'Object.assign(opt,{guide:false,photo:false,future:false,squeeze:60});',
  'let hello='+JSON.stringify(message)+';',
  ''
].join('\n')+html.slice(end);
new vm.Script(html.slice(html.lastIndexOf('<script>')+8,html.lastIndexOf('</script>')));
const file=path.join(__dirname,'round1-preview.html');
fs.writeFileSync(file,html);
console.log(file, message);
