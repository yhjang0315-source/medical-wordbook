// 위키데이터와 한국어 위키백과에서 공개 의학 자료를 받는다. 사용: node tools/collect-open-data.js <저장할 폴더>
// 받은 응답은 폴더의 cache/ 에 남겨, 중간에 끊겨도 다시 돌리면 이어서 받는다.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), out = process.argv[2], cache = path.join(out, 'cache');
fs.mkdirSync(cache, { recursive: true });
const UA = { 'user-agent': 'open-medical-glossary-builder/1.0 (non-commercial study tool)' }, wait = ms => new Promise(r => setTimeout(r, ms));
async function get(url, body) {
  const f = path.join(cache, crypto.createHash('md5').update(url + (body || '')).digest('hex') + '.json');
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f));
  for (let n = 0; ; n++) {
    let r, hold = 5 * (n + 1);
    try {
      r = await fetch(url, body ? { method: 'POST', headers: { ...UA, accept: 'application/sparql-results+json', 'content-type': 'application/x-www-form-urlencoded' }, body: 'query=' + encodeURIComponent(body) } : { headers: UA });
      if (r.ok) { const j = JSON.parse(await r.text()); fs.writeFileSync(f, JSON.stringify(j)); await wait(body ? 1500 : 300); return j; }
      hold = Math.max(hold, +r.headers.get('retry-after') || 0);
    } catch (e) { if (n > 8) throw e; }
    if (n > 8 || (r && !r.ok && r.status < 500 && r.status !== 429)) throw new Error('http ' + (r && r.status));
    await wait(hold * 1000 + 500);
  }
}
const q = async s => (await get('https://query.wikidata.org/sparql', s)).results.bindings;
const qid = b => b.value.split('/').pop();
const Q = { icd10: '?i wdt:P494 ?c', icd10cm: '?i wdt:P4229 ?c', atc: '?i wdt:P267 ?c', fma: '?i wdt:P1402 ?c', symptom: '?x wdt:P780 ?i', treats: '?x wdt:P2176 ?i', proc: '?i wdt:P1692 ?c', loinc: '?i wdt:P4338 ?c', spec: '?i wdt:P1995 ?c',
  mC: '?i wdt:P672 ?c. FILTER(STRSTARTS(?c,"C"))', mE: '?i wdt:P672 ?c. FILTER(STRSTARTS(?c,"E"))', mA: '?i wdt:P672 ?c. FILTER(STRSTARTS(?c,"A"))', mF: '?i wdt:P672 ?c. FILTER(STRSTARTS(?c,"F03"))' };
const PROP = { P31: 'inst', P494: 'icd', P4229: 'icd', P267: 'atc', P1995: 'sp', P780: 'sy', P2176: 'dr', P828: 'cu', P2175: 'tr', P927: 'loc', P672: 'mesh' };
const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n)), vals = a => `VALUES ?i { ${a.map(x => 'wd:' + x).join(' ')} }`;
(async () => {
  const ids = {};
  for (const [k, p] of Object.entries(Q)) { const r = await q(`SELECT DISTINCT ?i WHERE { ${p}. ?i rdfs:label ?l. FILTER(LANG(?l)="ko") }`); for (const b of r) (ids[qid(b.i)] = ids[qid(b.i)] || []).push(k); console.log(k, r.length); }
  const all = Object.keys(ids), E = {}; console.log('items', all.length);
  for (const id of all) E[id] = { al: [], inst: [], icd: [], atc: [], sp: [], sy: [], dr: [], cu: [], tr: [], loc: [], mesh: [] };
  for (const c of chunks(all, 300)) {
    for (const b of await q(`SELECT ?i ?k ?t WHERE { ${vals(c)} { ?i rdfs:label ?t. FILTER(LANG(?t)="ko") BIND("ko" AS ?k) } UNION { ?i rdfs:label ?t. FILTER(LANG(?t)="en") BIND("en" AS ?k) } UNION { ?i skos:altLabel ?t. FILTER(LANG(?t)="ko") BIND("al" AS ?k) } UNION { ?i schema:description ?t. FILTER(LANG(?t)="ko") BIND("dk" AS ?k) } UNION { ?a schema:about ?i; schema:isPartOf <https://ko.wikipedia.org/>; schema:name ?t. BIND("w" AS ?k) } }`)) {
      const e = E[qid(b.i)]; if (b.k.value === 'al') e.al.push(b.t.value); else e[b.k.value] = b.t.value; }
    for (const b of await q(`SELECT ?i ?p ?v WHERE { ${vals(c)} VALUES ?p { ${Object.keys(PROP).map(p => 'wdt:' + p).join(' ')} } ?i ?p ?v }`)) {
      const a = E[qid(b.i)][PROP[qid(b.p)]], v = b.v.type === 'uri' ? qid(b.v) : b.v.value; if (!a.includes(v)) a.push(v); }
  }
  const ref = new Set(), labs = {}; for (const id of all) for (const k of ['sp', 'sy', 'dr', 'cu', 'tr', 'loc', 'inst']) for (const r of E[id][k]) if (!E[r] && /^Q\d+$/.test(r)) ref.add(r); console.log('refs', ref.size);
  for (const c of chunks([...ref], 400)) for (const b of await q(`SELECT ?i ?t WHERE { ${vals(c)} ?i rdfs:label ?t. FILTER(LANG(?t) IN ("ko","en")) }`)) (labs[qid(b.i)] = labs[qid(b.i)] || {})[b.t['xml:lang']] = b.t.value;
  fs.writeFileSync(path.join(out, 'wd.json'), JSON.stringify({ ids, E, labs }));
  const T = all.map(i => E[i].w).filter(Boolean), X = {}; console.log('wiki titles', T.length);
  for (const c of chunks(T, 20)) { let cont = ''; do {
    const j = await get('https://ko.wikipedia.org/w/api.php?action=query&format=json&prop=extracts&exintro=1&explaintext=1&exlimit=20&redirects=1&titles=' + encodeURIComponent(c.join('|')) + cont);
    for (const p of Object.values((j.query || {}).pages || {})) if (p.extract) X[p.title] = p.extract;
    for (const r of ((j.query || {}).redirects || [])) X['>' + r.from] = r.to;
    cont = j.continue ? '&' + new URLSearchParams(j.continue) : ''; } while (cont); }
  fs.writeFileSync(path.join(out, 'kw.json'), JSON.stringify(X)); console.log('done', Object.keys(X).length);
})().catch(e => { console.error('FAILED', e); process.exit(1); });
