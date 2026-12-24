// Prompt Gallery 美術館：環形展廳。走動與鏡頭數學改自 Motionsites-AI/ghost-gallery（MIT，見 THIRD-PARTY.md）。
import * as THREE from './assets/three.module.min.js';

const PG = window.PG, $ = id => document.getElementById(id), TAU = Math.PI * 2;
const root = $('museum'), canvas = $('museumCanvas'), veil = $('mVeil');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const esc = PG.esc, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;

/* ---------- 可調整的設定 ---------- */
const ROOM_COLORS = ['#3f6f66', '#b4694d', '#35607c', '#c08f45', '#6d7550', '#7d5468', '#2f4a5c', '#96504c', '#4f7f78', '#5d5a86', '#8a6a4f', '#35604a', '#3b5f86', '#8c3f3a', '#a9803f', '#4d5560', '#6a4668']; // 各展廳牆色，依分類順序循環
const LOBBY_COLOR = '#e9e0cd', IVORY = '#f1eadb', INK = '#23322f';
const H = 5.2, WIDE = 5.8, PY = 1.98;           // 牆高、走廊寬、畫作中心高度（公尺）
const MAXW = 2.35, MAXH = 1.95, MAT = .13;      // 畫作最大寬高、襯紙寬
const LOBBY_LEN = 12, SLOT = 3.5, ROOM_PAD = 1.7; // 大廳長度、每幅畫的間距、展廳前後留白
const CN = ['一','二','三','四','五','六','七','八','九','十'];
const cn = n => n <= 10 ? CN[n - 1] : n < 20 ? '十' + CN[n - 11] : String(n), roomNo = n => '第' + cn(n) + '展廳';

let renderer, scene, camera, world = null, wall = {}, lay = null, sig = '', started = false, active = false, dirty = true;
const resPx = new THREE.Vector2(1, 1); let reflect = null;
let W = 1, Ht = 1, solids = [], loadQ = [], loading = 0, gen = 0;
const st = { mode: 'walk', s: 0, target: 0, pose: null, glide: null, focus: -1 };

/* ---------- 貼圖 ---------- */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t;
}
const grad = stops => canvasTex(4, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); stops.forEach(([o, c]) => g.addColorStop(o, c)); x.fillStyle = g; x.fillRect(0, 0, w, h); });
const shared = {};
function noiseCanvas(n, oct, lo, hi, seed) { // 可無縫重複的灰階雜訊：灰泥、石材、木紋的底
  const f = new Float32Array(n * n); let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; let tot = 0;
  for (const [cx, cy, amp] of oct) { const g = Array.from({ length: cx * cy }, rnd); tot += amp;
    for (let y = 0; y < n; y++) { const fy = y / n * cy, y0 = fy | 0, ty = fy - y0, wy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % cy;
      for (let x = 0; x < n; x++) { const fx = x / n * cx, x0 = fx | 0, tx = fx - x0, wx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % cx;
        f[y * n + x] += amp * lerp(lerp(g[y0 * cx + x0], g[y0 * cx + x1], wx), lerp(g[y1 * cx + x0], g[y1 * cx + x1], wx), wy); } } }
  const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const v = lerp(lo, hi, f[i] / tot); d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; } x.putImageData(d, 0, 0); return c;
}
function tile(c, srgb) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
function makeShared() {
  shared.plaster = tile(noiseCanvas(512, [[4, 4, 1], [11, 11, .8], [37, 29, .55], [96, 88, .4], [256, 256, .35]], 0, 255, 11));
  shared.plasterMap = tile(noiseCanvas(256, [[3, 3, 1], [9, 9, .6], [128, 128, .4]], 226, 255, 5), true);
  shared.wood = tile(noiseCanvas(256, [[2, 24, 1], [4, 80, .8], [8, 200, .7]], 176, 255, 9), true);
  const c = noiseCanvas(1024, [[3, 3, 1], [8, 8, .7], [24, 24, .35], [256, 256, .25]], 206, 250, 23), x = c.getContext('2d'), w = 1024; // 石材地磚
  x.globalCompositeOperation = 'multiply'; x.fillStyle = '#efe3cd'; x.fillRect(0, 0, w, w); x.globalCompositeOperation = 'source-over';
  let q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647, cols = ['#b99a80', '#a9745c', '#8b9c90', '#fbf6ea', '#94876f'];
  for (let i = 0; i < 7000; i++) { x.globalAlpha = .12 + rnd() * .38; x.fillStyle = cols[rnd() * cols.length | 0]; const z = .8 + rnd() * 2.8; x.beginPath(); x.ellipse(rnd() * w, rnd() * w, z, z * (.4 + rnd() * .5), rnd() * 6, 0, 7); x.fill(); }
  x.globalAlpha = 1; x.strokeStyle = 'rgba(112,94,70,.5)'; x.lineWidth = 3; x.strokeRect(0, 0, w, w);
  shared.floor = tile(c, true);
  shared.skirt = grad([[0, '#fbf5e8'], [.12, '#e6dcc8'], [.8, '#cfc4ae'], [1, '#8f8672']]);
  shared.well = grad([[0, '#ffffff'], [.6, '#f3ecdc'], [1, '#ddd3bf']]);
  shared.lip = grad([[0, 'rgba(60,44,26,.42)'], [.4, 'rgba(60,44,26,.14)'], [1, 'rgba(60,44,26,0)']]);
}
/* 牆面光影：逐點計算投射燈光、畫框陰影、牆角暗部與灰泥起伏 */
function wallMat(color, len, back, spots, amb) {
  const m = new THREE.MeshBasicMaterial({ color, side: back ? THREE.BackSide : THREE.FrontSide }), n = Math.max(1, spots.length);
  const arr = Array.from({ length: n }, (_, i) => spots[i] || new THREE.Vector4(-99, 1, 1, 0));
  m.customProgramCacheKey = () => 'wall' + n;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uSpot: { value: arr }, uLen: { value: len }, uAmb: { value: amb }, uN: { value: shared.plaster } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vW; uniform vec4 uSpot[${n}]; uniform float uLen; uniform float uAmb; uniform sampler2D uN;`)
      .replace('#include <map_fragment>', `
      vec2 p = vec2(vW.x * uLen, vW.y * ${H.toFixed(2)}); vec2 q = p / 2.1;
      float a0 = texture2D(uN, q).r, a1 = texture2D(uN, q + vec2(.0025, .006)).r, big = texture2D(uN, p / 7.3).r;
      vec3 L = vec3(uAmb + .1 * smoothstep(0., 4.5, p.y));
      for (int i = 0; i < ${n}; i++) { vec4 s = uSpot[i];
        vec3 lp = vec3(s.x, ${(H - .25).toFixed(2)}, 1.55), d = vec3(p, 0.) - lp, ax = normalize(vec3(s.x, ${(PY - .1).toFixed(2)}, 0.) - lp); float r2 = dot(d, d), k = inversesqrt(r2);
        float cone = smoothstep(.775, .97, dot(d * k, ax));
        L += vec3(1., .9, .74) * 8.2 * cone * (1.55 * k) / r2;
        vec2 e = abs(p - vec2(s.x, ${PY.toFixed(2)} - .1)) - s.yz; float sd = length(max(e, 0.)) + min(max(e.x, e.y), 0.);
        L *= 1. - s.w * .5 * (1. - smoothstep(-.06, .2, sd));
      }
      float edge = min(p.x, uLen - p.x);
      L *= (1. - .42 * exp(-p.y * 3.2)) * (1. - .34 * exp(-(${H.toFixed(2)} - p.y) * 2.6)) * (1. - .3 * exp(-edge * 2.4));
      L *= 1. + (a1 - a0) * .55 + (big - .5) * .1 + (a0 - .5) * .05;
      diffuseColor.rgb *= L;`);
  }; return m;
}
/* 地板：模糊倒影＋菲涅耳反射（斜看越亮） */
function floorMat() {
  const m = new THREE.MeshBasicMaterial({ map: shared.floor });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uR: { value: reflect.texture }, uRes: { value: resPx }, uRad: { value: new THREE.Vector2(lay.RI, lay.RO) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; uniform sampler2D uR; uniform vec2 uRes; uniform vec2 uRad;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      float rr = length(vP.xz), wall = max(0., min(rr - uRad.x, uRad.y - rr)); vec3 V = cameraPosition - vP; float dist = length(V), c = V.y / dist;
      diffuseColor.rgb *= (.5 + .34 * smoothstep(0., 2.6, wall)) * (1. - .45 * exp(-wall * 4.5));
      vec2 uv0 = gl_FragCoord.xy / uRes + (diffuseColor.rg - .6) * .006; vec3 R = vec3(0.); float tw = 0.;
      for (int i = -3; i <= 3; i++) for (int j = -1; j <= 1; j++) { float w = exp(-float(i * i) * .16 - float(j * j) * .5); R += w * textureLod(uR, uv0 + vec2(float(j) * .0045, float(i) * .0085), 1.6).rgb; tw += w; }
      R /= tw; float F = .12 + .8 * pow(1. - c, 3.);
      diffuseColor.rgb = mix(diffuseColor.rgb, R, clamp(F, 0., .7));`);
  }; return m;
}
const basic = o => new THREE.MeshBasicMaterial(o);

/* ---------- 平面配置：大廳 → 每個分類一間展廳 → 回到大廳 ---------- */
function layout(items) {
  const cats = [...new Set(items.map(x => x.category))].map(c => ({ name: c, items: items.filter(x => x.category === c).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true })) }));
  const len = c => Math.ceil(c.items.length / 2) * SLOT + ROOM_PAD, total = LOBBY_LEN + cats.reduce((n, c) => n + len(c), 0);
  const mid = Math.max(11, total / TAU), k = TAU / total;
  const L = { mid, RO: mid + WIDE / 2, RI: mid - WIDE / 2, rooms: [], works: [] };
  L.rooms.push({ name: '大廳', s0: 0, s1: LOBBY_LEN * k, color: LOBBY_COLOR, n: 0 }); let s = LOBBY_LEN * k;
  cats.forEach((c, i) => {
    const r = { name: c.name, s0: s, s1: s + len(c) * k, color: ROOM_COLORS[i % ROOM_COLORS.length], n: c.items.length, no: i + 1 }; L.rooms.push(r); s = r.s1;
    const out = c.items.filter((_, j) => j % 2 === 0), inn = c.items.filter((_, j) => j % 2 === 1), pad = .5 / mid, span = r.s1 - r.s0 - pad * 2;
    const put = (list, side) => list.forEach((x, j) => L.works.push({ item: x, side, s: r.s0 + pad + span * (j + .5) / list.length, room: i + 1 }));
    put(out, 1); put(inn, -1);
  });
  L.works.sort((a, b) => a.s - b.s); L.works.forEach((w, i) => w.i = i);
  return L;
}
// s = 沿走廊前進的角度；世界座標角度 a = -s
const at = (r, s, y = 0) => new THREE.Vector3(r * Math.cos(s), y, -r * Math.sin(s));
function mount(side, s, off = 0) { // 貼在牆上、面向走廊的群組；off = 離牆距離
  const g = new THREE.Group(), r = side > 0 ? lay.RO - off : lay.RI + off, p = at(r, s);
  g.position.copy(p); g.rotation.y = Math.atan2(side > 0 ? -p.x : p.x, side > 0 ? -p.z : p.z); return g;
}
const beside = (side, s, x) => side > 0 ? s - x / lay.RO : s + x / lay.RI; // 面向牆時，往右 x 公尺
function arc(r, s0, s1, y0, y1, mat, back) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, y1 - y0, Math.max(8, Math.ceil((s1 - s0) * 48)), 1, true, Math.PI / 2 + s0, s1 - s0), mat);
  mat.side = back ? THREE.BackSide : THREE.FrontSide; m.position.y = (y0 + y1) / 2; return m;
}

const STUDIO_AT = .3;
/* ---------- 建館 ---------- */
function textPlane(w, h, draw, scale = 220) {
  const t = canvasTex(Math.round(w * scale), Math.round(h * scale), (x, cw, ch) => { x.scale(scale, scale); draw(x, w, h); });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic({ map: t, transparent: true, depthWrite: false }));
}
const SCRIPT = "'PG Script','PG Serif',Georgia,serif", SERIF = "'PG Serif','Songti TC','PMingLiU',serif", SANS = "'PG Serif TC',-apple-system,'Noto Sans TC','Microsoft JhengHei',sans-serif";
function fit(x, txt, max, size, font) { do { x.font = `600 ${size}px ${font}`; size *= .95; } while (x.measureText(txt).width > max && size > .02); }
function portal(s, front, back) { // 全寬門框：分隔展廳，但不擋住長廊的視線
  const g = new THREE.Group(), hw = WIDE / 2, a = 2.62, sp = 3.62, cr = 4.22, T = .55, sh = new THREE.Shape();
  const rad = (a * a + (cr - sp) ** 2) / (2 * (cr - sp)), cy = cr - rad, th = Math.asin(a / rad);
  sh.moveTo(-hw, 0); sh.lineTo(-a, 0); sh.lineTo(-a, sp); sh.absarc(0, cy, rad, Math.PI / 2 + th, Math.PI / 2 - th, true); sh.lineTo(a, 0); sh.lineTo(hw, 0); sh.lineTo(hw, H); sh.lineTo(-hw, H); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2, curveSegments: 40 }); geo.translate(0, 0, -T / 2);
  const n = geo.attributes.normal, p = geo.attributes.position, uv = geo.attributes.uv, col = new Float32Array(n.count * 3), base = new THREE.Color(IVORY), c = new THREE.Color();
  for (let i = 0; i < n.count; i++) { const y = p.getY(i), f = Math.abs(n.getZ(i)); const k = f > .9 ? lerp(.84, 1, clamp(y / H, 0, 1)) : f > .2 ? 1 : n.getY(i) < -.5 ? .6 : .56 + .16 * clamp(y / H, 0, 1); c.copy(base).multiplyScalar(k); c.toArray(col, i * 3); uv.setXY(i, (p.getX(i) + p.getZ(i)) / 2.4, y / 2.4); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(geo, basic({ vertexColors: true, map: shared.plasterMap })); g.add(m); solids.push(m);
  [[front, 1], [back, -1]].forEach(([d, z]) => {
    const t = textPlane(4.6, .8, (x, w) => { x.fillStyle = INK; x.textAlign = 'center'; fit(x, d.big, w * .96, d.size || .38, d.size ? SCRIPT : SERIF); x.fillText(d.big, w / 2, d.size ? .395 : .45); x.font = `500 .15px ${SANS}`; x.globalAlpha = .78; x.fillText(d.small, w / 2, d.size ? .75 : .69); });
    t.position.set(0, 4.7, z * (T / 2 + .032)); if (z < 0) t.rotation.y = Math.PI; g.add(t); });
  g.position.copy(at(lay.mid, s)); g.rotation.y = s; return g; // +z 朝向走過來的人
}
// 有斷面的畫框：四邊依受光方向有明暗（上亮下暗），外高內低
function frameGeo(w, h, prof) {
  const pos = [], col = [], uv = [], ix = [], lit = [1.12, .74, .5, .74]; // 上、右、下、左
  for (let k = 0; k < prof.length - 1; k++) { const [o0, z0] = prof[k], [o1, z1] = prof[k + 1], c = (o, z) => [[-w / 2 + o, h / 2 - o, z], [w / 2 - o, h / 2 - o, z], [w / 2 - o, -h / 2 + o, z], [-w / 2 + o, -h / 2 + o, z]], A = c(o0, z0), B = c(o1, z1), dz = z1 - z0, dO = o1 - o0, L = Math.hypot(dz, dO) || 1, slope = dz / L;
    for (let e = 0; e < 4; e++) { const f = (e + 1) % 4, b = pos.length / 3, q = [A[e], A[f], B[f], B[e]], l = slope >= 0 ? lit[e] : lit[(e + 2) % 4], v = lerp(.92, l, Math.abs(slope)), len = e % 2 ? h : w; q.forEach(P => { pos.push(...P); col.push(v, v, v); }); uv.push(0, k * .31, len, k * .31, len, k * .31 + L * 2, 0, k * .31 + L * 2); ix.push(b, b + 2, b + 1, b, b + 3, b + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g;
}
function build(items) {
  gen++; loadQ = []; solids = [];
  if (world) { scene.remove(world); world.traverse(o => { o.geometry?.dispose(); if (o.material && !o.isShared) { const m = o.material; if (m.map && !Object.values(shared).includes(m.map)) m.map.dispose(); m.dispose(); } }); }
  lay = layout(items); world = new THREE.Group();
  const hall = new THREE.Group();
  lay.rooms.forEach((r, ri) => {
    for (const [rad, back] of [[lay.RO, true], [lay.RI, false]]) {
      const len = (r.s1 - r.s0) * rad, spots = lay.works.filter(w => w.room === ri && (w.side > 0) === back).map(w => w.spot = new THREE.Vector4((w.s - r.s0) * rad, 1.3, 1.1, 1));
      if (!ri && back) spots.push(new THREE.Vector4(len * STUDIO_AT, 1.5, 1.05, 1));
      const m = arc(rad, r.s0, r.s1, 0, H, wallMat(r.color, len, back, spots, ri ? .6 : .84), back); hall.add(m); solids.push(m);
      const e = back ? -1 : 1; hall.add(arc(rad + e * .025, r.s0, r.s1, 0, .16, basic({ map: shared.skirt }), back));
    }
  });
  // 天花板：中央天窗內凹，光從井口往外暈開
  const M = lay.mid, W0 = 1.05, DEEP = .55, ivory = new THREE.Color('#efe8d8'), tc = new THREE.Color();
  const strip = (r0, r1) => { const g = new THREE.RingGeometry(r0, r1, 160, 6), q = g.attributes.position, k = []; for (let i = 0; i < q.count; i++) { const d = Math.abs(Math.hypot(q.getX(i), q.getY(i)) - M); tc.copy(ivory).multiplyScalar(lerp(.9, .52, Math.pow(clamp((d - W0) / (WIDE / 2 - W0), 0, 1), .8))); k.push(tc.r, tc.g, tc.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(k, 3)); const o = new THREE.Mesh(g, basic({ vertexColors: true, side: THREE.BackSide })); o.rotation.x = -Math.PI / 2; o.position.y = H; hall.add(o); };
  strip(lay.RI - .12, M - W0); strip(M + W0, lay.RO + .12);
  const sky = new THREE.Mesh(new THREE.RingGeometry(M - W0, M + W0, 160, 1), basic({ color: '#fffdf6', side: THREE.BackSide, fog: false })); sky.rotation.x = -Math.PI / 2; sky.position.y = H + DEEP; hall.add(sky);
  for (const [rad, back] of [[M - W0, false], [M + W0, true]]) hall.add(arc(rad, 0, TAU, H, H + DEEP, basic({ map: shared.well }), back));
  const nr = Math.round(M * TAU / 1.45), ribs = new THREE.InstancedMesh(new THREE.BoxGeometry(W0 * 2, .34, .07), basic({ color: '#cfc7b5' }), nr), o = new THREE.Object3D();
  for (let i = 0; i < nr; i++) { const s = i * TAU / nr; o.position.copy(at(M, s, H + .3)); o.rotation.set(0, s, 0); o.updateMatrix(); ribs.setMatrixAt(i, o.matrix); } ribs.frustumCulled = false; hall.add(ribs);
  // 軌道燈
  const TR = 1.55, dark = '#2b2d2b';
  for (const rad of [lay.RO - TR, lay.RI + TR]) for (const b of [true, false]) hall.add(arc(rad + (b ? .02 : -.02), 0, TAU, H - .06, H, basic({ color: dark }), !b));
  const lamps = lay.works.map(w => [w.side, w.s]); lamps.push([1, lay.rooms[0].s1 * STUDIO_AT]);
  const lg = new THREE.CylinderGeometry(.055, .065, .24, 14), can = new THREE.InstancedMesh(lg, basic({ color: dark }), lamps.length), bulb = new THREE.InstancedMesh(new THREE.CircleGeometry(.05, 14), basic({ color: '#fff3d4', side: THREE.DoubleSide, fog: false }), lamps.length), up = new THREE.Vector3(0, -1, 0), fz = new THREE.Vector3(0, 0, 1), dir = new THREE.Vector3();
  lamps.forEach(([side, s], i) => { const p = at(side > 0 ? lay.RO - TR : lay.RI + TR, s, H - .2); dir.copy(at(side > 0 ? lay.RO : lay.RI, s, PY)).sub(p).normalize(); o.position.copy(p); o.quaternion.setFromUnitVectors(up, dir); o.updateMatrix(); can.setMatrixAt(i, o.matrix); o.position.addScaledVector(dir, .125); o.quaternion.setFromUnitVectors(fz, dir); o.updateMatrix(); bulb.setMatrixAt(i, o.matrix); });
  can.frustumCulled = bulb.frustumCulled = false; hall.add(can, bulb);
  // 門框
  const R = lay.rooms;
  const sm = q => q.no ? `${roomNo(q.no)}　${q.n} 種風格` : 'Prompt Studio 在這裡', last = R.length - 1;
  R.forEach((r, i) => { const nx = R[(i + 1) % R.length];
    if (i === 0 || i === last) hall.add(portal(r.s1, i === 0 ? { big: 'Prompt Gallery', small: '視覺風格美術館', size: .36 } : { big: nx.name, small: sm(nx) }, { big: r.name, small: sm(r) }));
    else for (const side of [1, -1]) { // 展廳交界：只留一道淺壁柱，長廊視線不中斷
      const g = mount(side, r.s1), b = new THREE.BoxGeometry(.42, H, .3), n = b.attributes.normal, k = []; for (let v = 0; v < n.count; v++) { const q = Math.abs(n.getX(v)) > .5 ? .66 : (b.attributes.position.getY(v) > 0 ? .98 : .8); k.push(q, q, q); }
      b.setAttribute('color', new THREE.Float32BufferAttribute(k, 3)); const m = new THREE.Mesh(b, basic({ color: IVORY, vertexColors: true, map: shared.plasterMap })); m.position.y = H / 2; g.add(m); solids.push(m); hall.add(g);
    }
    if (i) { // 展廳名稱直接寫在牆上，畫的上方
      const c = new THREE.Color(r.color), light = c.r * .3 + c.g * .6 + c.b * .1 < .26, W1 = 4.4, t = textPlane(W1, .72, (x, w) => { x.fillStyle = light ? '#fff6e2' : '#1d2a27'; x.font = `500 .15px ${SANS}`; x.fillText(roomNo(r.no), 0, .16); fit(x, r.name, w, .4, SERIF); x.fillText(r.name, 0, .58); }, 260);
      const g = mount(1, Math.min(r.s0 + (r.s1 - r.s0) / 2, r.s0 + 6 / lay.RO), W1 * W1 / 8 / lay.RO + .02); t.position.y = 4.1; g.add(t); hall.add(g); }
  });
  // 大廳的 Studio 牆
  const S = mount(1, R[0].s1 * STUDIO_AT, .14), panel = new THREE.Mesh(new THREE.BoxGeometry(3, 2.1, .08), basic({ color: '#3d746a' })); panel.position.y = PY; S.add(panel);
  const pt = textPlane(3, 2.1, (x, w) => { x.fillStyle = '#fffdf8'; x.textAlign = 'center'; x.font = `400 .42px ${SCRIPT}`; x.fillText('Prompt Studio', w / 2, .82); x.font = `500 .17px ${SANS}`; x.fillText('把看到的風格，組成自己的提示詞', w / 2, 1.22); x.font = `600 .17px ${SANS}`; x.fillText('點這裡開始 →', w / 2, 1.66); });
  pt.position.set(0, PY, .05); S.add(pt); panel.userData.studio = true; solids.push(panel); hall.add(S);
  // 畫作
  for (const w of lay.works) { w.group = new THREE.Group(); hall.add(w.group); hang(w, 4 / 3); }
  world.add(hall); lay.hall = hall;
  const fl = new THREE.Mesh(new THREE.RingGeometry(lay.RI - .12, lay.RO + .12, 256, 6), floorMat()); lay.floor = fl;
  const uv = fl.geometry.attributes.uv, fp = fl.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, fp.getX(i) / 1.8, fp.getY(i) / 1.8);
  fl.rotation.x = -Math.PI / 2; world.add(fl); scene.add(world);
  drawPlan(); dirty = true;
}
function frameSize(ar) { let w = MAXW, h = w / ar; if (h > MAXH) { h = MAXH; w = h * ar; } return [w, h]; }
function hang(w, ar, tex) { // 畫框＋襯紙＋畫＋牆上文字
  const [pw, ph] = frameSize(ar), FB = .075, fw = pw + (MAT + FB) * 2, fh = ph + (MAT + FB) * 2, R = w.side > 0 ? lay.RO : lay.RI, sag = R - Math.sqrt(R * R - fw * fw / 4);
  const g = mount(w.side, w.s, w.side > 0 ? sag : 0), back = w.side > 0 ? 0 : -sag, D = .085;
  const add = (geo, mat, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(0, PY, z); g.add(m); return m; };
  const fr = add(frameGeo(fw, fh, [[0, back], [0, D - .012], [.012, D], [FB - .018, D - .008], [FB, D - .045]]), basic({ color: '#a9784a', map: shared.wood, vertexColors: true, side: THREE.DoubleSide }), 0);
  const matG = new THREE.PlaneGeometry(fw - FB * 2, fh - FB * 2), mc = matG.attributes.position, v = []; for (let i = 0; i < mc.count; i++) { const k = mc.getY(i) > 0 ? .96 : .84; v.push(k, k, k * .985); } matG.setAttribute('color', new THREE.Float32BufferAttribute(v, 3));
  add(matG, basic({ color: '#fdf9ef', vertexColors: true }), D - .045);
  const sh = add(new THREE.PlaneGeometry(fw - FB * 2, .07), basic({ map: shared.lip, transparent: true, depthWrite: false }), D - .043); sh.position.y = PY + fh / 2 - FB - .035; // 畫框投在襯紙上的影子
  add(frameGeo(pw + .03, ph + .03, [[0, D - .043], [.015, D - .05]]), basic({ color: '#fffdf6', vertexColors: true, side: THREE.DoubleSide }), 0);
  const pg = new THREE.PlaneGeometry(pw, ph), pc = [1, 1, 1, 1, 1, 1, .9, .9, .89, .9, .9, .89]; pg.setAttribute('color', new THREE.Float32BufferAttribute(pc, 3));
  const pr = add(pg, tex ? basic({ map: tex, vertexColors: true }) : basic({ color: w.item.palette[1] || '#d8d2c2' }), D - .042);
  if (!tex && !w.item.image) { const t = textPlane(1.6, .5, (x, a) => { x.fillStyle = INK; x.textAlign = 'center'; x.font = `600 .2px ${SERIF}`; x.fillText('待新增示範圖', a / 2, .3); }); t.position.set(0, PY, D); g.add(t); }
  const x0 = w.item, c = new THREE.Color(lay.rooms[w.room].color), light = c.r * .3 + c.g * .6 + c.b * .1 < .26, wd = 1.9, lg = mount(w.side, w.s, w.side > 0 ? sag * .6 + .02 : .02);
  const lb = textPlane(wd, .46, (x, a) => {
    x.fillStyle = light ? '#fff9ec' : '#1d2a27'; fit(x, x0.name, a, .125, SERIF); x.fillText(x0.name, 0, .13); x.font = `400 .105px ${SCRIPT}`; x.fillText(x0.english, 0, .255);
    x.globalAlpha = .85; const clip = (t, y) => { x.font = `.058px ${SANS}`; let q = t; while (x.measureText(q).width > a) q = q.slice(0, -1); x.fillText(q === t ? t : q.slice(0, -1) + '…', 0, y); };
    clip('NO.' + x0.id.slice(6) + '　' + (PG.external(x0) ? x0.sourceAuthor + '　' + x0.license : x0.source), .37);
  }, 340); lb.position.set(-fw / 2 + wd / 2, PY - fh / 2 - .33, 0); lg.add(lb);
  if (w.parts) { w.parts.forEach(p => { w.group.remove(p); p.traverse(o => { o.geometry?.dispose(); if (o.material) { if (o.material.map && !Object.values(shared).includes(o.material.map)) o.material.map.dispose(); o.material.dispose(); } }); }); }
  w.parts = [g, lg]; w.group.add(g, lg); w.fw = fw; w.fh = fh; w.spot.y = fw / 2; w.spot.z = fh / 2; w.tex = !!tex; w.group.visible = true; fr.userData.work = pr.userData.work = w.i; w.hit = [fr, pr];
}
const NEAR = 30, FAR = 44; // 公尺：這個距離內載入圖片；超過則釋放記憶體
let aim = null; // 正要前往的位置，優先載入那裡的畫
const near = (w, s = aim ?? st.pose.s) => { let d = Math.abs(w.s - mod(s)); return Math.min(d, TAU - d) * lay.mid; };
let mark = null;
function stream(force) { // 只保留附近的畫，展品再多也不會吃光記憶體
  if (!force && mark !== null && Math.abs(st.pose.s - mark) * lay.mid < 2) return; mark = st.pose.s;
  for (const w of lay.works) {
    const d = near(w), here = near(w, st.pose.s), vis = here < FAR + 6; if (w.group.visible !== vis) { w.group.visible = vis; }
    if (w.tex && Math.min(d, here) > FAR) { hang(w, w.ar); w.tried = false; }
    if (w.item.image && !w.tex && !w.tried && Math.min(d, here) < NEAR) { w.tried = true; loadQ.push(w); }
  }
  pump();
}
const mod = s => ((s % TAU) + TAU) % TAU;
function pump() { // 由近到遠載入圖片，一次最多 4 張
  while (loading < 4 && loadQ.length) {
    loadQ.sort((a, b) => near(b) - near(a)); const w = loadQ.pop(), g = gen; if (Math.min(near(w), near(w, st.pose.s)) > FAR) { w.tried = false; continue; } loading++;
    const src = PG.src(w.item), im = new Image(); im.decoding = 'async'; im.src = src;
    im.decode().then(() => { if (g !== gen) return;
      const iw = im.naturalWidth, ih = im.naturalHeight, k = Math.min(1, (Math.min(screen.width, screen.height) < 700 ? 900 : 1280) / Math.max(iw, ih)), t = canvasTex(Math.round(iw * k), Math.round(ih * k), (x, cw, ch) => { x.fillStyle = '#fffdf8'; x.fillRect(0, 0, cw, ch); x.drawImage(im, 0, 0, cw, ch); });
      const was = st.focus === w.i; w.ar = iw / ih; hang(w, w.ar, t); dirty = true; if (was && st.mode === 'focus') { st.pose = focusPose(w, st.pose.s); }
      else if (was && st.glide) st.glide.to = focusPose(w, st.glide.to.s); }).catch(() => {}).finally(() => { loading--; pump(); });
  }
}

/* ---------- 鏡頭 ---------- */
const SHEET = matchMedia('(max-width:740px),(orientation:portrait) and (max-width:1000px)');
const portrait = () => W < Ht;
function walkPose(s) { return portrait() ? { s, r: lay.mid + .3, yaw: -(4.5 / lay.mid + .04), y: 1.7, pitch: -.04, ox: 0, oy: 0 } : { s, r: lay.mid + .35, yaw: -.2, y: 1.78, pitch: -.02, ox: 0, oy: 0 }; }
function focusPose(w, s) { // 每幅畫都站一樣遠：左右平移時鏡頭只橫移，不會忽遠忽近
  const t = Math.tan(camera.fov * Math.PI / 360), sheet = SHEET.matches, d = sheet ? WIDE - .5 : clamp(Math.max(4.7 / (2 * t), 5.4 / (2 * t * W / Ht)), 3, WIDE - .5), vis = 2 * d * t;
  const center = sheet ? 1.72 - .09 * vis : 3.72 - vis / 2; // 畫面中心對到的高度；下方留給作品名稱與地板
  return { s, r: w.side > 0 ? lay.RO - d : lay.RI + d, yaw: w.side * Math.PI / 2, y: PY, pitch: 0, ox: 0, oy: (PY - center) / vis };
}
const look = new THREE.Vector3();
function applyPose(p) {
  camera.position.copy(at(p.r, p.s, p.y)); const c = Math.cos(p.s), n = Math.sin(p.s);
  look.set(camera.position.x + Math.cos(p.yaw) * -n + Math.sin(p.yaw) * c, p.y + p.pitch, camera.position.z + Math.cos(p.yaw) * -c - Math.sin(p.yaw) * n);
  camera.lookAt(look); camera.setViewOffset(W, Ht, p.ox * W, p.oy * Ht, W, Ht);
}
function glide(to, dur, soft, then) { aim = to.s; st.glide = { from: { ...st.pose }, to, t0: performance.now(), dur: reduce.matches ? 0 : dur * 1000, soft, then }; st.mode = 'glide'; stream(true); dirty = true; }
function mix(a, b, t, soft) {
  const io = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, m = soft ? io : 1 - Math.pow(1 - t, 4), q = soft ? io : 1 - (1 - t) ** 2, c = soft ? io : 1 - (1 - t) ** 3;
  return { s: lerp(a.s, b.s, m), r: lerp(a.r, b.r, c), yaw: lerp(a.yaw, b.yaw, q), y: lerp(a.y, b.y, c), pitch: lerp(a.pitch, b.pitch, c), ox: lerp(a.ox, b.ox, c), oy: lerp(a.oy, b.oy, c) };
}
const nearest = (s, from) => { let q = s; while (q - from > Math.PI) q -= TAU; while (q - from < -Math.PI) q += TAU; return q; };
function focusWork(i) {
  const w = lay.works[i]; if (!w || i === st.focus) return; const same = st.focus >= 0 && lay.works[st.focus].side === w.side;
  const s = nearest(w.s, st.pose.s), far = Math.abs(s - st.pose.s) * lay.mid;
  placard(w); st.focus = i; root.classList.add('focus');
  const to = focusPose(w, s), go = () => glide(to, same ? Math.min(4, .85 + far * .07) : 1.15, true, () => { st.mode = 'focus'; st.s = st.target = s; });
  if (!same && far > 9 && !reduce.matches) { const wp = walkPose(s - Math.sign(s - st.pose.s) * 3 / lay.mid); glide(wp, Math.min(3.6, .8 + far * .07), true, go); } else go();
}
function stepBack() { if (st.focus < 0) return; const s = st.pose.s - 1.6 / lay.mid; st.focus = -1; root.classList.remove('focus'); st.s = st.target = s; glide(walkPose(s), 1.15, true, () => { st.mode = 'walk'; }); canvas.focus({ preventScroll: true }); }
function goRoom(i) {
  st.focus = -1; root.classList.remove('focus'); const r = lay.rooms[i], s = nearest(i ? r.s0 + .9 / lay.mid : startS(), st.pose.s), far = Math.abs(s - st.pose.s) * lay.mid;
  st.s = st.target = s; glide(walkPose(s), Math.min(4.2, .9 + far * .08), true, () => { st.mode = 'walk'; });
}
const startS = () => lay.rooms[0].s1 - (portrait() ? 8 : 8.4) / lay.mid;
// d = 1 往右、-1 往左。近看時只沿同一面牆走到隔壁那幅；在走廊時則靠近右牆／左牆前方最近的一幅
function step(d) {
  const side = st.focus >= 0 ? lay.works[st.focus].side : d, wall = lay.works.filter(w => w.side === side); if (!wall.length) return; let i;
  if (st.focus >= 0) i = wall.findIndex(w => w.i === st.focus) + d * -side; // 面向外牆時，右手邊是走道的後方
  else { const s = mod(st.pose.s); i = wall.findIndex(w => w.s > s + 1.2 / lay.mid); if (i < 0) i = 0; }
  if (wall[i]) focusWork(wall[i].i); // 牆的盡頭就停住，不橫越大廳
}
function arrows() { // 近看時，左邊或右邊沒有畫了就停用那個箭頭
  let left = false, right = false; if (st.focus >= 0) { const f = lay.works[st.focus], wall = lay.works.filter(w => w.side === f.side), first = wall[0] === f, end = wall[wall.length - 1] === f; [left, right] = f.side > 0 ? [end, first] : [first, end]; }
  $('mPrev').disabled = left; $('mNext').disabled = right;
}

/* ---------- 介面 ---------- */
function placard(w) {
  const x = w.item, f = PG.isFav(x.id);
  $('mPlacard').innerHTML = `<div class="m-text"><h2>${esc(x.name)}</h2><p>${esc(x.description)}</p>${PG.external(x) ? `<p class="m-from">網路參考圖：${esc(x.sourceTitle)}，${esc(x.sourceAuthor)}。${PG.safeLink(x.sourceUrl, '原始來源')}　${PG.safeLink(x.licenseUrl, x.license)}</p>` : ''}</div><div class="m-buttons"><button class="primary" data-style="${x.id}">複製通用 Prompt</button><button class="secondary" data-detail="${x.id}">完整資料</button><button class="icon-button ${f ? 'selected' : ''}" data-fav="${x.id}" aria-label="收藏" aria-pressed="${f}">${f ? '♥' : '♡'}</button><button class="secondary" id="mBack">回到走廊</button></div>`;
  $('mBack').onclick = stepBack;
}
let shownRoom = -1;
function caption() {
  const s = mod(st.pose.s), i = Math.max(0, lay.rooms.findIndex(r => s >= r.s0 && s < r.s1)), r = lay.rooms[i];
  const you = $('mYou'); if (you) you.setAttribute('transform', `translate(${60 + 32 * Math.cos(s)} ${60 - 32 * Math.sin(s)}) rotate(${-s * 180 / Math.PI})`);
  if (i === shownRoom) return; shownRoom = i;
  $('mKicker').textContent = i ? `${roomNo(r.no)}，${r.n} 種風格` : `${lay.works.length} 種風格，${lay.rooms.length - 1} 間展廳`;
  $('mTitle').innerHTML = i ? esc(r.name) : '每一種風格，<br>都是一種觀看<wbr>世界的方式。';
  $('mActions').hidden = i > 0; $('mRooms').value = i; $('mCaption').classList.toggle('short', i > 0);
  document.querySelectorAll('.m-plan .seg').forEach((e, k) => { e.classList.toggle('on', k === i); k === i ? e.setAttribute('aria-current', 'location') : e.removeAttribute('aria-current'); });
}
function drawPlan() {
  const P = (r, s) => `${(60 + r * Math.cos(s)).toFixed(2)} ${(60 - r * Math.sin(s)).toFixed(2)}`;
  $('mPlan').innerHTML = lay.rooms.map((r, i) => { const a = r.s0 + .025, b = r.s1 - .025, m = (a + b) / 2, big = b - a > Math.PI ? 1 : 0;
    return `<path class="seg" tabindex="0" role="button" data-room="${i}" aria-label="前往${esc(i ? roomNo(r.no) + ' ' + r.name : '大廳')}" fill="${i ? r.color : '#a99c84'}" d="M${P(55, a)}A55 55 0 ${big} 0 ${P(55, b)}L${P(25, b)}A25 25 0 ${big} 1 ${P(25, a)}Z"><title>${esc(i ? roomNo(r.no) + '：' + r.name : '大廳')}</title></path><text x="${60 + 46 * Math.cos(m)}" y="${60 - 46 * Math.sin(m)}">${i ? r.no : '廳'}</text>`; }).join('') + '<path id="mYou" class="you" d="M0 -6L4.6 5L0 2.6L-4.6 5Z"/>';
  $('mRooms').innerHTML = lay.rooms.map((r, i) => `<option value="${i}">${esc(i ? r.no + '　' + r.name : '大廳')}</option>`).join('');
  shownRoom = -1;
}
$('mPlan').addEventListener('click', e => { const s = e.target.closest('.seg'); if (s) goRoom(+s.dataset.room); });
$('mPlan').addEventListener('keydown', e => { const s = e.target.closest('.seg'); if (s && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); goRoom(+s.dataset.room); } });
$('mRooms').onchange = e => goRoom(+e.target.value);
$('mNext').onclick = () => step(1); $('mPrev').onclick = () => step(-1); $('mStart').onclick = () => goRoom(Math.min(1, lay.rooms.length - 1));

/* ---------- 操作 ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(e) {
  const b = canvas.getBoundingClientRect(); ndc.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(ndc, camera);
  const h = ray.intersectObjects([...solids, lay.floor, ...lay.works.flatMap(w => w.hit)], false)[0]; if (!h) return {};
  if (h.object === lay.floor) return { floor: true }; if (st.focus < 0 || h.object.userData.work !== undefined) return h.object.userData;
  // 近看時點到隔壁畫的周圍（牆面、作品名稱）也算點那幅畫
  const f = lay.works[st.focus], rr = Math.hypot(h.point.x, h.point.z); if ((rr > lay.mid ? 1 : -1) !== f.side) return {};
  const s = mod(Math.atan2(-h.point.z, h.point.x)), gap = w => { const d = Math.abs(w.s - s); return Math.min(d, TAU - d) * rr; };
  const n = lay.works.filter(w => w.side === f.side).reduce((a, b) => gap(b) < gap(a) ? b : a); return n.i !== f.i && gap(n) < n.fw / 2 + .25 ? { work: n.i } : {};
}
canvas.addEventListener('wheel', e => {
  e.preventDefault(); if (st.mode !== 'walk') return;
  const d = (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode === 1 ? 33 : 1); st.target += clamp(d, -240, 240) * .014 / lay.mid; dirty = true;
}, { passive: false });
let drag = null;
canvas.addEventListener('pointerdown', e => { if (e.button) return; drag = { x: e.clientX, y: e.clientY, t: st.target, id: e.pointerId, moved: false }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (!drag) { if (e.pointerType === 'mouse' && lay && st.mode !== 'glide') { const u = pick(e); canvas.classList.toggle('over', u.work !== undefined || (st.focus < 0 ? !!u.studio : !!u.floor)); } return; }
  if (e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) > 7) { drag.moved = true; canvas.classList.add('dragging'); drag.dead = st.focus >= 0; }
  if (drag.moved && !drag.dead && st.mode === 'walk') { st.target = drag.t - (Math.abs(dx) > Math.abs(dy) ? dx : dy) * (e.pointerType === 'mouse' ? .022 : .038) / lay.mid; dirty = true; }
});
const endDrag = e => {
  if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; canvas.classList.remove('dragging');
  if (d.dead && e.type === 'pointerup') { const dx = e.clientX - d.x; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(e.clientY - d.y) * 1.3) step(dx < 0 ? 1 : -1); return; } // 近看時左右滑動換隔壁那幅
  if (d.moved || e.type === 'pointercancel' || st.mode === 'glide') return;
  const u = pick(e); if (u.studio && st.focus < 0) return PG.navigate('studio');
  if (u.work === undefined) { if (u.floor && st.focus >= 0) stepBack(); } else if (u.work === st.focus) PG.detail(lay.works[u.work].item); else focusWork(u.work);
};
canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
addEventListener('keydown', e => {
  if (!active || !lay || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape') return stepBack(); if (e.target.closest('.m-placard,input,textarea,select')) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); if (st.mode !== 'glide') step(e.key === 'ArrowRight' ? 1 : -1); }
  if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && st.focus < 0 && st.mode === 'walk') { e.preventDefault(); st.target += (e.key === 'ArrowUp' ? 1 : -1) * 1.3 / lay.mid; dirty = true; }
});

function draw() { // 先把展廳上下顛倒畫進貼圖當倒影，再畫正常畫面
  camera.updateMatrixWorld(); lay.floor.visible = false; world.scale.y = -1; world.updateMatrixWorld(true); renderer.setRenderTarget(reflect); renderer.render(scene, camera);
  renderer.setRenderTarget(null); lay.floor.visible = true; world.scale.y = 1; world.updateMatrixWorld(true); renderer.render(scene, camera);
}
/* ---------- 迴圈：只有畫面有變才重畫 ---------- */
let last = 0;
function tick(now) {
  if (!active) return; requestAnimationFrame(tick); const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
  if (st.glide) { const g = st.glide, t = g.dur ? clamp((now - g.t0) / g.dur, 0, 1) : 1; st.pose = mix(g.from, g.to, t, g.soft); dirty = true; if (t >= 1) { st.glide = null; aim = null; g.then(); } }
  else if (st.mode === 'walk') { const d = st.target - st.s; if (Math.abs(d) > 1e-5) { st.s = reduce.matches ? st.target : st.s + d * (1 - Math.exp(-dt / .36)); st.pose = walkPose(st.s); dirty = true; } }
  if (!dirty) return; dirty = false; stream(); arrows(); applyPose(st.pose); draw(); caption();
}
function resize() {
  if (!renderer) return; const w = root.clientWidth, h = root.clientHeight; if (!w || !h) return; W = w; Ht = h;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(W, Ht, false); renderer.getDrawingBufferSize(resPx); reflect.setSize(Math.ceil(resPx.x / 2), Math.ceil(resPx.y / 2)); camera.aspect = W / Ht; camera.fov = W < Ht ? 68 : 56; camera.updateProjectionMatrix();
  if (lay && !st.glide) st.pose = st.focus >= 0 ? focusPose(lay.works[st.focus], st.pose.s) : walkPose(st.s); else if (st.glide && st.focus >= 0) st.glide.to = st.glide.soft ? st.glide.to : focusPose(lay.works[st.focus], st.glide.to.s); dirty = true;
}
async function sync() { // 素材或草稿有變更時重新布展
  const items = PG.items(), k = JSON.stringify(items.map(x => [x, PG.src(x).length]));
  if (k === sig) { if (st.focus >= 0) placard(lay.works[st.focus]); return; }
  sig = k; try { const words = items.map(x => x.name + x.category + x.english + (x.source || '') + (x.sourceAuthor || '') + (x.license || '')).join('') + '第一二三四五六七八九十展廳種風格大視覺美術館待新增示範圖 Prompt Gallery Studio把看到的風格，組成自己的提示詞點這裡開始'; await Promise.race([Promise.all(["'PG Serif'", "'PG Serif TC'", "'PG Script'"].map(f => document.fonts.load('600 40px ' + f, words))), new Promise(r => setTimeout(r, 4000))]); } catch {}
  const first = !lay; st.focus = -1; st.glide = null; st.mode = 'walk'; root.classList.remove('focus'); build(items);
  if (first || !isFinite(st.s)) st.s = startS(); st.target = st.s; st.pose = walkPose(st.s); aim = null; stream(true);
  if (first) { st.pose = walkPose(st.s - 1.6 / lay.mid); glide(walkPose(st.s), 1.8, false, () => { st.mode = 'walk'; }); }
}
let pending = null;
async function show() {
  if (active) return; 
  if (!started) { started = true;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
    catch { veil.textContent = '這個瀏覽器無法顯示 3D 展廳，請改用「風格圖鑑」瀏覽。'; PG.navigate('gallery'); PG.toast('此瀏覽器無法顯示 3D 美術館，已改為圖鑑'); $('mNext').disabled = $('mPrev').disabled = true; renderer = null; return; }
    scene = new THREE.Scene(); scene.background = new THREE.Color('#efe8d9'); scene.fog = new THREE.Fog('#e6ddca', 16, 66); camera = new THREE.PerspectiveCamera(56, 1, .1, 90);
    reflect = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    makeShared(); new ResizeObserver(resize).observe(root);
  }
  if (!renderer) return; active = true; resize(); await sync(); resize(); veil.classList.add('off'); last = performance.now(); if (active) requestAnimationFrame(tick);
  if (pending) { const id = pending; pending = null; visitNow(id); }
}
function visitNow(id) { const w = lay.works.find(x => x.item.id === id); if (w) focusWork(w.i); }
addEventListener('pg:page', e => { if (e.detail === 'museum') show(); else active = false; });
addEventListener('pg:change', () => { if (active && lay) sync(); });
addEventListener('pg:visit', e => { if (active && lay) visitNow(e.detail); else pending = e.detail; });
if (PG.ready && PG.page() === 'museum') show();
