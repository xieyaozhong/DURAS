// 豆單產生器：六種版型。每個版型都支援 A4 與手機長圖、單一價格與三段級距價格。
import {Page, mix, luma, roundRect, ellipse} from './engine.js?v=20261229f';
import {ART, inks, drawArt, formOf, ornament, frame} from './logo.js?v=20261229f';
import {PALETTES, PAPERS, LABELS, LOGOS, QR} from './data.js?v=20261229f';
import qrcode from './vendor/qrcode.js?v=20261229f';

export const FORMATS = {a4: {name: 'A4 列印', W: 2100, H: 2970}, long: {name: '手機長圖', W: 1080, H: 0}};

/* ---------- 共用：樣式與內容 ---------- */
const splitNotes = s => String(s || '').split(/\s*[、，,;；]\s*/).filter(Boolean);
const tidyAlt = s => String(s || '').replace(/\s*(?:[-–—～~]|至|到)\s*(?=\d)/, '–').replace(/\s+(?=m|M|公尺|米)/, '');

// 配色＋紙色 → 版面用的顏色
function tones(st) {
  const pal = PALETTES.find(p => p.id === st.palette) || PALETTES[0], dark = st.paper === 'dark', kraft = st.paper === 'kraft';
  const bg = dark ? pal.deep : (PAPERS.find(p => p.id === st.paper) || PAPERS[0]).color, cream = '#F6ECDD';
  const k = dark
    ? {bg, dark, ink: cream, muted: mix(pal.deep, cream, .64), accent: pal.glow, gold: pal.glow, tint: mix(pal.deep, '#FFFFFF', .055), line: mix(pal.deep, pal.glow, .34), band: pal.glow, onBand: pal.deep, panel: mix(pal.deep, '#000000', .28), onPanel: pal.glow}
    : {bg, dark, ink: pal.ink, muted: kraft ? mix(pal.muted, pal.ink, .35) : pal.muted, accent: pal.accent, gold: kraft ? mix(pal.gold, pal.ink, .35) : pal.gold, tint: kraft ? mix(bg, '#FFFFFF', .34) : st.paper === 'ivory' ? mix(pal.tint, '#EFE2CF', .32) : pal.tint, line: kraft ? mix(bg, pal.ink, .2) : pal.line, band: pal.accent, onBand: '#FFFFFF', panel: pal.accent, onPanel: cream};
  return {pal, k, dark, kraft};
}
// Logo：顏色跟著配色與它底下的顏色，造型跟著版型（logo.js）。原色又是原本的造型時用原圖；自己上傳的可以改成單色
function logoOf(st, {pal, k}, id, want, uploads = {}) {
  const lg = id === 'none' ? null : uploads[id] || LOGOS.find(l => l.id === id), t = templateOf(st.template); if (!lg) return {any: false, size: () => ({w: 0, h: 0}), draw() {}};
  const art = ART[lg.id], ink = st.logoColor || (art ? 'match' : 'brand'), form = art && formOf(art, want, t.logo), photo = !art || (ink === 'brand' && lg.src && form === Object.keys(art.forms)[0]);
  const {w: fw, h: fh} = photo ? lg : art.forms[form], seat = t.seat === 'panel' ? {bg: k.panel, on: k.onPanel} : {bg: k.bg, on: k.accent};
  return {
    any: true, art, form, ink, photo, seat, r: fw / fh, colors: art && inks(ink, seat, k, pal, art.brand),
    size(maxW, maxH) { const z = st.logoSize || 1, r = fw / fh; let h = Math.min(maxH, maxW / r) * z, w = h * r; const cap = maxW * Math.max(1, Math.min(z, 1.25)); if (w > cap) { w = cap; h = w / r; } return {w, h}; },
    draw(p, x, y, {w, h}, thumb) {
      if (photo) p.img(!art && ink !== 'brand' && lg.tint ? lg.tint(seat.on) : thumb && lg.thumb || lg.src, x, y, w, h);
      else drawArt(p, art, form, x, y, w, this.colors, seat.bg);
    }
  };
}
// Logo 分頁用的小圖：照目前的版型、配色與紙色畫，看到的就是放進豆單的樣子。key 相同就是同一張圖
export function logoCard(st, id, want, uploads) {
  const rs = resolveStyle(st), lg = logoOf(rs, tones(rs), id, want, uploads), w = 320, h = w / lg.r;
  const page = () => { const p = new Page(w, h, lg.seat.bg); lg.draw(p, 0, 0, {w, h}, true); return p; };
  return {page, w, h, bg: lg.seat.bg, form: lg.form, ink: lg.ink, photo: lg.photo, key: lg.photo ? '' : [id, lg.form, lg.seat.bg, ...Object.values(lg.colors)].join()};
}
export const formsOf = id => ART[id] ? Object.keys(ART[id].forms) : [];

export function environment(type, doc, st, uploads = {}) {
  const tone = tones(st), {pal, k, dark, kraft} = tone;
  const long = st.format === 'long', {W, H} = FORMATS[long ? 'long' : 'a4'], L = LABELS[doc.region] || LABELS.tw, show = st.show;
  const items = doc.items.filter(i => i.on && (i.type === 'section' ? i.name : i.name || i.notes || i.variety)), beans = items.filter(i => i.type !== 'section');

  /* 價格 */
  const units = doc.columns.length ? doc.columns : [''], priced = beans.some(i => units.some((_, c) => i.prices[c])), spec = !priced;
  const cols = show.price === false ? [] : spec ? [L.spec] : units;
  const money = v => {
    v = String(v ?? '').trim();
    if (!v) return {t: 'ask', s: L.ask};
    return /^\d[\d,]*(\.\d+)?$/.test(v) ? {t: 'num', s: Number(v.replace(/,/g, '')).toLocaleString('en-US', {maximumFractionDigits: 2})} : {t: 'txt', s: v};
  };
  // 一個價格：小一號的幣別＋數字，靠右畫在 x
  const price = (v, size, {b = true, f = 'title', bare = false} = {}) => {
    const m = spec ? {t: 'txt', s: v} : money(v);
    if (m.t !== 'num') { const ln = type.line(m.s, {f: 'body', size: size * (spec ? .66 : .6)}); return {w: ln.w, num: false, draw: (p, x, cy, c) => p.text(ln, x, type.mid(cy, {f: 'body', size: size * (spec ? .66 : .6)}, '國'), c, 1)}; }
    const sp = {f, b, size}, ln = type.line(m.s, sp), cu = doc.currency && !bare ? type.line(doc.currency, {f, size: size * .52}) : null, gap = cu ? size * .1 : 0;
    return {w: ln.w + gap + (cu ? cu.w : 0), num: true, draw: (p, x, cy, c, c2 = c) => { const y = type.mid(cy, sp); p.text(ln, x, y, c, 1); if (cu) p.text(cu, x - ln.w - gap, y, c2, 1); }};
  };
  const plain = s => String(s || '').replace(/\s*(?:NT\$|[¥$])?\s*\d[\d,]*\s*$/, '');
  const value = (i, c) => spec ? [i.tag || units[0], ...String(i.extra || '').split('、').map(plain)].filter(Boolean).join('／') : i.prices[c];
  const wide = cols.length > 1, unitMark = wide && !spec ? doc.currency : '';   // 多欄價格：幣別只在欄位標題出現一次
  const extra = i => String(i.extra || '').replace(/(^|[\s:：])(\d[\d,]*)(?=$|[、，,\s])/g, (_, a, d) => `${a}${doc.currency}${d}`);

  /* 欄位 */
  const meta = i => ['variety', 'process', 'altitude', 'origin'].filter(f => show[f] !== false && i[f]).map(f => f === 'altitude' ? tidyAlt(i[f]) : i[f]);
  const notes = i => show.notes === false ? [] : splitNotes(i.notes);
  const no = i => show.no !== false && i.no ? String(i.no) : '';

  /* Logo */
  const lg = logoOf(st, tone, st.logo, st.logoForm, uploads), motif = lg.art ? lg.art.motif : 'leaf';
  const logo = {any: lg.any, size: lg.size, draw(p, x, y, z) { if (lg.any) p.hit('logo', () => { p.area(x, y, z.w, z.h); lg.draw(p, x, y, z); }); }};

  /* QR Code */
  const q = QR[doc.qr] || QR.none, url = doc.qr === 'custom' ? String(doc.qrUrl || '').trim() : typeof q.url === 'string' ? q.url : q.url[doc.region];
  let grid = null;
  if (url) { try { const c = qrcode(0, 'M'); c.addData(url); c.make(); grid = c; } catch { grid = null; } }
  const qr = {
    any: !!grid, label: doc.qrLabel || '',
    draw(p, x, y, s, onDark = dark) {
      if (!grid) return;
      p.hit('qr', () => {
        const N = grid.getModuleCount(), tile = onDark || kraft, pad = tile ? s * .075 : 0, u = (s - pad * 2) / N; let d = '';
        if (tile) p.path(roundRect(x, y, s, s, s * .04), '#FFFFFF');
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (grid.isDark(r, c)) { let e = c; while (e + 1 < N && grid.isDark(r, e + 1)) e++; const X = x + pad + c * u, Y = y + pad + r * u, w = (e - c + 1) * u; d += `M${X.toFixed(2)} ${Y.toFixed(2)}L${(X + w).toFixed(2)} ${Y.toFixed(2)}L${(X + w).toFixed(2)} ${(Y + u + .06).toFixed(2)}L${X.toFixed(2)} ${(Y + u + .06).toFixed(2)}Z`; c = e; }
        p.path(d, onDark ? '#1B1513' : luma(k.ink) < .35 ? k.ink : '#1B1513'); p.area(x, y, s, s);
      });
    }
  };
  return {type, doc, st, k, pal, dark, long, W, H, L, items, beans, cols, spec, price, value, wide, unitMark, extra, meta, notes, no, logo, motif, trim: inks('match', lg.seat || {bg: k.bg, on: k.accent}, k, pal).gold, qr, z: st.scale || 1, tz: st.titleScale || 1,
    contact: String(doc.contact || '').split('\n').map(s => s.trim()).filter(Boolean), note: String(doc.note || '').split('\n').map(s => s.trim()).filter(Boolean), extras: (doc.extras || []).filter(e => e.name)};
}

/* ---------- 共用：分頁與自動縮放 ---------- */
// rows：列資料；hOf(row, s)：該列在比例 s 的最小高度；回傳 {s, pages:[{rows, gap}]}
function flow(env, rows, hOf, {single, first = single, mid = first, last = mid, sMin = .7, sMax = 1.2, gap = s => 14 * s, gapMax = s => 70 * s, full = 8, grow = .36}) {
  const z = env.z, sum = (rs, s) => rs.reduce((t, r) => t + hOf(r, s) + gap(s), 0);
  if (env.long) return {s: z, pages: [{rows, gap: gapMax(z)}]};
  const spare = Math.max(0, (full - rows.length) / full);                         // 品項少的時候字級與行距跟著放大
  sMax *= 1 + spare * grow; const gapWide = gapMax; gapMax = s => gapWide(s) * (1 + spare * .9);
  const search = ok => { let lo = sMin, hi = sMax; if (ok(hi)) return hi; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; ok(m) ? lo = m : hi = m; } return lo; };
  const spread = (rs, s, avail) => Math.min(gapMax(s), gap(s) + Math.max(0, avail - sum(rs, s)) / Math.max(1, rs.length));
  if (sum(rows, sMin * z) <= single) { const s = search(v => sum(rows, v * z) <= single) * z; return {s, pages: [{rows, gap: spread(rows, s, single)}]}; }
  const pack = (s, N, f) => {
    const out = [[]]; let used = 0;
    for (const r of rows) {
      const h = hOf(r, s) + gap(s), i = out.length - 1, room = (i === 0 ? first : i === N - 1 ? last : mid) * f;
      if (used + h > room && out[i].length) { out.push([r]); used = h; } else { out[i].push(r); used += h; }
    }
    // 分類標題不要孤伶伶留在頁尾
    for (let i = 0; i < out.length - 1; i++) { const t = out[i][out[i].length - 1]; if (t && t.type === 'section' && out[i].length > 1) out[i + 1].unshift(out[i].pop()); }
    return out;
  };
  for (let N = 2; N < 30; N++) {
    if (pack(sMin * z, N, 1).length > N) continue;
    const s = Math.min(1, search(v => pack(v * z, N, 1).length <= N)) * z; let f = 1;
    while (f > .3 && pack(s, N, f - .03).length <= N) f -= .03;
    const ps = pack(s, N, f);
    return {s, pages: ps.map((rs, i) => ({rows: rs, gap: spread(rs, s, i === 0 ? first : i === ps.length - 1 ? last : mid)}))};
  }
  return {s: sMin * z, pages: [{rows, gap: gap(sMin * z)}]};
}
const scratch = env => new Page(env.W, 1e5, env.k.bg);
const heightOf = (env, fn) => fn(scratch(env), 0);
// 兩欄排列：分類標題佔整列，品項兩兩一組
function pairs(items, n = 2) {
  const rows = []; let cur = null;
  for (const i of items) { if (i.type === 'section') { rows.push(i); cur = null; } else if (cur && cur.items.length < n) cur.items.push(i); else rows.push(cur = {type: 'pair', items: [i]}); }
  return rows;
}

/* ---------- 共用：零件 ---------- */
function pill(env, text, size, color) {
  const ln = env.type.line(text, {f: 'body', size}), h = size * 1.62, w = ln.w + size * 1.1;
  return {w, h, draw(p, x, cy, fill) { p.path(roundRect(x, cy - h / 2, w, h, h / 2), fill || null, color, 2); p.text(ln, x + w / 2, env.type.mid(cy, {f: 'body', size}, /\d/.test(text) ? '0' : '國'), color, .5); }};
}
// 一串小字，以細直線或圓點分隔
function inline(env, parts, size, {sep = 'bar', gap = .62, f = 'body', b = false} = {}) {
  const ls = parts.map(t => env.type.line(t, {f, b, size})), g = size * gap; let w = 0; const xs = ls.map((l, i) => { const x = w; w += l.w + (i < ls.length - 1 ? g * 2 : 0); return x; });
  return {w, draw(p, x, y, color, sepColor) { ls.forEach((l, i) => { p.text(l, x + xs[i], y, color); if (i < ls.length - 1) { const X = x + xs[i] + l.w + g; sep === 'bar' ? p.line(X, y - size * .78, X, y + size * .1, sepColor, Math.max(1.6, size * .05)) : p.path(ellipse(X, y - size * .34, size * .07), sepColor); } }); }};
}
// 依寬度把小字拆成多行
function inlineRows(env, parts, size, maxW, opt) {
  const rows = []; let cur = [];
  for (const t of parts) { if (cur.length && inline(env, [...cur, t], size, opt).w > maxW) { rows.push(cur); cur = []; } cur.push(t); }
  if (cur.length) rows.push(cur);
  return rows.map(r => inline(env, r, size, opt));
}
// 其他品項（耳掛包等）：品名 規格 價格 一組，靠左、置中或分欄
function extrasInline(env, size, maxW, {name = env.k.ink, muted = env.k.muted, money = env.k.accent, align = 0} = {}) {
  const {type} = env, cells = env.extras.map(e => {
    const a = type.line(e.name, {f: 'title', b: true, size}), b = e.spec ? type.line(e.spec, {f: 'body', size: size * .8}) : null, v = String(e.price || '').trim(), c = v ? env.price(v, size * 1.12) : null, num = c && /\d/.test(v);
    const w = a.w + (b ? size * .42 + b.w : 0) + (c && !(env.spec && !num) ? size * .5 + c.w : 0);
    return {w, draw(p, x, y) { p.text(a, x, y, name); let X = x + a.w; if (b) { p.text(b, X + size * .42, y, muted); X += size * .42 + b.w; } if (c && !(env.spec && !num)) { const sp = {f: 'title', b: true, size: size * 1.12}; c.draw(p, x + w, y - (type.mid(0, sp)), money); } }};
  });
  const rows = []; let cur = [], w = 0; const g = size * 1.7;
  for (const c of cells) { if (cur.length && w + g + c.w > maxW) { rows.push([cur, w]); cur = []; w = 0; } w += (cur.length ? g : 0) + c.w; cur.push(c); }
  if (cur.length) rows.push([cur, w]);
  return {h: rows.length * size * 1.75, draw(p, x, y) { p.hit('extras', () => { p.area(x, y, maxW, rows.length * size * 1.75); rows.forEach(([cs, rw], i) => { let X = x + (maxW - rw) * align; for (const c of cs) { c.draw(p, X, y + size * (1.18 + i * 1.75)); X += c.w + g; } }); }); }};
}
function lines(env, arr, spec, maxW) { return arr.flatMap(s => env.type.wrap(s, spec, maxW)); }
function block(env, p, id, arr, spec, x, y, lead, color, align = 0) {
  if (!arr.length) return y;
  const draw = () => arr.forEach((s, i) => p.text(env.type.line(s, spec), x, y + spec.size * .9 + i * lead, color, align));
  id ? p.hit(id, draw) : draw();
  return y + arr.length * lead;
}
const pageNo = (env, p, i, n, y, color) => { if (n > 1) p.text(env.type.line(`${i + 1} / ${n}`, {f: 'body', size: 28, ls: .08}), env.W / 2, y, color, .5); };

// 直式堆疊的品項：品名與價格同一行，下面是風味、規格資料。T2、T4 共用
function stack(env, i, w, s, o) {
  const {type, k} = env, S = v => v * s, colW = o.colW || 0, nCols = env.cols.length, pw = nCols ? (nCols === 1 ? 0 : colW * nCols) : 0;
  const nameBase = {f: 'title', b: true, size: S(o.name)}, prices = env.cols.map((_, c) => env.price(env.value(i, c), S(o.price), {bare: env.wide})), ex = env.spec ? '' : env.extra(i);
  const right = nCols === 1 ? prices[0].w + S(20) : pw, no = env.no(i), noLn = no ? type.line(no, {f: 'title', size: S(o.name * .56)}) : null, noW = noLn ? noLn.w + S(18) : 0;
  const tag = !env.spec && i.tag ? pill(env, i.tag, S(o.tag || 27), k.accent) : null;
  const nameMax = w - right - noW - (tag ? tag.w + S(24) : 0) - S(o.leader ? 90 : 30), {spec: nameSpec, lines: nameLines} = type.title(i.name, nameBase, nameMax);
  const notes = env.notes(i), notesSpec = {f: 'body', size: S(o.notes)}, exLn = ex ? type.line(ex, {f: 'body', size: S(o.meta)}) : null;
  const exSide = exLn && nCols === 1, textW = o.full ? w - (exSide ? exLn.w + S(34) : 0) : w - Math.max(right, exSide ? exLn.w : 0) - S(40);
  const nl = notes.length ? type.wrapList(notes, '、', notesSpec, textW) : [], ml = inlineRows(env, env.meta(i), S(o.meta), textW, {sep: o.sep || 'dot', gap: o.sepGap || .5});
  const exBelow = exLn && nCols > 1, order = o.order || ['notes', 'meta'];
  const twin = o.split && !exSide && nl.length === 1 && ml.length === 1 && type.width(nl[0], notesSpec) + ml[0].w + S(56) <= w;
  let h = nameLines.length * S(o.name * 1.24); const g1 = S(o.g1 || 8);
  if (twin) h += g1 + S(o.notes * 1.42);
  else for (const b of order) h += b === 'notes' ? (nl.length ? g1 + nl.length * S(o.notes * 1.42) : 0) : (ml.length ? g1 * .7 + ml.length * S(o.meta * 1.5) : 0);
  h = Math.max(h, exSide ? S(o.name * 1.24 + o.meta * 1.6) : 0) + (exBelow ? S(o.meta * 1.5) : 0);
  return {h, draw(p, x, y) {
    let Y = y; const cy = y + S(o.name * .62), base = type.mid(cy, nameSpec, '國');
    if (noLn) p.text(noLn, x, type.mid(cy, {f: 'title', size: S(o.name * .56)}), k.gold);
    let end = 0; nameLines.forEach((t, j) => { end = noW + p.text(type.line(t, nameSpec), x + noW, base + j * S(o.name * 1.24), o.nameColor || k.ink); });
    if (tag) { tag.draw(p, x + end + S(22), cy); end += S(22) + tag.w; }
    if (nCols) {
      if (o.leader) { const a = x + end + S(26), b = x + w - (nCols === 1 ? prices[0].w : pw - colW + prices[0].w) - S(26); if (b - a > S(40)) p.line(a, cy + S(o.name * .26), b, cy + S(o.name * .26), k.gold, S(3.6), [0.01, S(13)]); }
      if (nCols === 1) prices[0].draw(p, x + w, cy, o.priceColor || k.accent, o.priceColor || k.accent); else prices.forEach((q, c) => q.draw(p, x + w - (nCols - 1 - c) * colW, cy, c ? k.ink : o.priceColor || k.accent, k.muted));
    }
    Y += nameLines.length * S(o.name * 1.24);
    if (exSide) p.text(exLn, x + w, Y + S(o.meta * 1.06), k.muted, 1);
    if (twin) { Y += g1; p.text(type.line(nl[0], notesSpec), x, Y + S(o.notes * 1.05), o.notesColor || k.accent); ml[0].draw(p, x + w - ml[0].w, Y + S(o.notes * 1.05), o.metaColor || k.muted, k.gold); }
    else for (const b of order) {
      if (b === 'notes' && nl.length) { Y += g1; nl.forEach(t => { p.text(type.line(t, notesSpec), x, Y + S(o.notes * 1.05), o.notesColor || k.accent); Y += S(o.notes * 1.42); }); }
      if (b === 'meta' && ml.length) { Y += g1 * .7; ml.forEach(r => { r.draw(p, x, Y + S(o.meta * 1.08), o.metaColor || k.muted, k.gold); Y += S(o.meta * 1.5); }); }
    }
    if (exBelow) p.text(exLn, x, Y + S(o.meta * 1.06), k.muted);
  }};
}
// 價格欄標題（半磅；1／5／30 公斤）
function colLabels(env, p, right, y, colW, size, color) {
  if (!env.cols.length) return;
  p.hit('columns', () => env.cols.forEach((c, j) => { const X = right - (env.cols.length - 1 - j) * colW, w = p.text(env.type.line(c, {f: 'body', size}), X, y, color, 1); if (!j && env.unitMark) p.text(env.type.line(env.unitMark, {f: 'body', size: size * .86}), X - w - 22, y, mix(color, env.k.bg, .25), 1); }));
}

/* ---------- 1. 展場表格：沿用品牌原本的豆單架構 ---------- */
function table(env) {
  const {type, doc, k, W, H, long, L, tz} = env, m = long ? 54 : 128, x0 = m, x1 = W - m, w = x1 - x0, n = env.cols.length;
  const colW = n === 1 ? (long ? 176 : 236) : n ? (long ? 138 : 198) : 0, px = x1 - colW * n, pad = long ? 20 : 30, padR = long ? 20 : 34;
  const head = (p, y, compact) => {
    if (compact) {
      const t = {f: 'title', b: true, size: 60}, ln = type.line(doc.title || doc.headline, t); y += 92; p.text(ln, x0, y + 50, k.accent);
      if (doc.title) p.text(type.line(doc.headline, {f: 'title', size: 38}), x0 + ln.w + 34, y + 50, k.ink); y += 92;
    } else if (long) {
      y += 64; const z = env.logo.size(w * .72, 330); if (z.h) { env.logo.draw(p, (W - z.w) / 2, y, z); y += z.h + 42; }
      p.hit('title', () => {
        if (doc.title) { const t = type.fit(doc.title, {f: 'title', b: true, size: 112 * tz, ls: .08}, w); p.text(type.line(doc.title, t), W / 2, y + t.size * .92, k.accent, .5); y += t.size * 1.28; }
        if (doc.headline) { const t = type.fit(doc.headline, {f: 'title', b: true, size: 47}, w); p.text(type.line(doc.headline, t), W / 2, y + t.size, k.accent, .5); y += t.size * 1.62; }
        if (doc.tagline) { const t = {f: 'title', size: 38}; for (const s of type.wrap(doc.tagline.replace(/\u3000/g, type.width(doc.tagline, t) > w ? '\n' : '\u3000'), t, w)) { p.text(type.line(s, t), W / 2, y + 38, k.ink, .5); y += 58; } }
      });
      y += 34;
    } else {
      y += 104; const z = env.logo.size(640, 338), bx = z.w ? x0 + z.w + 66 : x0, bw = x1 - bx;
      const t = {f: 'title', b: true, size: 134 * tz, ls: .04}, ts = doc.title ? type.fit(doc.title, t, bw) : null, tw = ts ? type.width(doc.title, ts) : 0;
      const hs0 = {f: 'title', b: true, size: 57}, same = !ts || tw + 40 + type.width(doc.headline, hs0) * .9 <= bw, hs = type.fit(doc.headline, hs0, same ? bw - (ts ? tw + 40 : 0) : bw), gs = type.fit(doc.tagline, {f: 'title', size: 50}, bw, .7), gl = type.wrap(doc.tagline, gs, bw, 2);
      const h1 = ts ? ts.size * 1.06 : hs.size * 1.3, h2 = same || !doc.headline ? 0 : hs.size * 1.6, h3 = doc.tagline ? 58 + gl.length * gs.size * 1.4 : 0, bh = h1 + h2 + h3, box = Math.max(z.h, bh), by = y + (box - bh) / 2;
      env.logo.draw(p, x0, y + (box - z.h) / 2, z);
      p.hit('title', () => {
        p.area(bx, by, bw, bh); let Y = by;
        if (ts) p.text(type.line(doc.title, ts), bx, Y + ts.size * .9, k.accent);
        if (doc.headline && same) p.text(type.line(doc.headline, hs), bx + (ts ? tw + 40 : 0), Y + (ts ? ts.size * .9 : hs.size), k.accent);
        Y += h1; if (h2) { p.text(type.line(doc.headline, hs), bx, Y + hs.size * 1.08, k.accent); Y += h2; }
        if (doc.tagline) { ornament(p, x1 - 13, Y + 24, (x1 - 13 - bx) * 2, k.gold, {s: .8, motif: env.motif, half: true}); Y += 58; gl.forEach((s, i) => p.text(type.line(s, gs), bx, Y + gs.size * (.92 + i * 1.4), k.ink)); }
      });
      y += box + 58;
    }
    const bh = long ? 74 : 94, sz = long ? 30 : 39; p.rect(x0, y, w, bh, k.band);
    const labels = [L.name, ...['variety', 'process', 'altitude', 'origin', 'notes'].filter(f => env.st.show[f] !== false && env.beans.some(i => i[f])).map(f => L[f])];
    const spec = {f: 'title', b: true, size: sz}, cy = y + bh / 2, il = inline(env, long ? labels.slice(0, 1).concat([labels.slice(1).join('・')]).filter(Boolean) : labels, sz, {f: 'title', b: true, gap: .5}), room = px - x0 - pad * 2, il2 = il.w > room ? inline(env, [labels[0]], sz, {f: 'title', b: true}) : il;
    il2.draw(p, x0 + pad, type.mid(cy, spec, '國'), k.onBand, mix(k.band, k.onBand, .45));
    p.hit('columns', () => env.cols.forEach((c, j) => { const cs = type.fit(c, spec, colW - 16), X = px + colW * (j + 1) - padR; const lw = p.text(type.line(c, cs), X, type.mid(cy, cs, '國'), k.onBand, 1); if (!j && env.unitMark) p.text(type.line(env.unitMark, {f: 'body', size: sz * .78}), X - lw - 20, type.mid(cy, {f: 'body', size: sz * .78}), mix(k.band, k.onBand, .66), 1); }));
    p.line(x0, y + bh + 5, x1, y + bh + 5, k.gold, 2.4);
    return y + bh + 8;
  };
  const NAME = long ? 47 : 50, META = long ? 31 : 36, NOTE = long ? 33 : 36.5, PRICE = long ? 50 : 60;
  const model = (i, s) => {
    const S = v => v * s, ns = {f: 'title', b: true, size: S(NAME)}, no = env.no(i), noLn = no ? type.line(no, {f: 'title', size: S(NAME * .58)}) : null, noW = noLn ? noLn.w + S(16) : 0;
    const tag = !env.spec && i.tag ? pill(env, i.tag, S(long ? 26 : 29), k.accent) : null, room = px - x0 - pad - S(26), first = room - (tag ? tag.w + S(20) : 0);
    const nt = type.title(i.name, ns, first - noW), name = nt.lines, nameW = noW + type.width(name[name.length - 1], nt.spec), mt = env.meta(i), il = inline(env, mt, S(META), {gap: .46});
    const side = !long && mt.length && name.length === 1 && nameW + S(44) + il.w <= first, ml = side || !mt.length ? [] : inlineRows(env, mt, S(META), room, {gap: .46});
    const nl = env.notes(i).length ? type.wrapList(env.notes(i), '、', {f: 'body', size: S(NOTE)}, room) : [], ex = env.spec ? '' : env.extra(i), exLn = ex ? type.line(ex, {f: 'body', size: S(long ? 27 : 31)}) : null;
    const h = S(20) * 2 + name.length * S(NAME * 1.2) + ml.length * S(META * 1.5) + (nl.length ? S(5) + nl.length * S(NOTE * 1.4) : 0);
    return {S, ns: nt.spec, noLn, noW, tag, name, nameW, il, side, ml, nl, exLn, h: Math.max(h, S(PRICE * 1.5), exLn ? S(PRICE + 82) : 0)};
  };
  const rowH = (i, s) => i.type === 'section' ? 92 * s : model(i, s).h;
  const row = (p, i, y, h, s, idx) => {
    if (i.type === 'section') { const sp = {f: 'title', b: true, size: 44 * s}, cy = y + h * .56; p.hit('item:' + i.id, () => { p.area(x0, y, w, h); const lw = p.text(type.line(i.name, sp), x0 + pad, type.mid(cy, sp, '國'), k.accent); p.line(x0 + pad + lw + 28, cy, x1, cy, k.gold, 2); }); return; }
    const o = model(i, s), {S} = o; let Y = y + (h - o.h) / 2 + S(20);
    p.hit('item:' + i.id, () => {
      if (idx % 2) p.rect(x0, y, w, h, k.tint); p.area(x0, y, w, h);
      const cy = Y + S(NAME * .6), base = type.mid(cy, o.ns, '國');
      if (o.noLn) p.text(o.noLn, x0 + pad, type.mid(cy, {f: 'title', size: S(NAME * .58)}), k.gold);
      o.name.forEach((t, j) => p.text(type.line(t, o.ns), x0 + pad + o.noW, base + j * S(NAME * 1.2), k.ink));
      if (o.side) { const X = x0 + pad + o.nameW + S(22); p.line(X, base - S(META * .82), X, base + S(META * .06), k.gold, 2); o.il.draw(p, X + S(22), base - S(2), k.ink, k.gold); }
      if (o.tag) o.tag.draw(p, px - S(18) - o.tag.w, cy);
      Y += o.name.length * S(NAME * 1.2);
      o.ml.forEach(r => { r.draw(p, x0 + pad, Y + S(META * 1.08), long ? k.muted : k.ink, k.gold); Y += S(META * 1.5); });
      if (o.nl.length) { Y += S(5); o.nl.forEach(t => { p.text(type.line(t, {f: 'body', size: S(NOTE)}), x0 + pad, Y + S(NOTE * 1.06), k.accent); Y += S(NOTE * 1.4); }); }
      const mid = y + h / 2 - (o.exLn ? S(22) : 0);
      env.cols.forEach((_, c) => env.price(env.value(i, c), S(n > 1 ? PRICE * .87 : PRICE), {bare: env.wide}).draw(p, px + colW * (c + 1) - padR, mid, k.ink, k.muted));
      if (o.exLn) p.text(o.exLn, x1 - padR, mid + S(PRICE * .5 + (long ? 27 : 32)), k.accent, 1);
    });
  };
  const foot = (p, y) => {
    p.line(x0, y + 3, x1, y + 3, k.band, 5); y += long ? 40 : 44;
    const qs = env.qr.any ? (long ? 210 : 236) : 0, rw = w - (qs && !long ? qs + 70 : 0), y0 = y;
    if (env.extras.length) { const e = extrasInline(env, long ? 38 : 44, rw); e.draw(p, x0, y); y += e.h + 12; }
    const yq = y; if (env.note.length) { const sp = {f: 'title', b: true, size: long ? 34 : 39}; y = block(env, p, 'note', lines(env, env.note, sp, long && qs ? w - qs - 40 : rw), sp, x0, y + 4, sp.size * 1.6, k.accent) + 6; }
    if (env.contact.length) { const sp = {f: 'body', size: long ? 26 : 30}, cw = long && qs ? w - qs - 40 : rw; y = block(env, p, 'contact', lines(env, env.contact, sp, cw), sp, x0, y + 8, sp.size * 1.62, k.muted) + 4; }
    if (qs) { const X = x1 - qs, yy = long ? yq + 14 : y0 + 4; env.qr.draw(p, X, yy, qs); if (env.qr.label) p.text(type.line(env.qr.label, type.fit(env.qr.label, {f: 'body', size: 27}, qs + 60)), X + qs / 2, yy + qs + 40, k.muted, .5); y = Math.max(y, yy + qs + (env.qr.label ? 56 : 10)); }
    return y;
  };
  return compose(env, {head, foot, rowH, row, rows: env.items, bottom: long ? 60 : 92, opt: {sMax: 1.16, sMin: .68, gap: () => 0, gapMax: s => (long ? 26 : 64) * s}, inGap: true});
}
// 把頁首、列、頁尾組成一或多頁。inGap：列高包含間距（表格斑馬紋用）
function compose(env, {head, foot, rowH, row, rows, bottom, opt, inGap, under, over}) {
  const {W, H, long, k} = env, h1 = heightOf(env, (p, y) => head(p, y, false)), h2 = heightOf(env, (p, y) => head(p, y, true)), hf = heightOf(env, foot), no = 70;
  const f = flow(env, rows, rowH, {...opt, single: H - h1 - hf - bottom, first: H - h1 - bottom - no, mid: H - h2 - bottom - no, last: H - h2 - hf - bottom - no});
  const total = f.pages.length;
  return f.pages.map((pg, pi) => {
    const used = pg.rows.reduce((t, r) => t + rowH(r, f.s) + pg.gap, 0), last = pi === total - 1;
    const p = new Page(W, long ? Math.ceil(h1 + used + hf + bottom) : H, k.bg);
    if (under) under(p, pi, total);
    let y = head(p, 0, pi > 0), z = 0;
    for (const r of pg.rows) { const h = rowH(r, f.s) + (inGap ? pg.gap : 0); row(p, r, y, h, f.s, r.type === 'section' ? (z = 0) : z++, r === pg.rows[pg.rows.length - 1]); y += h + (inGap ? 0 : pg.gap); }
    if (last) foot(p, long ? y : opt.stick === false ? y : Math.max(y, H - bottom - (total > 1 ? no : 0) - hf));
    pageNo(env, p, pi, total, H - Math.max(bottom - 6, 34), k.muted);
    if (over) over(p, pi, total);
    return p;
  });
}

/* ---------- 2. 酒標典藏：缺角雙線框、置中、點線帶價 ---------- */
function label(env) {
  const {type, doc, k, W, H, long, tz} = env, inset = long ? 30 : 78, ah = long ? 34 : 58, lx = long ? 100 : 226, lw = W - lx * 2, n = env.cols.length, colW = long ? 128 : 178;
  const under = p => { const y = inset + ah, z = long ? .5 : 1; frame(p, env.motif, inset, y, W - inset * 2, p.h - 2 * y, z, [k.accent, long ? 5 : 8, 0], [k.gold, long ? 2 : 3, long ? 13 : 23]); };
  const head = (p, y, compact) => {
    y += inset + ah;
    if (compact) { y += 120; const s = {f: 'title', b: true, size: 60, ls: .2}; p.text(type.line(doc.title || doc.headline, s), W / 2, y, k.accent, .5); y += 54; ornament(p, W / 2, y, 620, k.gold, {bean: k.accent, s: .8, motif: env.motif}); y += 70; }
    else {
      y += long ? 48 : 58; const z = env.logo.size(long ? 620 : 860, long ? 290 : 344); if (z.h) { env.logo.draw(p, (W - z.w) / 2, y, z); y += z.h + (long ? 34 : 34); } else y += long ? 10 : 40;
      p.hit('title', () => {
        if (doc.title) { const t = type.fit(doc.title, {f: 'title', b: true, size: (long ? 92 : z.h ? 92 : 150) * tz, ls: .3}, lw); p.text(type.line(doc.title, t), W / 2, y + t.size * .9, k.accent, .5); y += t.size * 1.3; }
        if (doc.headline) { const t = type.fit(doc.headline, {f: 'title', size: long ? 42 : 52, ls: .06}, lw); p.text(type.line(doc.headline, t), W / 2, y + t.size * .95, k.ink, .5); y += t.size * 1.45; }
      });
      y += long ? 26 : 26; ornament(p, W / 2, y, long ? 560 : 860, k.gold, {bean: k.accent, s: long ? .8 : 1, motif: env.motif}); y += long ? 26 : 30;
      if (doc.tagline) { const t = {f: 'title', size: long ? 32 : 41, ls: .04}; p.hit('title', () => { for (const s of type.wrap(doc.tagline.replace(/\u3000/g, type.width(doc.tagline, t) > lw ? '\n' : '\u3000'), t, lw)) { p.text(type.line(s, t), W / 2, y + t.size, k.muted, .5); y += t.size * 1.55; } }); }
      y += long ? 14 : 10;
    }
    if (n) { colLabels(env, p, lx + lw, y + (long ? 34 : 36), colW, long ? 26 : 31, k.muted); y += long ? 58 : 60; }
    return y;
  };
  const o = {name: long ? 46 : 52, price: n > 1 ? (long ? 38 : 48) : long ? 48 : 56, notes: long ? 32 : 36.5, meta: long ? 28 : 32.5, tag: long ? 24 : 27, leader: true, full: true, split: true, colW, g1: 5};
  const rowH = (i, s) => i.type === 'section' ? 104 * s : stack(env, i, lw, s, o).h;
  const row = (p, i, y, h, s) => p.hit('item:' + i.id, () => {
    if (i.type === 'section') { const sp = {f: 'title', b: true, size: 44 * s, ls: .16}, ln = type.line(i.name, sp), cy = y + h * .5; p.area(lx, y, lw, h); p.text(ln, W / 2, type.mid(cy, sp, '國'), k.accent, .5); for (const d of [-1, 1]) { p.line(W / 2 + d * (ln.w / 2 + 36), cy, W / 2 + d * (ln.w / 2 + 210 * s), cy, k.gold, 2); p.path(ellipse(W / 2 + d * (ln.w / 2 + 210 * s), cy, 5), k.gold); } return; }
    p.area(lx - 20, y, lw + 40, h); stack(env, i, lw, s, o).draw(p, lx, y);
  });
  const foot = (p, y) => {
    y += long ? 30 : 18; ornament(p, W / 2, y, long ? 480 : 620, k.gold, {bean: k.accent, s: long ? .7 : .85, motif: env.motif}); y += long ? 32 : 34;
    if (env.extras.length) { const e = extrasInline(env, long ? 36 : 42, lw, {align: .5}); e.draw(p, lx, y); y += e.h + 6; }
    if (env.note.length) { const sp = {f: 'title', b: true, size: long ? 32 : 37, ls: .03}; y = block(env, p, 'note', lines(env, env.note, sp, lw), sp, W / 2, y + 4, sp.size * 1.6, k.accent, .5) + 8; }
    const qs = env.qr.any ? (long ? 176 : 196) : 0, sp = {f: 'body', size: long ? 24 : 28}, cl = lines(env, env.contact, sp, qs ? lw - qs - 60 : lw), ch = cl.length * sp.size * 1.62;
    if (qs) {
      const cw = Math.max(0, ...cl.map(s => type.width(s, sp))), lab = env.qr.label ? [env.qr.label] : [], tot = qs + (cw || lab.length ? 40 + Math.max(cw, ...lab.map(s => type.width(s, {f: 'title', b: true, size: 30}))) : 0), X = (W - tot) / 2;
      y += 10; env.qr.draw(p, X, y, qs); const th = (lab.length ? 50 : 0) + ch; let Y = y + Math.max(0, (qs - th) / 2);
      if (lab.length) { p.text(type.line(lab[0], {f: 'title', b: true, size: 30}), X + qs + 40, Y + 32, k.accent); Y += 50; }
      block(env, p, 'contact', cl, sp, X + qs + 40, Y, sp.size * 1.62, k.muted); y += Math.max(qs, th) + 6;
    } else if (cl.length) y = block(env, p, 'contact', cl, sp, W / 2, y + 6, sp.size * 1.62, k.muted, .5);
    return y;
  };
  return compose(env, {head, foot, rowH, row, rows: env.items, bottom: inset + ah + (long ? 58 : 62), under, opt: {sMax: 1.18, sMin: .72, gap: s => 14 * s, gapMax: s => (long ? 36 : 62) * s}});
}

/* ---------- 3. 夜焙燙金：深底、兩欄 ---------- */
function night(env) {
  const {type, doc, k, W, H, long, tz} = env, m = long ? 60 : 140, w = W - m * 2, n = env.cols.length, C = long ? 1 : 2, cg = 120, cw = (w - cg * (C - 1)) / C;
  const head = (p, y, compact) => {
    if (compact) { y += 150; p.text(type.line(doc.title || doc.headline, {f: 'title', b: true, size: 64, ls: .1}), m, y, k.accent); y += 60; p.line(m, y, W - m, y, k.gold, 2.5); return y + 40; }
    y += long ? 74 : 138; const z = env.logo.size(long ? 560 : 660, long ? 280 : 400);
    if (long) { if (z.h) { env.logo.draw(p, m, y, z); y += z.h + 54; } }
    const tw = long || !z.w ? w : w - z.w - 80, y0 = y;
    p.hit('title', () => {
      if (doc.title) { const t = type.fit(doc.title, {f: 'title', b: true, size: (long ? 138 : 214) * tz, ls: .04}, tw); p.text(type.line(doc.title, t), m - t.size * .03, y + t.size * .9, k.accent); y += t.size * 1.2; }
      if (doc.headline) { const t = type.fit(doc.headline, {f: 'title', size: long ? 48 : 64}, tw); p.text(type.line(doc.headline, t), m, y + t.size, k.ink); y += t.size * 1.62; }
      if (doc.tagline) { const t = {f: 'body', size: long ? 32 : 40}; for (const s of type.wrap(doc.tagline.replace(/\u3000/g, type.width(doc.tagline, t) > tw ? '\n' : '\u3000'), t, tw)) { p.text(type.line(s, t), m, y + t.size, k.muted); y += t.size * 1.55; } }
    });
    if (!long && z.h) { env.logo.draw(p, W - m - z.w, y0 + Math.max(0, (y - y0 - z.h) / 2), z); y = Math.max(y, y0 + z.h); }
    y += long ? 34 : 56;
    if (n === 1 && !env.spec) { p.hit('columns', () => p.text(type.line(env.cols[0], {f: 'body', size: long ? 27 : 31}), W - m, y - (long ? 4 : 10), k.muted, 1)); y += long ? 12 : 10; }
    return y;
  };
  const S0 = {name: long ? 50 : 56, price: long ? 50 : 58, notes: long ? 33 : 36, meta: long ? 28 : 30.5};
  const cell = (i, s) => {
    const S = v => v * s, n0 = {f: 'title', b: true, size: S(S0.name)}, one = n === 1 ? env.price(env.value(i, 0), S(S0.price)) : null, tag = !env.spec && i.tag ? pill(env, i.tag, S(26), k.accent) : null;
    const no = env.no(i), noLn = no ? type.line(no, {f: 'title', size: S(32)}) : null, noW = noLn ? noLn.w + S(16) : 0;
    const {spec: ns, lines: name} = type.title(i.name, n0, cw - noW - (one ? one.w + S(26) : 0) - (tag ? tag.w + S(22) : 0)), ex = env.spec ? '' : env.extra(i), exLn = ex ? type.line(ex, {f: 'body', size: S(S0.meta)}) : null;
    const nl = env.notes(i).length ? type.wrapList(env.notes(i), '、', {f: 'body', size: S(S0.notes)}, cw - (exLn && n === 1 ? exLn.w + S(24) : 0)) : [], ml = inlineRows(env, env.meta(i), S(S0.meta), cw, {sep: 'dot', gap: .5});
    const tiers = n > 1 ? S(104) : 0;
    const h = S(30) + name.length * S(S0.name * 1.24) + (nl.length ? S(8) + nl.length * S(S0.notes * 1.45) : 0) + (ml.length ? S(4) + ml.length * S(S0.meta * 1.55) : 0) + tiers;
    return {h, draw(p, x, y) {
      p.line(x, y, x + cw, y, k.gold, 2.5); let Y = y + S(30); const cy = Y + S(S0.name * .62), b = type.mid(cy, ns, '國');
      if (noLn) p.text(noLn, x, type.mid(cy, {f: 'title', size: S(32)}), k.gold);
      let end = 0; name.forEach((t, j) => { end = noW + p.text(type.line(t, ns), x + noW, b + j * S(S0.name * 1.24), k.ink); });
      if (tag) tag.draw(p, x + end + S(22), cy); if (one) one.draw(p, x + cw, cy, k.accent, k.accent);
      Y += name.length * S(S0.name * 1.24); if (exLn && n === 1) p.text(exLn, x + cw, Y + S(8 + S0.notes * 1.04), k.muted, 1);
      if (nl.length) { Y += S(8); nl.forEach(t => { p.text(type.line(t, {f: 'body', size: S(S0.notes)}), x, Y + S(S0.notes * 1.06), mix(k.ink, k.accent, .3)); Y += S(S0.notes * 1.45); }); }
      if (ml.length) { Y += S(4); ml.forEach(r => { r.draw(p, x, Y + S(S0.meta * 1.1), k.muted, k.gold); Y += S(S0.meta * 1.55); }); }
      if (tiers) { Y += S(22); env.cols.forEach((c, j) => { const X = x + cw * j / n; p.text(type.line(c, {f: 'body', size: S(25)}), X, Y + S(22), k.muted); const q = env.price(env.value(i, j), S(44)); q.draw(p, X + q.w, Y + S(54), j ? k.ink : k.accent, k.muted); }); }
    }};
  };
  const rows = pairs(env.items, C), rowH = (r, s) => r.type === 'section' ? 112 * s : Math.max(...r.items.map(i => cell(i, s).h));
  const row = (p, r, y, h, s) => {
    if (r.type === 'section') { const sp = {f: 'title', b: true, size: 50 * s, ls: .08}; p.hit('item:' + r.id, () => { p.area(m, y, w, h); p.text(type.line(r.name, sp), m, type.mid(y + h * .5, sp, '國'), k.accent); }); return; }
    r.items.forEach((i, j) => p.hit('item:' + i.id, () => { const x = m + j * (cw + cg); p.area(x - 20, y, cw + 40, h); cell(i, s).draw(p, x, y); }));
  };
  const foot = (p, y) => {
    y += 14; ornament(p, W / 2, y, w, k.gold, {s: long ? .8 : 1, motif: env.motif}); y += long ? 44 : 54; const qs = env.qr.any ? (long ? 210 : 240) : 0, rw = w - (qs && !long ? qs + 80 : 0), y0 = y;
    if (env.extras.length) { const e = extrasInline(env, long ? 38 : 44, rw); e.draw(p, m, y); y += e.h + 12; }
    const yq = y; if (env.note.length) { const sp = {f: 'title', b: true, size: long ? 34 : 39}; y = block(env, p, 'note', lines(env, env.note, sp, long && qs ? w - qs - 40 : rw), sp, m, y + 4, sp.size * 1.6, k.accent) + 8; }
    if (env.contact.length) { const sp = {f: 'body', size: long ? 25 : 29}, c = long && qs ? w - qs - 40 : rw; y = block(env, p, 'contact', lines(env, env.contact, sp, c), sp, m, y + 6, sp.size * 1.62, k.muted) + 4; }
    if (qs) { const yy = long ? yq + 14 : y0; env.qr.draw(p, W - m - qs, yy, qs); if (env.qr.label) p.text(type.line(env.qr.label, type.fit(env.qr.label, {f: 'body', size: 27}, qs + 60)), W - m - qs / 2, yy + qs + 40, k.muted, .5); y = Math.max(y, yy + qs + (env.qr.label ? 54 : 8)); }
    return y;
  };
  return compose(env, {head, foot, rowH, row, rows, bottom: long ? 64 : 116, opt: {sMax: 1.16, sMin: .77, full: 5, gap: s => 34 * s, gapMax: s => (long ? 44 : 104) * s}});
}

/* ---------- 4. 直書雅集：書背色塊與直排大標 ---------- */
const HAN = '〇一二三四五六七八九';
const hanNum = v => { v = +v; return v < 10 ? HAN[v] : v < 20 ? '十' + (v % 10 ? HAN[v % 10] : '') : v < 100 ? HAN[Math.floor(v / 10)] + '十' + (v % 10 ? HAN[v % 10] : '') : [...String(v)].map(d => HAN[d]).join(''); };
export const toVertical = s => String(s || '').replace(/(\d{4})\s*年/g, (_, y) => [...y].map(d => HAN[d]).join('') + '年').replace(/(\d{1,2})(?=\s*(?:月|日|號|号|款|支|種|种))/g, (_, m) => hanNum(m)).replace(/ +/g, '');
function vtext(env, p, str, cx, y, spec, color, maxH) {
  const a = [...toVertical(str)], step = ch => ch === '\u3000' ? .6 : '（）「」『』《》'.includes(ch) ? .62 : '、，。'.includes(ch) ? .5 : /[A-Za-z0-9]/.test(ch) ? .86 : 1, ls = spec.ls || 0, total = z => a.reduce((t, c) => t + (step(c) + ls) * z, 0) - ls * z;
  let size = spec.size; if (maxH && total(size) > maxH) size *= maxH / total(size);
  const sp = {...spec, size};
  if (p) for (const ch of a) { const h = step(ch) * size; if (ch !== '\u3000') { const turn = /[（）「」『』《》｜—…～–-]/.test(ch); p.glyph(env.type, ch, '、，。'.includes(ch) ? cx + size * .28 : cx, y + ('、，。'.includes(ch) ? h * .1 : h / 2), sp, color, turn ? 90 : 0); } y += h + ls * size; }
  return total(size);
}
function folio(env) {
  const {type, doc, k, W, H, long, tz} = env, panel = long ? 0 : 560, m = long ? 60 : 124, lx = m, lw = long ? W - m * 2 : W - panel - m * 2 + 14, n = env.cols.length, colW = long ? 130 : 172, ph = 760;
  const under = (p, pi) => {
    if (long) {
      p.rect(0, 0, W, ph, k.panel); const z = env.logo.size(430, 330), big = {f: 'title', b: true, size: 178 * tz, ls: .04}, bs = doc.title ? Math.min(big.size, (ph - 170) / Math.max(1, [...toVertical(doc.title)].length * 1.04)) : 0;
      p.hit('title', () => { if (doc.title) vtext(env, p, doc.title, W - m - bs / 2, 90, {...big, size: bs}, k.onPanel); const x2 = W - m - (bs ? bs + 70 : 26); if (doc.headline) vtext(env, p, doc.headline, x2, 96, {f: 'title', size: 45, ls: .1}, k.onPanel, ph - 170); if (doc.tagline) doc.tagline.split('\u3000').slice(0, 2).forEach((t, j) => vtext(env, p, t, x2 - 76 - j * 60, 98, {f: 'title', size: 32, ls: .12}, mix(k.panel, k.onPanel, .72), ph - 170)); });
      env.logo.draw(p, m, ph - 70 - z.h, z); return;
    }
    const X = W - panel; p.rect(X, 0, panel, H, k.panel); p.line(X - 15, 0, X - 15, H, k.panel, 4);
    const z = env.logo.size(panel - 130, 330), qs = env.qr.any && pi === 0 ? 212 : 0, foot = H - 128, qrH = qs ? qs + (env.qr.label ? 62 : 0) + 64 : 0;
    env.logo.draw(p, X + (panel - z.w) / 2, foot - z.h, z);
    if (qs) { const y = foot - z.h - (z.h ? 64 : 0) - qs - (env.qr.label ? 62 : 0); env.qr.draw(p, X + (panel - qs) / 2, y, qs, true); if (env.qr.label) p.text(type.line(env.qr.label, type.fit(env.qr.label, {f: 'body', size: 28}, panel - 80)), X + panel / 2, y + qs + 44, k.onPanel, .5); }
    const room = foot - z.h - qrH - 140 - 150, chars = Math.max(1, [...toVertical(doc.title)].length), bs = doc.title ? Math.min(208 * tz, 250, room / (chars * 1.06)) : 0;
    let end = 0; const down = (...a) => { end = Math.max(end, a[2] + vtext(env, p, ...a)); };
    p.hit('title', () => {
      if (doc.title) down(doc.title, X + panel - 70 - bs / 2, 140, {f: 'title', b: true, size: bs, ls: .06}, k.onPanel);
      const x2 = X + panel - 70 - (bs ? bs + 56 : 40); if (doc.headline) down(doc.headline, x2, 152, {f: 'title', size: 53, ls: .12}, k.onPanel, room);
      if (doc.tagline) { const parts = doc.tagline.split('\u3000').filter(Boolean).slice(0, 2); parts.forEach((t, j) => down(t, x2 - 76 - j * 58, 154, {f: 'title', size: 35, ls: .14}, mix(k.panel, k.onPanel, .74), room)); }
    });
    // 書背中段的飾紋：標題與下方內容之間還有空間才放
    const base = foot - z.h - qrH, space = base - end; if (space > 520) ornament(p, X + panel / 2, end + space / 2, Math.min(space - 260, 760), env.trim, {s: 1, motif: env.motif, up: true});
  };
  const head = (p, y, compact) => { y += long ? (compact ? 40 : ph + 36) : 122; if (n) { colLabels(env, p, lx + lw, y + 32, colW, long ? 27 : 32, k.muted); p.line(lx, y + 56, lx + lw, y + 56, k.accent, 4); y += 60; } return y; };
  const o = {name: long ? 48 : 53, price: n > 1 ? (long ? 38 : 46) : long ? 50 : 58, notes: long ? 33 : 36.5, meta: long ? 28 : 31, colW, full: true, g1: 6, order: ['meta', 'notes'], sep: 'bar', sepGap: .46};
  const rowH = (i, s) => i.type === 'section' ? 96 * s : stack(env, i, lw, s, o).h + 8;
  const row = (p, i, y, h, s, idx, last) => p.hit('item:' + i.id, () => {
    if (i.type === 'section') { const sp = {f: 'title', b: true, size: 46 * s}; p.area(lx, y, lw, h); p.text(type.line(i.name, sp), lx, type.mid(y + h * .62, sp, '國'), k.accent); return; }
    p.area(lx - 20, y, lw + 40, h); const c = stack(env, i, lw, s, o); c.draw(p, lx, y + (h - c.h) / 2); if (!last) p.line(lx, y + h, lx + lw, y + h, k.line, 2);
  });
  const foot = (p, y) => {
    p.line(lx, y, lx + lw, y, k.accent, 4); y += 40; const qs = long && env.qr.any ? 200 : 0;
    if (env.extras.length) { const e = extrasInline(env, long ? 37 : 42, lw); e.draw(p, lx, y); y += e.h + 10; }
    if (env.note.length) { const sp = {f: 'title', b: true, size: long ? 33 : 37}; y = block(env, p, 'note', lines(env, env.note, sp, lw), sp, lx, y + 4, sp.size * 1.6, k.accent) + 6; }
    const y0 = y; if (env.contact.length) { const sp = {f: 'body', size: long ? 25 : 28}; y = block(env, p, 'contact', lines(env, env.contact, sp, lw - (qs ? qs + 40 : 0)), sp, lx, y + 6, sp.size * 1.62, k.muted); }
    if (qs) { env.qr.draw(p, lx + lw - qs, y0 + 8, qs); if (env.qr.label) p.text(type.line(env.qr.label, type.fit(env.qr.label, {f: 'body', size: 25}, qs + 60)), lx + lw - qs / 2, y0 + qs + 46, k.muted, .5); y = Math.max(y, y0 + qs + 62); }
    return y;
  };
  return compose(env, {head, foot, rowH, row, rows: env.items, bottom: long ? 60 : 118, under, inGap: true, opt: {sMax: 1.18, sMin: .75, gap: s => 18 * s, gapMax: s => (long ? 52 : 88) * s}});
}

/* ---------- 5. 風味圖鑑：以風味插畫領路 ---------- */
export const ARTS = {floral: '花香', citrus: '柑橘', fruity: '莓果', nutty: '堅果可可', sweet: '蜂蜜甜感', arabica: '咖啡果'};
export function artFor(i) {
  if (ARTS[i.art]) return i.art;
  const a = splitNotes(i.notes), first = a[0] || '', all = a.join(' ');
  if (!all) return 'arabica';
  if (/堅果|坚果|杏仁|榛|核桃|花生|巧克力|可可/.test(first)) return 'nutty';
  if (/花|茶/.test(first)) return 'floral';
  if (/柑|橘|橙|柚|檸|柠/.test(first)) return 'citrus';
  if (/莓|葡萄|桃|果|梅|李|瓜/.test(first)) return 'fruity';
  if (/堅|坚|巧克力|可可|杏仁|榛/.test(all)) return 'nutty';
  if (/花|茶/.test(all)) return 'floral';
  return /果|柑|橘|莓|桃/.test(all) ? 'fruity' : 'sweet';
}
function atlas(env) {
  const {type, doc, k, W, H, long, tz} = env, m = long ? 56 : 134, w = W - m * 2, n = env.cols.length, C = long ? 1 : 2, cg = 96, cw = (w - cg * (C - 1)) / C, A = long ? 184 : 188;
  const head = (p, y, compact) => {
    if (compact) { y += 140; p.text(type.line(doc.title || doc.headline, {f: 'title', b: true, size: 62, ls: .12}), W / 2, y, k.accent, .5); return y + 74; }
    y += long ? 60 : 112; const z = env.logo.size(long ? 600 : 860, long ? 300 : 370); if (z.h) { env.logo.draw(p, (W - z.w) / 2, y, z); y += z.h + (long ? 36 : 44); }
    p.hit('title', () => {
      const t = doc.title ? type.fit(doc.title, {f: 'title', b: true, size: (long ? 78 : 92) * tz, ls: .14}, w) : null, h = {f: 'title', size: long ? 44 : 56}, tw = t ? type.width(doc.title, t) : 0, hw = type.width(doc.headline, h);
      if (t && !long && doc.headline && tw + 46 + hw < w) { const X = (W - tw - 46 - hw) / 2, b = y + t.size * .9; p.text(type.line(doc.title, t), X, b, k.accent); p.text(type.line(doc.headline, h), X + tw + 46, b, k.ink); y += t.size * 1.36; }
      else { if (t) { p.text(type.line(doc.title, t), W / 2, y + t.size * .9, k.accent, .5); y += t.size * 1.34; } if (doc.headline) { const q = type.fit(doc.headline, h, w); p.text(type.line(doc.headline, q), W / 2, y + q.size * .95, k.ink, .5); y += q.size * 1.55; } }
      if (doc.tagline) { const g = {f: 'body', size: long ? 32 : 40}; for (const s of type.wrap(doc.tagline.replace(/\u3000/g, type.width(doc.tagline, g) > w ? '\n' : '\u3000'), g, w)) { p.text(type.line(s, g), W / 2, y + g.size, k.muted, .5); y += g.size * 1.55; } }
    });
    y += long ? 26 : 34; ornament(p, W / 2, y, w, mix(k.line, k.gold, .5), {bean: k.gold, s: long ? .8 : .95, motif: env.motif}); return y + (long ? 46 : 58);
  };
  const S0 = {name: long ? 46 : 48, price: long ? 46 : 48, notes: long ? 32 : 33.5, meta: long ? 27 : 28.5};
  const cell = (i, s) => {
    const S = v => v * s, a = S(A), tx = a + S(34), tw = cw - tx, n0 = {f: 'title', b: true, size: S(S0.name)}, one = n === 1 ? env.price(env.value(i, 0), S(S0.price)) : null, tag = !env.spec && i.tag ? pill(env, i.tag, S(24), k.accent) : null;
    const {spec: ns, lines: name} = type.title((env.no(i) ? env.no(i) + ' ' : '') + i.name, n0, tw - (one ? one.w + S(20) : 0) - (tag ? tag.w + S(18) : 0)), ex = env.spec ? '' : env.extra(i), exLn = ex ? type.line(ex, {f: 'body', size: S(S0.meta)}) : null;
    const nl = env.notes(i).length ? type.wrapList(env.notes(i), '、', {f: 'body', size: S(S0.notes)}, tw - (exLn && n === 1 ? exLn.w + S(20) : 0)) : [], ml = inlineRows(env, env.meta(i), S(S0.meta), tw, {sep: 'dot', gap: .44}), tiers = n > 1 ? S(92) : 0;
    const th = name.length * S(S0.name * 1.24) + (nl.length ? S(6) + nl.length * S(S0.notes * 1.42) : 0) + (ml.length ? S(4) + ml.length * S(S0.meta * 1.52) : 0) + tiers;
    return {h: Math.max(th, a), th, draw(p, x, y, h, row = th) {
      const ay = y + (h - a) / 2, src = `art/${artFor(i)}.webp`;
      if (env.dark) { p.path(ellipse(x + a / 2, ay + a / 2, a / 2), '#F7EFE1'); p.img(src, x + a * .13, ay + a * .13, a * .74, a * .74); } else p.img(src, x, ay, a, a);   // 深色紙：插畫放在淺色圓盤上
      let Y = y + (h - row) / 2; const X = x + tx, cy = Y + S(S0.name * .62), b = type.mid(cy, ns, '國'); let end = 0;
      name.forEach((t, j) => { end = p.text(type.line(t, ns), X, b + j * S(S0.name * 1.24), k.ink); });
      if (tag) tag.draw(p, X + end + S(18), cy); if (one) one.draw(p, x + cw, cy, k.accent, k.accent); Y += name.length * S(S0.name * 1.24);
      if (exLn && n === 1) p.text(exLn, x + cw, Y + S(6 + S0.notes * 1.04), k.muted, 1);
      if (nl.length) { Y += S(6); nl.forEach(t => { p.text(type.line(t, {f: 'body', size: S(S0.notes)}), X, Y + S(S0.notes * 1.05), k.accent); Y += S(S0.notes * 1.42); }); }
      if (ml.length) { Y += S(4); ml.forEach(r => { r.draw(p, X, Y + S(S0.meta * 1.1), k.muted, k.gold); Y += S(S0.meta * 1.52); }); }
      if (tiers) { Y += S(16); env.cols.forEach((c, j) => { const cx = X + tw * j / n; p.text(type.line(c, {f: 'body', size: S(23)}), cx, Y + S(20), k.muted); const q = env.price(env.value(i, j), S(39)); q.draw(p, cx + q.w, Y + S(50), j ? k.ink : k.accent, k.muted); }); }
    }};
  };
  const rows = pairs(env.items, C), rowH = (r, s) => r.type === 'section' ? 104 * s : Math.max(...r.items.map(i => cell(i, s).h));
  const row = (p, r, y, h, s) => {
    if (r.type === 'section') { const sp = {f: 'title', b: true, size: 46 * s, ls: .1}; p.hit('item:' + r.id, () => { p.area(m, y, w, h); p.text(type.line(r.name, sp), W / 2, type.mid(y + h * .5, sp, '國'), k.accent, .5); }); return; }
    const cells = r.items.map(i => cell(i, s)), th = Math.max(...cells.map(c => c.th));   // 同一列的品名對齊在同一條基線
    cells.forEach((c, j) => p.hit('item:' + r.items[j].id, () => { const x = m + j * (cw + cg); p.area(x - 16, y - 10, cw + 32, h + 20); c.draw(p, x, y, h, th); }));
  };
  const foot = (p, y) => {
    const pad = long ? 46 : 60, qs = env.qr.any ? (long ? 190 : 230) : 0, fw = w - (qs ? qs + 70 : 0), top = y; const q = new Page(W, 1e5, k.bg); let Y = y + pad;
    if (env.extras.length) { const e = extrasInline(env, long ? 36 : 44, fw); e.draw(q, m, Y); Y += e.h + 10; }
    if (env.note.length) { const sp = {f: 'title', b: true, size: long ? 32 : 38}; Y = block(env, q, 'note', lines(env, env.note, sp, fw), sp, m, Y + 4, sp.size * 1.6, k.accent) + 6; }
    if (env.contact.length) { const sp = {f: 'body', size: long ? 24 : 29}; Y = block(env, q, 'contact', lines(env, env.contact, sp, fw), sp, m, Y + 6, sp.size * 1.62, k.muted) + 4; }
    if (qs) { env.qr.draw(q, W - m - qs, y + pad, qs); if (env.qr.label) q.text(type.line(env.qr.label, type.fit(env.qr.label, {f: 'body', size: long ? 24 : 27}, qs + 60)), W - m - qs / 2, y + pad + qs + 38, k.muted, .5); Y = Math.max(Y, y + pad + qs + (env.qr.label ? 48 : 4)); }
    Y += pad - 14; p.rect(0, top, W, (long ? Y : Math.max(Y, H)) - top + 2, k.tint); p.line(0, top, W, top, k.line, 3); p.ops.push(...q.ops); return Y;
  };
  return compose(env, {head, foot, rowH, row, rows, bottom: 0, opt: {sMax: 1.06, sMin: .82, full: 5, gap: s => 30 * s, gapMax: s => (long ? 54 : 120) * s}});
}

/* ---------- 6. 規格總表：欄位對齊、一眼比較 ---------- */
function sheet(env) {
  const {type, doc, k, W, H, long, L, tz} = env, m = long ? 54 : 128, x0 = m, x1 = W - m, w = x1 - x0, n = env.cols.length;
  const fields = ['variety', 'process', 'altitude', 'origin'].filter(f => env.st.show[f] !== false && env.beans.some(i => i[f])), get = (i, f) => f === 'altitude' ? tidyAlt(i[f]) : i[f] || '';
  const NAME = long ? 44 : 49, BODY = long ? 28 : 35, NOTE = long ? 30 : 34.5, PRICE = n > 1 ? (long ? 36 : 44) : long ? 46 : 55, colW = n === 1 ? (long ? 170 : 200) : long ? 134 : 162, px = x1 - colW * n;
  const nos = env.beans.some(i => env.no(i)), noW = nos ? (long ? 54 : 74) : 0;
  // 依內容決定各欄寬度（以比例 1 計），超過可用寬度時等比壓縮
  const cw = {}, full = i => fields.some(f => i[f]), nameW0 = Math.max(200, ...env.beans.filter(full).map(i => type.width(i.name, {f: 'title', b: true, size: NAME}) + (!env.spec && i.tag ? pill(env, i.tag, 25, k.accent).w + 18 : 0)));
  for (const f of fields) cw[f] = Math.max(type.width(L[f], {f: 'body', size: 29}), ...env.beans.map(i => type.width(get(i, f), {f: 'body', size: BODY})));
  const room = px - x0 - noW, need = nameW0 + fields.reduce((t, f) => t + cw[f], 0), gapN = fields.length + 1, g0 = Math.min(84, Math.max(26, (room - need) / gapN)), squeeze = Math.min(1, (room - 26 * gapN) / need);
  const xs = {}; { let x = x0 + noW + nameW0 * squeeze + g0; for (const f of fields) { xs[f] = x; x += cw[f] * squeeze + g0; } }
  const nameW = nameW0 * squeeze;
  const head = (p, y, compact) => {
    if (compact) { y += 150; p.text(type.line(doc.title || doc.headline, {f: 'title', b: true, size: 58}), x0, y, k.accent); y += 60; }
    else if (long) {
      y += 60; const z = env.logo.size(420, 230); env.logo.draw(p, x0, y, z); if (z.h) y += z.h + 44;
      p.hit('title', () => { if (doc.title) { const t = type.fit(doc.title, {f: 'title', b: true, size: 104 * tz}, w); p.text(type.line(doc.title, t), x0 - 4, y + t.size * .9, k.accent); y += t.size * 1.22; } if (doc.headline) { const t = type.fit(doc.headline, {f: 'title', b: true, size: 44}, w); p.text(type.line(doc.headline, t), x0, y + t.size, k.ink); y += t.size * 1.6; } if (doc.tagline) { const t = {f: 'body', size: 31}; for (const s of type.wrap(doc.tagline, t, w)) { p.text(type.line(s, t), x0, y + 31, k.muted); y += 48; } } }); y += 36;
    } else {
      y += 118; const z = env.logo.size(560, 300), tw = w - (z.w ? z.w + 80 : 0), y0 = y;
      p.hit('title', () => { if (doc.title) { const t = type.fit(doc.title, {f: 'title', b: true, size: 158 * tz}, tw); p.text(type.line(doc.title, t), x0 - 6, y + t.size * .88, k.accent); y += t.size * 1.16; } if (doc.headline) { const t = type.fit(doc.headline, {f: 'title', b: true, size: 58}, tw); p.text(type.line(doc.headline, t), x0, y + t.size, k.ink); y += t.size * 1.56; } if (doc.tagline) { const t = {f: 'body', size: 39}; for (const s of type.wrap(doc.tagline, t, tw)) { p.text(type.line(s, t), x0, y + 40, k.muted); y += 60; } } });
      if (z.h) { env.logo.draw(p, x1 - z.w, y0 + Math.max(0, (y - y0 - z.h) / 2), z); y = Math.max(y, y0 + z.h); } y += 62;
    }
    p.rect(x0, y, w, long ? 8 : 11, k.accent); y += long ? 48 : 62; const ls = {f: 'body', size: long ? 25 : 29};
    p.text(type.line(L.name, ls), x0 + noW, y, k.muted); if (!long) for (const f of fields) p.text(type.line(L[f], ls), xs[f], y, k.muted);
    p.hit('columns', () => env.cols.forEach((c, j) => { const X = px + colW * (j + 1), lw = p.text(type.line(c, type.fit(c, ls, colW - 10)), X, y, k.muted, 1); if (!j && env.unitMark) p.text(type.line(env.unitMark, {f: 'body', size: ls.size * .86}), X - lw - 18, y, mix(k.muted, k.bg, .25), 1); }));
    y += long ? 20 : 26; p.line(x0, y, x1, y, k.ink, 2.6); return y;
  };
  const model = (i, s) => {
    const S = v => v * s, n0 = {f: 'title', b: true, size: S(NAME)}, tag = !env.spec && i.tag ? pill(env, i.tag, S(25), k.accent) : null, nw = long || !full(i) ? px - x0 - noW - S(20) : nameW;
    const {spec: ns, lines: name} = type.title(i.name, n0, nw - (tag ? tag.w + S(18) : 0) + 4), cells = long ? [] : fields.map(f => ({f, l: get(i, f) ? type.wrap(get(i, f), {f: 'body', size: S(BODY)}, cw[f] * squeeze + 6, 2) : []}));
    const ml = long ? inlineRows(env, env.meta(i), S(BODY), px - x0 - noW - S(20), {gap: .44}) : [], nl = env.notes(i).length ? type.wrapList(env.notes(i), '、', {f: 'body', size: S(NOTE)}, px - x0 - noW - S(30)) : [], ex = env.spec ? '' : env.extra(i), exLn = ex ? type.line(ex, {f: 'body', size: S(long ? 25 : 28)}) : null;
    const top = Math.max(name.length * S(NAME * 1.22), ...cells.map(c => c.l.length * S(BODY * 1.4)));
    return {S, ns, tag, name, cells, ml, nl, exLn, top, h: S(18) * 2 + top + ml.length * S(BODY * 1.5) + (nl.length ? S(3) + nl.length * S(NOTE * 1.42) : 0)};
  };
  const rowH = (i, s) => i.type === 'section' ? 96 * s : model(i, s).h;
  const row = (p, i, y, h, s) => p.hit('item:' + i.id, () => {
    if (i.type === 'section') { const sp = {f: 'title', b: true, size: 40 * s}; p.area(x0, y, w, h); p.text(type.line(i.name, sp), x0 + noW, type.mid(y + h * .6, sp, '國'), k.accent); p.line(x0, y + h, x1, y + h, k.line, 2); return; }
    const o = model(i, s), {S} = o; p.area(x0, y, w, h); let Y = y + (h - o.h) / 2 + S(18); const cy = Y + S(NAME * .61), b = type.mid(cy, o.ns, '國');
    if (env.no(i)) p.text(type.line(env.no(i), {f: 'body', size: S(BODY)}), x0, type.mid(cy, {f: 'body', size: S(BODY)}), k.gold);
    let end = 0; o.name.forEach((t, j) => { end = p.text(type.line(t, o.ns), x0 + noW, b + j * S(NAME * 1.22), k.ink); }); if (o.tag) o.tag.draw(p, x0 + noW + end + S(18), cy);
    o.cells.forEach(c => c.l.forEach((t, j) => p.text(type.line(t, {f: 'body', size: S(BODY)}), xs[c.f], type.mid(cy, {f: 'body', size: S(BODY)}, '國') + j * S(BODY * 1.4), k.ink)));
    env.cols.forEach((_, c) => env.price(env.value(i, c), S(PRICE), {bare: env.wide}).draw(p, px + colW * (c + 1), cy, c || n === 1 ? k.ink : k.accent, k.muted)); Y += o.top;
    if (o.exLn) p.text(o.exLn, x1, Y + S(NOTE * 1.02), k.accent, 1);
    o.ml.forEach(r => { r.draw(p, x0 + noW, Y + S(BODY * 1.1), k.muted, k.gold); Y += S(BODY * 1.5); });
    if (o.nl.length) { Y += S(3); o.nl.forEach(t => { p.text(type.line(t, {f: 'body', size: S(NOTE)}), x0 + noW, Y + S(NOTE * 1.05), k.accent); Y += S(NOTE * 1.42); }); }
    p.line(x0, y + h, x1, y + h, k.line, 2);
  });
  const foot = (p, y) => {
    y += long ? 34 : 40; const qs = env.qr.any ? (long ? 190 : 220) : 0, rw = w - (qs ? qs + 60 : 0), y0 = y;
    if (env.extras.length) { const e = extrasInline(env, long ? 36 : 41, rw); e.draw(p, x0, y); y += e.h + 10; }
    if (env.note.length) { const sp = {f: 'title', b: true, size: long ? 32 : 36}; y = block(env, p, 'note', lines(env, env.note, sp, rw), sp, x0, y + 4, sp.size * 1.6, k.accent) + 6; }
    if (env.contact.length) { const sp = {f: 'body', size: long ? 24 : 28}; y = block(env, p, 'contact', lines(env, env.contact, sp, rw), sp, x0, y + 6, sp.size * 1.62, k.muted) + 4; }
    if (qs) { env.qr.draw(p, x1 - qs, y0 + 4, qs); if (env.qr.label) p.text(type.line(env.qr.label, type.fit(env.qr.label, {f: 'body', size: 25}, qs + 60)), x1 - qs / 2, y0 + qs + 42, k.muted, .5); y = Math.max(y, y0 + qs + (env.qr.label ? 54 : 8)); }
    return y;
  };
  return compose(env, {head, foot, rowH, row, rows: env.items, bottom: long ? 58 : 104, inGap: true, opt: {sMax: 1, sMin: .68, grow: 0, gap: () => 0, gapMax: s => (long ? 24 : 84) * s}});
}

/* ---------- 清單 ---------- */
// logo：這個版型自動選的 Logo 造型；seat：Logo 放在色塊上。base：這個版型的建議搭配。使用者改過的值存在 st.by[版型]，換到別的版型再回來仍然保留
export const TEMPLATES = [
  {id: 'table', name: '展場表格', hint: '原本豆單的架構，整齊好掃讀', build: table, logo: 'plaque', base: {palette: 'wine', paper: 'white', title: 'serif', body: 'serif', latin: 'garamond'}},
  {id: 'label', name: '酒標典藏', hint: '外框與花紋跟著 Logo 的造型', build: label, logo: 'bare', base: {palette: 'wine', paper: 'ivory', title: 'cactus', body: 'cactus', latin: 'cormorant'}},
  {id: 'night', name: '夜焙燙金', hint: '深色底、金色大標，適合分享', build: night, logo: 'line', base: {palette: 'wine', paper: 'dark', title: 'serif', body: 'sans', latin: 'bodoni'}},
  {id: 'folio', name: '直書雅集', hint: '直排大標像一道書背', build: folio, logo: 'bare', seat: 'panel', base: {palette: 'wine', paper: 'white', title: 'wenkai', body: 'wenkai', latin: 'garamond'}},
  {id: 'atlas', name: '風味圖鑑', hint: '風味插畫領路，一眼看懂味道', build: atlas, logo: 'plaque', base: {palette: 'roast', paper: 'ivory', title: 'round', body: 'round', latin: 'josefin'}},
  {id: 'sheet', name: '規格總表', hint: '欄位對齊，適合批發比價', build: sheet, logo: 'bare', base: {palette: 'estate', paper: 'white', title: 'sans', body: 'sans', latin: 'jost'}}
];
export const templateOf = id => TEMPLATES.find(t => t.id === id) || TEMPLATES[0];
export const resolveStyle = st => {
  const b = templateOf(st.template).base, o = {...st, ...(st.by && st.by[st.template])};
  return {...o, palette: o.palette || b.palette, paper: o.paper || b.paper, title: o.title || b.title, body: o.body || b.body, latin: o.latin || b.latin};
};
export function build(type, doc, st, uploads) { return templateOf(st.template).build(environment(type, doc, resolveStyle(st), uploads)); }
