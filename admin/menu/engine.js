// 豆單產生器：排版與繪圖引擎。
// 版型只負責產生「繪圖指令」，同一份指令可以畫成 SVG（預覽、列印）、Canvas（圖片）與 PDF，三者結果一致。
// 尺寸單位：A4 為 0.1 mm（2100 × 2970）；手機長圖寬 1080。

/* ---------- 顏色 ---------- */
export const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export const mix = (a, b, t) => {
  const x = rgb(a), y = rgb(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
export const luma = hex => { const [r, g, b] = rgb(hex); return (r * 299 + g * 587 + b * 114) / 255000; };
// 兩色的對比（1 相同，21 黑白）
export const contrast = (a, b) => {
  const f = h => { const [r, g, c] = rgb(h).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return r * .2126 + g * .7152 + c * .0722 + .05; }, x = f(a), y = f(b);
  return x > y ? x / y : y / x;
};

/* ---------- 文字 ---------- */
const isCJK = ch => { const c = ch.codePointAt(0); return (c >= 0x2E80 && c <= 0x9FFF) || (c >= 0xF900 && c <= 0xFAFF) || (c >= 0xFE30 && c <= 0xFE4F) || (c >= 0xFF00 && c <= 0xFFEF) || c >= 0x20000; };
// 標點依實際墨跡重排左右留白，不同字體（置中或靠左下的標點）看起來一致。[左, 右]，單位 em
const PUNCT = {'、': [.05, .24], '，': [.05, .24], '。': [.06, .24], '；': [.07, .2], '：': [.1, .2], '！': [.1, .16], '？': [.08, .16], '（': [.16, .05], '）': [.05, .16], '「': [.12, .05], '」': [.05, .12], '『': [.12, .05], '』': [.05, .12], '《': [.1, .04], '》': [.04, .1], '｜': [.2, .2], '／': [.12, .12], '～': [.08, .08], '・': [.16, .16]};
const NO_START = '、，。；：！？）」』》・～…%％';
const NO_END = '（「『《';
const AMBIGUOUS = /[“”‘’—…]/;

export class Type {
  constructor(faces) {
    this.faces = faces;               // {title:{r,b}, body:{r,b}, latin:{r,b,scale}|null}，值是 CSS font-family
    this.ctx = document.createElement('canvas').getContext('2d');
    this.cache = new Map();
    this.used = new Map();            // css → Set(字元)：讓字體載入器知道缺哪些字
  }
  css(face, bold, latin) {
    const cjk = this.faces[face][bold ? 'b' : 'r'];
    return latin && this.faces.latin ? `${this.faces.latin[bold ? 'b' : 'r']},${cjk}` : cjk;
  }
  measure(css, s) {
    const key = css + '\u0000' + s;
    let m = this.cache.get(key);
    if (!m) {
      this.ctx.font = `100px ${css}`;
      if ('textRendering' in this.ctx) this.ctx.textRendering = 'geometricPrecision';
      m = {w: this.ctx.measureText(s).width / 100};
      this.cache.set(key, m);
      let u = this.used.get(css);
      if (!u) this.used.set(css, u = new Set());
      for (const ch of s) u.add(ch);
    }
    return m;
  }
  // 單一字的墨跡範圍（l、r、a、d，單位 em）。各瀏覽器 measureText 回報的邊界不一致，所以實際畫出來量
  ink(css, ch) {
    const key = css + '\u0001' + ch;
    let m = this.cache.get(key);
    if (!m) {
      const S = 120, W = 300, ox = 90, oy = 200, w = this.measure(css, ch).w, c = Type.pad ||= Object.assign(document.createElement('canvas'), {width: W, height: W}).getContext('2d', {willReadFrequently: true});
      c.clearRect(0, 0, W, W); c.font = `${S}px ${css}`; c.fillText(ch, ox, oy);
      const d = c.getImageData(0, 0, W, W).data; let l = W, r = -1, t = W, b = -1;
      for (let y = 0, i = 3; y < W; y++) for (let x = 0; x < W; x++, i += 4) if (d[i] > 90) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
      m = r < 0 ? {w, l: 0, r: w, a: .72, d: 0} : {w, l: (l - ox) / S, r: (r + 1 - ox) / S, a: (oy - t) / S, d: (b + 1 - oy) / S};
      this.cache.set(key, m);
    }
    return m;
  }
  reset() { this.cache.clear(); }

  // 一行文字 → {w, runs:[{s, x, css, size, xs?}]}。spec：{f:'title'|'body', b, size, ls, latin}
  line(str, spec) {
    str = String(str ?? '').replace(/\s*\n\s*/g, ' ');
    const {size, ls = 0} = spec, face = spec.f || 'body', bold = !!spec.b;
    const cjk = this.css(face, bold, false), lat = this.css(face, bold, true);
    const lsize = size * (this.faces.latin ? this.faces.latin.scale || 1 : 1);
    const a = [...str], runs = [];
    const kind = i => {
      const ch = a[i];
      if (ch === undefined) return '';
      if (ch === '\u3000') return 'w';
      if (ch === ' ' || ch === '\u00A0') return 's';
      if (AMBIGUOUS.test(ch)) return (a[i - 1] && isCJK(a[i - 1])) || (a[i + 1] && isCJK(a[i + 1])) ? 'c' : 'l';
      if (PUNCT[ch]) return 'p';
      return isCJK(ch) ? 'c' : 'l';
    };
    let x = 0, i = 0, prev = '';
    while (i < a.length) {
      const k = kind(i);
      if (k === 'w') { x += size * .62 + ls * size; i++; prev = 'w'; continue; }
      if (k === 's') {
        let j = i; while (kind(j) === 's') j++;
        const nk = kind(j);
        if (prev && nk && prev !== 'w' && nk !== 'w') x += size * (prev === 'l' && nk === 'l' ? .25 : .2) * (j - i);
        i = j; prev = prev === 'w' ? 'w' : 's'; continue;
      }
      if (k === 'p') {
        const ch = a[i], m = this.ink(cjk, ch), [bl, br] = PUNCT[ch];
        runs.push({s: ch, x: x + (bl - m.l) * size, css: cjk, size});
        x += (bl + m.r - m.l + br) * size + ls * size; i++; prev = 'p'; continue;
      }
      let j = i + 1;
      while (kind(j) === k) j++;
      const s = a.slice(i, j).join(''), css = k === 'l' ? lat : cjk, fs = k === 'l' ? lsize : size;
      if ((k === 'l' && prev === 'c') || (k === 'c' && prev === 'l')) x += size * .13;   // 中英數之間留四分之一空
      if (ls) {
        const xs = []; let cx = x;
        for (const ch of s) { xs.push(cx); cx += this.measure(css, ch).w * fs + ls * size; }
        runs.push({s, x, xs, css, size: fs}); x = cx;
      } else {
        // Latin 連字內的空白交給字體處理
        runs.push({s, x, css, size: fs}); x += this.measure(css, s).w * fs;
      }
      i = j; prev = k;
    }
    return {w: Math.max(0, x - (ls && runs.length ? ls * size : 0)), runs, size};
  }
  width(str, spec) { return this.line(str, spec).w; }

  // 縮到放得下為止（不小於 min）
  fit(str, spec, maxW, min = .6) {
    const w = this.width(str, spec);
    return w <= maxW ? spec : {...spec, size: Math.max(spec.size * min, spec.size * maxW / w)};
  }

  tokens(str) {
    const raw = String(str ?? '').match(/[^\s\u2E80-\u9FFF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF]+|\s+|[\s\S]/gu) || [], out = [];
    let lead = '';
    for (const t of raw) {
      if (NO_END.includes(t)) { lead += t; continue; }
      if (NO_START.includes(t) && out.length && !lead) out[out.length - 1] += t;
      else { out.push(lead + t); lead = ''; }
    }
    if (lead) out.push(lead);
    return out;
  }
  // 自動換行；回傳字串陣列。handles 使用者自己輸入的換行
  wrap(str, spec, maxW, maxLines = 99) {
    const lines = [];
    for (const para of String(str ?? '').split('\n')) {
      let cur = '';
      for (const t of this.tokens(para)) {
        if (cur && this.width((cur + t).trimEnd(), spec) > maxW) { lines.push(cur.trim()); cur = t.trimStart(); }
        else cur += t;
      }
      lines.push(cur.trim());
    }
    if (lines.length > maxLines) {
      const cut = lines.slice(0, maxLines); let last = cut[maxLines - 1];
      while (last && this.width(last + '…', spec) > maxW) last = [...last].slice(0, -1).join('');
      cut[maxLines - 1] = last + '…';
      return cut;
    }
    return lines;
  }
  // 品名：稍微縮小就能放進一行時不換行，免得第二行只剩一兩個字
  title(str, spec, maxW, maxLines = 2) {
    const w = this.width(str, spec);
    if (w <= maxW) return {spec, lines: [str]};
    if (maxW / w >= .82) return {spec: {...spec, size: spec.size * maxW / w}, lines: [str]};
    return {spec, lines: this.wrap(str, spec, maxW, maxLines)};
  }
  // 風味清單：盡量在頓號處換行
  wrapList(items, sep, spec, maxW) {
    const lines = []; let cur = '';
    items.forEach((it, i) => {
      const piece = it + (i < items.length - 1 ? sep : '');
      if (cur && this.width(cur + piece, spec) > maxW) { lines.push(cur); cur = ''; }
      cur += piece;
      if (this.width(cur, spec) > maxW) { const w = this.wrap(cur, spec, maxW); cur = w.pop(); lines.push(...w); }
    });
    if (cur) lines.push(cur);
    return lines;
  }
  // 讓數字或中文在高度 cy 垂直置中的基線
  mid(cy, spec, sample = '0') {
    const latin = !isCJK(sample), css = this.css(spec.f || 'body', !!spec.b, latin), m = this.ink(css, sample);
    const fs = latin && this.faces.latin ? spec.size * (this.faces.latin.scale || 1) : spec.size;
    return cy + (m.a - m.d) * fs / 2;
  }
}

/* ---------- 形狀 ---------- */
const n = v => Math.round(v * 100) / 100;
export const M = (x, y) => `M${n(x)} ${n(y)}`;
export const L = (x, y) => `L${n(x)} ${n(y)}`;
export const Q3 = (a, b, c, d, e, f) => `C${n(a)} ${n(b)} ${n(c)} ${n(d)} ${n(e)} ${n(f)}`;
// 圓弧 → 三次貝茲（角度制，順時針為正）
export function arc(cx, cy, rx, ry, a0, a1) {
  const steps = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 60)), d = (a1 - a0) / steps * Math.PI / 180, k = 4 / 3 * Math.tan(d / 4);
  let t = a0 * Math.PI / 180, s = '';
  for (let i = 0; i < steps; i++) {
    const c = Math.cos(t), v = Math.sin(t), c2 = Math.cos(t + d), v2 = Math.sin(t + d);
    s += Q3(cx + rx * (c - k * v), cy + ry * (v + k * c), cx + rx * (c2 + k * v2), cy + ry * (v2 - k * c2), cx + rx * c2, cy + ry * v2);
    t += d;
  }
  return s;
}
export const ellipse = (cx, cy, rx, ry = rx) => M(cx + rx, cy) + arc(cx, cy, rx, ry, 0, 360) + 'Z';
export function roundRect(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  if (r <= 0) return M(x, y) + L(x + w, y) + L(x + w, y + h) + L(x, y + h) + 'Z';
  return M(x + r, y) + L(x + w - r, y) + arc(x + w - r, y + r, r, r, -90, 0) + L(x + w, y + h - r) + arc(x + w - r, y + h - r, r, r, 0, 90) + L(x + r, y + h) + arc(x + r, y + h - r, r, r, 90, 180) + L(x, y + r) + arc(x + r, y + r, r, r, 180, 270) + 'Z';
}
// 牌匾外框：缺角＋上下拱，取自 DURAS 牌匾 Logo 的輪廓。o = 往內縮的距離，可疊出雙線
export function plaque(x, y, w, h, {r = 110, e = 30, aw = 900, ah = 56, o = 0} = {}) {
  const X = x + w, Y = y + h, cx = x + w / 2, R = (aw * aw / 4 + ah * ah) / (2 * ah), ri = r + o;
  const rr = R - o, half = Math.sqrt(Math.max(0, rr * rr - (R - ah - o) ** 2)), ang = Math.asin(Math.min(1, half / rr)) * 180 / Math.PI;
  const top = y - ah + R, bot = Y + ah - R;
  return M(x + o, y + e + ri) + L(x + e, y + e + ri) + arc(x + e, y + e, ri, ri, 90, 0) + L(x + e + ri, y + o)
    + (ah > 0 ? L(cx - half, y + o) + arc(cx, top, rr, rr, -90 - ang, -90 + ang) : '')
    + L(X - e - ri, y + o) + L(X - e - ri, y + e) + arc(X - e, y + e, ri, ri, 180, 90) + L(X - o, y + e + ri)
    + L(X - o, Y - e - ri) + L(X - e, Y - e - ri) + arc(X - e, Y - e, ri, ri, 270, 180) + L(X - e - ri, Y - o)
    + (ah > 0 ? L(cx + half, Y - o) + arc(cx, bot, rr, rr, 90 - ang, 90 + ang) : '')
    + L(x + e + ri, Y - o) + L(x + e + ri, Y - e) + arc(x + e, Y - e, ri, ri, 0, -90) + L(x + o, Y - e - ri) + 'Z';
}
// 咖啡豆：外形與中線兩個子路徑（evenodd 挖空中線）
export function bean(cx, cy, s, rot = 28) {
  const t = rot * Math.PI / 180, c = Math.cos(t), v = Math.sin(t), p = (x, y) => [cx + (x * c - y * v) * s, cy + (x * v + y * c) * s];
  const C = (a, b, d, e, f, g) => Q3(...p(a, b), ...p(d, e), ...p(f, g));
  return M(...p(0, -1)) + C(.42, -1, .7, -.56, .7, 0) + C(.7, .56, .42, 1, 0, 1) + C(-.42, 1, -.7, .56, -.7, 0) + C(-.7, -.56, -.42, -1, 0, -1) + 'Z'
    + M(...p(.05, -.97)) + C(-.3, -.5, .34, -.3, .1, .12) + C(-.08, .44, -.22, .62, .02, .97) + L(...p(-.07, .97)) + C(-.36, .58, -.2, .36, -.02, .06) + C(.2, -.3, -.42, -.5, -.05, -.97) + 'Z';
}
// 葉枝：沿水平線長出的小葉，dir = 1 向右、-1 向左
export function sprig(x, y, len, dir = 1, leaves = 4) {
  let d = '';
  for (let i = 0; i < leaves; i++) {
    const px = x + dir * len * (.16 + i * .22), k = len * (.2 - i * .018);
    for (const up of [-1, 1]) {
      const tx = px + dir * k, ty = y + up * k * .52;
      d += M(px, y) + Q3(px + dir * k * .16, y + up * k * .46, px + dir * k * .62, y + up * k * .66, tx, ty) + Q3(px + dir * k * .72, y + up * k * .16, px + dir * k * .38, y + up * k * .02, px, y) + 'Z';
    }
  }
  return d;
}

/* ---------- 頁面 ---------- */
export class Page {
  constructor(w, h, bg) { this.w = w; this.h = h; this.bg = bg; this.ops = []; }
  hit(id, fn) { this.ops.push({t: '(', id}); fn(); this.ops.push({t: ')'}); }
  area(x, y, w, h) { this.ops.push({t: 'A', x, y, w, h}); }                 // 透明點選範圍（只在預覽使用）
  rect(x, y, w, h, fill) { this.ops.push({t: 'R', x, y, w, h, fill}); }
  line(x1, y1, x2, y2, color, sw = 2, dash) { this.ops.push({t: 'L', x1, y1, x2, y2, color, sw, dash}); }
  path(d, fill, stroke, sw, opt) { this.ops.push({t: 'P', d, fill, stroke, sw, ...opt}); }
  img(src, x, y, w, h) { this.ops.push({t: 'I', src, x, y, w, h}); }
  // line 是 Type.line() 的結果；align: 0 靠左、.5 置中、1 靠右
  text(line, x, y, fill, align = 0) {
    const x0 = x - line.w * align;
    this.ops.push({t: 'T', y, fill, runs: line.runs.map(r => ({...r, x: x0 + r.x, xs: r.xs && r.xs.map(v => x0 + v)}))});
    return line.w;
  }
  // 單一字元，中心在 (cx, cy)，可旋轉（直排用）
  glyph(type, ch, cx, cy, spec, fill, rot = 0) {
    const latin = !isCJK(ch) && !AMBIGUOUS.test(ch), css = type.css(spec.f || 'title', !!spec.b, latin), m = type.ink(css, ch), size = latin && type.faces.latin ? spec.size * (type.faces.latin.scale || 1) : spec.size;
    const ink = PUNCT[ch] || latin;
    const x = ink ? cx - (m.l + m.r) / 2 * size : cx - m.w / 2 * size, y = ink ? cy + (m.a - m.d) / 2 * size : cy + .38 * size;
    this.ops.push({t: 'T', y, fill, runs: [{s: ch, x, css, size}], rot: rot ? [rot, cx, cy] : null});
  }
}

/* ---------- SVG（預覽、列印） ---------- */
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
export function toSVG(page, {hits = true, label = '豆單預覽'} = {}) {
  let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(page.w)} ${n(page.h)}" role="img" aria-label="${esc(label)}" text-rendering="geometricPrecision"><rect width="${n(page.w)}" height="${n(page.h)}" fill="${page.bg}"/>`;
  for (const p of page.ops) {
    if (p.t === '(') { if (hits) o += `<g data-hit="${esc(p.id)}">`; }
    else if (p.t === ')') { if (hits) o += '</g>'; }
    else if (p.t === 'A') { if (hits) o += `<rect class="hit" x="${n(p.x)}" y="${n(p.y)}" width="${n(p.w)}" height="${n(p.h)}" fill="transparent"/>`; }
    else if (p.t === 'R') o += `<rect x="${n(p.x)}" y="${n(p.y)}" width="${n(p.w)}" height="${n(p.h)}" fill="${p.fill}"/>`;
    else if (p.t === 'L') o += `<path d="${M(p.x1, p.y1)}${L(p.x2, p.y2)}" stroke="${p.color}" stroke-width="${n(p.sw)}" fill="none"${p.dash ? ` stroke-dasharray="${p.dash.map(n).join(' ')}"` : ''}${p.dash && p.dash[0] < .1 ? ' stroke-linecap="round"' : ''}/>`;
    else if (p.t === 'P') o += `<path d="${p.d}" fill="${p.fill || 'none'}"${p.even ? ' fill-rule="evenodd"' : ''}${p.stroke ? ` stroke="${p.stroke}" stroke-width="${n(p.sw)}" stroke-linejoin="miter"` : ''}${p.at ? ` transform="translate(${n(p.at[0])} ${n(p.at[1])}) scale(${p.at[2].toFixed(5)})"` : ''}/>`;
    else if (p.t === 'I') o += `<image href="${esc(p.src)}" x="${n(p.x)}" y="${n(p.y)}" width="${n(p.w)}" height="${n(p.h)}" preserveAspectRatio="none"/>`;
    else if (p.t === 'T') {
      const body = p.runs.map(r => `<tspan x="${r.xs ? r.xs.map(n).join(' ') : n(r.x)}" font-size="${n(r.size)}" font-family="${esc(r.css.replace(/"/g, "'"))}">${esc(r.s)}</tspan>`).join('');
      o += `<text y="${n(p.y)}" fill="${p.fill}"${p.rot ? ` transform="rotate(${p.rot.map(n).join(' ')})"` : ''}>${body}</text>`;
    }
  }
  return o + '</svg>';
}

/* ---------- Canvas（圖片輸出、版型縮圖） ---------- */
const images = new Map();
export function loadImage(src) {
  if (!images.has(src)) images.set(src, new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => ok(im); im.onerror = () => { images.delete(src); no(new Error('圖片載入失敗')); };
    im.src = src;
  }));
  return images.get(src);
}
export async function toCanvas(page, scale, canvas = document.createElement('canvas')) {
  const srcs = [...new Set(page.ops.filter(p => p.t === 'I').map(p => p.src))], pics = {};
  await Promise.all(srcs.map(async s => { try { pics[s] = await loadImage(s); } catch { /* 缺圖時略過 */ } }));
  canvas.width = Math.round(page.w * scale); canvas.height = Math.round(page.h * scale);
  const c = canvas.getContext('2d', {alpha: false});
  if ('textRendering' in c) c.textRendering = 'geometricPrecision';
  c.imageSmoothingQuality = 'high';
  c.fillStyle = page.bg; c.fillRect(0, 0, canvas.width, canvas.height);
  c.setTransform(scale, 0, 0, scale, 0, 0);
  for (const p of page.ops) {
    if (p.t === 'R') { c.fillStyle = p.fill; c.fillRect(p.x, p.y, p.w, p.h); }
    else if (p.t === 'L') {
      c.strokeStyle = p.color; c.lineWidth = p.sw; c.setLineDash(p.dash || []); c.lineCap = p.dash && p.dash[0] < .1 ? 'round' : 'butt';
      c.beginPath(); c.moveTo(p.x1, p.y1); c.lineTo(p.x2, p.y2); c.stroke(); c.setLineDash([]); c.lineCap = 'butt';
    } else if (p.t === 'P') {
      c.save(); if (p.at) { c.translate(p.at[0], p.at[1]); c.scale(p.at[2], p.at[2]); }
      const d = new Path2D(p.d);
      if (p.fill) { c.fillStyle = p.fill; c.fill(d, p.even ? 'evenodd' : 'nonzero'); }
      if (p.stroke) { c.strokeStyle = p.stroke; c.lineWidth = p.sw; c.lineJoin = 'miter'; c.stroke(d); }
      c.restore();
    } else if (p.t === 'I') { if (pics[p.src]) c.drawImage(pics[p.src], p.x, p.y, p.w, p.h); }
    else if (p.t === 'T') {
      c.fillStyle = p.fill;
      if (p.rot) { c.save(); c.translate(p.rot[1], p.rot[2]); c.rotate(p.rot[0] * Math.PI / 180); c.translate(-p.rot[1], -p.rot[2]); }
      for (const r of p.runs) {
        c.font = `${r.size}px ${r.css}`;
        if (r.xs) [...r.s].forEach((ch, i) => c.fillText(ch, r.xs[i], p.y)); else c.fillText(r.s, r.x, p.y);
      }
      if (p.rot) c.restore();
    }
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  return canvas;
}
