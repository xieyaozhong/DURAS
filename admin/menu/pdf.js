// 豆單產生器：PDF 輸出。文字轉成外框（印刷廠不需要字體），線條與橢圓標誌是向量，放大不糊。
// 拿不到字檔時改用 300 dpi 點陣頁面，內容仍完整。
import {faceInfo} from './fonts.js?v=20261229h';
import {toCanvas, loadImage, rgb} from './engine.js?v=20261229h';

/* ---------- TrueType 字形 ---------- */
class TTF {
  constructor(u8) {
    this.d = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); this.t = {};
    const d = this.d, n = d.getUint16(4);
    for (let i = 0; i < n; i++) { const o = 12 + i * 16; this.t[String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3))] = d.getUint32(o + 8); }
    if (!this.t.glyf || !this.t.loca) throw new Error('unsupported font');
    this.upem = d.getUint16(this.t.head + 18); this.long = d.getInt16(this.t.head + 50); this.nh = d.getUint16(this.t.hhea + 34); this.count = d.getUint16(this.t.maxp + 4);
    this.map = this.cmap(); this.cache = new Map();
  }
  cmap() {
    const d = this.d, b = this.t.cmap, n = d.getUint16(b + 2), m = new Map(); let best = 0, score = -1;
    for (let i = 0; i < n; i++) { const p = d.getUint16(b + 4 + i * 8), e = d.getUint16(b + 6 + i * 8), o = b + d.getUint32(b + 8 + i * 8), f = d.getUint16(o), s = f === 12 ? 3 : f === 4 && (p === 3 || p === 0) ? 2 : 0; if (s > score && (p === 0 || (p === 3 && e !== 0))) { best = o; score = s; } }
    if (!best) return m;
    if (d.getUint16(best) === 12) { const g = d.getUint32(best + 12); for (let i = 0; i < g; i++) { const o = best + 16 + i * 12, a = d.getUint32(o), z = d.getUint32(o + 4), s = d.getUint32(o + 8); for (let c = a; c <= z; c++) m.set(c, s + c - a); } return m; }
    const sc = d.getUint16(best + 6) / 2, E = best + 14, S = E + sc * 2 + 2, D = S + sc * 2, R = D + sc * 2;
    for (let i = 0; i < sc; i++) {
      const e = d.getUint16(E + i * 2), s = d.getUint16(S + i * 2), dl = d.getInt16(D + i * 2), r = d.getUint16(R + i * 2);
      for (let c = s; c <= e && c !== 0xFFFF; c++) { let g = r ? d.getUint16(R + i * 2 + r + (c - s) * 2) : c; if (r ? g : true) g = (g + dl) & 0xFFFF; if (g) m.set(c, g); }
    }
    return m;
  }
  adv(g) { return this.d.getUint16(this.t.hmtx + Math.min(g, this.nh - 1) * 4); }
  contours(g, depth = 0) {
    const d = this.d, l = this.t.loca, a = this.long ? d.getUint32(l + g * 4) : d.getUint16(l + g * 2) * 2, z = this.long ? d.getUint32(l + g * 4 + 4) : d.getUint16(l + g * 2 + 2) * 2;
    if (a === z || depth > 6) return [];
    let o = this.t.glyf + a; const nc = d.getInt16(o); o += 10;
    if (nc < 0) {
      const out = []; let fl;
      do {
        fl = d.getUint16(o); const gi = d.getUint16(o + 2); o += 4; let e = 0, f = 0, m = [1, 0, 0, 1];
        if (fl & 1) { if (fl & 2) { e = d.getInt16(o); f = d.getInt16(o + 2); } o += 4; } else { if (fl & 2) { e = d.getInt8(o); f = d.getInt8(o + 1); } o += 2; }
        const q = () => { const v = d.getInt16(o) / 16384; o += 2; return v; };
        if (fl & 8) { const v = q(); m = [v, 0, 0, v]; } else if (fl & 0x40) { const x = q(), y = q(); m = [x, 0, 0, y]; } else if (fl & 0x80) m = [q(), q(), q(), q()];
        for (const c of this.contours(gi, depth + 1)) out.push(c.map(([x, y, on]) => [x * m[0] + y * m[2] + e, x * m[1] + y * m[3] + f, on]));
      } while (fl & 0x20);
      return out;
    }
    const ends = []; for (let i = 0; i < nc; i++, o += 2) ends.push(d.getUint16(o));
    o += 2 + d.getUint16(o); const n = nc ? ends[nc - 1] + 1 : 0, fs = [];
    while (fs.length < n) { const f = d.getUint8(o++); fs.push(f); if (f & 8) { let r = d.getUint8(o++); while (r--) fs.push(f); } }
    const read = (short, same) => { let v = 0; return fs.map(f => { if (f & short) { const b = d.getUint8(o++); v += f & same ? b : -b; } else if (!(f & same)) { v += d.getInt16(o); o += 2; } return v; }); };
    const xs = read(2, 16), ys = read(4, 32), out = []; let s = 0;
    for (const e of ends) { const c = []; for (let i = s; i <= e; i++) c.push([xs[i], ys[i], fs[i] & 1]); if (c.length) out.push(c); s = e + 1; }
    return out;
  }
  // PDF 路徑（字體單位、y 向上）
  path(g) {
    if (this.cache.has(g)) return this.cache.get(g);
    const f = v => { const s = (Math.round(v * 10) / 10).toString(); return s; }; let s = '';
    for (const c of this.contours(g)) {
      const n = c.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 1];
      let k = c.findIndex(p => p[2]), start; if (k < 0) { start = mid(c[n - 1], c[0]); k = -1; } else start = c[k];
      let cur = start; s += `${f(cur[0])} ${f(cur[1])} m `;
      const quad = (q, p) => { s += `${f(cur[0] + 2 / 3 * (q[0] - cur[0]))} ${f(cur[1] + 2 / 3 * (q[1] - cur[1]))} ${f(p[0] + 2 / 3 * (q[0] - p[0]))} ${f(p[1] + 2 / 3 * (q[1] - p[1]))} ${f(p[0])} ${f(p[1])} c `; cur = p; };
      let ctl = null; const total = k < 0 ? n : n - 1;
      for (let i = 1; i <= total; i++) { const p = c[(k + i + n) % n]; if (p[2]) { if (ctl) { quad(ctl, p); ctl = null; } else { s += `${f(p[0])} ${f(p[1])} l `; cur = p; } } else { if (ctl) quad(ctl, mid(ctl, p)); ctl = p; } }
      if (ctl) quad(ctl, start); s += 'h ';
    }
    this.cache.set(g, s); return s;
  }
}
const parsed = new Map();
async function fontsOf(name) {
  const face = faceInfo(name); if (!face) return [];
  const list = parsed.get(name) || []; parsed.set(name, list);
  if (face.files.length > list.length) { const {default: unpack} = await import('./vendor/woff2.js?v=20261229h'); while (list.length < face.files.length) list.push(new TTF(await unpack(new Uint8Array(face.files[list.length])))); }
  return list;
}

/* ---------- PDF 檔案 ---------- */
const enc = new TextEncoder();
async function deflate(u8) {
  if (typeof CompressionStream === 'undefined') return null;
  try { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()); } catch { return null; }
}
class File {
  constructor() { this.parts = [enc.encode('%PDF-1.5\n%\u00e2\u00e3\u00cf\u00d3\n')]; this.len = this.parts[0].length; this.at = []; this.n = 0; }
  id() { return ++this.n; }
  put(id, ...chunks) { this.at[id] = this.len; for (const c of [`${id} 0 obj\n`, ...chunks, '\nendobj\n']) { const b = typeof c === 'string' ? enc.encode(c) : c; this.parts.push(b); this.len += b.length; } }
  async stream(id, dict, data, filter) { let u = typeof data === 'string' ? enc.encode(data) : data, f = filter; if (!f) { const z = await deflate(u); if (z) { u = z; f = '/FlateDecode'; } } this.put(id, `<<${dict}${f ? `/Filter${f}` : ''}/Length ${u.length}>>\nstream\n`, u, '\nendstream'); }
  end(root, info) { const at = this.len; let x = `xref\n0 ${this.n + 1}\n0000000000 65535 f \n`; for (let i = 1; i <= this.n; i++) x += String(this.at[i]).padStart(10, '0') + ' 00000 n \n'; this.parts.push(enc.encode(`${x}trailer\n<</Size ${this.n + 1}/Root ${root} 0 R/Info ${info} 0 R>>\nstartxref\n${at}\n%%EOF`)); return new Blob(this.parts, {type: 'application/pdf'}); }
}
const num = v => (Math.round(v * 1000) / 1000).toString();
const col = h => rgb(h).map(v => num(v / 255)).join(' ');
const OP = {M: 'm', L: 'l', C: 'c', Z: 'h'};
const pathOps = d => d.replace(/([MLCZ])([^MLCZ]*)/g, (_, c, a) => `${a.trim()} ${OP[c]} `);
const hexText = s => '<FEFF' + [...String(s)].flatMap(c => Array.from({length: c.length}, (_, i) => c.charCodeAt(i).toString(16).padStart(4, '0'))).join('').toUpperCase() + '>';
const blobBytes = (cv, q) => new Promise((ok, no) => cv.toBlob(b => b ? b.arrayBuffer().then(a => ok(new Uint8Array(a)), no) : no(new Error('圖片編碼失敗')), 'image/jpeg', q));

async function image(file, src, bg, cap = 1600) {
  const im = typeof src === 'string' ? await loadImage(src) : src, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, z = Math.min(1, cap / Math.max(iw, ih)), w = Math.max(1, Math.round(iw * z)), h = Math.max(1, Math.round(ih * z));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d', {willReadFrequently: true}); c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, w, h);
  const px = c.getImageData(0, 0, w, h), d = px.data, a = new Uint8Array(w * h); let clear = false; for (let i = 0; i < a.length; i++) { a[i] = d[i * 4 + 3]; if (a[i] < 255) clear = true; }
  if (clear) {
    // 顏色與透明度分開存：把邊緣顏色往外推幾個像素，縮放時才不會冒出一圈雜色
    const full = Uint8Array.from(a, v => v > 7 ? 1 : 0), base = rgb(bg);
    for (let n = 0; n < 4; n++) { const add = []; for (let p = 0; p < a.length; p++) if (!full[p]) { const x = p % w, q = x && full[p - 1] ? p - 1 : x < w - 1 && full[p + 1] ? p + 1 : p >= w && full[p - w] ? p - w : p < w * (h - 1) && full[p + w] ? p + w : -1; if (q >= 0) add.push(p, q); } for (let i = 0; i < add.length; i += 2) { for (let k = 0; k < 3; k++) d[add[i] * 4 + k] = d[add[i + 1] * 4 + k]; full[add[i]] = 1; } }
    for (let p = 0; p < a.length; p++) { if (!full[p]) for (let k = 0; k < 3; k++) d[p * 4 + k] = base[k]; d[p * 4 + 3] = 255; }
    c.putImageData(px, 0, 0);
  }
  const id = file.id(); let mask = ''; if (clear) { const m = file.id(); await file.stream(m, `/Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceGray/BitsPerComponent 8`, a); mask = `/SMask ${m} 0 R`; }
  await file.stream(id, `/Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8${mask}`, await blobBytes(cv, .95), '/DCTDecode'); return id;
}
async function vectorPage(file, page, type, imgs) {
  const names = new Set(); for (const p of page.ops) if (p.t === 'T') for (const r of p.runs) for (const m of r.css.matchAll(/"(dm-[^"]+)"/g)) names.add(m[1]);
  const fonts = {}; for (const n of names) fonts[n] = await fontsOf(n);
  const order = css => [...css.matchAll(/"(dm-[^"]+)"/g)].map(m => m[1]), find = (css, ch) => { const c = ch.codePointAt(0); for (const n of order(css)) for (const f of fonts[n]) { const g = f.map.get(c); if (g) return [f, g]; } return ch; };
  const res = {}; let o = `${col(page.bg)} rg 0 0 ${num(page.w)} ${num(page.h)} re f\n`;
  for (const p of page.ops) {
    if (p.t === 'R') o += `${col(p.fill)} rg ${num(p.x)} ${num(p.y)} ${num(p.w)} ${num(p.h)} re f\n`;
    else if (p.t === 'L') { const dot = p.dash && p.dash[0] < .1; o += `${col(p.color)} RG ${num(p.sw)} w ${dot ? 1 : 0} J [${(p.dash || []).map(num).join(' ')}] 0 d ${num(p.x1)} ${num(p.y1)} m ${num(p.x2)} ${num(p.y2)} l S\n`; if (p.dash) o += '[] 0 d 0 J\n'; }
    else if (p.t === 'P') { const d = pathOps(p.d), t = p.at ? `q ${num(p.at[2])} 0 0 ${num(p.at[2])} ${num(p.at[0])} ${num(p.at[1])} cm ` : ''; if (p.fill) o += `${t}${col(p.fill)} rg ${d}${p.even ? 'f*' : 'f'}${t ? ' Q' : ''}\n`; if (p.stroke) o += `${t}${col(p.stroke)} RG ${num(p.sw)} w 0 J 0 j ${d}S${t ? ' Q' : ''}\n`; }
    else if (p.t === 'I') { try { const id = imgs.get(p.src) || await image(file, p.src, page.bg); imgs.set(p.src, id); res[`I${id}`] = id; o += `q ${num(p.w)} 0 0 ${num(-p.h)} ${num(p.x)} ${num(p.y + p.h)} cm /I${id} Do Q\n`; } catch { /* 缺圖時略過，與畫面一致 */ } }
    else if (p.t === 'T') {
      o += `${col(p.fill)} rg\n`; if (p.rot) { const [a, cx, cy] = p.rot, r = a * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); o += `q ${num(c)} ${num(s)} ${num(-s)} ${num(c)} ${num(cx - c * cx + s * cy)} ${num(cy - s * cx - c * cy)} cm\n`; }
      for (const r of p.runs) {
        const gs = [...r.s].map(ch => ch.trim() ? find(r.css, ch) : null), adv = gs.map((g, i) => Array.isArray(g) ? g[0].adv(g[1]) / g[0].upem : type.measure(r.css, [...r.s][i]).w), sum = adv.reduce((a, b) => a + b, 0);
        // 字距微調的差額平均分給每個字，整段寬度與畫面相同
        const fix = r.xs || gs.length < 2 ? 0 : (type.measure(r.css, r.s).w - sum) / (gs.length - 1); let x = r.x;
        for (const [i, g] of gs.entries()) {
          const X = r.xs ? r.xs[i] : x;
          if (typeof g === 'string') {   // 所有字體都沒有的字：單獨畫成 600 dpi 圖片，其他文字維持向量
            const q = 2.4, W = Math.ceil(r.size * 1.6 * q), cv = document.createElement('canvas'); cv.width = cv.height = W; const c = cv.getContext('2d'); c.font = `${r.size * q}px ${r.css}`; c.fillStyle = p.fill; c.fillText(g, r.size * .3 * q, r.size * 1.2 * q);
            const id = await image(file, cv, p.fill, 4000); res[`I${id}`] = id; o += `q ${num(W / q)} 0 0 ${num(-W / q)} ${num(X - r.size * .3)} ${num(p.y - r.size * 1.2 + W / q)} cm /I${id} Do Q\n`;
          } else if (g) { const z = r.size / g[0].upem, d = g[0].path(g[1]); if (d) o += `q ${z.toFixed(6)} 0 0 ${(-z).toFixed(6)} ${num(X)} ${num(p.y)} cm ${d}f Q\n`; }
          x += (adv[i] + fix) * r.size;
        }
      }
      if (p.rot) o += 'Q\n';
    }
  }
  return {o, res};
}
export async function toPDF(pages, type, {title = '豆單', long = false} = {}) {
  const make = async vector => {
    const file = new File(), root = file.id(), tree = file.id(), info = file.id(), kids = [], imgs = new Map(), pt = long ? .5 : 595.276 / 2100;
    for (const page of pages) {
      const id = file.id(), body = file.id(), W = page.w * pt, H = page.h * pt; let o, res;
      if (vector) ({o, res} = await vectorPage(file, page, type, imgs));
      else { const cv = await toCanvas(page, long ? Math.min(2, Math.sqrt(15.5e6 / (page.w * page.h))) : 2480 / 2100), im = file.id(); await file.stream(im, `/Type/XObject/Subtype/Image/Width ${cv.width}/Height ${cv.height}/ColorSpace/DeviceRGB/BitsPerComponent 8`, await blobBytes(cv, .95), '/DCTDecode'); res = {I0: im}; o = `q ${num(page.w)} 0 0 ${num(-page.h)} 0 ${num(page.h)} cm /I0 Do Q\n`; }
      await file.stream(body, '', `q ${pt.toFixed(6)} 0 0 ${(-pt).toFixed(6)} 0 ${num(H)} cm\n${o}Q`);
      file.put(id, `<</Type/Page/Parent ${tree} 0 R/MediaBox[0 0 ${num(W)} ${num(H)}]/Contents ${body} 0 R/Resources<</XObject<<${Object.entries(res).map(([k, v]) => `/${k} ${v} 0 R`).join('')}>>>>>>`); kids.push(id);
    }
    file.put(tree, `<</Type/Pages/Kids[${kids.map(k => k + ' 0 R').join(' ')}]/Count ${kids.length}>>`); file.put(root, `<</Type/Catalog/Pages ${tree} 0 R/ViewerPreferences<</DisplayDocTitle true/PrintScaling/None>>>>`);
    file.put(info, `<</Title ${hexText(title)}/Producer(DURAS Menu Maker)>>`); return {blob: file.end(root, info), vector};
  };
  try { return await make(true); } catch (e) { console.warn('改用點陣 PDF：', e.message); return make(false); }
}
