// 위키미디어 공용에서 조직(현미경) 사진과 실물 표본 사진 후보를 찾는다(8초에 한 번). 결과는 <출력 폴더>/tissue.json.
// 사용: node commons3.js <출력 폴더>
const fs = require('fs'), path = require('path');
const UA = { 'User-Agent': 'MedicalWordbookStudyPage/1.0 (educational static page; generic client)' };
const Q = {
  bone_c: 'osteon compact bone', bone_s: 'spongy bone histology', marrow: 'bone marrow histology megakaryocyte', cart: 'hyaline cartilage histology', skel: 'skeletal muscle histology',
  card: 'cardiac muscle histology intercalated disc', smooth: 'smooth muscle tissue', tendon: 'tendon histology', cortex: 'pyramidal neuron cerebral cortex', cbell: 'Purkinje cells cerebellum histology',
  cord: 'spinal cord histology', nerve: 'peripheral nerve histology', retina: 'retina histology layers', trachea: 'trachea epithelium histology', alveoli: 'lung alveoli histology',
  artery: 'artery histology tunica media', aorta: 'aorta histology elastic', liver: 'normal liver micrograph', gall: 'gallbladder histology', spleen: 'spleen histology', panc: 'islet of Langerhans histology',
  glom: 'kidney glomerulus histology', stomach: 'stomach histology', esoph: 'esophagus histology', villi: 'small intestine histology', colon: 'colon histology', bladder: 'transitional epithelium bladder',
  adrenal: 'adrenal gland histology', thyroid: 'thyroid histology', prostate: 'prostate histology', uterus: 'endometrium histology', ovary: 'ovary follicle histology', breast: 'histology normal breast', skin: 'skin histology epidermis',
  tonsil: 'tonsil histology', append: 'appendix histology', tooth: 'tooth histology dentin', thymus: 'thymus histology', pituitary: 'pituitary histology', fat: 'adipose tissue histology', lymph: 'lymph node histology'
};
const strip = s => (s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
(async () => {
  const file = path.join(process.argv[2], 'tissue.json'), out = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  for (const [k, q] of Object.entries(Q)) {
    if (out[k] && out[k].length) continue;
    await new Promise(r => setTimeout(r, 8000));
    const u = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', generator: 'search', gsrsearch: q + ' filetype:bitmap', gsrnamespace: '6', gsrlimit: '10',
      prop: 'imageinfo', iiprop: 'url|extmetadata|size', iiurlwidth: '330', format: 'json' });
    let j; try { const r = await fetch(u, { headers: UA }), t = await r.text(); if (t[0] !== '{') { console.log('RATE LIMITED at', k); break; } j = JSON.parse(t); } catch (e) { console.log('ERR', k, String(e).slice(0, 60)); continue; }
    if (!j.query) console.log('NONE', k, JSON.stringify(j).slice(0, 200));
    out[k] = Object.values((j.query || {}).pages || {}).sort((a, b) => a.index - b.index).map(p => { const i = p.imageinfo[0], m = i.extmetadata || {};
      return { title: p.title, w: i.width, h: i.height, url: i.url, thumb: i.thumburl, page: i.descriptionurl, lic: strip(m.LicenseShortName && m.LicenseShortName.value), by: strip(m.Artist && m.Artist.value).slice(0, 80), desc: strip(m.ImageDescription && m.ImageDescription.value).slice(0, 200) }; });
    fs.writeFileSync(file, JSON.stringify(out));
    console.log('\n## ' + k); out[k].forEach((r, i) => console.log(`${i} [${r.lic}] ${r.title.slice(5, 95)} (${r.w}x${r.h}) ${r.desc.slice(0, 90)}`));
  }
})();
