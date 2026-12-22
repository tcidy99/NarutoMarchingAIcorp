// 从模拟器 HTML 导出地图给 C++ 用：每行  类型码 积分 挑战粮 步数 传送门出口(-1)
const {engine}=require('../../verify.cjs');const {M}=engine();const fs=require('fs');
const code=t=>({'1':1,'2':2,'3':3,'4':4,'5':5,'6':6,M:7,T:8,g:9,G:10,b:11,B:12,L:13,X1:14,B3:15,Z2:16,T2:17,T3:18,T4:19,T5:20,T6:21,ST:23}[t]??(/^P\d+$/.test(t)?22:0));
let o='';for(let h=0;h<3600;h++){const t=M.ter[h];o+=[code(M.tok[h]),t.award||0,t.food||0,t.step??1,M.pair.has(h)?M.pair.get(h):-1].join(' ')+'\n'}
fs.writeFileSync('map.txt',o);console.log('origin',M.origin);
