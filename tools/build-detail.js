// 남성(BodyParts3D) 골격·장기·근육·피부 모델을 세분화한 부위마다 따로 묶어 만든다.
// 사용: node build-detail.js <STL 폴더> <출력 폴더> <HRA GLB 폴더> [겹 이름]
// 눈은 이 자료에 속 구조가 없어 HRA(여성) 눈을 크기와 자리를 맞춰 넣고, 속귀는 모식도(ear.js)를 넣는다.
//   부위를 나누는 규칙은 detail-rules.js, 파일 모양은 mesh-v2.js.
const fs = require('fs'), path = require('path');
const { Builder, ready, readGlb } = require('./mesh-v2');
const { fineId } = require('./detail-rules');
const ear = require('./ear');
const [dir, outDir, hra, only] = process.argv.slice(2);
const BUDGET = {
  bone: { skull: 78000, mandible: 10000, hyoid: 900, cerv: 20000, thor: 32000, lumb: 18000, sacr: 9000, clav: 3600, scap: 11000, ster: 4500, ribs: 34000, hume: 8000, radi: 5000, ulna: 5000,
    hand: 26000, hip: 17000, femu: 10000, pate: 2000, tibi: 8000, fibu: 4400, foot: 27000, disc: 12000, liga: 9000 },
  org: { brain: 90000, heart: 26000, lung: 24000, vessel: 24000, liver: 8000, stomach: 8000, bowel: 18000, colon: 13000, kidney: 8000, spleen: 2600, gall: 1600, bladder: 2200, prostate: 1600,
    adrenal: 1600, eye: 3000, ear: 4000, nose: 4000, cord: 1600, optic: 2400, thymus: 3000, gum: 4000 },
  mus: { abs: 14000, back: 24000, biceps: 8000, triceps: 7000, calf: 15000, cuff: 8000, delt: 7000, diaph: 18000, face: 20000, forearm: 22000, glute: 18000, ham: 10000,
    lat: 8000, neck: 16000, pect: 13000, quad: 13000, trap: 8000, adduct: 10000, psoas: 5000, shin: 11000, pelvic: 4000, mother: 18000 },
  surf: { surf: 110000 }
};
const FILE = { bone: 'skeleton.json', org: 'organs.json', mus: 'muscles.json', surf: 'skin.json' }, REACH = { bone: .035, org: .03, mus: .03, surf: .06 };
const SRC = 'BodyParts3D, (c) The Database Center for Life Science licensed under CC Attribution-Share Alike 2.1 Japan; meshes simplified and grouped into named parts; vertex occlusion and fibre direction added. Eyes: HuBMAP Human Reference Atlas (Visible Human Female), CC BY 4.0, rescaled. Inner ear: schematic drawn for this app';

function readStl(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(80);
  if (b.length < 84 + n * 50) throw new Error('not a binary STL: ' + file);
  const map = new Map(), pos = new Float32Array(n * 9), idx = new Uint32Array(n * 3); let nv = 0;
  for (let t = 0; t < n; t++) for (let v = 0; v < 3; v++) {
    const o = 84 + t * 50 + 12 + v * 12, key = b.toString('latin1', o, o + 12);
    let i = map.get(key);
    if (i === undefined) { i = nv++; map.set(key, i); pos[i * 3] = b.readFloatLE(o); pos[i * 3 + 1] = b.readFloatLE(o + 4); pos[i * 3 + 2] = b.readFloatLE(o + 8); }
    idx[t * 3 + v] = i;
  }
  return { pos: pos.slice(0, nv * 3), idx };
}
const box = (pos, side) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < pos.length; i += 3) { if (side && pos[i] * side < 0) continue; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], pos[i + a]); hi[a] = Math.max(hi[a], pos[i + a]); } } return { lo, hi }; };
const tsv = f => fs.readFileSync(path.join(__dirname, f), 'utf8').trim().split(/\r?\n/).map(l => l.split('\t'));

(async () => {
  await ready;
  // 좌표계: 뼈만으로 정한다(키 1.70m, y 위, +z 앞, +x 몸의 왼쪽)
  const bones = tsv('picks.tsv'); let zlo = Infinity, zhi = -Infinity; const sac = [0, 0]; let sn = 0;
  for (const [id, g] of bones) { const { pos } = readStl(path.join(dir, id + '.stl'));
    for (let i = 0; i < pos.length; i += 3) { zlo = Math.min(zlo, pos[i + 2]); zhi = Math.max(zhi, pos[i + 2]); if (g === 'sacr') { sac[0] += pos[i]; sac[1] += pos[i + 1]; sn++; } } }
  const s = 1.70 / (zhi - zlo), xm = sac[0] / sn, ym = sac[1] / sn;
  const rows = { bone: bones.map(([id, g, sz, name]) => ({ id, g, sz: +sz, name })) };
  for (const [id, layer, g, sz, name] of [...tsv('picks2.tsv'), ...tsv('picks3.tsv')]) (rows[layer] = rows[layer] || []).push({ id, g, sz: +sz, name });
  for (const layer of Object.keys(BUDGET)) { if (only && only !== layer) continue;
    const B = new Builder();
    for (const g of Object.keys(BUDGET[layer])) {
      const mine = rows[layer].filter(r => r.g === g), total = mine.reduce((a, r) => a + r.sz, 0);
      for (const r of mine) {
        const { pos, idx } = readStl(path.join(dir, r.id + '.stl'));
        for (let i = 0; i < pos.length; i += 3) { const x = pos[i], y = pos[i + 1], z = pos[i + 2]; pos[i] = (x - xm) * s; pos[i + 1] = (z - zlo) * s; pos[i + 2] = -(y - ym) * s; }
        if (g === 'eye') { for (const [q, f] of [[1, 'l'], [-1, 'r']]) { const to = box(pos, q), parts = readGlb(path.join(hra, `3d-vh-f-eye-${f}.glb`)), sc = box(parts.find(p => /_sclera_/.test(p.names[0])).pos), k = (to.hi[1] - to.lo[1]) / (sc.hi[1] - sc.lo[1]);
            const front = Math.max(...parts.map(p => box(p.pos).hi[2])), all = parts.reduce((a, p) => a + p.idx.length, 0);
            for (const p of parts) { for (let i = 0; i < p.pos.length; i++) { const a = i % 3; p.pos[i] = a === 2 ? to.hi[2] + (p.pos[i] - front) * k : (to.lo[a] + to.hi[a]) / 2 + (p.pos[i] - (sc.lo[a] + sc.hi[a]) / 2) * k; }
              B.add(fineId('eye', p.names), p.pos, p.idx, Math.max(1600, Math.round(9000 * p.idx.length / all)), .05); } } continue; }
        if (g === 'ear') for (const q of [1, -1]) { const b = box(pos, q); for (const p of ear.parts([q * .070, (b.lo[1] + b.hi[1]) / 2, (b.lo[2] + b.hi[2]) / 2 + .004], q)) B.add(fineId('ear', [p.name]), p.pos, p.idx, 1e6, .05); }
        B.add(fineId(g, [r.name]), pos, idx, Math.max(120, Math.round(BUDGET[layer][g] * r.sz / total)), layer === 'bone' ? .2 : .05,
          { fib: layer === 'mus' || g === 'liga', ten: g === 'liga' || /tendon|linea alba|iliotibial/.test(r.name) ? 1 : undefined });
      }
    }
    B.occlude(REACH[layer]); B.write(path.join(outDir, FILE[layer]), SRC);
  }
})();
