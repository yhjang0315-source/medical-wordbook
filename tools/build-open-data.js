// 위키데이터(wd.json)와 한국어 위키백과 머리글(kw.json)을 사전용 medical-open-data.json 으로 줄인다.
// 사용: node tools/build-open-data.js <받은 자료 폴더>
const fs = require('fs'), path = require('path'), dir = process.argv[2];
const { ids, E, labs } = JSON.parse(fs.readFileSync(path.join(dir, 'wd.json'))), X = JSON.parse(fs.readFileSync(path.join(dir, 'kw.json')));
const KINDS = ['병', '증상', '약', '해부', '검사·시술'];
// 병·약이 아닌 항목(사람, 기관, 작품, 동물 등)
const NOT = /^(사람|영화|책|학술지|웹사이트|회사|기업|병원|대학교|잡지|게임|음반|도시|나라|직업|학문 분야|분류군|human|film|book|scientific journal|website|business|enterprise|company|hospital|university|magazine|video game|album|city|country|profession|occupation|academic discipline|taxon|organization|nonprofit organization|position|Wikimedia.*|위키미디어.*)$/;
const nm = id => (E[id] || labs[id] || {}).ko, en = id => (E[id] || labs[id] || {}).en;
const uniq = a => [...new Set(a.filter(Boolean))];
function kindOf(id) {
  const k = new Set(ids[id]), m = E[id].mesh, has = p => m.some(c => c.startsWith(p));
  if (k.has('atc')) return 2;
  if (k.has('fma')) return 3;
  if (k.has('icd10') || k.has('icd10cm')) return E[id].icd.length && E[id].icd.every(c => c[0] === 'R') ? 1 : 0;
  if (k.has('proc') || k.has('loinc')) return 4;
  if (has('C23')) return 1;
  if (has('C') || has('F03')) return 0;
  if (has('E') && m.some(c => c[0] === 'E' && !c.startsWith('E05'))) return 4;
  if (has('A') && m.some(c => c[0] === 'A' && !/^A(13|18|19|20|21)/.test(c))) return 3;
  if (k.has('symptom')) return 1;
  if (k.has('treats')) return has('D') || E[id].tr.length ? 2 : -1;
  if (k.has('spec')) return /병|증|염|암|종양|장애|증후군|질환|감염/.test(E[id].ko) ? 0 : /술|검사|치료|촬영/.test(E[id].ko) ? 4 : -1;
  return -1;
}
const intro = t => { // 첫머리를 문장 단위로 260자까지
  t = t.replace(/\s+/g, ' ').replace(/\(\s*[,;·]?\s*\)/g, '').replace(/\s+([,.)])/g, '$1').trim(); if (t.length <= 260) return t;
  let o = ''; for (const s of t.split(/(?<=[다요음함임됨]\.)\s/)) { if (o && (o + s).length > 260) break; o += (o ? ' ' : '') + s; } return o.length > 320 ? o.slice(0, 300).replace(/\s\S*$/, '') + '…' : o; };
const out = [], drop = { kind: 0, not: 0, thin: 0, dup: 0 }, seen = new Set();
for (const id of Object.keys(ids)) {
  const e = E[id]; if (!e || !e.ko || !/[가-힣]/.test(e.ko)) { drop.thin++; continue; }
  if (e.inst.some(i => NOT.test(nm(i) || '') || NOT.test(en(i) || ''))) { drop.not++; continue; }
  const k = kindOf(id); if (k < 0) { drop.kind++; continue; }
  let w = e.w || ''; const x = w && (X[w] || X[X['>' + w]]) || '', redir = w && X['>' + w];
  const t = x ? intro(x) : e.dk || ''; if (/동음이의|위키백과의 문서|가리키는 말은 다음/.test(t)) { drop.not++; continue; }
  const rel = a => uniq(a.map(nm)).slice(0, 12), r = { sy: rel(e.sy), dr: rel(e.dr), tr: rel(e.tr), cu: rel(e.cu), sp: rel(e.sp).slice(0, 4), lo: rel(e.loc).slice(0, 4) };
  if (!t && !e.en && !Object.values(r).some(a => a.length)) { drop.thin++; continue; }
  const key = e.ko + '|' + k; if (seen.has(key)) { drop.dup++; continue; } seen.add(key);
  const o = { n: e.ko, e: e.en || '', k, q: id }; if (t) o.t = t; if (x) o.w = redir || w; const c = uniq([...e.icd, ...e.atc]).slice(0, 6); if (c.length) o.c = c.join(', '); const al = uniq(e.al).filter(a => a !== e.ko).slice(0, 6); if (al.length) o.a = al;
  for (const [p, a] of Object.entries(r)) if (a.length) o[p] = a; out.push(o);
}
out.sort((a, b) => a.n.localeCompare(b.n, 'ko'));
fs.writeFileSync('medical-open-data.json', JSON.stringify({ source: 'Wikidata (CC0) · 한국어 위키백과 머리글 (CC BY-SA 4.0)', date: new Date().toISOString().slice(0, 10), kinds: KINDS, items: out }));
console.log(out.length, KINDS.map((n, i) => n + ' ' + out.filter(o => o.k === i).length).join(', '), '설명 있음', out.filter(o => o.t).length, drop, (fs.statSync('medical-open-data.json').size / 1e6).toFixed(1) + 'MB');
