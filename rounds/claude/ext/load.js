const fs=require('fs'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'engine.js'),'utf8');
const core=src.slice(0,src.indexOf('/* 全局统计与分表导出'));
const {MarchMap,March}=new Function(core+';return {MarchMap,March};')();
const DATA=JSON.parse(fs.readFileSync(path.join(__dirname,'mapdata.json'),'utf8'));
const builtin=()=>new MarchMap(DATA.rows.map(r=>r.split(',')),structuredClone(DATA.info));
module.exports={MarchMap,March,DATA,builtin};
