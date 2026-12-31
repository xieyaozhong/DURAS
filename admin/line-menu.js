// LINE 圖文選單的畫面：把台灣站的豆單畫成 LINE 聊天室下方那塊選單，一份豆單一個分頁，內容跟官網同一份資料。
// 這裡只負責排版和算出哪裡可以點，連線在 line.js；真正掛到 LINE 上的是 cloudflare/line-desk.js。
// 2500 × 1686 是 LINE 的大型選單，手機上大約縮成 390 × 263，所以最小的字也要 60 以上才看得清楚。
import {Type, Page, bean} from './engine.js?v=20270101c';
import {facesFor, ensure} from './fonts.js?v=20270101c';
import {PALETTES, DOCS, docFrom} from './data.js?v=20270101c';
import {CATS, SELLS} from './sync.js?v=20270101c';

export const SIZE = {w: 2500, h: 1686}, HELLO = '您好，我想詢問：';                     // HELLO：按「詢問訂購」時先替客人打好的開頭，要跟 cloudflare/line-desk.js 一樣
const LOOK = 1;                                                            // 版面改了就加一，後台才會知道 LINE 上的是舊版面
const W = SIZE.w, H = SIZE.h, TAB = 216, FOOT = 216, HEAD = 146, NOTE = 92, SIDE = 92, GUTTER = 132, ROW = {min: 92, max: 138, big: 170};
const C = PALETTES.find(p => p.id === 'wine'), PAPER = '#FFFFFF', DOTS = '#C9B7A6', ON_WINE = '#F3E3D3';
const FACES = facesFor('tw', {title: 'serif', body: 'serif', latin: 'garamond'});

/* ---------- 內容 ---------- */
const money = v => { const s = String(v ?? '').trim(); return !s ? '洽詢' : /^\d[\d,]*(?:\.\d+)?$/.test(s) ? Number(s.replace(/,/g, '')).toLocaleString('en-US', {maximumFractionDigits: 2}) : s; };
const plain = v => String(v || '').replace(/(\S)\s*[*＊]\s*(?=\d)/g, '$1×').trim();                 // 10入*10g → 10入×10g
// 官網目前的資料 → 每個分頁要畫的內容。沒有品項的豆單不做分頁
export function boardsFrom(data) {
  const list = SELLS.tw.map(cat => {
    const doc = docFrom(DOCS.find(d => d.region === 'tw' && d.cat === cat).id, data), many = doc.columns.length > 1, name = CATS[cat].name;
    const rows = doc.items.filter(i => i.on && i.type !== 'section' && i.name).map(i => ({name: i.name, small: [plain(i.tag), i.process].filter(Boolean).join('　'), prices: doc.columns.map((_, n) => money(i.prices[n]))}));
    const more = doc.extras.filter(x => x.name).map(x => ({name: x.name, small: plain(x.spec), prices: [money(x.price)]}));
    return {cat, name, page: CATS[cat].page, head: !doc.headline || doc.headline === name ? HEADS[cat] || name : doc.headline, note: `單位 ${doc.currency}${many ? '' : `／${doc.columns[0]}`}${doc.note ? `　${doc.note}` : ''}`, columns: doc.columns, rows, more};
  }).filter(b => b.rows.length);
  const tabs = list.map(b => b.name);
  for (const b of list) b.fp = sign([LOOK, tabs, b]);
  return list;
}
const HEADS = {roasting: '挑生豆，我們替你烘好'};                                  // 沒有副標題、或跟分頁同名時，改說明這一頁在賣什麼
function sign(v) { const s = JSON.stringify(v); let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return ((b >>> 0) * 4096 + (a >>> 20)).toString(36); }

/* ---------- 排版 ---------- */
const ICONS = {      // 24 × 24 的線條圖示
  chat: 'M4 5h16v11.5h-8.6L7 20v-3.5H4z',
  phone: 'M7.2 3.8l3 .3 1.2 4-2 1.7c1 2 2.6 3.7 4.8 4.8l1.7-2 4 1.2.3 3c0 1.900-1.300 3.200-3.200 3.200C10 20 4 14 4 7c0-1.900 1.300-3.200 3.200-3.200z'
};
// 分頁列、底下三個按鈕和中間整塊都可以點。do：tab 換分頁、page 打開官網、ask 開鍵盤詢問；實際的連結由登入服務組
function frame(list, me) {
  const n = list.length, at = i => Math.round(W * i / n), tabs = n > 1 ? list.map((b, i) => ({x: at(i), y: 0, w: at(i + 1) - at(i), h: TAB, ...(b === me ? {do: 'page', page: b.page} : {do: 'tab', to: b.cat}), label: b.name})) : [];
  const top = n > 1 ? TAB : 0, foot = [{do: 'page', page: me.page, label: '完整豆單與風味', icon: 'bean'}, {do: 'ask', label: '詢問訂購', icon: 'chat'}, {do: 'page', page: 'contact.html', label: '電話與地址', icon: 'phone'}].map((b, i) => ({x: Math.round(W * i / 3), y: H - FOOT, w: Math.round(W * (i + 1) / 3) - Math.round(W * i / 3), h: FOOT, ...b}));
  return {tabs, body: {x: 0, y: top, w: W, h: H - FOOT - top, do: 'page', page: me.page, label: me.head}, foot};
}
function compose(type, list, me) {
  const p = new Page(W, H, PAPER), {tabs, body, foot} = frame(list, me), mid = (s, spec, x, cy, fill, align = 0) => p.text(type.line(s, spec), x, type.mid(cy, spec, '豆'), fill, align);
  // 分頁
  if (tabs.length) p.rect(0, 0, W, TAB, C.accent);
  tabs.forEach((t, i) => {
    const on = t.label === me.name, spec = {f: 'title', b: on, size: 88, ls: .04};
    if (on) p.rect(t.x, 0, t.w, TAB, PAPER); else if (i && tabs[i - 1].label !== me.name) p.line(t.x, 60, t.x, TAB - 60, '#A66E66', 3);
    mid(t.label, spec, t.x + t.w / 2, TAB / 2 + 4, on ? C.accent : ON_WINE, .5); if (on) p.rect(t.x, 0, t.w, 14, C.gold);
  });
  // 標題；單位與運費寫在右邊，價格分好幾欄的寫在最下面
  const x0 = SIDE, x1 = W - SIDE, headY = body.y + HEAD / 2, many = me.columns.length > 1, small = {f: 'body', size: 58}, step = 370;
  const headW = mid(me.head, type.fit(me.head, {f: 'title', b: true, size: 78}, many ? x1 - x0 - step * me.columns.length : 1300), x0, headY, C.accent), says = (x, y, room, align) => { const s = type.fit(me.note, small, room, .75); mid(clip(type, me.note, s, room), s, x, y, C.muted, align); };
  const top = body.y + HEAD, bottom = H - FOOT - (many ? NOTE : 26); p.rect(x0, top, x1 - x0, 5, C.accent);
  if (many) says(x0, bottom + NOTE / 2 - 6, x1 - x0, 0); else says(x1, headY + 6, x1 - x0 - headW - 60, 1);
  // 品項：價格分好幾欄的、只有幾款的排一欄，其他分左右兩欄。放不下的不硬塞，最後一格寫還有幾款
  const all = [...me.rows, ...me.more], few = all.length <= 6, cols = many || few ? 1 : 2, tall = bottom - top - 16, cap = Math.floor(tall / ROW.min) * cols, over = all.length > cap;
  const cells = over ? [...all.slice(0, cap - 1), {name: `還有 ${all.length - cap + 1} 款`, tail: '點開看完整豆單'}] : all, deep = Math.ceil(cells.length / cols), rh = Math.min(few ? ROW.big : ROW.max, tall / deep), size = Math.min(few ? 100 : 84, rh * .7), cw = (x1 - x0 - GUTTER * (cols - 1)) / cols;
  const y0 = top + 16 + Math.min(40, (tall - rh * deep) / 2), priceX = me.columns.map((_, i) => x1 - (me.columns.length - 1 - i) * step);
  if (many) me.columns.forEach((c, i) => mid(c, small, priceX[i], headY + 6, C.muted, 1));
  cells.forEach((it, i) => {
    const row = i % deep, x = x0 + Math.floor(i / deep) * (cw + GUTTER), cy = y0 + (row + .5) * rh, right = x + cw;
    if (!over && me.more.length && i === me.rows.length && row) p.line(x, y0 + row * rh, right, y0 + row * rh, C.line, 4);
    if (it.tail) { const w = mid(it.name, {f: 'body', b: true, size}, x, cy, C.accent); mid(it.tail, {f: 'body', size: Math.max(56, size * .76)}, x + w + size * .5, cy, C.muted); return; }
    const num = {f: 'title', b: true, size: size * 1.02}, prices = it.prices.map(v => type.line(v, /\d/.test(v) ? num : {...num, size: size * .9}));
    const edge = many ? priceX[0] - Math.max(...prices.map(l => l.w)) : right - prices[0].w, room = edge - x - size * .9; let sub = {f: 'body', size: Math.max(56, size * .74)}, name = type.fit(it.name, {f: 'body', b: true, size}, room, .72);
    const gap = size * .34, z = it.small ? (room - gap) / (type.width(it.name, name) + type.width(it.small, sub)) : 1; if (z < 1 && z > .8) { name = {...name, size: name.size * z}; sub = {...sub, size: sub.size * z}; }      // 差一點點就放得下處理法或規格：一起縮小
    const base = type.mid(cy, name, '豆');
    const nw = p.text(type.line(clip(type, it.name, name, room), name), x, base, C.ink); let end = x + nw;
    if (it.small) { const l = type.line(it.small, sub); if (nw + gap + l.w <= room + 1) { p.text(l, end + gap, type.mid(cy + size * .05, sub, '豆'), C.muted); end += gap + l.w; } }
    if (many) prices.forEach((l, n) => p.text(l, priceX[n], type.mid(cy, num), C.accent, 1)); else p.text(prices[0], right, type.mid(cy, num), C.accent, 1);
    const a = end + size * .42, b = edge - size * .36; if (b - a > size * .5) p.line(a, base - size * .04, b, base - size * .04, DOTS, 5, [.01, 17]);
  });
  // 按鈕
  p.rect(0, H - FOOT, W, FOOT, C.tint); p.rect(0, H - FOOT, W, 3, C.line);
  foot.forEach((b, i) => {
    const main = b.do === 'ask', spec = {f: 'title', b: true, size: 76}, l = type.line(b.label, spec), ic = 74, w = ic + 26 + l.w, x = b.x + (b.w - w) / 2, cy = b.y + FOOT / 2, ink = main ? '#FFFFFF' : C.accent;
    if (main) p.rect(b.x, b.y, b.w, FOOT, C.accent);
    if (b.icon === 'bean') p.path(bean(x + ic / 2, cy, ic * .46), ink, null, 0, {even: true}); else p.path(ICONS[b.icon], null, ink, 1.7, {at: [x, cy - ic / 2, ic / 24]});
    p.text(l, x + ic + 26, type.mid(cy, spec, '豆'), ink);
  });
  return {page: p, areas: [...tabs, body, ...foot].map(({icon, ...a}) => a)};
}
// 縮到最小還是放不下的品名：後面用刪節號
function clip(type, s, spec, room) { let out = s; while (out.length > 1 && type.width(out, spec) > room) out = [...out.replace(/…$/, '')].slice(0, -1).join('') + '…'; return out; }

// 每個分頁的排版結果 [{cat, name, fp, count: 幾款, page, areas: 可以點的地方}]。字體載入完才算數，連不上時用裝置內建的字體
export async function layout(data) {
  const list = boardsFrom(data), type = new Type(FACES), make = () => list.map(b => ({cat: b.cat, name: b.name, fp: b.fp, count: b.rows.length, ...compose(type, list, b)}));
  let out = make(); for (let i = 0; i < 4 && await ensure(type, 'tw'); i++) { type.reset(); out = make(); }
  return out;
}
