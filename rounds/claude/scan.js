const fs=require('fs');
const s=fs.readFileSync('D:/Roy/NarutoMarching/agent合作/S26远征模拟器_1.08_按图施工.html','utf8');
console.log(s.length);
for (const m of s.matchAll(/<script[^>]*>/g)) console.log(m.index, m[0].slice(0,100));
for (const m of s.matchAll(/<\/script>/g)) console.log('end', m.index);
