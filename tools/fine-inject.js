// tools/fine.txt 의 이름과 설명을 medical-wordbook.html 의 FINE_TXT 자리에 넣는다(정규식은 모델을 만들 때만 쓴다). 사용: node tools/fine-inject.js
const fs = require('fs'), path = require('path'), f = path.resolve(__dirname, '../medical-wordbook.html'), { FINE } = require('./detail-rules');
const seen = new Set(), body = FINE.map(r => { if (seen.has(r.id)) throw new Error('겹친 id ' + r.id); seen.add(r.id); return [r.id, r.par, r.k, r.e, r.s].join('|'); }).join('\n');
if (/[`\\$]/.test(body)) throw new Error('쓸 수 없는 글자');
const s = fs.readFileSync(f, 'utf8'), re = /const FINE_TXT = `[^`]*`;/; if (!re.test(s)) throw new Error('FINE_TXT 자리가 없다');
fs.writeFileSync(f, s.replace(re, () => 'const FINE_TXT = `' + body + '`;')); console.log(seen.size, '부위');
