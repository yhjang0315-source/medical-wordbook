// 오르파넷 공개 자료(Orphadata, CC BY 4.0)를 사전용 rare-diseases.json 으로 줄인다.
// 사용: node tools/build-rare.js <en_product1·4·6·9_prev·9_ages.xml 과 wdko.json 이 있는 폴더>
// wdko.json: 위키데이터에서 P1550(오르파 번호)이 있는 항목의 한국어 이름. 증상 한국어는 tools/rare-terms.tsv (영어<TAB>한국어), 병 이름은 tools/rare-names.tsv (오르파 번호<TAB>한국어), 설명은 tools/rare-defs.tsv (오르파 번호<TAB>한국어)
const fs = require('fs'), dir = process.argv[2], rd = f => fs.readFileSync(dir + '/' + f, 'utf8');
const un = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&').replace(/<\/?[a-z][^>]*>/gi, '').replace(/\s+/g, ' ').trim();
const ASSOC = /<DisorderDisorderAssociationList[\s\S]*?<\/DisorderDisorderAssociationList>/; // 옛 번호가 들어 있어 제 번호와 헷갈린다
const each = (f, fn) => { const s = rd(f); for (const b of s.split('<Disorder id=').slice(1)) { const c = /<OrphaCode>(\d+)</.exec(b.replace(ASSOC, '')); if (c) fn(c[1], b); } return s; };
const all = (b, re) => [...b.matchAll(re)].map(m => un(m[1])), one = (b, re) => { const m = re.exec(b); return m ? un(m[1] || m[2] || "") : ''; };
const D = {}, AGE = {}, INH = {}, PREV = {}, GENE = {}, HPO = {};
const real = l => l.filter(v => !/^(No data available|Not yet documented|Unknown|Not applicable)$/.test(v));
const FQ = { Obligate: 0, 'Very frequent': 1, Frequent: 2, Occasional: 3, 'Very rare': 4 };
each('en_product9_ages.xml', (c, b) => { AGE[c] = real(all(b, /<AverageAgeOfOnset [^>]*>\s*<Name lang="en">([^<]*)/g)); INH[c] = real(all(b, /<TypeOfInheritance [^>]*>\s*<Name lang="en">([^<]*)/g)); });
each('en_product9_prev.xml', (c, b) => { const p = b.split('<Prevalence id=').slice(1).map(x => ({ t: one(x, /<PrevalenceType [^>]*>\s*<Name lang="en">([^<]*)/), k: one(x, /<PrevalenceClass [^>]*>\s*<Name lang="en">([^<]*)/), g: one(x, /<PrevalenceContinent [^>]*>\s*<Name lang="en">([^<]*)|<Country [^>]*>\s*<Name lang="en">([^<]*)/) })).filter(x => x.k && !/Unknown|Not yet/.test(x.k));
  const best = p.find(x => x.t === 'Point prevalence' && x.g === 'Worldwide') || p.find(x => x.t === 'Point prevalence') || p.find(x => x.g === 'Worldwide') || p[0]; if (best) PREV[c] = [best.t, best.k]; });
each('en_product6.xml', (c, b) => { GENE[c] = [...new Set(all(b, /<Smb>([^<]*)/g))]; });
each('en_product4.xml', (c, b) => { HPO[c] = [...b.matchAll(/<HpoTerm>([^<]*)<[\s\S]*?<HpoFrequency [^>]*>\s*<Name lang="en">([^<(]*)/g)].map(m => [un(m[1]), FQ[m[2].trim()]]).filter(x => x[1] !== undefined).sort((a, b) => a[1] - b[1]); });
const ko = {}; for (const r of JSON.parse(rd('wdko.json')).results.bindings) if (/[가-힣]/.test(r.ko.value)) ko[r.id.value] = [r.ko.value, r.t && r.t.value];
const alias = {};
for (const l of fs.readFileSync('tools/rare-names.tsv', 'utf8').split(/\r?\n/).filter(Boolean)) { const [c, n] = l.split('\t'), [name, ...more] = n.split('|'), old = ko[c]; alias[c] = old && old[0] !== name ? [...more, old[0]] : more; ko[c] = [name, old && old[1]]; } // 표에 적은 이름이 위키데이터 이름보다 먼저, | 뒤는 다른 이름
const src = each('en_product1.xml', (c, b) => { const type = one(b, /<DisorderType [^>]*>\s*<Name lang="en">([^<]*)/); if (/<Active>false|<TargetDisorder [^>]*class=/.test(b) || type !== 'Clinical group' && !/Disorder<\/Name>\s*<\/DisorderGroup>|<DisorderGroup[^>]*>\s*<Name lang="en">Disorder/.test(b)) return;
  D[c] = { type, e: one(b, /<Name lang="en">([^<]*)/), a: all(b, /<Synonym lang="en">([^<]*)/g), t: one(b, /<Contents>([\s\S]*?)<\/Contents>/), x: Object.fromEntries([...b.matchAll(/<Reference>([^<]*)<\/Reference>\s*<ExternalReferenceSource [^>]*>\s*<Source>(ICD-10|OMIM)</g)].reverse().map(m => [m[2], m[1]])) }; });
const kd = fs.existsSync('tools/rare-defs.tsv') ? Object.fromEntries(fs.readFileSync('tools/rare-defs.tsv', 'utf8').split(/\r?\n/).filter(Boolean).map(l => l.split('\t'))) : {}; // 오르파 번호<TAB>한국어 설명
const tk = fs.existsSync('tools/rare-terms.tsv') ? Object.fromEntries(fs.readFileSync('tools/rare-terms.tsv', 'utf8').split(/\r?\n/).filter(Boolean).map(l => l.split('\t'))) : {};
const V = {}, idx = (L, v) => { const m = V[L] = V[L] || new Map(); if (!m.has(v)) m.set(v, m.size); return m.get(v); };
const items = Object.entries(D).filter(([, d]) => d.t || d.x.OMIM).map(([c, d]) => { const o = { o: +c, e: d.e }; if (ko[c]) { o.n = ko[c][0]; if (ko[c][1]) o.w = ko[c][1]; } const a = [...(alias[c] || []), ...d.a]; if (a.length) o.a = a; if (d.t) o.t = d.t; if (d.t && kd[c]) o.k = kd[c];
  if ((AGE[c] || []).length) o.g = AGE[c].map(v => idx('age', v)); if ((INH[c] || []).length) o.h = INH[c].map(v => idx('inh', v)); if (PREV[c]) o.p = [idx('pt', PREV[c][0]), idx('pk', PREV[c][1])];
  if ((GENE[c] || []).length) o.x = GENE[c]; if ((HPO[c] || []).length) o.s = [0, 1, 2, 3, 4].map(f => HPO[c].filter(h => h[1] === f).map(h => idx('hpo', h[0]))); if (d.x['ICD-10']) o.c = d.x['ICD-10']; if (d.x.OMIM) o.m = d.x.OMIM; return o; });
const list = k => [...(V[k] || new Map()).keys()], hp = list('hpo');
module.exports = { items, list, hp };
if (require.main === module) {
  const out = { source: 'Orphadata Science: Free access data from Orphanet. © INSERM 1999. CC BY 4.0', version: (/<NJDBOR date="([\d-]+)/.exec(src) || [])[1], age: list('age'), inh: list('inh'), pt: list('pt'), pk: list('pk'), hp, hk: hp.map(h => tk[h] || 0), items };
  fs.writeFileSync('rare-diseases.json', JSON.stringify(out)); const occ = {}; for (const i of items) for (const f of i.s || []) for (const h of f) occ[h] = (occ[h] || 0) + 1; const tot = Object.values(occ).reduce((a, b) => a + b, 0), done = Object.entries(occ).filter(([h]) => tk[hp[h]]).reduce((a, [, n]) => a + n, 0);
  console.log(items.length, '한국어 이름', items.filter(i => i.n).length, '설명', items.filter(i => i.t).length, '증상', items.filter(i => i.s).length, '유전자', items.filter(i => i.x).length, '증상말', hp.length, '번역된 비율', (done / tot * 100).toFixed(1) + '%', (fs.statSync('rare-diseases.json').size / 1e6).toFixed(1) + 'MB');
  console.log(out.age, out.inh, out.pt, out.pk); const s = Object.entries(occ).sort((a, b) => b[1] - a[1]); for (const k of [300, 600, 900, 1200, 2000]) console.log(k, (s.slice(0, k).reduce((a, [, n]) => a + n, 0) / tot * 100).toFixed(1)); fs.writeFileSync(dir + '/terms.txt', s.map(([h, n]) => hp[h] + '\t' + n).join('\n'));
}
