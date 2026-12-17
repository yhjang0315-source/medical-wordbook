// 귀의 속 구조 모식도. 공개 3D 자료에 속귀가 없어, 교과서에 나오는 크기와 배치를 따라 관과 공 모양으로 그린다(실제 사람을 잰 모양이 아니다).
// parts(E, s): E 는 바깥귀길 입구(미터), s 는 몸의 왼쪽 1 / 오른쪽 -1. 좌표계는 y 위, +z 앞, +x 몸의 왼쪽.
const V = { add: (a, b) => a.map((x, i) => x + b[i]), sub: (a, b) => a.map((x, i) => x - b[i]), mul: (a, k) => a.map(x => x * k), dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm: a => V.mul(a, 1 / (Math.hypot(...a) || 1)) };
// 길을 따라가는 관. r 은 숫자이거나 (0~1) => 반지름
function tube(path, r, seg = 14, closed = false) {
  const pos = [], idx = [], n = path.length, R = typeof r === 'function' ? r : () => r; let u = null;
  for (let i = 0; i < n; i++) { const t = V.norm(V.sub(path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], path[closed ? (i + n - 1) % n : Math.max(0, i - 1)]));
    u = u || (Math.abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0]); u = V.norm(V.sub(u, V.mul(t, V.dot(u, t)))); const w = V.cross(t, u), q = R(i / (n - 1));
    for (let k = 0; k < seg; k++) { const a = k / seg * 2 * Math.PI; pos.push(...V.add(path[i], V.add(V.mul(u, Math.cos(a) * q), V.mul(w, Math.sin(a) * q)))); } }
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + (k + 1) % seg, c = ((i + 1) % n) * seg + k, d = ((i + 1) % n) * seg + (k + 1) % seg; idx.push(a, b, c, b, d, c); }
  if (!closed) for (const [i, f] of [[0, 1], [n - 1, 0]]) { const c = pos.length / 3; pos.push(...path[i]); for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + (k + 1) % seg; idx.push(...(f ? [c, b, a] : [c, a, b])); } }
  return { pos, idx };
}
function ball(c, r, axes, N = 18) { const pos = [], idx = [], A = axes || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let i = 0; i <= N; i++) for (let k = 0; k < N * 2; k++) { const p = i / N * Math.PI, t = k / N * Math.PI, d = [Math.sin(p) * Math.cos(t), Math.cos(p), Math.sin(p) * Math.sin(t)]; pos.push(...A.reduce((o, a, j) => V.add(o, V.mul(a, d[j] * r[j])), c)); }
  for (let i = 0; i < N; i++) for (let k = 0; k < N * 2; k++) { const a = i * N * 2 + k, b = i * N * 2 + (k + 1) % (N * 2), e = a + N * 2, f = b + N * 2; idx.push(a, b, e, b, f, e); }
  return { pos, idx }; }
const join = (...g) => { const pos = [], idx = []; for (const o of g) { const b = pos.length / 3; for (const v of o.pos) pos.push(v); for (const i of o.idx) idx.push(b + i); } return { pos, idx }; };
const curve = (pts, n = 40) => { const o = []; for (let i = 0; i < n; i++) { const t = i / (n - 1) * (pts.length - 1), k = Math.min(pts.length - 2, t | 0), f = t - k, P = j => pts[Math.max(0, Math.min(pts.length - 1, j))], a = P(k - 1), b = P(k), c = P(k + 1), d = P(k + 2);
  o.push(b.map((_, x) => .5 * (2 * b[x] + (c[x] - a[x]) * f + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * f * f + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * f * f * f))); } return o; };
// l, u, f: 바깥(귓바퀴 쪽)에서 안쪽으로 mm, 위로 mm, 앞으로 mm
function parts(E, s) {
  const p = (l, u, f) => [E[0] - s * l / 1000, E[1] + u / 1000, E[2] + f / 1000], d = (l, u, f) => V.norm([-s * l, u, f]), mm = x => x / 1000, o = {};
  o.canal = tube(curve([p(0, 0, 0), p(8, 1.5, -1), p(16, 1.5, 1), p(24, 0, 2.5)]), t => mm(3.9 - 1.1 * Math.sin(t * Math.PI)), 20);
  o.drum = ball(p(25, 0, 3), [mm(4.6), mm(.25), mm(4.2)], [d(.45, 1, 0), d(1, -.45, 0), d(0, 0, 1)]);
  o.malleus = join(tube(curve([p(25.6, -1.5, 3), p(26, 1.5, 3), p(26.4, 4.5, 3.2)], 16), t => mm(.4 + .35 * t), 10), ball(p(26.6, 5.8, 3.2), [mm(1.2), mm(1.5), mm(1.2)]));
  o.incus = join(ball(p(27, 5.6, 1), [mm(1.2), mm(1.4), mm(1.6)]), tube(curve([p(27, 5.4, .3), p(27.1, 6, -2.4)], 8), t => mm(.8 - .45 * t), 10), tube(curve([p(27.2, 4.8, .8), p(27.6, 2.2, .9), p(28.3, 1, 1)], 14), t => mm(.75 - .4 * t), 10));
  o.stapes = join(tube(curve([p(28.4, 1, 1), p(29.4, 1, 2.1), p(31.2, 1, 2.3)], 14), mm(.22), 8), tube(curve([p(28.4, 1, 1), p(29.4, 1, -.1), p(31.2, 1, -.3)], 14), mm(.22), 8), ball(p(31.3, 1, 1), [mm(.2), mm(.75), mm(1.6)], [d(1, 0, 0), d(0, 1, 0), d(0, 0, 1)]));
  o.tube = tube(curve([p(27, -1, 5.5), p(33, -5, 13), p(40, -11, 23), p(45, -15, 29)]), t => mm(1.6 - 1 * Math.sin(Math.min(1, t * 1.6) * Math.PI) + 1.2 * Math.max(0, t - .6)), 14);
  const ves = p(34.5, 1.5, 1), ring = (c, a, b, r) => tube(Array.from({ length: 44 }, (_, i) => { const t = -.75 * Math.PI + i / 43 * 1.5 * Math.PI; return V.add(c, V.add(V.mul(a, Math.cos(t) * mm(r)), V.mul(b, Math.sin(t) * mm(r)))); }), t => mm(.55 + .55 * Math.max(0, 1 - t * 9)), 12);
  o.vestibule = ball(ves, [mm(2.6), mm(2.4), mm(3)]);
  // 세 반고리관은 서로 직각이다: 앞은 앞바깥쪽, 뒤는 뒤바깥쪽으로 선 면, 가쪽은 30도 기운 수평면
  o.semi_ant = ring(p(33.6, 5.2, .4), d(0, 1, 0), d(-1, 0, 1), 3.3); o.semi_post = ring(p(33.4, 2.6, -3.6), d(-1, 0, -1), d(0, 1, 0), 3.2); o.semi_lat = ring(p(31.6, 2.4, -1.6), d(-1, 0, -.6), d(.5, .45, -.85), 2.7);
  // 달팽이관: 두 바퀴 반
  const ax = d(-.75, -.15, .65), a1 = V.norm(V.cross(ax, [0, 1, 0])), a2 = V.cross(ax, a1), cc = p(37.5, -1.6, 5.2);
  o.cochlea = tube(Array.from({ length: 150 }, (_, i) => { const t = i / 149, a = t * 5 * Math.PI * s + 2.4, r = mm(4.1 * (1 - .78 * t)); return V.add(cc, V.add(V.mul(ax, mm(4.8 * t)), V.add(V.mul(a1, Math.cos(a) * r), V.mul(a2, Math.sin(a) * r)))); }), t => mm(1.25 - .7 * t), 14);
  o.nerve = join(tube(curve([p(38, -1.5, 4), p(43, 0, 1), p(52, 1, -3)]), mm(1.1), 12), tube(curve([p(36, 2.5, 0), p(42, 2, -.8), p(52, 2.6, -4)]), mm(1), 12));
  return Object.entries(o).map(([name, g]) => ({ name, pos: new Float32Array(g.pos), idx: new Uint32Array(g.idx) }));
}
module.exports = { parts };
if (require.main === module) { // 점검: 번호가 범위 안에 있고, 크기가 상식 범위다
  const assert = require('assert'); for (const s of [1, -1]) for (const g of parts([s * .07, 1.5, 0], s)) { assert(g.idx.every(i => i < g.pos.length / 3), g.name); assert(g.pos.every(Number.isFinite), g.name); for (let i = 0; i < g.pos.length; i += 3) assert(g.pos[i] * s > 0 && Math.abs(g.pos[i + 1] - 1.5) < .03, g.name); }
  console.log('ear ok');
}
