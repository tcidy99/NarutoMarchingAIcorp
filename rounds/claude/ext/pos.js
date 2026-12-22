const {builtin}=require('./load');const M=builtin();
const o={};for(let h=0;h<3600;h++){const t=M.tok[h];if(/^(T|G|g|B|b|L|M|X\d|B\d|Z\d|ST)$/.test(t))(o[t]??=[]).push(`${Math.floor(h/60)},${h%60}`)}
for(const k in o)console.log(k,o[k].join(' '))
