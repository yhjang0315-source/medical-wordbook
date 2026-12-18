// 실사용 모델 파일(v2)을 만드는 공통 부분. 꼭짓점마다 원본의 법선, 가려짐(주변광 차폐), 근육 결 방향을 함께 담는다.
// 파일: [헤더 길이][헤더 JSON {v:2,q,groups}] 묶음마다 [int16 좌표][int8 법선xyz + 가려짐][있으면 int8 결xyz + 힘줄][삼각형 번호]
// 삼각형은 가까운 것끼리 CHUNK 개씩 이어 두어, 앱이 눌린 자리를 빨리 찾는다.
const fs = require('fs'), path = require('path');
const { MeshoptSimplifier } = require('meshoptimizer');
const CHUNK = 256, Q = 1.8 / 32767;

// 원본 해상도에서 면적 가중 법선
function normals(pos, idx) {
  const n = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const i of [a, b, c]) { n[i] += x; n[i + 1] += y; n[i + 2] += z; } }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}
// 조각의 긴 축(주성분)을 결 방향으로, 축의 양 끝에서 가늘어지는 부분을 힘줄로 본다. 실제 섬유를 잰 값이 아니라 모양에서 어림한 값이다.
function fibres(pos) {
  const N = pos.length / 3, m = [0, 0, 0]; for (let i = 0; i < pos.length; i++) m[i % 3] += pos[i] / N;
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < pos.length; i += 3) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] += (pos[i + a] - m[a]) * (pos[i + b] - m[b]) / N;
  let d = [.3, .9, .3]; for (let k = 0; k < 60; k++) { const e = C.map(r => r[0] * d[0] + r[1] * d[1] + r[2] * d[2]), l = Math.hypot(...e) || 1; d = e.map(x => x / l); }
  const l1 = C.reduce((s, r, a) => s + d[a] * (r[0] * d[0] + r[1] * d[1] + r[2] * d[2]), 0), tr = C[0][0] + C[1][1] + C[2][2], slim = l1 / tr;
  const T = new Float32Array(N); let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < N; i++) { T[i] = (pos[i * 3] - m[0]) * d[0] + (pos[i * 3 + 1] - m[1]) * d[1] + (pos[i * 3 + 2] - m[2]) * d[2]; lo = Math.min(lo, T[i]); hi = Math.max(hi, T[i]); }
  const B = 40, cnt = Array(B).fill(0), cs = Array.from({ length: B }, () => [0, 0, 0]), rad = Array(B).fill(0), bin = i => Math.min(B - 1, (T[i] - lo) / (hi - lo || 1) * B | 0);
  for (let i = 0; i < N; i++) { const b = bin(i); cnt[b]++; for (let a = 0; a < 3; a++) cs[b][a] += pos[i * 3 + a]; }
  for (let i = 0; i < N; i++) { const b = bin(i); rad[b] += Math.hypot(...[0, 1, 2].map(a => pos[i * 3 + a] - cs[b][a] / cnt[b])) / cnt[b]; }
  const mx = Math.max(...rad), ten = new Float32Array(N), ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  if (slim > .8) for (let i = 0; i < N; i++) { const x = Math.min(B - 1.001, Math.max(0, (T[i] - lo) / (hi - lo) * B - .5)), b = x | 0, r = rad[b] + (rad[Math.min(B - 1, b + 1)] - rad[b]) * (x - b);
    ten[i] = ss(.5, .8, Math.abs((T[i] - lo) / (hi - lo) * 2 - 1)) * ss(.55, .3, r / mx); }
  return { d, ten };
}
class Builder {
  constructor() { this.parts = new Map(); }
  // pos 는 앱 좌표계로 옮긴 뒤의 원본 좌표. opt.fib: 결을 담는다, opt.ten: 힘줄 값을 이 값으로 고정
  add(id, pos, idx, target, err, opt = {}) {
    const n = normals(pos, idx); let si = idx;
    if (target * 3 < idx.length) { si = MeshoptSimplifier.simplify(idx, pos, 3, target * 3, err)[0]; if (si.length > target * 4.5) si = MeshoptSimplifier.simplify(idx, pos, 3, target * 3, 1)[0]; }
    const f = opt.fib && fibres(pos);
    if (!this.parts.has(id)) this.parts.set(id, { P: [], N: [], F: opt.fib ? [] : null, I: [] });
    const o = this.parts.get(id), base = o.P.length / 3, map = new Map();
    for (const i of si) { let j = map.get(i); if (j === undefined) { j = map.size; map.set(i, j);
        for (let a = 0; a < 3; a++) { o.P.push(pos[i * 3 + a]); o.N.push(n[i * 3 + a]); } if (f) o.F.push(...f.d, opt.ten === undefined ? f.ten[i] : opt.ten); } o.I.push(base + j); }
  }
  // 가려짐: 겹 전체를 장애물로 두고 꼭짓점마다 반구로 광선을 쏜다
  occlude(maxD, rays = 28) {
    const T = require('three'), { MeshBVH } = require('three-mesh-bvh');
    const all = [...this.parts.values()], P = new Float32Array(all.reduce((s, o) => s + o.P.length, 0)), I = new Uint32Array(all.reduce((s, o) => s + o.I.length, 0)); let p = 0, q = 0;
    for (const o of all) { const b = p / 3; P.set(o.P, p); for (const i of o.I) I[q++] = b + i; p += o.P.length; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setIndex(new T.BufferAttribute(I, 1));
    const bvh = new MeshBVH(g), ray = new T.Ray(), n = new T.Vector3(), d = new T.Vector3(), dirs = [];
    for (let k = 0; k < rays; k++) { const z = 1 - (2 * k + 1) / rays, a = k * 2.399963, r = Math.sqrt(1 - z * z); dirs.push(new T.Vector3(r * Math.cos(a), r * Math.sin(a), z)); }
    for (const o of all) { o.A = new Float32Array(o.P.length / 3);
      for (let i = 0; i < o.A.length; i++) { n.fromArray(o.N, i * 3); let s = 0;
        for (const k of dirs) { d.copy(k).add(n); if (d.lengthSq() < 1e-6) continue; d.normalize(); ray.origin.fromArray(o.P, i * 3).addScaledVector(n, 4e-4); ray.direction.copy(d);
          const h = bvh.raycastFirst(ray, T.DoubleSide, 0, maxD); s += h ? Math.sqrt(h.distance / maxD) : 1; }
        o.A[i] = s / rays; } }
  }
  write(file, source) {
    const pad = b => { const buf = Buffer.from(b.buffer, b.byteOffset, b.byteLength), r = buf.length % 4; return r ? Buffer.concat([buf, Buffer.alloc(4 - r)]) : buf; };
    const groups = [], chunks = []; let tris = 0;
    for (const [id, o] of this.parts) {
      // 삼각형을 반으로 계속 나눠 가까운 것끼리 모으고, 처음 쓰이는 차례로 꼭짓점 번호를 다시 매긴다
      const nt = o.I.length / 3, cen = new Float32Array(nt * 3); for (let t = 0; t < nt; t++) for (let a = 0; a < 3; a++) cen[t * 3 + a] = (o.P[o.I[t * 3] * 3 + a] + o.P[o.I[t * 3 + 1] * 3 + a] + o.P[o.I[t * 3 + 2] * 3 + a]) / 3;
      const order = []; const split = l => { if (l.length <= CHUNK) { order.push(...l); return; }
        const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const t of l) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], cen[t * 3 + a]); hi[a] = Math.max(hi[a], cen[t * 3 + a]); }
        const ax = [0, 1, 2].sort((x, y) => hi[y] - lo[y] - hi[x] + lo[x])[0]; l.sort((x, y) => cen[x * 3 + ax] - cen[y * 3 + ax]);
        const m = Math.ceil(l.length / CHUNK / 2) * CHUNK; split(l.slice(0, m)); split(l.slice(m)); };
      split(Array.from({ length: nt }, (_, t) => t));
      const map = new Map(), I = new Uint32Array(nt * 3); let w = 0; for (const t of order) for (let c = 0; c < 3; c++) { const v = o.I[t * 3 + c]; let j = map.get(v); if (j === undefined) { j = map.size; map.set(v, j); } I[w++] = j; }
      const nv = map.size, u32 = nv > 65535, pq = new Int16Array(nv * 3), nq = new Int8Array(nv * 4), fq = o.F && new Int8Array(nv * 4), b8 = x => Math.max(-127, Math.min(127, Math.round(x * 127)));
      for (const [v, j] of map) { for (let a = 0; a < 3; a++) { pq[j * 3 + a] = Math.max(-32767, Math.min(32767, Math.round(o.P[v * 3 + a] / Q))); nq[j * 4 + a] = b8(o.N[v * 3 + a]); } nq[j * 4 + 3] = b8(o.A[v]);
        if (fq) for (let a = 0; a < 4; a++) fq[j * 4 + a] = b8(o.F[v * 4 + a]); }
      chunks.push(pad(pq), pad(nq)); if (fq) chunks.push(pad(fq)); chunks.push(pad(u32 ? I : new Uint16Array(I)));
      groups.push({ id, nv, ni: I.length, u32: u32 ? 1 : 0, f: fq ? 1 : 0 }); tris += nt;
    }
    let head = Buffer.from(JSON.stringify({ v: 2, q: Q, groups }), 'utf8'); if (head.length % 4) head = Buffer.concat([head, Buffer.alloc(4 - head.length % 4, 0x20)]);
    const len = Buffer.alloc(4); len.writeUInt32LE(head.length); const bin = Buffer.concat([len, head, ...chunks]);
    fs.writeFileSync(file, JSON.stringify({ source, b64: bin.toString('base64') }));
    console.log(path.basename(file), 'parts', groups.length, 'tris', tris, 'MB', (bin.length * 4 / 3 / 1e6).toFixed(2), '|', groups.map(g => g.id).join(' '));
  }
}
const CT = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] };
const GET = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' };

// GLB 를 읽어 메시가 달린 노드마다 {names: [자기 이름, 윗 노드 이름...], pos, idx} 를 돌려준다(이 파일들에는 노드 변환이 없다)
function readGlb(f) {
  const b = fs.readFileSync(f); let o = 12, json, bin;
  while (o < b.length) { const len = b.readUInt32LE(o), type = b.readUInt32LE(o + 4), d = b.subarray(o + 8, o + 8 + len); if (type === 0x4E4F534A) json = JSON.parse(d.toString('utf8')); else if (type === 0x004E4942) bin = d; o += 8 + len; }
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const acc = i => { const a = json.accessors[i], v = json.bufferViews[a.bufferView], [T, sz] = CT[a.componentType], n = { SCALAR: 1, VEC3: 3 }[a.type];
    const start = (v.byteOffset || 0) + (a.byteOffset || 0), stride = v.byteStride || sz * n, out = new T(a.count * n);
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = dv[GET[a.componentType]](start + k * stride + c * sz, true);
    return out; };
  const par = {}; json.nodes.forEach((n, i) => (n.children || []).forEach(c => { par[c] = i; }));
  const out = [];
  json.nodes.forEach((node, ni) => { if (node.mesh === undefined) return;
    if (node.matrix || node.translation || node.rotation || node.scale) throw new Error('node transform in ' + f + ': ' + node.name);
    const names = []; for (let i = ni; i !== undefined; i = par[i]) names.push(json.nodes[i].name || '');
    const map = new Map(), pos = [], idx = [];
    for (const p of json.meshes[node.mesh].primitives) { if (p.mode !== undefined && p.mode !== 4) continue;
      const P = acc(p.attributes.POSITION), I = p.indices !== undefined ? acc(p.indices) : Uint32Array.from({ length: P.length / 3 }, (_, i) => i), local = new Uint32Array(P.length / 3);
      for (let i = 0; i < P.length; i += 3) { const key = P[i] + ',' + P[i + 1] + ',' + P[i + 2]; let j = map.get(key); if (j === undefined) { j = pos.length / 3; map.set(key, j); pos.push(P[i], P[i + 1], P[i + 2]); } local[i / 3] = j; }
      for (let i = 0; i + 2 < I.length; i += 3) { const a = local[I[i]], b2 = local[I[i + 1]], c = local[I[i + 2]]; if (a !== b2 && b2 !== c && a !== c) idx.push(a, b2, c); } }
    if (idx.length) out.push({ names, pos: new Float32Array(pos), idx: new Uint32Array(idx) }); });
  return out;
}
module.exports = { readGlb, Builder, ready: MeshoptSimplifier.ready };
