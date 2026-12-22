const {builtin,DATA}=require('./load');const M=builtin();
console.log(M.R,M.C,M.total,M.start,M.origin,Math.floor(M.origin/60),M.origin%60);
for(const [k,v] of Object.entries(DATA.info)) console.log(k,JSON.stringify(v).replace(/"(edge|face|hatch|label)":"[^"]*",?/g,''));
const cnt={};let n=0;for(let h=0;h<3600;h++){const t=M.tok[h];if(M.pass(h)){cnt[t]=(cnt[t]||0)+1;n++}}
console.log(n,cnt);
let a=0;for(const [t,c] of Object.entries(cnt)) a+=M.ter[M.tok.indexOf(t)].award*c; console.log('total award',a);
console.log('links',M.links.map(([t,a,b])=>t+':'+[a,b].map(h=>[Math.floor(h/60),h%60]).join('-')+' d'+M.dist(a,b)));
// ascii
for(let r=59;r>=0;r--){let s=String(r).padStart(2)+' ';for(let c=0;c<60;c++){const t=M.tok[r*60+c];s+= t==='0'?'.':t==='ST'?'@':t==='T'?'t':t[0]==='T'?String.fromCharCode(96+ +t[1]):t==='M'?'m':t[0]==='P'?'P':t[0]==='X'?'X':/B[123]/.test(t)?'Y':t[0]==='Z'?'Z':t;}console.log(s)}
