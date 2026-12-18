// 여성(HRA, Visible Human Female) 장기·피부 모델을 세분화한 부위마다 따로 묶어 만든다. 파일 모양은 mesh-v2.js.
// 사용: node build-detail-f.js <GLB 폴더> <출력 폴더>
// 좌표계는 build3.js 와 같다(피부 기준, 키 1.63m). GLB 안의 노드 이름과 그 윗 노드 이름으로 부위를 정한다(detail-rules.js).
const path = require('path');
const { Builder, ready, readGlb } = require('./mesh-v2');
const { fineId } = require('./detail-rules');
const [dir, outDir] = process.argv.slice(2);
// 묶음 -> [파일, 삼각형 예산]
const PLAN = { brain: [['3d-allen-f-brain', 26000]], eye: [['3d-vh-f-eye-l', 2400], ['3d-vh-f-eye-r', 2400]], nose: [['3d-vh-f-larynx', 900], ['3d-vh-f-palatine-tonsil-l', 250], ['3d-vh-f-palatine-tonsil-r', 250]],
  lung: [['3d-vh-f-lung', 9000], ['3d-vh-f-trachea', 700], ['3d-vh-f-main-bronchus', 800]], heart: [['3d-vh-f-heart', 9000]], liver: [['3d-vh-f-liver', 3500]], spleen: [['3d-vh-f-spleen', 800]],
  pancreas: [['3d-vh-f-pancreas', 1200]], kidney: [['3d-vh-f-kidney-l', 3600], ['3d-vh-f-kidney-r', 3600], ['3d-vh-f-renal-pelvis-l', 200], ['3d-vh-f-renal-pelvis-r', 200], ['3d-vh-f-ureter-l', 600], ['3d-vh-f-ureter-r', 600]],
  colon: [['3d-sbu-f-large-intestine', 4500]], bowel: [['3d-vh-f-small-intestine', 6000]], bladder: [['3d-vh-f-urinary-bladder', 900]], uterus: [['3d-vh-f-uterus', 1800]],
  ovary: [['3d-vh-f-ovary-l', 300], ['3d-vh-f-ovary-r', 300], ['3d-vh-f-fallopian-tube-l', 700], ['3d-vh-f-fallopian-tube-r', 700]], breast: [['3d-vh-f-mammary-gland-l', 3000], ['3d-vh-f-mammary-gland-r', 3000]],
  cord: [['3d-vh-f-spinal-cord', 2000]], vessel: [['3d-vh-f-blood-vasculature', 12000]] };
const SRC = 'HuBMAP Human Reference Atlas 3D Reference Object Library, 3D Reference Organ Set for Female (Visible Human Female), CC BY 4.0; meshes simplified, rescaled and grouped into named parts; vertex occlusion added';

(async () => {
  await ready;
  // 좌표계: 피부 전체를 기준으로 y 위, +z 앞, +x 몸의 왼쪽 (키 1.63m)
  const skin = readGlb(path.join(dir, '3d-vh-f-skin.glb')), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of skin) for (let i = 0; i < p.pos.length; i++) { const a = i % 3; lo[a] = Math.min(lo[a], p.pos[i]); hi[a] = Math.max(hi[a], p.pos[i]); }
  const s = 1.63 / (hi[1] - lo[1]), off = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
  const put = (B, parts, budget, id) => { const total = parts.reduce((a, p) => a + p.idx.length / 3, 0);
    for (const p of parts) { for (let i = 0; i < p.pos.length; i++) p.pos[i] = (p.pos[i] - off[i % 3]) * s; B.add(id(p), p.pos, p.idx, Math.max(/sclera|cornea|conjunctiva/.test(p.names[0]) ? 1600 : 80, Math.round(budget * p.idx.length / 3 / total)), .05); } };
  const O = new Builder();
  for (const [g, files] of Object.entries(PLAN)) for (const [f, budget] of files) put(O, readGlb(path.join(dir, f + '.glb')), budget * 3, p => fineId(g, p.names.concat(f)));
  O.occlude(.03); O.write(path.join(outDir, 'organs-f.json'), SRC);
  const S = new Builder(); put(S, skin, 110000, () => 'surf'); S.occlude(.06); S.write(path.join(outDir, 'skin-f.json'), SRC);
})();
