// 後台：豆單產生器的操作介面。
// 內容取自官網，先改在這台裝置（localStorage；自己上傳的 Logo 在 IndexedDB），登入後同時存到後台、換裝置接著改（work.js）。
// 按「更新到官網」確認後才會改到官網（publish.js）。
// 做好的豆單自動留一份在「豆單紀錄」（records.js）。登入在 account.js。
import {$, $$, ICON, esc, toast, same, clock} from './common.js?v=20270101d';
import {Type, toSVG, toCanvas, loadImage} from './engine.js?v=20270101d';
import {LATIN_FONTS, cjkFont, latinFont, fontsFor, facesFor, missingIn, ensure, fontTrouble, retryFonts} from './fonts.js?v=20270101d';
import {PALETTES, PAPERS, LOGOS, LABELS, QR, DOCS, docFromSite, siteData, stampOf, traceOf, level, beansFrom, itemFrom, newItem, newSection, uid, parseMenu} from './data.js?v=20270101d';
import {FORMS} from './logo.js?v=20270101d';
import {TEMPLATES, ARTS, SIZES, artFor, templateOf, resolveStyle, build, largest, logoCard, formsOf} from './templates.js?v=20270101d';
import {SITES, CATS} from './sync.js?v=20270101d';
import {IN_APP, APP_NAME, APP_CLEARS, me, onChange, openAccount, openOutside, startAccount} from './account.js?v=20270101d';
import {target, placeName, compare, startPublish, hasSheet} from './publish.js?v=20270101d';
import {fingerprint, keep, openRecords} from './records.js?v=20270101d';
import {loadPhotos, addPhoto, pictureOf, pictureNow, openPictures} from './pictures.js?v=20270101d';
import {onLine, checkLine, lineCard, openLine, turnReply} from './line.js?v=20270101d';
import {startWork, soon, caught} from './work.js?v=20270101d';
import {inherit} from './inherit.js?v=20270101d';

const VERSION = new URL(import.meta.url).search;      // 圖片跟著程式的版本號更新
const panel = $('#panel'), stage = $('#stage'), box = $('#pages'), narrow = matchMedia('(max-width:899px)');

/* ---------- 狀態與儲存 ---------- */
// docs：每一份豆單 {doc 內容, st 版型, at 最後修改的時間（0 是從官網帶入後沒動過）, mark 上次跟後台一致時的樣子, w 這支瀏覽器最後存的時間}
const KEY = 'duras_menu_v1', store = {cur: 'cn-roasted', docs: {}, fold: false}, ui = {tab: 'content', view: null, part: 'title', made: null, busy: '', news: {}, site: null, zoom: 1, keep: 0, chosen: false, wait: false};
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.docs) Object.assign(store, s); } catch { /* 沒有舊資料或讀不到，從官網資料開始 */ }
if (!DOCS.some(d => d.id === store.cur)) store.cur = 'cn-roasted';
const SHOW = {variety: true, process: true, altitude: true, origin: true, notes: true, price: true, no: true};
// logoColor：空白是預設（內建 Logo 搭配版型、自己上傳的用原色），mono 單色、brand 原色；logoForm：空白是照版型的建議；logoCut：自己上傳的要不要去白底
const freshStyle = region => ({template: 'table', format: 'a4', logo: region === 'cn' ? 'plaque-ljh' : 'plaque-duras', logoSize: 1, logoColor: '', logoForm: '', show: {...SHOW}, by: {}});
// 存檔與草稿檔可能是舊版、壞掉或別人給的：只留下認得的欄位，其餘用預設值
const str = (v, n = 600) => String(v ?? '').slice(0, n), key = v => /^[\w-]{1,40}$/.test(v) ? v : uid(), arr = v => Array.isArray(v) ? v : [], ref = o => /^[\w-]{1,80}$/.test(o.ref) ? {ref: o.ref} : {};      // ref：官網上的商品編號
function cleanDoc(d) {
  const m = DOCS.find(x => x.id === d.id); if (!m || !Array.isArray(d.items)) throw new Error('不是豆單');
  const region = m.cat ? m.region : d.region === 'cn' ? 'cn' : 'tw', cols = arr(d.columns).slice(0, 3).map(c => str(c, 40));
  return {
    v: 1, id: m.id, region, stamp: str(d.stamp, 20), was: str(d.was, 20), left: arr(d.left).slice(0, 300).filter(x => /^[\w-]{1,80}$/.test(x)), title: str(d.title), headline: str(d.headline), tagline: str(d.tagline), columns: cols.length ? cols : ['半磅'], currency: str(d.currency, 8),
    items: d.items.slice(0, 500).map(i => i.type === 'section' ? {id: key(i.id), type: 'section', on: i.on !== false, name: str(i.name)} : {id: key(i.id), type: 'bean', on: i.on !== false, ...Object.fromEntries(['no', 'name', 'variety', 'process', 'altitude', 'origin', 'notes', 'tag', 'extra'].map(k => [k, str(i[k])])), prices: [0, 1, 2].map(n => str(arr(i.prices)[n], 40)), ...(ARTS[i.art] ? {art: i.art} : {}), ...ref(i), ...(/^(?:auto|icon:[\w-]{1,40}|photo:[\w-]{1,20})$/.test(i.pic) ? {pic: i.pic} : {})}),
    extras: arr(d.extras).slice(0, 60).map(x => ({id: key(x.id), name: str(x.name), spec: str(x.spec), price: str(x.price, 40), ...ref(x)})), note: str(d.note), contact: str(d.contact), qr: Object.hasOwn(QR, d.qr) ? d.qr : 'none', qrUrl: str(d.qrUrl), qrLabel: str(d.qrLabel)
  };
}
function cleanStyle(s, region) {
  const f = freshStyle(region), by = {}, num = (v, a, b) => +v >= a && +v <= b ? +v : 1; if (!s) return f;
  for (const t of TEMPLATES) {
    const o = (s.by || {})[t.id], q = {}; if (!o) continue;
    if (PALETTES.some(p => p.id === o.palette)) q.palette = o.palette; if (PAPERS.some(p => p.id === o.paper)) q.paper = o.paper;
    for (const k of ['title', 'body']) if (o[k] && cjkFont(o[k]).id === o[k]) q[k] = o[k]; if (o.latin && latinFont(o.latin).id === o.latin) q.latin = o.latin;
    for (const k of ['size', 'scale', 'titleScale']) if (o[k] && num(o[k], .5, 2.5) !== 1) q[k] = num(o[k], .5, 2.5); if (Object.keys(q).length) by[t.id] = q;
  }
  return {template: templateOf(s.template).id, format: s.format === 'long' ? 'long' : 'a4', logo: s.logo === 'none' || uploads[s.logo] || (/^up-[\w-]{1,37}$/.test(s.logo) && me() && me().keeps) || LOGOS.some(l => l.id === s.logo) ? s.logo : f.logo, ...(typeof s.logoCut === 'boolean' ? {logoCut: s.logoCut} : {}), logoSize: num(s.logoSize, .4, 2), logoColor: ['mono', 'brand'].includes(s.logoColor) ? s.logoColor : '', logoForm: Object.hasOwn(FORMS, s.logoForm) ? s.logoForm : '', show: Object.fromEntries(Object.keys(SHOW).map(k => [k, (s.show || {})[k] !== false])), by};
}
const entry = () => store.docs[store.cur];
const mixOf = st => (st.by[st.template] ||= {});
let saveTimer, kept = true, where = 'here';      // kept：這台裝置能不能存。where：後台那邊的狀態，見 work.js 的 show
const HERE = `已存在${APP_NAME ? APP_NAME + '裡' : '這台裝置'}`;
function paintSaved() {
  const el = $('#saved'), text = where === 'saved' ? '已存到後台' : where === 'saving' ? '儲存中' : !kept ? '無法自動儲存' : where === 'here' ? HERE : '先存在這台裝置';
  el.setAttribute('aria-live', where === 'later' || !kept ? 'polite' : 'off'); if (el.textContent !== text) el.textContent = text;      // 報讀軟體只念出了狀況的時候
}
function write() { clearTimeout(saveTimer); saveTimer = 0; catchTabs(); let ok = true; try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { ok = false; } if (ok !== kept) { kept = ok; if (IN_APP && ui.tab === 'content' && !ui.view) calmDraw(); } paintSaved(); }
// id：內容有變的那一份；只是換一份看、收起預覽就不用給
const persist = id => { if (store.docs[id]) store.docs[id].w = Date.now(); clearTimeout(saveTimer); saveTimer = setTimeout(write, 150); }, flush = () => { if (saveTimer) write(); };
// 使用者改了這份豆單：記下時間、存起來，登入的話也送到後台
const touch = (id = store.cur) => { if (store.docs[id]) store.docs[id].at = Date.now(); persist(id); soon(); };
const sheetOf = e => ({doc: e.doc, st: e.st}), snap = e => JSON.stringify(sheetOf(e));
// 換成另一份內容，跟後台對照用的記號留著
const swap = (id, {doc, st}) => { store.docs[id] = {...store.docs[id], doc, st}; touch(id); };
// 換成別的地方改好的內容（後台、另一個分頁）
function adopt(id, sheet, more) {
  const old = store.docs[id]; if (old && same(sheetOf(old), sheet)) { Object.assign(old, more); return; }
  store.docs[id] = {...sheet, ...more}; past[id] = []; future[id] = []; if (store.cur !== id) return;
  lastKey = ''; ui.made = null; ui.news[id] = false; if (ui.view && ui.view.id && !sheet.doc.items.some(i => i.id === ui.view.id)) ui.view = null; tools(); calmDraw(); render(); siteSoon();
}
// 同一支瀏覽器開了兩個後台（兩個分頁、微信的浮窗）：每一份都用比較晚存的，才不會互相蓋掉
function catchTabs() {
  let disk = null; try { disk = JSON.parse(localStorage.getItem(KEY)).docs; } catch { /* 還沒存過，或這裡不能存 */ }
  for (const [id, e] of Object.entries(disk || {})) if (e && e.w > ((store.docs[id] || {}).w || 0)) try { adopt(id, clean(e), {at: e.at, mark: e.mark, w: e.w}); } catch { /* 壞掉的不要 */ }
}
addEventListener('pagehide', flush); addEventListener('storage', e => { if (e.key === KEY) catchTabs(); }); addEventListener('focus', catchTabs); addEventListener('pageshow', e => { if (e.persisted) catchTabs(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else catchTabs(); });

/* 復原、重做：每次變更前先存一份，連續打字算同一次 */
const past = {}, future = {}; let lastKey = '', lastAt = 0;
function remember(key) {
  const h = past[store.cur] ||= [], now = Date.now(); if (key !== lastKey || now - lastAt > 1500 || !h.length) { h.push(snap(entry())); if (h.length > 80) h.shift(); }
  lastKey = key; lastAt = now; future[store.cur] = []; ui.made = null;
}
// auto：不是使用者改的（自動跟上官網），不算修改
function change(key, fn, {auto = false} = {}) { remember(key); fn(entry()); if (!auto) touch(); else { persist(store.cur); if (entry().at) soon(); } tools(); draw(); render(); siteSoon(); }
function travel(from, to) {
  const h = from[store.cur] || []; if (!h.length) return;
  (to[store.cur] ||= []).push(snap(entry())); swap(store.cur, JSON.parse(h.pop())); lastKey = ''; ui.made = null;
  if (ui.view && ui.view.id && !entry().doc.items.some(i => i.id === ui.view.id)) ui.view = null;
  tools(); draw(); render(); siteSoon();
}
const undo = () => travel(past, future), redo = () => travel(future, past);
function tools() { $('[data-act=undo]').disabled = !(past[store.cur] || []).length; $('[data-act=redo]').disabled = !(future[store.cur] || []).length; }

/* ---------- 自己上傳的 Logo ---------- */
const uploads = {};
const idb = (mode, fn) => new Promise((ok, no) => {
  const r = indexedDB.open('duras-menu', 1); r.onupgradeneeded = () => r.result.createObjectStore('logos', {keyPath: 'id'}); r.onerror = () => no(r.error);
  r.onsuccess = () => { const t = r.result.transaction('logos', mode), q = fn(t.objectStore('logos')); t.oncomplete = () => { ok(q.result); r.result.close(); }; t.onerror = t.onabort = () => no(t.error); };
});
function holdLogo(rec) { const old = uploads[rec.id]; if (old) URL.revokeObjectURL(old.src); uploads[rec.id] = {...rec, src: URL.createObjectURL(rec.blob)}; return uploads[rec.id]; }
async function loadLogos() { try { for (const r of await idb('readonly', s => s.getAll())) holdLogo(r); } catch { /* 無痕模式可能不能存，仍可在這次使用 */ } }
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', {willReadFrequently: true})]; };
const pngOf = c => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('圖片轉換失敗')), 'image/png'));
// 去白底：從四邊往內找相連的白色，邊緣依深淺留半透明，最後裁掉留白
async function trimLogo(blob, cut) {
  const url = URL.createObjectURL(blob), im = new Image(); im.src = url; await im.decode(); URL.revokeObjectURL(url);
  const z = Math.min(1, 1400 / Math.max(im.naturalWidth || 1000, im.naturalHeight || 1000)), W = Math.max(1, Math.round((im.naturalWidth || 1000) * z)), H = Math.max(1, Math.round((im.naturalHeight || 1000) * z)), [c, x] = canvasOf(W, H);
  x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, W, H); const img = x.getImageData(0, 0, W, H), d = img.data, low = i => Math.min(d[i], d[i + 1], d[i + 2]);
  const can = [0, W - 1, (H - 1) * W, H * W - 1].every(p => d[p * 4 + 3] > 250 && low(p * 4) > 236);
  if (can && cut) {
    const bg = new Uint8Array(W * H), q = []; const add = p => { if (!bg[p] && low(p * 4) > 232) { bg[p] = 1; q.push(p); } };
    for (let i = 0; i < W; i++) { add(i); add((H - 1) * W + i); } for (let j = 0; j < H; j++) { add(j * W); add(j * W + W - 1); }
    while (q.length) { const p = q.pop(), i = p % W; if (i) add(p - 1); if (i < W - 1) add(p + 1); if (p >= W) add(p - W); if (p < W * (H - 1)) add(p + W); }
    for (let p = 0; p < W * H; p++) {
      if (bg[p]) { d[p * 4 + 3] = 0; continue; }
      const i = p % W; if (!((i && bg[p - 1]) || (i < W - 1 && bg[p + 1]) || (p >= W && bg[p - W]) || (p < W * (H - 1) && bg[p + W]))) continue;
      const a = Math.min(1, (255 - low(p * 4)) / 90); for (let k = 0; k < 3; k++) d[p * 4 + k] = Math.max(0, Math.min(255, (d[p * 4 + k] - 255 * (1 - a)) / Math.max(a, .02))); d[p * 4 + 3] = Math.round(a * 255);
    }
    x.putImageData(img, 0, 0);
  }
  let l = W, t = H, r = -1, b = -1; for (let p = 0; p < W * H; p++) if (d[p * 4 + 3] > 8) { const i = p % W, j = (p / W) | 0; if (i < l) l = i; if (i > r) r = i; if (j < t) t = j; if (j > b) b = j; }
  if (r < 0) throw new Error('圖片是空白的');
  const [o, y] = canvasOf(r - l + 1, b - t + 1); y.drawImage(c, l, t, o.width, o.height, 0, 0, o.width, o.height);
  return {blob: await pngOf(o), w: o.width, h: o.height, can, cut: can && cut};
}
// 單色版：越深越實、接近白色就透明，再填上版型的顏色。整張都是淺色的 Logo（深色底用的）直接整個填色
async function shade(u) {
  const [c, x] = canvasOf(u.w, u.h); x.drawImage(await loadImage(u.src), 0, 0, u.w, u.h); const img = x.getImageData(0, 0, u.w, u.h), d = img.data, tone = new Uint32Array(256), lum = i => (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0; let all = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { tone[lum(i)]++; all++; }
  let lo = 0; for (let t = 0; lo < 255 && (t += tone[lo]) < all * .03;) lo++;
  if (lo < 200) for (let i = 0; i < d.length; i += 4) d[i + 3] *= Math.max(0, Math.min(1, (238 - lum(i)) / (238 - lo) * 1.1));
  x.putImageData(img, 0, 0); const made = {};
  u.tint = color => { if (!made[color]) { const [o, y] = canvasOf(u.w, u.h); y.drawImage(c, 0, 0); y.globalCompositeOperation = 'source-in'; y.fillStyle = color; y.fillRect(0, 0, u.w, u.h); made[color] = URL.createObjectURL(new Blob([Uint8Array.from(atob(o.toDataURL('image/png').split(',')[1]), v => v.charCodeAt(0))], {type: 'image/png'})); } return made[color]; };
}
async function addLogo(file) {
  try {
    toast('處理圖片中'); const raw = file.size > 6e6 ? (await trimLogo(file, false)).blob : file, rec = {id: 'up-' + uid(), name: (file.name || '我的 Logo').replace(/\.[^.]+$/, '').slice(0, 24), raw, ...await trimLogo(raw, true)};
    holdLogo(rec); let kept = true; try { await idb('readwrite', s => s.put(rec)); } catch { kept = false; }
    change('logo', e => { e.st.logo = rec.id; e.st.logoCut = rec.cut; }); toast(kept ? '已換成你上傳的 Logo' : '已套用。這個瀏覽器不能保存圖片，關閉後需要重新上傳');
  } catch { toast('這個檔案打不開，請改用 PNG、JPG 或 SVG 圖片'); }
}
// 照這份豆單的設定去白底或留著
async function recut(u, cut) {
  try { const rec = {id: u.id, name: u.name, raw: u.raw, ...await trimLogo(u.raw, cut)}; holdLogo(rec); try { await idb('readwrite', s => s.put(rec)); } catch { /* 只影響下次開啟 */ } if (ui.tab === 'logo' && !ui.view) calmDraw(); }
  catch { u.can = false; toast('圖片處理失敗，請重新上傳'); }
}

/* ---------- 排版與預覽 ---------- */
let type = null, typeKey = '', last = null, seq = 0;
const typeFor = (doc, rs) => { const k = [doc.region, rs.title, rs.body, rs.latin].join(); if (k !== typeKey) { type = new Type(facesFor(doc.region, rs)); typeKey = k; } return type; };
const logoNow = st => uploads[st.logo] || LOGOS.find(l => l.id === st.logo), isPicture = l => !!l && !formsOf(l.id).length;      // isPicture：只有圖檔、沒有向量畫法
async function render() {
  const e = entry(); if (!e) return null; const my = ++seq, {doc, st} = e; let lg = logoNow(st), out;
  if (lg && lg.raw && lg.can && typeof st.logoCut === 'boolean' && lg.cut !== st.logoCut) { await recut(lg, st.logoCut); if (my !== seq) return null; lg = logoNow(st); }
  if (isPicture(lg) && st.logoColor === 'mono' && !lg.tint) { try { await shade(lg); } catch { /* 做不出單色版就用原圖 */ } if (my !== seq) return null; }
  const t = typeFor(doc, resolveStyle(st));
  const make = () => { out = {pages: build(t, doc, st, uploads), type: t, long: st.format === 'long', dark: resolveStyle(st).paper === 'dark'}; };
  try { make(); } catch (err) { console.error(err); info('排版失敗'); return null; }
  // 字體還沒下載完：先保留上一版畫面，等太久才用系統字體墊著
  const wait = setTimeout(() => { if (my === seq) { box.classList.add('is-old'); info('載入字體中'); if (!last) paint(out); } }, last ? 220 : 60);
  for (let i = 0; i < 4; i++) { const more = await ensure(t, doc.region); if (my !== seq) { clearTimeout(wait); return null; } if (!more) break; t.reset(); make(); }
  clearTimeout(wait); last = out; paint(out); info();
  if (fontTrouble() && !ui.told) { ui.told = true; toast('字體沒有載入，先用裝置內建字體顯示', '重試', () => { ui.told = false; retryFonts(); render(); }, 12000); } else if (!fontTrouble()) ui.told = false;
  return out;
}
// 不動預覽，另外排一次：更新官網用的 PDF 和圖片、豆單紀錄的縮圖
async function compose({doc, st}) {
  const lg = logoNow(st); if (isPicture(lg) && st.logoColor === 'mono' && !lg.tint) try { await shade(lg); } catch { /* 用原圖 */ }
  const own = new Type(facesFor(doc.region, resolveStyle(st))); let pages = build(own, doc, st, uploads);
  for (let i = 0; i < 4 && await ensure(own, doc.region); i++) { own.reset(); pages = build(own, doc, st, uploads); }
  for (const s of new Set(pages.flatMap(p => p.ops.filter(o => o.t === 'I').map(o => o.src)))) await loadImage(s);
  return {pages, type: own, long: st.format === 'long'};
}
let later; const renderSoon = () => { clearTimeout(later); later = setTimeout(render, 90); };
function info(text) { const n = last ? last.pages.length : 0; $('#stage-info').textContent = text || (last ? last.long ? '長圖' : n > 1 ? `A4 共\u00a0${n}\u00a0頁` : 'A4 1 頁' : ''); }
function fill(host, cls, pages) {
  if (host.firstElementChild && !host.firstElementChild.classList.contains(cls)) host.textContent = '';
  while (host.children.length > pages.length) host.lastElementChild.remove();
  pages.forEach((p, i) => { let n = host.children[i]; if (!n) { n = document.createElement('div'); n.className = cls; host.append(n); } n.style.aspectRatio = `${p.w}/${p.h}`; let s = toSVG(p, {label: `豆單預覽第 ${i + 1} 頁`}); if (cls === 'page' && narrow.matches) s = s.replace(/href="logos\//g, 'href="logos/thumb/');   // 小預覽用小圖，比較清楚也省記憶體
     if (n.svg !== s) { n.innerHTML = s; n.svg = s; } });
}
function paint(out) {
  box.className = `pages${out.long ? ' is-long' : ''}${out.dark ? ' is-dark' : ''}`; fill(box, 'page', out.pages); fit(); mark(); const note = $('#size-note'); if (note && note.textContent !== sizeNote()) note.textContent = sizeNote();
  if ($('#zoom').open) { $('#zoom-body').classList.toggle('is-dark', out.dark); fill($('#zoom-body'), 'zoom-page', out.pages); }
}
function fit() {
  if (!last && !box.querySelector('.page')) return; const cs = getComputedStyle(box), w = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  for (const n of $$('.page', box)) n.style.height = box.classList.contains('is-long') ? '' : `${Math.max(120, Math.min(h, w * 297 / 210))}px`;
}
new ResizeObserver(fit).observe(box);
function mark() {
  const id = ui.view && ui.view.name === 'item' ? 'item:' + ui.view.id : ''; let first = null;
  for (const g of $$('[data-hit]', box)) { const on = g.dataset.hit === id; g.classList.toggle('on', on); if (on && !first) first = g; }
  if (first && !narrow.matches) { const a = first.getBoundingClientRect(), b = box.getBoundingClientRect(); if (a.top < b.top + 20) box.scrollTop -= b.top + 60 - a.top; else if (a.bottom > b.bottom - 20) box.scrollTop += a.bottom - b.bottom + 60; }
}
// 點預覽上的文字 → 打開對應的編輯位置
function openHit(hit) {
  const [k, id] = hit.split(':');
  if (k === 'logo') return go('logo');
  if (k === 'item') return openItem(id);
  go('content'); const s = $(`[data-sec="${k}"]`, panel); if (!s) return;
  const top = narrow.matches ? s.getBoundingClientRect().top + scrollY - stage.offsetHeight - 52 : s.offsetTop - panel.offsetTop; narrow.matches ? scrollTo({top}) : panel.scrollTo({top});
  s.classList.remove('flash'); void s.offsetWidth; s.classList.add('flash');
}

/* ---------- 編輯區 ---------- */
const pressed = v => ` aria-pressed="${!!v}"`;
const chip = (pick, text, on) => `<button type="button" class="chip" data-pick="${esc(pick)}"${pressed(on)}>${esc(text)}</button>`;
const seg = (list, label) => `<div class="seg" role="group" aria-label="${label}">${list.map(([pick, text, on]) => `<button type="button" data-pick="${pick}"${pressed(on)}>${text}</button>`).join('')}</div>`;
const input = (set, label, value, more = '') => `<label class="field"><span>${label}</span><input type="text" data-set="${set}" value="${esc(value)}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next" ${more}></label>`;
const area = (set, label, value, rows = 2, more = '') => `<label class="field"><span>${label}</span><textarea data-set="${set}" rows="${rows}" ${more}>${esc(value)}</textarea></label>`;
const range = (set, label, v, min, max) => `<label class="range"><span>${label}</span><input type="range" data-set="${set}" min="${min}" max="${max}" step="0.02" value="${v}"><output>${Math.round(v * 100)}%</output></label>`;
const summary = i => [i.variety, i.process, i.origin, i.tag].filter(Boolean).join('、') || i.notes || '還沒有資料';

function beanRow(i, doc) {
  const name = i.name || (i.type === 'section' ? '未命名的分類' : '未命名的品項');
  return `<li class="bean${i.on ? '' : ' off'}${i.type === 'section' ? ' is-sec' : ''}" data-id="${i.id}"><button type="button" class="grip" data-grip aria-label="拖曳調整 ${esc(name)} 的順序，也可以按上下鍵">${ICON.grip}</button>
    <button type="button" class="bean-open" data-act="item" data-id="${i.id}"><strong>${esc(name)}</strong>${i.type === 'section' ? '' : `<small>${esc(summary(i))}</small>`}</button>
    ${i.type === 'section' ? '' : `<div class="prices">${doc.columns.map((c, n) => `<label><span class="sr">${esc(`${name} ${c} 價格`)}</span><input type="text" inputmode="decimal" autocomplete="off" data-set="item.${i.id}.price.${n}" value="${esc(i.prices[n])}" placeholder="${doc.columns.length > 1 ? esc(c) : '價格'}"></label>`).join('')}</div>`}
    <button type="button" class="eye" data-act="show" data-id="${i.id}"${pressed(i.on)} aria-label="在豆單上顯示 ${esc(name)}">${ICON.eye}</button></li>`;
}
const TABS = {
  content() {
    const {doc, st} = entry(), n = doc.items.filter(i => i.type !== 'section'), off = n.filter(i => !i.on).length, site = doc.id !== 'blank', L = LABELS.tw;
    return `${IN_APP && !(me() && me().keeps) ? `<section class="sec"><div class="notice"><p>${kept ? `現在的修改只存在${APP_NAME}裡${APP_CLEARS ? '，登出微信就會清掉' : ''}。` : '這裡存不了修改，關掉就會不見。'}登入後會自動存到後台，換瀏覽器或換手機都能接著改。</p><div class="btns"><button type="button" class="btn" data-act="login">登入</button><button type="button" class="btn quiet" data-act="outside">${IN_APP === 'line' ? '用瀏覽器打開' : '複製網址'}</button></div></div></section>` : ''}<section class="sec" data-sec="doc"><h2>要做哪一份豆單</h2><div class="chips docs" role="group" aria-label="豆單">${DOCS.map(d => chip('doc:' + d.id, d.name, d.id === doc.id)).join('')}</div>
      ${ui.news[doc.id] ? '<div class="notice"><p>官網在這份豆單之後更新過。</p><div class="btns"><button type="button" class="btn" data-act="sync">帶入官網最新的</button><button type="button" class="btn quiet" data-act="sync-skip">維持這份</button></div></div>' : site ? `<div class="sync" data-live="line">${siteLine()}</div>` : `<p class="label">用字</p>${seg([['region:tw', '繁體', doc.region === 'tw'], ['region:cn', '简体', doc.region === 'cn']], '用字')}`}</section>
    <section class="sec" data-sec="title"><h2>標題</h2>${input('doc.title', '大標題', doc.title)}${input('doc.headline', '副標題', doc.headline)}${input('doc.tagline', '標語', doc.tagline)}</section>
    <section class="sec" data-sec="items"><div class="sec-head"><h2>品項</h2><p class="fine">${n.length} 款${off ? `，隱藏 ${off} 款` : ''}${coarse.matches && doc.items.length > 1 ? '，長按可以拖曳排序' : ''}</p></div>
      <ul class="beans${doc.columns.length > 1 ? ' multi' : ''}" id="beans">${doc.items.map(i => beanRow(i, doc)).join('')}${doc.items.length ? '' : '<li class="empty">還沒有品項，按「新增品項」，或把現成的豆單貼進來。</li>'}</ul>
      <div class="btns"><button type="button" class="btn" data-act="add">${ICON.plus}新增品項</button><button type="button" class="btn quiet" data-act="add-sec">新增分類標題</button><button type="button" class="btn quiet" data-act="paste">貼上文字匯入</button>${resting().length ? `<button type="button" class="btn quiet" data-act="bring">加回以前的豆子</button>` : ''}</div></section>
    <section class="sec" data-sec="columns"><h2>價格與欄位</h2><p class="label">價格欄（最多三欄）</p><div class="rowset">${doc.columns.map((c, i) => `<div class="rowset-row cols"><input type="text" data-set="col.${i}" value="${esc(c)}" aria-label="第 ${i + 1} 欄名稱" placeholder="例如 半磅" autocomplete="off">${doc.columns.length > 1 ? `<button type="button" class="x" data-act="del-col" data-n="${i}" aria-label="刪除價格欄 ${esc(c)}">${ICON.x}</button>` : ''}</div>`).join('')}</div>
      ${doc.columns.length < 3 ? '<button type="button" class="link" data-act="add-col">新增一欄價格</button>' : ''}
      <p class="label">幣別</p><div class="chips" role="group" aria-label="幣別">${[['¥', '¥ 人民幣'], ['NT$', 'NT$ 台幣'], ['US$', 'US$ 美元'], ['', '不顯示']].map(([v, t]) => chip('currency:' + v, t, doc.currency === v)).join('')}</div>
      <p class="label">豆單上要顯示的資料</p><div class="toggles">${['variety', 'process', 'altitude', 'origin', 'notes', 'price', 'no'].map(f => `<button type="button" class="toggle" data-pick="show:${f}"${pressed(st.show[f] !== false)}>${ICON.check}${L[f]}</button>`).join('')}</div></section>
    <section class="sec" data-sec="extras"><h2>耳掛與其他</h2>${doc.extras.length ? `<div class="rowset">${doc.extras.map(x => `<div class="rowset-row"><input type="text" data-set="extra.${x.id}.name" value="${esc(x.name)}" aria-label="名稱" placeholder="名稱" autocomplete="off"><input type="text" data-set="extra.${x.id}.spec" value="${esc(x.spec)}" aria-label="規格" placeholder="規格" autocomplete="off"><input type="text" inputmode="decimal" data-set="extra.${x.id}.price" value="${esc(x.price)}" aria-label="價格" placeholder="價格" autocomplete="off"><button type="button" class="x" data-act="del-extra" data-id="${x.id}" aria-label="刪除 ${esc(x.name)}">${ICON.x}</button></div>`).join('')}</div>` : '<p class="fine">列在豆單下方，例如耳掛包、禮盒。</p>'}<button type="button" class="link" data-act="add-extra">新增一項</button></section>
    <section class="sec" data-sec="note"><h2>頁尾</h2>${area('doc.note', '提醒（運費、未稅等）', doc.note)}</section>
    <section class="sec" data-sec="contact"><h2>聯絡資訊</h2>${area('doc.contact', '每行一項', doc.contact, 3)}</section>
    <section class="sec" data-sec="qr"><h2>QR Code</h2><div class="chips" role="group" aria-label="QR Code">${Object.entries(QR).map(([k, q]) => chip('qr:' + k, q.name, doc.qr === k)).join('')}</div>
      ${doc.qr === 'custom' ? `<label class="field"><span>網址</span><input type="url" data-set="doc.qrUrl" value="${esc(doc.qrUrl)}" placeholder="https://" autocomplete="off" autocapitalize="off" spellcheck="false"></label>` : ''}${doc.qr === 'none' ? '' : input('doc.qrLabel', 'QR Code 下方的字', doc.qrLabel)}</section>
    ${site ? '<section class="sec"><h2>重新開始</h2><p class="fine">放棄這份豆單的內容修改，換回官網目前的資料。版型、Logo 和字體會保留。</p><div class="btns"><button type="button" class="btn quiet" data-act="reset">換回官網資料</button></div></section>' : ''}`;
  },
  style() {
    const {doc, st} = entry(), rs = resolveStyle(st), set = doc.id === 'blank' ? (doc.region === 'cn' ? 'cn-roasted' : 'tw-roasted') : doc.id, touched = Object.keys(st.by[st.template] || {}).length;
    return `<section class="sec"><h2>尺寸</h2>${formats()}</section>
    <section class="sec"><h2>版型</h2><div class="temps">${TEMPLATES.map(t => `<button type="button" class="opt temp" data-pick="template:${t.id}"${pressed(t.id === st.template)}><img src="thumbs/${set}-${t.id}.webp${VERSION}" width="360" height="509" alt="" decoding="sync">${t.name}</button>`).join('')}</div><p class="fine">${templateOf(st.template).hint}。每個版型會記住各自的顏色與字體。</p></section>
    <section class="sec"><h2>顏色</h2><div class="swatches">${PALETTES.map(p => `<button type="button" class="opt sw" data-pick="palette:${p.id}"${pressed(p.id === rs.palette)}><i style="background:linear-gradient(135deg,${p.accent} 0 50%,${p.gold} 50% 72%,${p.deep} 72%)"></i>${p.name}</button>`).join('')}</div>
      <p class="label">紙色</p><div class="swatches four">${PAPERS.map(p => `<button type="button" class="opt sw" data-pick="paper:${p.id}"${pressed(p.id === rs.paper)}><i style="background:${p.color || PALETTES.find(x => x.id === rs.palette).deep}"></i>${p.name}</button>`).join('')}</div></section>
    <section class="sec"><div class="btns"><button type="button" class="btn quiet" data-pick="tab:font">調整字的大小</button>${touched ? '<button type="button" class="btn quiet" data-act="base">恢復這個版型的建議搭配</button>' : ''}</div></section>`;
  },
  logo() {
    const {doc, st} = entry(), list = [...LOGOS].sort((a, b) => (b.for === doc.region) - (a.for === doc.region)), cur = logoNow(st), own = isPicture(cur), mine = Object.values(uploads), todo = st.logoColor === 'mono' ? [...LOGOS, ...mine].filter(l => isPicture(l) && !l.tint && !l.bad) : [];
    if (todo.length) Promise.all(todo.map(l => shade(l).catch(() => { l.bad = true; }))).then(() => { if (ui.tab === 'logo') draw(); });
    const pic = (id, form = st.logoForm) => { const c = logoCard(st, id, form, uploads); return `<span class="logo-pic" style="background:${c.bg}"><img src="${logoImage(c)}" width="${Math.round(c.w)}" height="${Math.round(c.h)}" alt="" decoding="sync"></span>`; };
    const card = (id, name, inner) => `<button type="button" class="opt logo" data-pick="logo:${id}"${pressed(st.logo === id)}>${inner}<span class="logo-name">${esc(name)}</span></button>`, blank = i => `<span class="logo-pic">${i}</span>`;
    const now = cur && logoCard(st, cur.id, st.logoForm, uploads), forms = cur ? formsOf(cur.id) : [], best = forms.length > 1 && logoCard(st, cur.id, '', uploads).form;
    const inks = own ? [['ink:', '原色', now.ink === 'brand'], ['ink:mono', '單色', now.ink === 'mono']] : cur && [['ink:', '搭配版型', now.ink === 'match'], ['ink:mono', '單色', now.ink === 'mono'], ['ink:brand', '原色', now.ink === 'brand']];
    const tip = !cur ? '' : now.ink === 'match' ? '跟著版型的配色與紙色，換版型時會一起換。' : now.ink === 'mono' ? own ? '依深淺轉成版型的顏色，底色單純的 Logo 效果最好。' : '整個 Logo 只用一個顏色，單色印刷或燙金都適合。' : own ? '' : now.photo ? '用原本的圖片，建議印在 A4 以內。' : '用 Logo 原本的顏色。';
    return `<section class="sec"><h2>選擇 Logo</h2><div class="logos">${list.map(l => card(l.id, l.name, pic(l.id))).join('')}${mine.map(l => `<div class="logo-wrap">${card(l.id, l.name, pic(l.id))}<button type="button" class="del" data-act="del-logo" data-id="${l.id}" aria-label="刪除 ${esc(l.name)}">${ICON.x}</button></div>`).join('')}
      <label class="opt logo file"><input type="file" accept="image/*" id="logo-file">${blank(ICON.up)}<span class="logo-name">上傳其他 Logo</span></label>${card('none', '不放 Logo', blank(ICON.none))}</div>${!cur && st.logo !== 'none' ? '<p class="fine">這份豆單的 Logo 是在別台裝置上傳的，這裡還沒收到。可以重新上傳，或選別的。</p>' : ''}${cur && !own ? '<p class="fine">版型裡的外框與花紋，會跟著這款 Logo 換樣式。</p>' : ''}</section>
    ${cur ? `<section class="sec"><h2>顏色</h2>${seg(inks, 'Logo 顏色')}${tip ? `<p class="fine">${tip}</p>` : ''}</section>
    ${best ? `<section class="sec"><h2>造型</h2><div class="logos">${forms.map(f => `<button type="button" class="opt logo" data-pick="form:${f}"${pressed(f === now.form)}>${pic(cur.id, f)}<span class="logo-name">${FORMS[f]}${f === best ? '<small>建議</small>' : ''}</span></button>`).join('')}</div><p class="fine">換版型時會自動用建議的造型；選了別的，就固定用你選的。</p></section>` : ''}
    <section class="sec">${range('st.logoSize', '大小', st.logoSize || 1, .5, 1.6)}${cur.can ? `<div class="btns"><button type="button" class="toggle" data-act="recut" data-id="${cur.id}"${pressed(st.logoCut ?? cur.cut)}>${ICON.check}去除白色背景</button></div>` : ''}</section>` : ''}`;
  },
  font() {
    const {doc, st} = entry(), rs = resolveStyle(st), r = doc.region, S = samples, sets = SETS.filter(s => cjkFont(s[1])[r] && cjkFont(s[2])[r]);
    const glyphs = s => s ? `<svg class="glyphs" viewBox="0 -222 ${s[0]} 286" aria-hidden="true"><path d="${s[1]}"/></svg>` : '<span class="glyphs"></span>';
    const words = ui.part === 'title' ? [doc.title, doc.headline, doc.tagline, doc.note, ...doc.items.map(i => i.name), ...doc.extras.map(x => x.name)] : [doc.contact, doc.qrLabel, ...doc.columns, ...doc.items.flatMap(i => [i.variety, i.process, i.altitude, i.origin, i.notes, i.tag, i.extra]), ...doc.extras.map(x => x.spec), ...Object.values(LABELS[r])];
    const row = f => { const miss = ui.part === 'latin' ? [] : missingIn(r, f.id, words.join('')), s = S && (ui.part === 'latin' ? S.latin[f.id] : S[ui.part][r][f.id]); return `<button type="button" class="opt font${f.id === 'none' ? ' plain' : ''}" data-pick="${ui.part}:${f.id}"${pressed(rs[ui.part] === f.id)}>${glyphs(s)}<b>${esc(f.name)}</b><small>${esc(f.hint)}</small>${miss.length ? `<small class="miss">缺「${esc(miss.slice(0, 6).join(''))}」${miss.length > 6 ? `等 ${miss.length} 個字` : ''}，會用思源字體補上</small>` : ''}</button>`; };
    return `${sizes()}
    <section class="sec"><h2>推薦搭配</h2><div class="sets">${sets.map(([n, t, b, l]) => `<button type="button" class="opt set" data-pick="fonts:${t}.${b}.${l}"${pressed(rs.title === t && rs.body === b && rs.latin === l)}>${glyphs(S && S.title[r][t])}${glyphs(S && S.body[r][b])}${n}</button>`).join('')}</div></section>
    <section class="sec"><h2>自己選</h2>${seg([['part:title', '標題與品名', ui.part === 'title'], ['part:body', '內文', ui.part === 'body'], ['part:latin', '英文數字', ui.part === 'latin']], '要換哪一部分的字體')}<div class="fonts">${(ui.part === 'latin' ? LATIN_FONTS : fontsFor(r)).map(row).join('')}</div><p class="fine">全部都是可以商用、可以印刷的開放授權字體。</p></section>`;
  },
  done() {
    const {st} = entry(), long = st.format === 'long', m = ui.made, busy = k => ui.busy === k ? '<span class="spin" aria-hidden="true"></span>製作中' : '';
    return `<section class="sec" data-sec="site"><h2>更新官網</h2><div data-live="card">${siteCard()}</div></section>
    <section class="sec" data-sec="line"><h2>LINE 官方帳號</h2><div data-live="linemenu">${lineCard()}</div></section>
    <section class="sec"><h2>存成檔案</h2>${formats()}
      <div class="outs"><button type="button" class="btn big quiet" data-act="png"${ui.busy ? ' disabled' : ''}>${busy('png') || '存成圖片'}</button><button type="button" class="btn big quiet" data-act="pdf"${ui.busy ? ' disabled' : ''}>${busy('pdf') || '存成 PDF'}</button>${long ? '' : `<button type="button" class="btn big quiet" data-act="print"${ui.busy ? ' disabled' : ''}>列印</button>`}</div>
      <p class="fine">${long ? '長圖適合傳 LINE、微信或發限時動態。' : 'PDF 的文字已轉外框、標誌線條是向量，可以直接交給印刷店。'}</p>${m ? made(m) : ''}</section>
    <section class="sec"><h2>豆單紀錄</h2><p class="fine">存成檔案、列印或更新官網時，會自動留一份${me() && me().keeps ? '在後台，換手機、換電腦都看得到' : '紀錄；登入後會存到後台，換裝置也看得到'}。</p><div class="btns"><button type="button" class="btn quiet" data-act="records">看做過的豆單</button><button type="button" class="btn quiet" data-act="later">還沒做完，先存起來</button></div>
      <details class="more"><summary>用檔案帶到別台裝置</summary><div class="btns"><button type="button" class="btn quiet" data-act="draft">存成草稿檔</button><label class="btn quiet file"><input type="file" accept=".json,application/json" id="draft-file">打開草稿檔</label></div></details></section>`;
  }
};
/* 字的大小：內文的 100% 是自動排好的大小，往上放大時一頁放不下就分頁（templates.js 的 flow） */
function sizes() {
  const {st} = entry(), rs = resolveStyle(st), title = rs.titleScale || 1, text = rs.size || rs.scale || 1, long = st.format === 'long';
  return `<section class="sec" data-sec="size"><h2>字的大小</h2>${range('mix.titleScale', '大標題', title, .6, 2)}${range('mix.size', '內文', text, SIZES.min, SIZES.max)}
      <p class="fine" id="size-note">${sizeNote()}</p><div class="btns">${long ? '' : '<button type="button" class="btn quiet" data-act="largest">不加頁，放到最大</button>'}${title !== 1 || text !== 1 ? '<button type="button" class="btn quiet" data-act="size-base">回到 100%</button>' : ''}</div></section>`;
}
function sizeNote() {
  const {st} = entry(), n = last ? last.pages.length : 1, long = st.format === 'long', near = !long && st.logo !== 'none' && ['table', 'night', 'folio', 'sheet'].includes(st.template);
  return `${long ? '放大之後，長圖會跟著變長。' : n > 1 ? `現在排成 ${n} 頁，一頁放不下時會自動分頁。` : '100% 是自動排好的大小。放大到一頁放不下時，會自動分頁。'}${last && last.pages.full.title ? `大標題已經到版面能放的最大了${near ? '，把 Logo 縮小還能再大一點' : ''}。` : ''}`;
}

/* 跟官網的差別：ui.site 是 {to: 要更新到哪裡, n: 幾處不同, stop: 不能更新的原因, sheet: 官網的 PDF 和圖片就是這一份, bad: 讀不到官網} */
const siteLine = () => { const s = ui.site; return !s ? '<p class="fine">對照官網中</p>' : s.bad ? '<p class="fine">暫時讀不到官網，先照常編輯。</p>' : s.stop || !s.to.sure ? '<p class="fine">改好後，到「完成」更新官網。</p>' : s.n ? `<p>有 <b>${s.n}</b> 處和${SITES[s.to.region]}不同</p><button type="button" class="btn" data-act="publish">更新到官網</button>` : `<p class="fine">和${SITES[s.to.region]}一樣。在這裡改好，就能更新到官網。</p>`; };
function siteCard() {
  const s = ui.site, to = target(entry()), why = to.why.slice(0, 3).join('、');
  if (s && s.stop) return `<p class="fine">${esc(s.stop)}</p>`;
  const now = s && !s.bad && to.sure ? s.n ? `有 ${s.n} 處和官網不同。` : s.sheet ? '官網已經跟這份豆單一樣。' : '品項和價格跟官網一樣，可下載的豆單 PDF 還不是這一份。' : '';
  return `<div class="goes">${ICON.site}<p>${to.sure ? `<b>${placeName(to)}</b><small>${why ? `依${why}自動判斷` : '自動判斷'}</small>` : '<b>台灣站或大陸站</b><small>看不出來是哪一站，按下去之後再選</small>'}</p></div><button type="button" class="btn big" data-act="publish">更新到官網</button><p class="fine">${now}會先列出要改的地方，確認後才更新。</p>`;
}
let siteTimer; const siteSoon = () => { clearTimeout(siteTimer); siteTimer = setTimeout(checkSite, 350); };
async function checkSite() {
  const id = store.cur, e = entry(); if (!e) return; const to = target(e); let next;
  try { const {catalog} = await siteData(to.region); if (store.cur !== id || entry() !== e) return; const p = compare(e, catalog, to); next = {to, n: p.changes.length + (picked(e, p) || 0), stop: p.stop, sheet: hasSheet(catalog, to.cat, fingerprint(e))}; }
  catch { if (store.cur !== id) return; next = {to, bad: true, n: 0}; }
  if (JSON.stringify(next) === JSON.stringify(ui.site)) return; ui.site = next; paintSite();
}
// 選了新的官網圖片，也算不同
const picked = (e, p) => e.doc.items.filter(i => i.pic && p.ids.has(i.id) && !p.changes.some(c => c.id === p.ids.get(i.id)) && pictureOf(i.pic)).length;
// 要不要提醒他更新官網。官網比這份豆單新的時候不提醒，免得把舊的內容蓋回去
const nudge = () => !!ui.site && ui.site.n > 0 && ui.site.to.sure && !ui.site.stop && store.cur !== 'blank' && !ui.news[store.cur];
function paintSite() {
  const line = $('[data-live=line]', panel), card = $('[data-live=card]', panel); if (line) line.innerHTML = siteLine(); if (card) card.innerHTML = siteCard();
  $('#tabs [data-tab=done]').classList.toggle('news', nudge());
}
// 官網有資料、這份豆單裡沒有的豆子：下架的、選了留在官網的，或剛剛刪掉的
function resting() {
  const {doc} = entry(), m = DOCS.find(d => d.id === doc.id), c = m.cat && catalogs[doc.region]; if (!c) return [];
  const have = new Set(doc.items.flatMap(i => [i.ref, i.name].filter(Boolean))); return (c[m.cat] || []).filter(p => !have.has(p.id) && !have.has(p.name));
}
// 向量 Logo 的小圖：同樣的造型與顏色只做一次
const logoPics = new Map();
function logoImage(c) {
  if (c.photo) return c.page().ops[0].src;
  if (!logoPics.has(c.key)) logoPics.set(c.key, URL.createObjectURL(new Blob([toSVG(c.page(), {hits: false}).replace('<svg ', `<svg width="${c.w}" height="${c.h}" `)], {type: 'image/svg+xml'})));
  return logoPics.get(c.key);
}
const SETS = [['書籍經典', 'serif', 'serif', 'garamond'], ['老派活字', 'cactus', 'cactus', 'cormorant'], ['文人楷書', 'wenkai', 'wenkai', 'garamond'], ['現代俐落', 'sans', 'sans', 'jost'], ['圓潤親切', 'round', 'round', 'josefin'], ['復古招牌', 'lubri', 'sans', 'oranienbaum'], ['毛筆大字', 'mashan', 'wenkai', 'cormorant'], ['鉛筆手寫', 'iansui', 'iansui', 'marcellus'], ['時髦對比', 'serif', 'sans', 'bodoni']];
let samples = null;
const formats = () => { const f = entry().st.format; return seg([['format:a4', 'A4 列印', f !== 'long'], ['format:long', '手機長圖', f === 'long']], '尺寸'); };
const coarse = matchMedia('(pointer:coarse)'), iOS = /iP(?:hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const canShare = files => { try { return !!navigator.canShare && navigator.canShare({files}); } catch { return false; } };
function made(m) {
  // iPhone：分享選單裡有「儲存影像」，直接進相簿；Android 的分享選單沒有，用下載或長按圖片
  const share = canShare(m.files), png = m.kind === 'png', album = png && share && iOS, one = m.files.length === 1, kb = m.files.reduce((t, f) => t + f.size, 0) / 1024, size = kb > 1024 ? (kb / 1024).toFixed(1) + ' MB' : Math.round(kb) + ' KB';
  return `<div class="result" id="result"><h3>${m.kind === 'pdf' ? 'PDF 做好了' : one ? '圖片做好了' : `${m.files.length} 張圖片做好了`}</h3><p class="fine">${esc(m.note)}，${size}</p>
    <div class="btns">${(() => {
    const give = share ? `<button type="button" class="btn${iOS ? '' : ' quiet'}" data-act="share">${ICON.share}${album ? '存到相簿或分享' : png || !iOS ? '分享' : '分享或存到檔案'}</button>` : '';
    const take = m.files.map((f, i) => `<a class="btn${give && iOS ? ' quiet' : ''}" href="${m.urls[i]}" download="${esc(f.name)}">${ICON.down}下載${one ? '' : `第 ${i + 1} 張`}</a>`).join('');
    return iOS ? give + take : take + give;
  })()}</div>${nudge() ? `<div class="nudge"><p>${SITES[ui.site.to.region]}還有 ${ui.site.n} 處跟這份不同</p><button type="button" class="btn" data-act="publish">更新到官網</button></div>` : ''}${png && coarse.matches ? `<p class="fine">${album ? '點下面的圖片，再按「儲存影像」，就會存到相簿。' : iOS ? '長按下面的圖片，選「儲存到照片」。' : '也可以長按下面的圖片，選「下載圖片」。'}</p>` : ''}${png ? `<div class="shots">${m.urls.map((u, i) => { const img = `<img src="${u}" alt="豆單第 ${i + 1} 頁">`; return album ? `<button type="button" class="shot" data-act="share" data-n="${i}" aria-label="把第 ${i + 1} 頁存到相簿或分享">${img}</button>` : img; }).join('')}</div>` : ''}</div>`;
}

/* 點選輸入：先列官網與這份豆單用過的，再接常用清單（admin/picks.js） */
const catalogs = {};
function choices(field, now = '') {
  const {doc} = entry(), base = (window.DURAS_PICKS || {})[doc.region] || {}, count = new Map(), add = v => v && count.set(v, (count.get(v) || 0) + 1), split = v => String(v || '').split(/[、,，]/).map(s => s.trim());
  const c = catalogs[doc.region]; if (c) for (const k of ['roasted', 'roasting', 'green', 'dripBags']) for (const p of c[k] || []) field === 'notes' ? (p.notes || []).forEach(add) : add(p[field]);
  for (const i of doc.items) if (i.type !== 'section' && i[field] !== now) field === 'notes' ? split(i.notes).forEach(add) : add(i[field]);
  const used = [...count].sort((a, b) => b[1] - a[1]).map(([v]) => v).filter(v => field === 'notes' ? v.length > 1 && v.length < 9 : v.length <= 12), list = [...new Set([...used, ...(field === 'tag' ? base.weight ? base.weight.roasted : [] : base[field] || [])])];
  return field === 'notes' ? list.slice(0, 60) : [...new Set([...(list.includes(now) ? [now] : []), ...list])].slice(0, 24);
}
const picks = (id, field, now) => { const on = field === 'notes' ? String(now).split('、') : [now]; return `<div class="picks${field === 'notes' ? ' two' : ''}" data-for="item.${id}.${field}" role="group" aria-label="常用選項">${choices(field, now).map(v => `<button type="button" data-fill="${esc(v)}"${pressed(on.includes(v))}>${esc(v)}</button>`).join('')}</div>`; };
function fillPick(b) {
  const box = b.closest('.picks'), f = $(`[data-set="${box.dataset.for}"]`, panel), v = b.dataset.fill, many = box.classList.contains('two');
  if (many) { const l = f.value.split(/\s*[、,，;；\n]+\s*/).filter(Boolean); f.value = (l.includes(v) ? l.filter(x => x !== v) : [...l, v]).join('、'); } else f.value = f.value.trim() === v ? '' : v;
  f.dispatchEvent(new Event('input', {bubbles: true}));
}
function markPicks(f) {
  const box = $(`[data-for="${f.dataset.set}"]`, panel); if (!box) return; const on = box.classList.contains('two') ? f.value.split(/\s*[、,，;；\n]+\s*/) : [f.value.trim()];
  for (const b of box.children) b.setAttribute('aria-pressed', on.includes(b.dataset.fill));
}
// 海拔拆成兩個數字，用數字鍵盤就能打；原本不是這種寫法的維持文字欄
const ALTITUDE = /^\s*(\d{3,4})\s*(?:[–—\-~～至到]\s*(\d{3,4}))?\s*(?:m|公尺|米)?\s*$/i;
function altitude(k, v) {
  const m = v ? v.match(ALTITUDE) : []; if (!m) return input(k + 'altitude', '海拔', v);
  const box = (n, x, hint) => `<input type="text" inputmode="numeric" maxlength="4" data-alt="${n}" value="${esc(x || '')}" placeholder="${hint}" aria-label="海拔${n ? '最高' : '最低'}" autocomplete="off" enterkeyhint="next">`;
  return `<div class="field"><span>海拔（公尺）</span><div class="alt">${box(0, m[1], '1450')}<i aria-hidden="true">到</i>${box(1, m[2], '1750')}</div><input type="hidden" data-set="${k}altitude" value="${esc(v)}"></div>`;
}
function readAltitude(t) {
  const [a, b] = $$('[data-alt]', panel).map(x => x.value.normalize('NFKC').replace(/\D/g, '')), f = $('[data-set$=".altitude"]', panel);
  f.value = a && b ? `${a}–${b}m` : a || b ? `${a || b}m` : ''; f.dispatchEvent(new Event('input', {bubbles: true})); if (t.dataset.alt === '0' && t.value.length === 4) $('[data-alt="1"]', panel).focus();
}

/* 下一層：單一品項、貼上文字 */
const VIEWS = {
  item(v) {
    const {doc, st} = entry(), n = doc.items.findIndex(i => i.id === v.id), i = doc.items[n], sec = i.type === 'section', k = `item.${i.id}.`;
    const head = `<div class="view-head"><button type="button" class="link" data-act="back">${ICON.back}品項</button><h2 id="view-title">${esc(i.name || '未命名')}</h2><button type="button" class="step" data-act="step" data-n="-1" aria-label="上一款"${n ? '' : ' disabled'}>${ICON.prev}</button><button type="button" class="step" data-act="step" data-n="1" aria-label="下一款"${n < doc.items.length - 1 ? '' : ' disabled'}>${ICON.next}</button></div>`;
    const tail = `<section class="sec"><div class="btns" style="margin-top:0"><button type="button" class="btn quiet" data-act="move" data-n="-1"${n ? '' : ' disabled'}>往上移</button><button type="button" class="btn quiet" data-act="move" data-n="1"${n < doc.items.length - 1 ? '' : ' disabled'}>往下移</button><button type="button" class="btn quiet" data-act="copy">複製一份</button><button type="button" class="btn quiet" data-act="show" data-id="${i.id}">${i.on ? '從豆單隱藏' : '顯示在豆單上'}</button><button type="button" class="btn warn" data-act="del">刪除</button></div></section>`;
    if (sec) return `${head}<section class="sec">${input(k + 'name', '分類標題', i.name)}<p class="fine">底下的品項會歸在這個標題，直到下一個標題。</p></section>${tail}`;
    const cols = doc.columns.map((c, j) => `<label class="field"><span>${esc(c || '價格')}</span><input type="text" inputmode="decimal" data-set="${k}price.${j}" value="${esc(i.prices[j])}" placeholder="洽詢" autocomplete="off" enterkeyhint="next"></label>`).join('');
    return `${head}<section class="sec">${input(k + 'name', '品名', i.name)}<div class="${doc.columns.length === 3 ? 'trio' : 'pair'}">${cols}${doc.columns.length === 1 ? input(k + 'no', '編號', i.no) : ''}</div>${doc.columns.length > 1 ? input(k + 'no', '編號', i.no) : ''}${area(k + 'notes', '風味，用頓號分開，也可以點下面的', i.notes)}${picks(i.id, 'notes', i.notes)}</section>
      <section class="sec">${input(k + 'origin', '產地', i.origin)}${picks(i.id, 'origin', i.origin)}${input(k + 'process', '處理法', i.process)}${picks(i.id, 'process', i.process)}${input(k + 'variety', '品種', i.variety)}${picks(i.id, 'variety', i.variety)}${altitude(k, i.altitude)}</section>
      <section class="sec"><h2>包裝</h2>${input(k + 'tag', '這款的包裝和其他款不同時', i.tag, 'placeholder="例如 100g"')}${picks(i.id, 'tag', i.tag)}${input(k + 'extra', '另一種包裝與價格', i.extra, 'placeholder="例如 一磅 150"')}</section>${doc.id === 'tw-roasting' ? '' : pictureRow(i, doc)}
      ${st.template === 'atlas' ? `<section class="sec"><h2>插畫</h2><div class="arts"><button type="button" class="opt" data-pick="art:"${pressed(!ARTS[i.art])}><span class="auto">自動</span>依風味</button>${Object.entries(ARTS).map(([a, t]) => `<button type="button" class="opt" data-pick="art:${a}"${pressed(i.art === a)}><img src="art/${a}.webp" alt="" decoding="sync">${t}</button>`).join('')}</div></section>` : ''}${tail}`;
  },
  bring() {
    const {doc} = entry(), list = resting();
    return `<div class="view-head"><button type="button" class="link" data-act="back">${ICON.back}品項</button><h2>加回以前的豆子</h2><span class="step"></span></div>
      <section class="sec"><p class="fine">官網留著資料、這份豆單上沒有的豆子。下架的加回來，更新官網後就會重新上架。</p>${list.length ? `<ul class="bring">${list.map(p => `<li><p><b>${esc(p.name)}</b><small>${esc([p.hidden ? '已下架' : '官網上有', p.variety, p.process, p.origin, p.weight, p.price == null ? '' : doc.currency + p.price].filter(Boolean).join('、'))}</small></p><button type="button" class="btn quiet" data-act="bring-one" data-id="${esc(p.id)}">加入</button></li>`).join('')}</ul>` : '<p class="fine">都加回來了。</p>'}</section>`;
  },
  paste(v) {
    const r = v.text ? parseMenu(v.text) : null, n = r ? r.items.length : 0, also = r ? [r.headline && '標題', r.extras.length && `${r.extras.length} 項耳掛`, r.ship && '免運條件'].filter(Boolean) : [];
    return `<div class="view-head"><button type="button" class="link" data-act="back">${ICON.back}品項</button><h2>貼上文字匯入</h2><span class="step"></span></div>
      <section class="sec"><p class="fine">把 Pages、Excel 或 LINE 裡的豆單複製起來，整份貼在這裡，會自動分出品名、品種、處理法、海拔、產地、風味和價格。</p><label class="field"><span class="sr">豆單文字</span><textarea id="paste" rows="9" placeholder="耶加雪菲｜原生種｜水洗｜1900–2100m｜衣索比亞&#10;茉莉花、檸檬、紅茶&#10;380">${esc(v.text)}</textarea></label>
      <div id="found">${found(r, n, also)}</div></section>`;
  }
};
const productOf = (i, doc) => { const m = DOCS.find(d => d.id === doc.id), c = catalogs[doc.region], list = (c && c[m.cat || 'roasted']) || []; return list.find(p => p.id === i.ref) || list.find(p => p.name === i.name) || null; };
const pictureRow = (i, doc) => { const now = pictureNow(i, productOf(i, doc), doc.region); return `<section class="sec"><button type="button" class="picture-row" data-act="picture"><span class="shot-now">${now.html}</span><span class="picture-text"><b>官網上的圖片</b><small>${esc(now.text)}</small></span><em>更換</em></button></section>`; };
function found(r, n, also) {
  if (!r) return ''; if (!n) return '<div class="notice"><p>讀不出品項。每一款請寫成「品名｜品種｜處理法｜海拔｜產地」，下一行寫風味，再下一行寫價格；也可以直接貼試算表。</p></div>';
  return `<div class="btns"><button type="button" class="btn" data-act="import">換成這 ${n} 款</button><button type="button" class="btn quiet" data-act="import-add">加到現有品項後面</button></div>${also.length ? `<p class="fine" style="margin-top:10px">「換成」會連同${also.join('、')}一起帶入。</p>` : ''}
    <ul class="found">${r.items.slice(0, 60).map(i => `<li>${esc(i.name)}　${esc(i.prices.filter(Boolean).join(' / ') || '沒有價格')}<br><small>${esc([i.variety, i.process, i.altitude, i.origin, i.tag, i.extra].filter(Boolean).join('、'))}${i.notes ? '<br>' + esc(i.notes) : ''}</small></li>`).join('')}</ul>`;
}

const page = () => ui.view ? VIEWS[ui.view.name](ui.view) : TABS[ui.tab]();
function draw() {
  if (!entry()) return; const sx = ($('.sets', panel) || {}).scrollLeft, a = document.activeElement, key = a && panel.contains(a) ? (a.dataset.pick ? `[data-pick="${CSS.escape(a.dataset.pick)}"]` : a.dataset.act ? `[data-act="${a.dataset.act}"]${a.dataset.id ? `[data-id="${a.dataset.id}"]` : ''}` : '') : '';
  if (ui.view && ui.view.id && !entry().doc.items.some(i => i.id === ui.view.id)) ui.view = null;
  panel.innerHTML = page(); ui.wait = false;
  if (sx) { const s = $('.sets', panel); if (s) s.scrollLeft = sx; }
  if (key) { const b = $(key, panel); if (b) b.focus({preventScroll: true}); }
  for (const b of $$('#tabs button')) b.setAttribute('aria-current', b.dataset.tab === ui.tab);
  const ul = $('#beans', panel); if (ul) {      // 拖曳中不讓頁面跟著捲；按住把手時 iPhone 不出放大鏡
    ul.addEventListener('touchmove', e => { if (dragging && e.cancelable) e.preventDefault(); }, {passive: false});
    for (const g of $$('[data-grip]', ul)) g.addEventListener('touchstart', e => e.preventDefault(), {passive: false});
  }
  document.body.classList.toggle('folded', !!store.fold); const f = $('.stage-fold'); f.setAttribute('aria-expanded', !store.fold); $('span', f).textContent = store.fold ? '展開預覽' : '收起預覽';
  mark();
}
const spot = () => narrow.matches ? scrollY : panel.scrollTop, setSpot = y => narrow.matches ? scrollTo(0, y) : panel.scrollTo(0, y);
function go(tab) { const same = ui.tab === tab && !ui.view; ui.tab = tab; ui.view = null; draw(); if (!same || tab !== 'content') setSpot(0); if (tab === 'done' && !same) checkLine(); if (tab === 'font' && !samples) import('./samples.js?v=20270101d').then(m => { samples = m.SAMPLES; if (ui.tab === 'font') draw(); }).catch(() => {}); }
function openItem(id) { if (!ui.view) ui.keep = ui.tab === 'content' ? spot() : 0; ui.tab = 'content'; ui.view = {name: 'item', id}; draw(); setSpot(0); }
function back() { ui.view = null; draw(); setSpot(ui.keep); mark(); }

/* ---------- 切換豆單、官網資料 ---------- */
const clean = ({doc, st}) => { const d = cleanDoc(doc); return {doc: d, st: cleanStyle(st, d.region)}; }, tidyUp = id => Object.assign(store.docs[id], clean(store.docs[id]));
async function openDoc(id) {
  store.cur = id; ui.view = null; ui.made = null; ui.site = null; ui.news[id] = false; lastKey = ''; tools();
  if (store.docs[id]) try { tidyUp(id); } catch { delete store.docs[id]; }
  if (!store.docs[id]) {
    last = null; box.className = 'pages'; box.innerHTML = '<p class="stage-note">載入豆單中</p>'; panel.innerHTML = '';
    try { const doc = await docFromSite(id); if (store.cur !== id) return; store.docs[id] ||= {doc, st: freshStyle(doc.region), at: 0}; }
    catch { if (store.cur !== id) return; box.innerHTML = '<p class="stage-note">讀不到官網資料，請檢查網路</p>'; panel.innerHTML = `<section class="sec"><h2>要做哪一份豆單</h2><div class="chips">${DOCS.map(d => chip('doc:' + d.id, d.name, d.id === id)).join('')}</div><div class="notice bad"><p>讀不到官網的商品資料。連上網路後再試一次，或先用「空白」豆單。</p><div class="btns"><button type="button" class="btn" data-pick="doc:${id}">再試一次</button></div></div></section>`; return; }
  }
  const e = entry(); persist(); draw(); setSpot(0); render(); checkSite();
  siteData(e.doc.region).then(d => { const first = !catalogs[e.doc.region]; catalogs[e.doc.region] = d.catalog; if (first && store.cur === id && !ui.view && ui.tab === 'content') draw(); }).catch(() => {});
  if (id !== 'blank') catchUp(id).catch(() => {});
}
// 官網在這份豆單之後更新過：內容其實一樣，或這份之後沒有改過，就直接跟上；改過的話請使用者選
async function catchUp(id) {
  await caught(); if (store.cur !== id || !entry()) return;                      // 先跟後台那份對過，再看官網
  const e = entry(), m = DOCS.find(d => d.id === id), doc = await docFromSite(id), {catalog} = await siteData(m.region); if (store.cur !== id) return; if (entry() !== e) return catchUp(id); if (!e.doc.stamp || doc.stamp === e.doc.stamp) return;
  if (!compare(e, catalog, m).changes.length) { level(e.doc, doc.stamp); persist(id); return; }
  if (e.doc.was && e.doc.was === traceOf(e.doc)) { change('site', () => refresh(e, doc, catalog, m), {auto: true}); toast('已帶入官網最新的內容', '復原', undo); return; }
  ui.news[id] = true; paintSite(); if (ui.tab === 'content' && !ui.view) draw();
}
// 換成官網最新的品項、價格、月份與免運條件；標語、聯絡資訊、插畫和版型留著
function refresh(e, doc, catalog, m) {
  const old = new Map(e.doc.items.flatMap(i => [i.ref, i.name].filter(Boolean).map(k => [k, i]))), info = () => compare(e, catalog, m).changes.some(c => c.kind === 'info');
  for (const i of doc.items) { const o = old.get(i.ref) || old.get(i.name); if (o && o.art) i.art = o.art; if (o && o.pic) i.pic = o.pic; }
  const left = e.doc.left || []; Object.assign(e.doc, {items: doc.items.filter(i => !left.includes(i.ref)), columns: doc.columns, extras: doc.extras}); for (const k of ['headline', 'note']) if (info()) e.doc[k] = doc[k]; level(e.doc, doc.stamp);
}
async function fromSite(all) {
  const id = store.cur; try {
    const doc = await docFromSite(id, true); if (store.cur !== id) return;
    const m = DOCS.find(d => d.id === id), {catalog} = await siteData(m.region); catalogs[m.region] = catalog; ui.news[id] = false;
    change('site', e => { if (all) e.doc = doc; else refresh(e, doc, catalog, m); }); draw(); setSpot(0); toast(all ? '已換回官網資料' : '已帶入官網最新的內容', '復原', undo);
  } catch { toast('讀不到官網資料，請檢查網路後再試'); }
}

/* ---------- 做到一半的豆單跟著帳號走（work.js） ---------- */
const atSite = async id => { const doc = await docFromSite(id); return {doc, st: freshStyle(doc.region)}; };
// 正在打字的時候整頁重畫，鍵盤會收起來：先換別列和每一格裡的字，離開那一格再重畫。剛打的那一格不動；正在拖曳的話，放開再畫
let composing = false; panel.addEventListener('compositionstart', () => { composing = true; }); panel.addEventListener('compositionend', () => { composing = false; });
const lateDraw = () => { if (!ui.wait) return; if (dragging) setTimeout(lateDraw, 400); else if (!isText(document.activeElement)) { const y = spot(); draw(); setSpot(y); } };
function calmDraw() {
  if (dragging) { ui.wait = true; setTimeout(lateDraw, 400); return; }
  const name = el => el.dataset.set ? `[data-set="${CSS.escape(el.dataset.set)}"]` : el.dataset.alt ? `[data-alt="${el.dataset.alt}"]` : el.id ? '#' + el.id : '', f = document.activeElement, busy = isText(f) && panel.contains(f) && name(f), next = document.createElement('div');
  if (busy) next.innerHTML = page(); if (!busy || !$(busy, next)) { draw(); return; } ui.wait = true;
  for (const li of $$('#beans [data-id]', next)) { const now = $(`#beans [data-id="${li.dataset.id}"]`, panel); if (li.matches('li') && now && !now.contains(f)) now.replaceWith(li); }
  for (const el of $$('[data-set],[data-alt]', next)) { const now = $(name(el), panel); if (now && now.value !== el.value && !(now === f && (composing || Date.now() - lastAt < 3000))) now.value = el.value; }
}
// state：見 work.js。news：這次跟後台對過之後，換掉了哪些
function showWork(state, news) {
  where = state; paintSaved(); if (!news.length) return;
  const name = id => DOCS.find(d => d.id === id).name, here = news.find(n => n.id === store.cur), last = news.filter(n => n.how === 'take').sort((a, b) => b.at - a.at)[0];
  if (news.some(n => n.lost)) toast('別台裝置也改過同一格，這裡用比較晚改的，另一份放在豆單紀錄', '打開紀錄', ACT.records, 12000);
  else if (here) toast(here.how === 'join' ? '已合併你在別台裝置改的內容' : `已接著你 ${clock(here.at)} 改的內容`);
  else if (!last || $('dialog[open]')) return;                                      // 正在更新官網或看別的視窗，不打斷
  // 這台裝置還沒動過：直接打開上次改的那一份。已經在做別份的話，讓他自己決定
  else if (!ui.chosen && !ui.view && !(entry() && entry().at)) { openDoc(last.id); toast(`已接著你 ${clock(last.at)} 改的${name(last.id)}`); }
  else toast(`${name(last.id)}有你 ${clock(last.at)} 改的內容`, '打開', () => PICK.doc(last.id));
}

/* ---------- 輸出 ---------- */
const fileName = () => { const {doc} = entry(); return ([doc.title, doc.headline].filter(Boolean).join(' ') || '豆單').replace(/[\\/:*?"<>|\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); };
async function ready() {
  let out = null; for (let i = 0; i < 5 && !out; i++) out = await render(); if (!out) throw new Error('排版還沒完成，請再按一次');
  const pics = [...new Set(out.pages.flatMap(p => p.ops.filter(o => o.t === 'I').map(o => o.src)))]; for (const s of pics) try { await loadImage(s); } catch { throw new Error('Logo 或插畫沒有載入，請檢查網路後再試'); }
  return out;
}
async function output(kind) {
  if (ui.busy) return; ui.busy = kind; if (ui.made) ui.made.urls.forEach(u => URL.revokeObjectURL(u)); ui.made = null; draw();
  try {
    const out = await ready(), name = fileName(); await new Promise(r => setTimeout(r, 30)); let files, note;
    if (kind === 'pdf') { const {toPDF} = await import('./pdf.js?v=20270101d'), r = await toPDF(out.pages, out.type, {title: name, long: out.long}); files = [new File([r.blob], name + '.pdf', {type: 'application/pdf'})]; note = `${out.long ? '長圖' : 'A4'}，${out.pages.length} 頁${r.vector ? '' : '，300 dpi'}`; }
    else {
      files = []; let w, h;
      for (let i = 0; i < out.pages.length; i++) { const p = out.pages[i], z = out.long ? Math.min(2, Math.sqrt(15.5e6 / (p.w * p.h)), 16000 / p.h) : 2480 / 2100, c = await toCanvas(p, z); w = c.width; h = c.height; files.push(new File([await pngOf(c)], `${name}${out.pages.length > 1 ? ` ${i + 1}` : ''}.png`, {type: 'image/png'})); c.width = c.height = 0; }
      note = `${w} × ${h} 像素`;
    }
    ui.made = {kind, files, note, urls: files.map(f => URL.createObjectURL(f))}; record(kind);
  } catch (e) { console.error(e); toast(e.message || '製作失敗，請再試一次'); }
  ui.busy = ''; if (ui.tab === 'done') { draw(); const r = $('#result'); if (r) r.scrollIntoView({block: 'start', behavior: 'smooth'}); }
}
async function print() {
  try { const out = await ready(); $('#print').innerHTML = out.pages.map(p => `<div class="sheet">${toSVG(p, {hits: false})}</div>`).join(''); const t = document.title; document.title = fileName(); await new Promise(r => setTimeout(r, 120)); window.print(); document.title = t; record('print'); }
  catch (e) { toast(e.message); }
}

/* ---------- 豆單紀錄 ---------- */
// 自動留一份：豆單的內容、版型、縮圖，還有自己上傳的 Logo。做不出縮圖也照存
async function record(kind, site, from = entry()) {
  const e = JSON.parse(snap(from)), to = target(e), u = uploads[e.st.logo];
  try {
    await keep(kind, {
      fp: fingerprint(e), site, meta: {title: e.doc.title, headline: e.doc.headline, region: to.region, cat: to.cat, count: e.doc.items.filter(i => i.type !== 'section' && i.on).length},
      make: async () => ({thumb: await thumbnail(e).catch(() => ''), sheet: {doc: e.doc, st: e.st, logo: u ? {name: u.name, data: await dataURL(await smaller(u.blob))} : null}})
    });
  } catch (err) { console.error(err); }
}
async function thumbnail(e) {
  const {pages: [page]} = await compose(e), z = 320 / page.w, c = await toCanvas(page, z), [o, x] = canvasOf(320, Math.min(c.height, 453)); x.drawImage(c, 0, 0);
  for (const q of [.72, .5]) { const s = o.toDataURL('image/jpeg', q); if (s.length < 86000) return s; } return '';
}
// 自己上傳的 Logo 存一份夠印的大小就好
async function smaller(blob) { if (blob.size < 700000) return blob; const im = await createImageBitmap(blob), z = Math.min(1, 800 / Math.max(im.width, im.height)), [c, x] = canvasOf(Math.round(im.width * z), Math.round(im.height * z)); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); return pngOf(c); }
// 更新官網時一起放上去的豆單：可以下載的 PDF；withPics 的話還有圖片，一頁一張，給 LINE 自動回覆用（LINE 一次最多回五則）
async function siteSheet(e, withPics) {
  const {pages, type} = await compose({doc: e.doc, st: {...e.st, format: 'a4'}}), {toPDF} = await import('./pdf.js?v=20270101d'), pics = [];
  if (withPics) try { for (const p of pages.slice(0, 5)) pics.push(await picOf(p)); } catch (err) { console.error(err); pics.length = 0; }
  return {pdf: (await toPDF(pages, type, {title: fileName()})).blob, pics};
}
// LINE 的圖片要 1 MB 以內。1500 像素寬，在手機上點開放大，字還是清楚的
async function picOf(page) {
  const c = await toCanvas(page, 1500 / page.w), jpg = q => new Promise(ok => c.toBlob(ok, 'image/jpeg', q));
  try { for (const q of [.9, .8, .7, .55]) { const b = await jpg(q); if (b && b.size < 1e6) return b; } throw new Error('豆單圖片做不出來'); } finally { c.width = c.height = 0; }
}
// 更新到官網：確認畫面和寫入在 publish.js
function publish() {
  if (!entry()) return; const id = store.cur, e = JSON.parse(snap(entry())), fp = fingerprint(e);
  startPublish({entry: e, fp, sheet: withPics => siteSheet(e, withPics), pictures: pictureOf, onDone({region, cat, catalog, ids, left}) {
    const m = DOCS.find(d => d.id === id), now = store.docs[id]; catalogs[region] = catalog;
    if (now) { for (const i of now.doc.items) { if (ids.has(i.id)) { i.ref = ids.get(i.id); const sent = e.doc.items.find(x => x.id === i.id); if (sent && i.pic === sent.pic) delete i.pic; } } if (m.cat === cat && m.region === region) { now.doc.left = left; level(now.doc, stampOf(beansFrom(catalog, cat), catalog)); } ui.news[id] = false; touch(id); }
    record('site', {region, cat}, now || e); if (store.cur === id) { ui.site = null; draw(); checkSite(); }
  }});
}

const save = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); };
const dataURL = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
async function draft() {
  const e = entry(), u = uploads[e.st.logo], o = {app: 'duras-menu', v: 1, entry: sheetOf(e)}; if (u) o.logo = {name: u.name, cut: u.cut, raw: await dataURL(u.raw)};
  const name = fileName() + ' 草稿.json', f = new File([JSON.stringify(o)], name, {type: 'application/json'}); if (narrow.matches && canShare([f])) { try { await navigator.share({files: [f]}); return; } catch (x) { if (x.name === 'AbortError') return; } } save(f, name);
}
// 換掉之前，做到一半、還沒留過紀錄的先存一份；跟官網一樣的不用存
async function rescue(old) { try { const to = target(old), {catalog} = await siteData(to.region); if (!compare(old, catalog, to).changes.length) return; } catch { /* 讀不到官網就照存 */ } await record('draft', null, old); }
// 放進對應的那一份來編輯；原本做到一半的可以復原，也先留一份在紀錄裡。was 清掉：特地打開的舊豆單，不自動換成官網最新的。logo：{name, raw 或 data, cut}
async function putIn({doc, st, logo}) {
  const d = cleanDoc(doc), pic = async u => { if (!/^data:image\/[\w.+-]+;base64,/.test(u)) throw 0; return (await fetch(u)).blob(); }, s = {...st};
  if (logo && !(uploads[s.logo] && logo.data)) { const raw = await pic(logo.raw || logo.data), rec = {id: 'up-' + uid(), name: str(logo.name, 24), raw, ...await trimLogo(raw, !!logo.cut)}; holdLogo(rec); s.logo = rec.id; s.logoCut = rec.cut; try { await idb('readwrite', x => x.put(rec)); } catch { /* 只影響下次開啟 */ } }
  const old = store.docs[d.id]; d.was = ''; if (old) await rescue(old);
  if (old) (past[d.id] ||= []).push(snap(old)); future[d.id] = []; swap(d.id, {doc: d, st: cleanStyle(s, d.region)}); ui.tab = 'content'; await openDoc(d.id); return !!old;
}
async function openDraft(file) {
  try { const o = JSON.parse(await file.text()); if (o.app !== 'duras-menu') throw 0; const old = await putIn({...o.entry, logo: o.logo}); toast('已打開草稿', old ? '復原' : '', undo); } catch { toast('這不是豆單草稿檔'); }
}

/* ---------- 操作 ---------- */
const itemOf = id => entry().doc.items.find(i => i.id === id);
const tidyPrice = v => v.normalize('NFKC').replace(/^\s*(?:NT\$|US\$|[¥$])\s*/i, '').trim();
function apply({doc, st}, path, v) {
  const [a, b, c, d] = path.split('.');
  if (a === 'doc') doc[b] = v; else if (a === 'col') doc.columns[+b] = v; else if (a === 'mix') { const m = mixOf(st); if (b === 'size') delete m.scale; if (+v === 1) delete m[b]; else m[b] = +v; } else if (a === 'st') st[b] = +v;
  else if (a === 'extra') { const x = doc.extras.find(e => e.id === b); if (x) x[c] = c === 'price' ? tidyPrice(v) : v; }
  else if (a === 'item') { const i = doc.items.find(e => e.id === b); if (i) { if (c === 'price') i.prices[+d] = tidyPrice(v); else i[c] = v; } }
}
panel.addEventListener('input', e => {
  const t = e.target; if (t.id === 'paste') { ui.view.text = t.value; clearTimeout(later); later = setTimeout(() => { const r = parseMenu(t.value), n = r.items.length; $('#found').innerHTML = t.value.trim() ? found(r, n, [r.headline && '標題', r.extras.length && `${r.extras.length} 項耳掛`, r.ship && '免運條件'].filter(Boolean)) : ''; }, 160); return; }
  if (t.dataset.alt) { e.stopPropagation(); readAltitude(t); return; }
  const k = t.dataset.set; if (!k) return; markPicks(t);
  remember(k); apply(entry(), k, t.value); touch(); tools(); if (t.type === 'range') t.nextElementSibling.value = Math.round(t.value * 100) + '%'; if (k.endsWith('.name') && $('#view-title')) $('#view-title').textContent = t.value || '未命名'; renderSoon(); siteSoon();
});
panel.addEventListener('change', e => {
  const t = e.target; if (t.id === 'logo-file' && t.files[0]) addLogo(t.files[0]); else if (t.id === 'draft-file' && t.files[0]) openDraft(t.files[0]); t.type === 'file' && (t.value = '');
  // 字的大小：只換下面的按鈕，拉桿不重畫，用鍵盤調才不會中斷
  if ((t.dataset.set || '').startsWith('mix.')) { const next = document.createElement('div'); next.innerHTML = sizes(); $('[data-sec=size] .btns', panel).replaceWith($('.btns', next)); }
});
const PICK = {
  doc: v => { ui.chosen = true; openDoc(v); }, tab: v => go(v), part: v => { ui.part = v; draw(); },
  region: v => change('region', ({doc, st}) => { const cn = v === 'cn'; if (doc.region === v) return; if (doc.title === (cn ? '獨樂思' : '龙津壕')) doc.title = cn ? '龙津壕' : '獨樂思'; if (doc.headline === (cn ? '精品咖啡豆單' : '精品咖啡豆单')) doc.headline = cn ? '精品咖啡豆单' : '精品咖啡豆單'; if (st.logo === (cn ? 'plaque-duras' : 'plaque-ljh')) st.logo = cn ? 'plaque-ljh' : 'plaque-duras'; Object.assign(doc, {region: v, currency: cn ? '¥' : 'NT$', qr: cn ? 'wechat' : 'line', qrLabel: QR[cn ? 'wechat' : 'line'].label[v]}); }),
  template: v => change('template', e => { e.st.template = v; }), format: v => change('format', e => { e.st.format = v; }), palette: v => change('palette', e => { mixOf(e.st).palette = v; }), paper: v => change('paper', e => { mixOf(e.st).paper = v; }),
  logo: v => change('logo', e => { e.st.logo = v; if (uploads[v]) e.st.logoCut = uploads[v].cut; }), ink: v => change('ink', e => { e.st.logoColor = v; }), form: v => change('form', e => { e.st.logoForm = v === logoCard(e.st, e.st.logo, '', uploads).form ? '' : v; }), title: v => change('title', e => { mixOf(e.st).title = v; }), body: v => change('body', e => { mixOf(e.st).body = v; }), latin: v => change('latin', e => { mixOf(e.st).latin = v; }),
  fonts: v => change('fonts', e => { const [title, body, latin] = v.split('.'); Object.assign(mixOf(e.st), {title, body, latin}); }), currency: v => change('currency', e => { e.doc.currency = v; }), show: v => change('show', e => { e.st.show[v] = e.st.show[v] === false; }),
  qr: v => change('qr', ({doc}) => { doc.qr = v; doc.qrLabel = QR[v].label[doc.region]; }), art: v => change('art', () => { itemOf(ui.view.id).art = v; })
};
const ACT = {
  undo, redo, back, publish, line: () => openLine(), png: () => output('png'), pdf: () => output('pdf'), print, draft, reply: () => turnReply(), 'reply-back': () => turnReply(true), login: () => openAccount(), outside: () => openOutside(),
  records: () => openRecords({undo, open: async sheet => { try { await putIn(sheet); return true; } catch (err) { console.error(err); return false; } }}),
  async later() { await record('draft'); toast(me() && me().keeps ? '存好了，在別台裝置登入也看得到' : '存在這台裝置了，登入後會存到後台'); },
  bring() { ui.keep = spot(); ui.view = {name: 'bring'}; draw(); setSpot(0); },
  'bring-one'(b) { const {doc} = entry(), m = DOCS.find(d => d.id === doc.id), p = resting().find(x => x.id === b.dataset.id); if (!p) return; change('bring', e => e.doc.items.push(itemFrom(p, e.doc, m.cat))); toast(`「${p.name}」加到豆單最後面了`, '復原', undo); },
  picture() { const i = itemOf(ui.view.id), {doc} = entry(); openPictures(i, pictureNow(i, productOf(i, doc), doc.region), value => change('picture', () => { itemOf(i.id).pic = value; })); },
  reset: () => fromSite(true), sync: () => fromSite(false),
  fold() { store.fold = !store.fold; persist(); draw(); fit(); }, item: b => openItem(b.dataset.id), step(b) { const l = entry().doc.items, n = l.findIndex(i => i.id === ui.view.id) + +b.dataset.n; if (l[n]) { ui.view.id = l[n].id; draw(); setSpot(0); } },
  'sync-skip'() { const id = store.cur; docFromSite(id).then(d => { if (store.cur !== id) return; entry().doc.stamp = d.stamp; ui.news[id] = false; touch(); draw(); paintSite(); }).catch(() => {}); },
  show: b => change('show-item', () => { const i = itemOf(b.dataset.id); i.on = !i.on; }),
  add() { const i = newItem(); change('add', e => e.doc.items.push(i)); openItem(i.id); const f = $('[data-set$=".name"]', panel); if (f) f.focus(); },
  'add-sec'() { const i = newSection('新的分類'); change('add', e => e.doc.items.push(i)); openItem(i.id); const f = $('[data-set$=".name"]', panel); if (f) { f.focus(); f.select(); } },
  move: b => change('move', ({doc}) => { const l = doc.items, n = l.findIndex(i => i.id === ui.view.id), m = n + +b.dataset.n; if (l[m]) [l[n], l[m]] = [l[m], l[n]]; }),
  copy() { const src = itemOf(ui.view.id), {ref: _, pic: __, ...same} = JSON.parse(JSON.stringify(src)), i = {...same, id: uid()}; change('copy', ({doc}) => doc.items.splice(doc.items.indexOf(src) + 1, 0, i)); openItem(i.id); toast('已複製，正在編輯新的這一份'); },
  del() { const i = itemOf(ui.view.id); change('del', ({doc}) => { doc.items = doc.items.filter(x => x !== i); ui.view = null; }); setSpot(ui.keep); toast(`已刪除 ${i.name || '品項'}`, '復原', undo); },
  'add-col': () => change('col', ({doc}) => { doc.columns.push(['半磅', '一磅', '耳掛'].find(x => !doc.columns.includes(x)) || ''); }),
  'del-col': b => { const n = +b.dataset.n; change('col', ({doc}) => { doc.columns.splice(n, 1); for (const i of doc.items) if (i.prices) { i.prices.splice(n, 1); i.prices.push(''); } }); toast('已刪除價格欄', '復原', undo); },
  'add-extra'() { change('extra', ({doc}) => doc.extras.push({id: uid(), name: '', spec: '', price: ''})); const f = $$('[data-set^="extra."][data-set$=".name"]', panel).pop(); if (f) f.focus(); },
  'del-extra': b => { change('extra', ({doc}) => { doc.extras = doc.extras.filter(x => x.id !== b.dataset.id); }); toast('已刪除', '復原', undo); },
  paste() { ui.keep = spot(); ui.view = {name: 'paste', text: ''}; draw(); setSpot(0); },
  import: () => take(true), 'import-add': () => take(false),
  base: () => { change('base', e => { delete e.st.by[e.st.template]; }); toast('已恢復建議搭配', '復原', undo); },
  'size-base': () => { change('size-base', e => { const m = mixOf(e.st); delete m.size; delete m.scale; delete m.titleScale; }); toast('回到自動排好的大小', '復原', undo); },
  largest() {
    const {doc, st} = entry(), v = largest(typeFor(doc, resolveStyle(st)), doc, st, uploads); if (v <= 1) return toast('已經是不加頁的最大了');
    change('largest', e => { const m = mixOf(e.st); delete m.scale; m.size = v; }); toast(`內文放大到 ${Math.round(v * 100)}%`, '復原', undo);
  },
  recut(b) { const {st} = entry(), {cut} = uploads[b.dataset.id]; st.logoCut ??= cut; change('recut', e => { e.st.logoCut = !e.st.logoCut; }); },
  // 每一份用到它的豆單都換回預設的，不然登入後又會從後台拿回來
  'del-logo'(b) {
    const id = b.dataset.id, u = uploads[id], users = Object.keys(store.docs).filter(k => store.docs[k].st.logo === id), use = logo => { for (const k of users) { const e = store.docs[k]; if (e) { e.st.logo = logo || freshStyle(e.doc.region).logo; touch(k); } } draw(); render(); };
    delete uploads[id]; idb('readwrite', s => s.delete(id)).catch(() => {}); use(''); toast('已刪除 Logo', '復原', () => { uploads[id] = u; idb('readwrite', s => s.put({id, name: u.name, raw: u.raw, blob: u.blob, w: u.w, h: u.h, can: u.can, cut: u.cut})).catch(() => {}); use(id); });
  },
  async share(b) {
    const now = Date.now(), all = ui.made.files; if (now - (ui.sharedAt || 0) < 800) return; ui.sharedAt = now;
    try { await navigator.share({files: b && b.dataset.n ? [all[+b.dataset.n]] : all}); } catch (e) { if (e.name === 'NotAllowedError') toast('點一下圖片，就能存到相簿'); else if (e.name !== 'AbortError') toast('無法開啟分享，請改按「下載」'); }
  },
  zoom: () => openZoom(), 'zoom-close': () => $('#zoom').close(), 'zoom-in': () => zoomTo(1), 'zoom-out': () => zoomTo(-1)
};
function take(replace) {
  const r = parseMenu(ui.view.text); if (!r.items.length) return;
  change('import', ({doc}) => {
    if (!replace) { doc.items.push(...r.items); return; }
    doc.items = r.items; const names = Array.from({length: r.cols}, (_, i) => r.names[i] || (i === 0 && r.cols === 1 ? doc.columns[0] : '') || doc.columns[i] || ''); doc.columns = names; if (r.extras.length) doc.extras = r.extras;
    if (r.headline) { doc.headline = r.headline; if (r.title) doc.title = r.title; if (r.tagline) doc.tagline = r.tagline; } if (r.ship) doc.note = `${doc.region === 'cn' ? '满' : '滿'} ${doc.currency}${Number(r.ship.amount).toLocaleString('en-US')} ${doc.region === 'cn' ? '免运' : '免運'}`; ui.view = null;
  });
  ui.view = null; draw(); setSpot(0); toast(`已匯入 ${r.items.length} 款`, '復原', undo);
}
const LEVELS = [1, 1.5, 2.2, 3.2];
function zoomTo(d) { const b = $('#zoom-body'), n = Math.max(0, Math.min(LEVELS.length - 1, LEVELS.indexOf(ui.zoom) + d)), cx = (b.scrollLeft + b.clientWidth / 2) / b.scrollWidth, cy = (b.scrollTop + b.clientHeight / 2) / b.scrollHeight; ui.zoom = LEVELS[n]; b.style.setProperty('--z', ui.zoom); $('[data-act=zoom-out]').disabled = !n; $('[data-act=zoom-in]').disabled = n === LEVELS.length - 1; b.scrollLeft = cx * b.scrollWidth - b.clientWidth / 2; b.scrollTop = cy * b.scrollHeight - b.clientHeight / 2; }
function openZoom() { if (!last) return; const b = $('#zoom-body'); ui.zoom = 1; b.classList.toggle('is-dark', last.dark); fill(b, 'zoom-page', last.pages); $('#zoom').showModal(); zoomTo(0); b.scrollTop = b.scrollLeft = 0; }

document.addEventListener('click', e => {
  const fill = e.target.closest('[data-fill]'); if (fill) return fillPick(fill);
  const b = e.target.closest('[data-act],[data-pick],[data-tab]');
  if (b && !b.disabled) { if (b.dataset.tab) return go(b.dataset.tab); if (b.dataset.pick) { const p = b.dataset.pick, n = p.indexOf(':'); return PICK[p.slice(0, n)](p.slice(n + 1)); } return ACT[b.dataset.act] && ACT[b.dataset.act](b); }
  const g = e.target.closest('[data-hit]'), zoomed = e.target.closest('#zoom-body');
  if (zoomed && g) { $('#zoom').close(); openHit(g.dataset.hit); } else if (e.target.closest('.page')) { if (narrow.matches) openZoom(); else if (g) openHit(g.dataset.hit); }
});
addEventListener('keydown', e => { if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || e.target.matches('input:not([type=range]),textarea')) return; e.preventDefault(); e.shiftKey ? redo() : undo(); });
$('#zoom').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });

// 手機打字時讓預覽回到原位，鍵盤上方才有空間；內容高度不變，畫面不會跳
const isText = t => t && t.matches && t.matches('input[type=text],input[type=url],textarea');
panel.addEventListener('focusin', e => { if (narrow.matches && isText(e.target)) document.body.classList.add('typing'); });
panel.addEventListener('focusout', () => setTimeout(() => { if (!isText(document.activeElement)) document.body.classList.remove('typing'); }, 150));
panel.addEventListener('focusout', () => setTimeout(lateDraw, 400));
panel.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.isComposing && e.target.matches('.field input')) { e.preventDefault(); const l = $$('.field input:not([type=hidden])', panel), n = l[l.indexOf(e.target) + 1]; if (n) n.focus(); else e.target.blur(); return; }
  if (e.key === 'Enter' && e.target.matches('.prices input')) { const l = $$('.prices input', panel), n = l[l.indexOf(e.target) + 1]; e.preventDefault(); if (n) n.focus(); else e.target.blur(); }
  const g = e.target.closest('[data-grip]'); if (g && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); const id = g.closest('li').dataset.id, d = e.key === 'ArrowUp' ? -1 : 1; change('sort', ({doc}) => { const l = doc.items, n = l.findIndex(i => i.id === id); if (l[n + d]) [l[n], l[n + d]] = [l[n + d], l[n]]; }); const n = $(`[data-id="${id}"] [data-grip]`, panel); if (n) n.focus(); }
});
// 點進價格就全選，直接打新的。不能在 focusin 當下就選：Safari 放開手指時會取消選取，新舊數字會接在一起。
// 手機慢半拍、還沒選到就開始打時，第一個按鍵先補選；開始打之後就不再選，才不會把剛打的數字蓋掉
let fresh = null; const selectFresh = el => { if (fresh === el && document.activeElement === el) el.select(); };
panel.addEventListener('focusin', e => { const el = e.target; if (!el.matches('.prices input')) return; fresh = el; setTimeout(() => selectFresh(el), 0); });
panel.addEventListener('pointerdown', e => { if (e.target === document.activeElement) fresh = null; }, true);      // 再點一次是要移動游標
panel.addEventListener('keydown', e => { if (e.target !== fresh || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key.length === 1 || e.key === 'Unidentified' || e.keyCode === 229) selectFresh(e.target); fresh = null; }, true);
panel.addEventListener('input', () => { fresh = null; }, true);

/* 拖曳排序：把手一碰就能拖；手機也可以長按整列再拖 */
let dragging = false, held = false;
panel.addEventListener('pointerdown', e => {
  held = false; if (e.button || dragging) return;
  const grip = e.target.closest('[data-grip]'); if (grip) { e.preventDefault(); startDrag(e, grip.closest('li'), grip); return; }
  const li = e.pointerType !== 'mouse' && e.isPrimary && e.target.closest('.bean'); if (!li || !li.dataset.id || e.target.closest('.prices,.eye')) return;
  const el = e.target, stop = () => { clearTimeout(timer); el.removeEventListener('pointermove', far); el.removeEventListener('pointerup', stop); el.removeEventListener('pointercancel', stop); };
  const far = ev => { if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 8) stop(); };      // 手指在動：是要捲動
  const timer = setTimeout(() => { stop(); if (!li.isConnected) return; held = true; if (navigator.vibrate) navigator.vibrate(12); startDrag(e, li, el); }, 350);
  el.addEventListener('pointermove', far); el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', stop);
});
panel.addEventListener('click', e => { if (held) { held = false; e.preventDefault(); e.stopPropagation(); } }, true);      // 長按放開不算點
function startDrag(e, li, grip) {
  dragging = true;
  const ul = $('#beans'), all = $$('.bean', ul), from = all.indexOf(li), base = spot(), rects = all.map(n => { const r = n.getBoundingClientRect(); return {top: r.top, h: r.height}; }), H = rects[from].h; let to = from, y = e.clientY, y0 = e.clientY, raf = 0, moved = false;
  try { grip.setPointerCapture(e.pointerId); } catch { /* 舊瀏覽器 */ }
  const place = () => { const dy = y - y0 + spot() - base; if (Math.abs(dy) > 3) moved = true; li.style.transform = `translateY(${dy}px)`; const mid = rects[from].top + H / 2 + dy; to = from; all.forEach((n, i) => { if (i < from && mid < rects[i].top + rects[i].h / 2) to = Math.min(to, i); if (i > from && mid > rects[i].top + rects[i].h / 2) to = Math.max(to, i); }); all.forEach((n, i) => { if (n !== li) n.style.transform = i >= to && i < from ? `translateY(${H}px)` : i <= to && i > from ? `translateY(${-H}px)` : ''; }); };
  const tick = () => { const top = narrow.matches ? stage.getBoundingClientRect().bottom : panel.getBoundingClientRect().top, bottom = narrow.matches ? innerHeight - 70 : panel.getBoundingClientRect().bottom, v = y < top + 56 ? -(top + 56 - y) / 5 : y > bottom - 56 ? (y - bottom + 56) / 5 : 0; if (v) { setSpot(spot() + Math.max(-14, Math.min(14, v))); place(); } raf = requestAnimationFrame(tick); };
  const move = ev => { y = ev.clientY; place(); };
  const end = ev => { dragging = false; cancelAnimationFrame(raf); grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end); li.classList.remove('drag'); ul.classList.remove('sorting'); all.forEach(n => { n.style.transform = ''; }); if (ev.type !== 'pointerup' || !moved || to === from) return; const id = li.dataset.id, next = all.map(n => n.dataset.id).filter(k => k !== id)[to]; change('sort', ({doc: {items: l}}) => { const n = l.findIndex(i => i.id === id); if (n < 0) return; const [x] = l.splice(n, 1), k = l.findIndex(i => i.id === next); l.splice(k < 0 ? l.length : k, 0, x); }); };
  li.classList.add('drag'); ul.classList.add('sorting'); grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end); raf = requestAnimationFrame(tick);
}

/* 手機長按 */
// Android 的長按選單要用這裡擋（iPhone 由 CSS 處理）；輸入欄位和成品圖片照常
document.addEventListener('contextmenu', e => { const touch = e.pointerType ? e.pointerType !== 'mouse' : coarse.matches; if (touch && !e.target.closest('input,textarea,.shots,.hold')) e.preventDefault(); });
// 長按成品圖也當成要存圖
let pressAt = 0;
panel.addEventListener('pointerdown', e => { if (e.target.closest('.shot')) pressAt = performance.now(); });
panel.addEventListener('pointerup', e => { const b = e.target.closest('.shot'); if (b && e.pointerType !== 'mouse' && performance.now() - pressAt > 450) { held = true; ACT.share(b); } });

narrow.addEventListener('change', () => { document.body.classList.toggle('desk', !narrow.matches); fit(); }); document.body.classList.toggle('desk', !narrow.matches);
$('#print').addEventListener('click', e => e.stopPropagation()); addEventListener('afterprint', () => { $('#print').textContent = ''; });
onLine(() => { const c = $('[data-live=linemenu]', panel); if (!c) return; const f = document.activeElement, act = c.contains(f) && f.dataset.act; if (c.contains(f) && f.id === 'line-try') return; c.innerHTML = lineCard(); const b = act && $(`[data-act="${act}"]`, c); if (b) b.focus({preventScroll: true}); });
onChange(() => { if (entry() && (ui.tab === 'done' || (IN_APP && ui.tab === 'content')) && !ui.view) calmDraw(); });
const opened = Promise.allSettled([loadLogos(), loadPhotos()]).then(() => openDoc(store.cur));
opened.then(() => inherit(doc => record('draft', null, {doc, st: freshStyle(doc.region)}))).then(n => { if (n) toast('以前還沒發布的修改，已經放進豆單紀錄', '打開', ACT.records, 15000); }).catch(console.error);
let sorted = null;
startWork({
  all: () => new Map(Object.entries(store.docs).map(([id, e]) => [id, {sheet: sheetOf(e), at: e.at || 0, mark: e.mark}])),
  // 以前存的沒有記修改時間：跟官網一模一樣的當作沒動過，其他都當作改過
  ready: () => sorted ||= opened.then(async () => { for (const id of Object.keys(store.docs)) { try { tidyUp(id); } catch { delete store.docs[id]; continue; } const e = store.docs[id]; if (e.at === undefined) { const now = await atSite(id).catch(() => null); e.at ??= now && fingerprint(e) === fingerprint(now) && !e.doc.items.some(i => i.pic) ? 0 : 1; } } }),
  clean, flush, busy: () => dragging, show: showWork, site: async id => id === 'blank' ? null : atSite(id), lost: (id, sheet) => record('draft', null, sheet),
  mark(id, mark) { if (store.docs[id]) { store.docs[id].mark = mark; persist(id); } }, put(id, sheet, at, mark) { adopt(id, sheet, {at, mark}); persist(id); },
  needs: ({doc, st}) => [...new Set([...(/^up-/.test(st.logo) ? [st.logo] : []), ...doc.items.filter(i => /^photo:/.test(i.pic)).map(i => 'ph-' + i.pic.slice(6))])],
  has: file => file.startsWith('ph-') ? !!pictureOf('photo:' + file.slice(3)) : !!uploads[file],
  async pack(file) { const u = uploads[file], b = u ? await smaller(u.raw) : pictureOf('photo:' + file.slice(3)).blob, url = await dataURL(b); return {kind: u ? 'logo' : 'photo', name: u ? u.name : '', cut: !!u && u.cut, type: b.type || 'image/png', data: url.slice(url.indexOf(',') + 1)}; },
  async hold(file, {kind, name, cut, type, data}) {
    const raw = await (await fetch(`data:${type};base64,${data}`)).blob(); if (kind === 'photo') { await addPhoto(raw, file.slice(3)); return; }
    const rec = {id: file, name, raw, ...await trimLogo(raw, cut)}; holdLogo(rec); try { await idb('readwrite', s => s.put(rec)); } catch { /* 只影響下次開啟 */ } if (entry() && entry().st.logo === file) render();
  }
});
startAccount({publish: () => opened.then(publish)});
