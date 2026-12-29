// Logo 的向量畫法：每款拆成底板、框線、橢圓、字、飾紋，依版型的配色上色、依版型的設計換造型。
// 版面上的分隔飾紋與外框也從這裡來，跟 Logo 用同一套語彙（motif）。
import {ellipse, arc, roundRect, bean, plaque, mix, luma, contrast, M, L, Q3} from './engine.js?v=20261229i';
import {MARKS, RIBBON} from './marks.js?v=20261229i';

/* ---------- 外形 ---------- */
// 雙耳牌匾：四角各由兩個等半徑的圓相交而成，上下是大圓弧（取自獨樂思、龙津壕牌匾）。
// x、w 是兩側直邊，y、h 是上下肩線；aw／ah 上拱的寬與高，bw／bh 下拱；o 往內縮的距離，可疊出多道線
export function ears(x, y, w, h, {r, dx = r * 1.09, dy = r * 1.02, aw, ah, bw = aw, bh = ah, o = 0}) {
  const cx = x + w / 2, X = w / 2 - r, Y = y + h, q = r - o, deg = v => v * 180 / Math.PI;
  const bow = (cw, ch, base, up) => { const R = (cw * cw / 4 + ch * ch) / (2 * ch), z = R - o, d = R - ch - o, half = Math.sqrt(Math.max(0, z * z - d * d)); return {z, half, ang: deg(Math.asin(Math.min(1, half / z))), cy: up ? base - ch + R : base + ch - R}; };
  const T = bow(aw, ah, y, true), B = bow(bw, bh, Y, false);
  // 兩個圓的交點：角上那個小缺口
  const cut = (a, b) => { const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, vx = a[0] - b[0], vy = a[1] - b[1], n = Math.hypot(vx, vy), t = Math.sqrt(Math.max(0, q * q - n * n / 4)); return [mx + Math.abs(vy) / n * t, my + (a[1] > (y + Y) / 2 ? 1 : -1) * Math.abs(vx) / n * t]; };
  const t1 = [X, y + r + dy], t2 = [X - dx, y + r], b1 = [X, Y - r - dy], b2 = [X - dx, Y - r], ct = cut(t1, t2), cb = cut(b1, b2), at = (p, c) => deg(Math.atan2(p[1] - c[1], p[0] - c[0]));
  let s = M(cx - T.half, y + o) + arc(cx, T.cy, T.z, T.z, -90 - T.ang, -90 + T.ang) + L(cx + t2[0], y + o);
  s += arc(cx + t2[0], t2[1], q, q, -90, at(ct, t2)) + arc(cx + t1[0], t1[1], q, q, at(ct, t1), 0) + L(cx + X + q, b1[1]);
  s += arc(cx + b1[0], b1[1], q, q, 0, at(cb, b1)) + arc(cx + b2[0], b2[1], q, q, at(cb, b2), 90) + L(cx + B.half, Y - o) + arc(cx, B.cy, B.z, B.z, 90 - B.ang, 90 + B.ang) + L(cx - b2[0], Y - o);
  s += arc(cx - b2[0], b2[1], q, q, 90, 180 - at(cb, b2)) + arc(cx - b1[0], b1[1], q, q, 180 - at(cb, b1), 180) + L(cx - X - q, t1[1]);
  return s + arc(cx - t1[0], t1[1], q, q, 180, 180 - at(ct, t1)) + arc(cx - t2[0], t2[1], q, q, 180 - at(ct, t2), 270) + 'Z';
}
const box = (x, y, w, h) => M(x, y) + L(x + w, y) + L(x + w, y + h) + L(x, y + h) + 'Z';
const gem = (x, y, s) => M(x, y - s) + Q3(x + s * .18, y - s * .3, x + s * .3, y - s * .18, x + s, y) + Q3(x + s * .3, y + s * .18, x + s * .18, y + s * .3, x, y + s) + Q3(x - s * .18, y + s * .3, x - s * .3, y + s * .18, x - s, y) + Q3(x - s * .3, y - s * .18, x - s * .18, y - s * .3, x, y - s) + 'Z';
const chevron = (x, y, s, d) => { const f = (a, b) => [x + d * a * s, y + b * s]; return M(...f(0, 0)) + L(...f(.66, -.58)) + L(...f(1, -.58)) + L(...f(.34, 0)) + L(...f(1, .58)) + L(...f(.66, .58)) + 'Z'; };
// 一對小葉：從 (x, y) 沿角度 a 張開，k 葉長、open 張開的程度、fat 葉寬
const pairAt = (x, y, k, a, open = .74, fat = .24) => [-1, 1].map(u => {
  const c = Math.cos(a), v = Math.sin(a), n = Math.hypot(1, open), f = (t, w) => { const X = t - open * w / n, Y = (open * t + w / n) * u; return [x + (X * c - Y * v) * k, y + (X * v + Y * c) * k]; };   // 下面那片是上面的鏡射
  return M(...f(0, 0)) + Q3(...f(.2, fat), ...f(.72, fat * 1.15), ...f(1, 0)) + Q3(...f(.8, -fat * .9), ...f(.36, -fat * .75), ...f(0, 0)) + 'Z';
}).join('');
const pair = (x, y, k, d, open, fat) => pairAt(x, y, k, d > 0 ? 0 : Math.PI, open, fat);
// 捲草：由咖啡豆往外的 S 形，末端捲起。用線畫
const curl = (x, y, s, d) => { const f = (a, b) => [x + d * a * s, y + b * s], c = (...v) => Q3(...f(v[0], v[1]), ...f(v[2], v[3]), ...f(v[4], v[5])); return M(...f(.02, .3)) + c(-.1, .02, .16, -.14, .34, .06) + c(.7, .46, 1.12, .5, 1.62, .1) + c(1.86, -.1, 2.12, -.28, 2.4, -.16) + c(2.72, 0, 2.62, .5, 2.28, .44) + c(2.02, .4, 2.06, .04, 2.3, .12); };
const heart = (x, y, s) => M(x, y + s) + Q3(x - s * 1.5, y - s * .1, x - s * .9, y - s * 1.15, x, y - s * .42) + Q3(x + s * .9, y - s * 1.15, x + s * 1.5, y - s * .1, x, y + s) + 'Z';
// 咖啡葉：葉形與葉脈（葉脈用底色畫在上面）
const leaf = (x, y, len, a) => { const c = Math.cos(a), v = Math.sin(a), f = (t, u) => [x + (t * c - u * v) * len, y + (t * v + u * c) * len], q = (...n) => Q3(...f(n[0], n[1]), ...f(n[2], n[3]), ...f(n[4], n[5])); return {d: M(...f(0, 0)) + q(.1, -.3, .5, -.36, .74, -.2) + q(.86, -.12, .94, -.05, 1, 0) + q(.9, .08, .82, .16, .7, .21) + q(.44, .32, .12, .26, 0, 0) + 'Z', v: M(...f(.04, 0)) + q(.36, .02, .66, .02, .93, 0) + [.22, .4, .58].map(t => M(...f(t, .005)) + q(t + .05, -.07, t + .1, -.12, t + .17, -.18 + t * .05) + M(...f(t, .005)) + q(t + .05, .07, t + .1, .12, t + .17, .17 - t * .06)).join('')}; };

/* ---------- 分隔飾紋：四種語彙 ---------- */
// leaf 葉枝（獨樂思）、feather 箭羽（龙津壕）、scroll 捲草（典藏）、gem 菱星（金框）。
// 咖啡豆在 (cx, cy)，兩側各往外 w / 2；half 只畫左邊（收在線尾），up 改成直的
export function ornament(p, cx, cy, w, color, {bean: core = color, s = 1, motif = 'leaf', half, up} = {}) {
  const g = 34 * s, end = w / 2 - 6 * s, turn = d => up ? d.replace(/(-?[\d.]+) (-?[\d.]+)/g, '$2 $1') : d;
  const put = (d, fill, sw) => p.path(turn(d), fill && color, fill ? null : color, sw, {at: [cx, cy, 1]}), dot = (x, r, y = 0) => put(ellipse(x, y, r), true);
  for (const d of half ? [-1] : [-1, 1]) {
    const X = v => d * v; let from = g * 1.4;
    if (motif === 'gem') { put(gem(X(g * 1.2), 0, 11 * s), true); from = g * 1.9; dot(X(from), 4 * s); }
    else if (motif === 'scroll') { put(curl(X(g * 1.02), -5 * s, 34 * s, d), false, 3.4 * s); put(pairAt(X(g * 2.35), 5 * s, 15 * s, d > 0 ? -.5 : Math.PI + .5, .5, .3), true); dot(X(g * 1.04), 4.8 * s, 5 * s); from = g * 4.1; dot(X(from), 4.4 * s); }
    else if (motif === 'feather') { dot(X(g * 1.05), 4.8 * s); for (let i = 0; i < 3; i++) put(chevron(X(g * 2.6 + i * 23 * s), 0, 27 * s, d), true); }
    else { dot(X(g * 1.05), 4.6 * s); for (let i = 0; i < 4; i++) put(pair(X(g * 2 + i * 23 * s), 0, (22 - i * 1.8) * s, d, .62), true); }
    const gap = motif === 'feather' ? [[from, g * 2.6 + 48 * s], [g * 2.6 + 88 * s, end]] : [[from, end]];
    for (const [a, b] of gap) if (b > a) put(M(X(a), 0) + L(X(b), 0), false, 2 * s);
    if (!half) dot(X(end), 5 * s);
  }
  p.path(bean(cx, cy, 21 * s), core, null, 0, {even: true});
}

/* ---------- 各款 Logo ---------- */
// 單位：寬 1000。顏色的角色：base 底板、main 橢圓、inner 橢圓裡的字（只有原色需要）、name 中文字與外框、gold 框線與飾紋、ring 橢圓外圈、bean 咖啡豆、leaf 葉
const PLATE = {
  duras: {x: 20.3, y: 94.4, w: 959.4, h: 717, r: 47.5, dx: 51.7, dy: 48.4, aw: 646, ah: 74.1, bw: 353, bh: 34.4, pad: 20.3, rule: 8.4},
  ljh: {x: 15.5, y: 104.4, w: 969, h: 713.7, r: 50.6, dx: 55.7, dy: 46.8, aw: 636, ah: 88.9, bw: 393, bh: 35.2, pad: 15.5, rule: 6.4}
};
class Ink {
  constructor(p, x, y, s, c) { Object.assign(this, {p, x, y, s, c}); }
  fill(d, role, even) { const c = this.c[role]; if (c) this.p.path(d, c, null, 0, {even, at: [this.x, this.y, this.s]}); }
  rule(d, role, sw) { const c = this.c[role]; if (c) this.p.path(d, null, c, sw, {at: [this.x, this.y, this.s]}); }
  mark(id, x, y, w, role) { const m = MARKS[id], c = this.c[role]; if (c) this.p.path(m.d, c, null, 0, {even: true, at: [this.x + x * this.s, this.y + y * this.s, w * this.s / m.w]}); }
}
const ring = (x, y, rx, ry, a, b) => ellipse(x, y, rx + b, ry + b) + ellipse(x, y, rx + a, ry + a);
function feathers(k, y, t = 4.6) {
  for (const d of [-1, 1]) { const X = v => 500 + d * v; k.fill(box(Math.min(X(272), X(370)), y - t / 2, 98, t), 'gold'); for (const a of [161, 194, 227]) k.fill(chevron(X(a), y, 35, d), 'gold'); k.fill(box(Math.min(X(90), X(172)), y - t / 2, 82, t), 'gold'); k.fill(ellipse(X(62), y, 7.4), 'gold'); }
  k.fill(bean(500, y + 2, 33), 'bean', true);
}
function leaves(k, y, t = 5) {
  for (const d of [-1, 1]) { const X = v => 500 + d * v; k.fill(box(Math.min(X(286), X(332)), y - t / 2, 46, t), 'gold'); k.fill(ellipse(X(284), y, 6.6), 'gold'); k.fill(pair(X(161), y, 26, d) + pair(X(194), y, 31, d) + pair(X(232), y, 31, d), 'gold'); k.fill(box(Math.min(X(88), X(262)), y - t / 2, 174, t), 'gold'); k.fill(ellipse(X(61), y, 7.6), 'gold'); }
  k.fill(bean(500, y, 34), 'bean', true);
}
// 牌匾的框：實心底板＋一道金線；線框版改成一粗一細兩道線，透出紙色
function plate(k, g, form) {
  const at = o => ears(g.x, g.y, g.w, g.h, {...g, o});
  if (form === 'plaque') { k.fill(at(-g.pad), 'base'); k.fill(at(0) + at(g.rule), 'gold', true); }
  else if (form === 'line') { k.fill(at(-g.pad) + at(-g.pad + 8), 'name', true); k.fill(at(2) + at(6), 'gold', true); }
}
const twig = (x, y, n, len, a, k0) => { let d = '', l = ''; for (let i = 0; i < n; i++) { const t = (i + 1) / n; d += pairAt(x + Math.cos(a) * len * t, y + Math.sin(a) * len * t, k0 * (1 - i * .09), a); } l = M(x, y) + L(x + Math.cos(a) * len, y + Math.sin(a) * len); return {d, l}; };
// 金框款四角的咖啡枝：兩片葉、兩枝小葉、三顆豆
function branch(k, fx, fy) {
  const sx = fx ? -1 : 1, sy = fy ? -1 : 1, X = v => (fx ? 1000 : 0) + sx * v, Y = v => (fy ? 616 : 0) + sy * v, ang = a => Math.atan2(Math.sin(a) * sy, Math.cos(a) * sx);
  const tw = [twig(X(118), Y(76), 4, 74, ang(.02), 20), twig(X(72), Y(128), 4, 66, ang(.98), 19)];
  for (const t of tw) { k.rule(t.l, 'gold', 2.2); k.fill(t.d, 'gold'); }
  for (const [x, y, len, a] of [[52, 72, 92, .16], [57, 96, 82, 1.5]]) { const f = leaf(X(x), Y(y), len, ang(a)); k.fill(f.d, 'leaf'); k.rule(f.v, 'base', 1.7); }
  for (const [x, y, s, r] of [[47, 88, 15, 10], [66, 95, 13.5, -24], [94, 102, 14, -52], [128, 112, 14, -58]]) { k.fill(ellipse(X(x), Y(y), s * .98), 'base'); k.fill(bean(X(x), Y(y), s, r * sx * sy), 'bean', true); }
}
function plaqueOf(name) {
  const g = PLATE[name], duras = name === 'duras', oval = duras ? {y: 309, rx: 437, ry: 263.7, id: 'duras'} : {y: 318.9, rx: 449.4, ry: 272.8, id: 'ljhPlaque'}, nm = duras ? {id: 'durasName', w: 814.3, y: 586.1} : {id: 'ljhName', w: 847.5, y: 604.8}, oy = duras ? 752.6 : 763.2;
  const body = k => { k.fill(ring(500, oval.y, oval.rx, oval.ry, 1.5, duras ? 7 : 5.5), 'ring', true); k.fill(ellipse(500, oval.y, oval.rx - 2, oval.ry - 2), 'inner'); k.mark(oval.id, 500 - oval.rx, oval.y - oval.ry, oval.rx * 2, 'main'); k.mark(nm.id, 500 - nm.w / 2, nm.y, nm.w, 'name'); (duras ? leaves : feathers)(k, oy); };
  const top = oval.y - oval.ry - 9, side = 500 - oval.rx - 9;
  return {
    plaque: {w: 1000, h: duras ? 866 : 868.8, draw: k => { plate(k, g, 'plaque'); body(k); }},
    line: {w: 1000, h: duras ? 866 : 868.8, draw: k => { plate(k, g, 'line'); body(k); }},
    bare: {x: side, y: top, w: 1000 - side * 2, h: oy + 36 - top, draw: body}
  };
}
function ornate() {
  const F = {r: 78, e: 13, aw: 612, ah: 106, bh: 58}, rx = 377, ry = 227.5, cy = 341;
  const body = k => {
    k.fill(ring(500, cy, rx, ry, 5, 8.5), 'gold', true); k.fill(ring(500, cy, rx, ry, 11, 13), 'gold', true); k.fill(ellipse(500, cy, rx - 2, ry - 2), 'inner'); k.mark('duras', 500 - rx, cy - ry, rx * 2, 'main');
    k.fill(ellipse(500, 598, 41, 46), 'halo'); k.fill(bean(500, 598, 37), 'bean', true);
    for (const d of [-1, 1]) { const X = v => 500 + d * v; k.rule(curl(X(66), 596, 84, d), 'gold', 5); k.fill(pairAt(X(178), 617, 34, d > 0 ? -.55 : Math.PI + .55, .5, .3), 'gold'); k.fill(ellipse(X(68), 621, 7), 'gold'); k.fill(box(Math.min(X(308), X(400)), 595.6, 92, 4.4), 'gold'); k.fill(ellipse(X(308), 597.8, 5.6) + ellipse(X(400), 597.8, 5.6), 'gold'); }
    k.mark('durasName', 122, 664, 756, 'name');
    // 緞帶：前帶是兩段同心弧，後面兩條燕尾
    const R = 1780, by = 782, a = Math.asin(272 / R) * 180 / Math.PI, a2 = Math.asin(322 / R) * 180 / Math.PI, pt = (r, t) => [500 + r * Math.sin(t * Math.PI / 180), by + R - r * Math.cos(t * Math.PI / 180)], band = (hi, lo, t) => { const p1 = pt(hi, -t), p2 = pt(lo, t); return M(...p1) + arc(500, by + R, hi, hi, -90 - t, -90 + t) + L(...p2) + arc(500, by + R, lo, lo, -90 + t, -90 - t) + 'Z'; };
    for (const d of [-1, 1]) { const q = (r, t) => pt(r, t * d); k.fill(M(...q(R - 16, a - 1.4)) + L(...q(R - 16, a2)) + L(...q(R - 44, a2 - 1.1)) + L(...q(R - 72, a2 - .3)) + L(...q(R - 72, a - 1.4)) + 'Z', 'fold'); }
    k.rule(band(R, R - 56, a), 'edge', 10); k.fill(band(R, R - 56, a), 'ribbon'); k.rule(band(R - 4.5, R - 51.5, a - .16), 'thread', 1.6);
    const size = 33.2, text = [...'ENJOY COFFEE • ENJOY LIFE'], gap = 2.6, wide = c => (c === ' ' ? 236 : RIBBON[c].w) / 1000 * size + gap, tot = text.reduce((t, c) => t + wide(c), 0) - gap, r = R - 39.5; let x = -tot / 2, d = '';
    for (const c of text) { const w = wide(c); if (c !== ' ') { const t = (x + (w - gap) / 2) / r, co = Math.cos(t), si = Math.sin(t), px = 500 + r * si, py = by + R - r * co, half = RIBBON[c].w / 2, z = size / 1000; d += RIBBON[c].d.replace(/(-?\d+) (-?\d+)/g, (_, u, v) => { const X = (u - half) * z, Y = v * z; return `${(px + X * co - Y * si).toFixed(1)} ${(py + X * si + Y * co).toFixed(1)}`; }); } x += w; }
    k.fill(d, 'motto');
    for (const e of [-1, 1]) { const X = v => 500 + e * v; k.fill([26, 44, 62].map((v, i) => pair(X(v), 892, 21 - i * 2, e, .6)).join(''), 'gold'); k.rule(M(X(24), 892) + L(X(88), 892), 'gold', 2.2); k.fill(box(Math.min(X(112), X(196)), 890.6, 84, 2.8), 'gold'); k.fill(ellipse(X(112), 892, 4.6), 'gold'); }
    k.fill(heart(500, 892, 14), 'main');
  };
  const at = o => plaque(0, F.ah, 1000, 981 - F.ah - F.bh, {...F, o});
  return {
    plaque: {w: 1000, h: 981, draw: k => { k.fill(at(0), 'main'); k.fill(at(16.6), 'base'); k.fill(at(15.4) + at(19), 'gold', true); k.fill(at(26) + at(28), 'gold', true); body(k); }},
    line: {w: 1000, h: 981, draw: k => { k.fill(at(0) + at(9), 'name', true); k.fill(at(19) + at(22.6), 'gold', true); body(k); }},
    bare: {x: 108, y: 98, w: 784, h: 822, draw: body}
  };
}
function card() {
  const rr = (o, r) => roundRect(o, o, 1000 - o * 2, 616 - o * 2, r);
  const body = k => {
    k.fill(ellipse(500, 99 + 286 * MARKS.duras.h / MARKS.duras.w, 284, 286 * MARKS.duras.h / MARKS.duras.w - 2), 'inner'); k.mark('duras', 214, 99, 572, 'main'); k.mark('durasName', 214, 453, 572, 'gold');
    for (const y of [70, 556]) for (const d of [-1, 1]) { const X = v => 500 + d * v; k.fill(gem(X(42), y, 10), 'gold'); k.fill(ellipse(X(62), y, 3.4) + ellipse(X(232), y, 3.4), 'gold'); k.rule(M(X(62), y) + L(X(232), y), 'gold', 1.8); }
    for (const y of [70, 556]) k.fill(bean(500, y, 16), 'gold', true);
  };
  const corners = k => { for (const fx of [0, 1]) for (const fy of [0, 1]) branch(k, fx, fy); };
  return {
    plaque: {w: 1000, h: 616, draw: k => { k.fill(rr(0, 58), 'base'); k.fill(rr(16, 46) + rr(22.4, 40), 'gold', true); k.fill(rr(29, 34) + rr(30.8, 32.4), 'gold', true); corners(k); body(k); }},
    line: {w: 1000, h: 616, draw: k => { k.fill(rr(0, 46) + rr(8, 39), 'name', true); k.fill(rr(16, 32) + rr(18.6, 29.6), 'gold', true); corners(k); body(k); }},
    bare: {x: 208, y: 50, w: 584, h: 526, draw: body}
  };
}
const oval = (id, extra) => { const m = MARKS[id], h = 1000 * m.h / m.w; return {bare: {w: 1000, h: h + (extra || 0), draw: k => { k.fill(ellipse(500, h / 2, 497, h / 2 - 3), 'inner'); k.mark(id, 0, 0, 1000, 'main'); if (extra) k.mark('durasName', 14, h + 20, 972, 'gold'); }}}; };

// forms：這款 Logo 有哪些造型；motif：版面飾紋跟著哪一套；brand：原本的顏色
const RED = {base: '#FBF1E3', main: '#8E1719', name: '#8E1719', gold: '#B08A45', bean: '#4A2417', leaf: '#3F5B33'};
export const ART = {
  'plaque-duras': {motif: 'leaf', forms: plaqueOf('duras'), brand: RED},
  'plaque-ljh': {motif: 'feather', forms: plaqueOf('ljh'), brand: {base: '#F6ECDD', main: '#4A0B0E', name: '#4A0B0E', gold: '#8C6426', bean: '#3A1710', leaf: '#4A0B0E'}},
  'plaque-duras-ornate': {motif: 'scroll', forms: ornate(), brand: {base: '#F8ECD9', main: '#5E1518', name: '#5E1518', gold: '#A9823F', bean: '#4A1512', leaf: '#5E1518'}},
  'card-duras': {motif: 'gem', forms: card(), brand: {...RED, main: '#A3211E', name: '#A3211E'}},
  'lockup-duras': {motif: 'leaf', forms: oval('duras', 152), brand: {...RED, main: '#A3211E', name: '#A3211E'}},
  'mark-duras': {motif: 'leaf', forms: oval('duras'), brand: {...RED, main: '#A3211E', name: '#A3211E'}},
  'mark-ljh': {motif: 'feather', forms: oval('ljh'), brand: {...RED, main: '#DD1B02', name: '#DD1B02'}}
};
export const FORMS = {plaque: '牌匾', line: '線框', bare: '去框'};

/* ---------- 配色 ---------- */
// place：Logo 所在的底色與那裡的前景色。match 跟著版型、mono 單色、brand 原色
export function inks(mode, place, k, pal, brand) {
  const {bg, on} = place, dark = luma(bg) < .45, clear = (c, d, min = 2.4) => contrast(c, bg) < min ? d : c;
  let c;
  if (mode === 'mono') { const one = dark ? on : k.accent; c = {base: null, main: one, name: one, gold: one, bean: one, leaf: one}; }
  else if (mode === 'brand' && brand) { c = {...brand, inner: '#FBF3E6'}; for (const r of ['name', 'gold', 'bean', 'leaf']) c[r] = clear(c[r], on, r === 'gold' ? 2.2 : 2.4); }
  else if (dark) c = {base: mix(bg, '#FFFFFF', .055), main: on, name: on, gold: contrast(pal.glow, bg) > 2.6 ? pal.glow : on, bean: on, leaf: mix(on, bg, .18)};
  else c = {base: bg === '#FFFFFF' ? pal.tint : mix(bg, '#FFFFFF', .62), main: k.accent, name: k.accent, gold: k.gold, bean: mix(k.accent, '#000000', .22), leaf: k.accent};
  // 緞帶與小圈：字要讀得到，所以跟著底板或紙色。單色時不用淡色，改用留白分開前後
  const paper = c.base || bg, mono = mode === 'mono';
  return {...c, ring: mono ? null : c.gold, halo: paper, ribbon: c.main, edge: mono ? paper : null, fold: mono ? c.main : mix(c.main, bg, dark ? .34 : .22), thread: mono ? paper : mix(paper, c.main, .3), motto: c.inner || paper};
}
// 版面外框：跟 Logo 的外形同一套。牌匾是雙耳、典藏是缺角、金框是圓角雙線
export function frame(p, motif, x, y, w, h, z, [c1, w1, o1], [c2, w2, o2]) {
  const at = motif === 'scroll' ? o => plaque(x, y, w, h, {r: 116 * z, e: 30 * z, aw: 940 * z, ah: 58 * z, o}) : motif === 'gem' ? o => roundRect(x + o, y - 34 * z + o, w - o * 2, h + 68 * z - o * 2, 74 * z - o)
    : o => ears(x, y, w, h, {r: 62 * z, dx: 66 * z, dy: 64 * z, aw: 1010 * z, ah: 58 * z, o});
  p.path(at(o1), null, c1, w1); p.path(at(o2), null, c2, w2);
}
export const formOf = (art, want, auto) => { const f = art.forms; return f[want] ? want : f[auto] ? auto : f.bare ? 'bare' : Object.keys(f)[0]; };
// 底板只有牌匾造型才有；其他造型與單色的鏤空處透出紙色
export function drawArt(p, art, form, x, y, w, c, bg) {
  const f = art.forms[form], s = w / f.w;
  f.draw(new Ink(p, x - (f.x || 0) * s, y - (f.y || 0) * s, s, form === 'plaque' && c.base ? c : {...c, base: bg, halo: bg, motto: c.inner || bg}));
}
