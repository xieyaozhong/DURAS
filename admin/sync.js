// 豆單 → 官網：判斷這份豆單要更新哪一站、哪一個分類，把它換算成 catalog.js，並列出會改變的地方。
// 這裡只做計算，不碰畫面和網路；讀寫官網在 publish.js。反方向（官網 → 豆單）是 data.js 的 beansFrom，兩邊要能來回不變。
import {toSimple, countScript} from '../shared/han.js?v=20270101d';

export const SITES = {tw: '台灣站', cn: '大陸站'}, CASH = {tw: 'NT$', cn: '¥'};
export const CATS = {
  roasted: {name: '精品熟豆', key: 'roasted', page: 'coffee.html'},
  roasting: {name: '生豆代烘', key: 'roasting', page: 'roasting.html'},
  green: {name: '到港生豆', key: 'green', page: 'coffee.html?category=green'}
};
export const SELLS = {tw: ['roasted', 'roasting', 'green'], cn: ['roasted']};       // 各站有放哪些豆單
export const SAMPLE = {name: '新品項', variety: '品種', process: '處理法', altitude: '海拔', origin: '產地', notes: '風味一、風味二、風味三'};      // 空白豆單的示範文字，沒改掉的不會放上官網

const clone = o => JSON.parse(JSON.stringify(o)), str = v => v == null ? '' : String(v);
const beansOf = doc => doc.items.filter(i => i.type !== 'section');
const yearMonth = s => { const m = /(\d{4})\s*年\s*(\d{1,2})\s*月/.exec(str(s)); return m && +m[2] >= 1 && +m[2] <= 12 ? {y: m[1], m: String(+m[2])} : null; };
const kgOf = s => { const m = /(\d+(?:\.\d+)?)\s*(?:[-–—~～至到]\s*\d+(?:\.\d+)?\s*)?(?:公斤|kg)/i.exec(str(s).normalize('NFKC')); return m ? +m[1] : 0; };

/* ---------- 判斷要更新哪一站、哪一個分類 ---------- */
// home：豆單是從哪一份開始做的（data.js 的 DOCS），只在分不出來時參考。logo：用的是哪一站的 Logo
export function detect(doc, {home = null, logo = ''} = {}) {
  const score = {tw: 0, cn: 0}, why = {tw: [], cn: []}, vote = (r, n, text) => { score[r] += n; if (text && !why[r].includes(text)) why[r].push(text); };
  if (doc.currency === CASH.cn) vote('cn', 3, '人民幣'); else if (doc.currency === CASH.tw) vote('tw', 3, '台幣');
  const {trad, simplified} = countScript([doc.title, doc.headline, doc.tagline, doc.note, ...doc.columns, ...doc.items.flatMap(i => [i.name, i.variety, i.process, i.origin, i.notes, i.tag, i.extra]), ...doc.extras.map(x => x.name)].join(' '));
  if (trad + simplified > 2) { const part = simplified / (trad + simplified); if (part > .7) vote('cn', 3, '簡體字'); else if (part < .3) vote('tw', 3, '繁體字'); }
  const head = [doc.title, doc.tagline, doc.contact].join(' ');
  if (/[龙龍]津壕|L\.?\s?J\.?\s?H\b/i.test(head)) vote('cn', 2, '龙津壕'); if (/[獨独][樂乐]思/.test(head)) vote('tw', 2, '獨樂思');
  if (logo) vote(logo, 1, logo === 'cn' ? '龙津壕' : '獨樂思');
  if (doc.qr === 'wechat') vote('cn', 1, '微信'); else if (doc.qr === 'line') vote('tw', 1, 'LINE');
  if (/厦门|廈門|\+?\s?86[\s-]?1\d\d/.test(doc.contact)) vote('cn', 1, '廈門的聯絡資訊'); if (/[台臺](?:中|北|南|灣|湾)|高雄|新竹|\+?\s?886|(?:^|\D)0\d-\d{4}/.test(doc.contact)) vote('tw', 1, '台灣的聯絡資訊');
  if (home) vote(home.region, .5);
  const region = score.cn > score.tw ? 'cn' : 'tw', other = region === 'cn' ? 'tw' : 'cn', odd = doc.currency === CASH[other];
  return {region, sure: !odd && score[region] - score[other] >= 2, why: why[region], against: why[other], cat: category(doc, home), usd: doc.currency === 'US$'};
}
function category(doc, home) {
  const s = {roasted: .5, roasting: 0, green: 0}, head = [doc.title, doc.headline, doc.tagline].join(' '), kg = doc.columns.filter(kgOf).length;
  if (kg > 1) s.green += 4; if (/生豆/.test(head) && !/代烘/.test(head)) s.green += 3;
  if (/代烘/.test(head)) s.roasting += kg > 1 ? 1 : 3; if (/代烘[費费]/.test(doc.note)) s.roasting += 2; if (doc.columns.length === 1 && /^每?\s*(?:公斤|kg)$/i.test(doc.columns[0].trim())) s.roasting += 2;
  if (/熟豆/.test(head)) s.roasted += 3; if (doc.columns.some(c => /磅|\d\s*(?:g|克)\s*$/i.test(c))) s.roasted += 2;
  if (home && home.cat) s[home.cat] += 1.5;
  return Object.keys(s).reduce((a, b) => s[b] > s[a] ? b : a);
}

/* ---------- 讀豆單上的字 ---------- */
const text = (v, max = 120) => str(v).normalize('NFC').replace(/</g, '＜').replace(/>/g, '＞').replace(/[\u0000-\u001f\u007f\u2028\u2029\s]+/g, ' ').trim().slice(0, max);
const notesOf = v => str(v).split(/[、,，;；\n]+/).map(s => text(s, 60)).filter(Boolean).slice(0, 40);
// 價格：數字；空白或「洽詢」是 null；看不懂是 NaN
export function priceOf(v) {
  const s = str(v).normalize('NFKC').replace(/[,\s]/g, '').replace(/^(?:NT\$|US\$|RMB|[¥$])/i, '').replace(/[元圓圆]$/, '');
  if (!s || /^(?:洽詢|洽询|諮詢|咨询|另洽|時價|时价|[-–—]+)$/.test(s)) return null;
  return /^\d{1,8}(?:\.\d{1,2})?$/.test(s) ? Number(s) : NaN;
}
// 「一磅 150、1 公斤 280」→ 每一種包裝和價格
function moreOffers(extra) {
  return str(extra).split(/[、,，;；\n]+(?!\d{3}\b)/).map(s => text(s, 60)).filter(s => s && !/^(?:NT\$|[¥￥$])?\s*\d[\d,.]*\s*[元圓圆]?$/.test(s)).map(s => { const m = /^(.*?[^\d.,\s¥￥$])\s*(?:NT\$|[¥￥$])?\s*(\d[\d,]*(?:\.\d+)?)\s*[元圓圆]?$/.exec(s); return m ? {weight: m[1].trim(), price: priceOf(m[2])} : {weight: s, price: null}; });
}
const fold = s => toSimple(text(s).normalize('NFKC').toLowerCase()).replace(/[\s・·.．。\-–—_'"“”‘’()（）]/g, '');      // 比對品名：不分繁簡、全半形、空格

/* ---------- 對到官網上的商品 ---------- */
// ref 是帶入豆單時記下的商品編號；沒有的話用品名找，同名的再看處理法和包裝
function pairUp(rows, old) {
  const taken = new Set(), byId = new Map(old.map(p => [p.id, p])), out = new Map();
  for (const r of rows) { const p = r.ref && byId.get(r.ref); if (p && !taken.has(p.id)) { taken.add(p.id); out.set(r, p); } }
  for (const r of rows) if (!out.has(r)) {
    const near = p => (p.hidden ? 0 : 1) + (fold(p.process) === fold(r.process) ? 2 : 0) + (fold(p.weight) === fold(r.weight) ? 1 : 0), list = old.filter(p => !taken.has(p.id) && fold(p.name) === fold(r.name)).sort((a, b) => near(b) - near(a));
    if (list[0]) { taken.add(list[0].id); out.set(r, list[0]); }
  }
  return out;
}

const FIELD = {name: '品名', variety: '品種', process: '處理法', origin: '產地', altitude: '海拔', notes: '風味', weight: '包裝', sourceNumber: '編號', series: '系列'};
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const money = (region, n) => n == null ? '洽詢' : CASH[region] + n.toLocaleString('en-US');
const offersOf = p => p.tiers && p.tiers.length ? p.tiers.map(t => ({weight: `${t.minimumKg} 公斤`, price: t.unitPrice})) : p.variants && p.variants.length ? p.variants : [{weight: p.weight, price: p.price ?? null}];
function priceChange(region, a, b) {
  if (same(a, b)) return ''; const one = a.length === 1 && b.length === 1;
  if (one) return a[0].price === b[0].price ? '' : `${money(region, a[0].price)} 改成 ${money(region, b[0].price)}`;
  const was = new Map(a.map(x => [x.weight, x.price]));
  return b.filter(x => !was.has(x.weight) || was.get(x.weight) !== x.price).map(x => was.has(x.weight) ? `${x.weight} ${money(region, was.get(x.weight))} 改成 ${money(region, x.price)}` : `${x.weight} ${money(region, x.price)}`).concat(a.filter(x => !b.some(y => y.weight === x.weight)).map(x => `拿掉${x.weight}`)).join('、');
}

/* ---------- 每一種豆單的一列 → 商品欄位 ---------- */
// 只有真的不一樣才動，官網原本的寫法（空字串或 null）就會留著
const put = (p, key, value) => { if (str(p[key]) !== str(value)) p[key] = value === '' ? null : value; };
function fill(p, r, cat) {
  const origin = str(p.origin); for (const k of ['name', 'variety', 'process', 'origin', 'altitude']) put(p, k, r[k]);
  if (p.originEn && str(p.origin) !== origin) delete p.originEn;                                   // 卡片上的英文產地會依新的產地自動帶
  if (!same(p.notes, r.notes)) p.notes = r.notes;
  if (cat === 'green') { put(p, 'sourceNumber', r.no); if (!same(p.tiers, r.tiers)) { p.tiers = r.tiers; p.price = (r.tiers.find(t => t.minimumKg === 1) || r.tiers[0] || {unitPrice: null}).unitPrice; } return; }
  if (cat === 'roasting') { if ((p.price ?? null) !== r.price) p.price = r.price; if (str(p.series) !== r.series) { if (r.series) p.series = r.series; else delete p.series; } if (r.out) p.soldOut = true; else delete p.soldOut; return; }
  put(p, 'weight', r.offers[0].weight); if ((p.price ?? null) !== r.offers[0].price) p.price = r.offers[0].price;
  if (r.offers.length > 1) { if (!same(p.variants, r.offers)) p.variants = r.offers; } else delete p.variants;
}
let made = 0;
const newId = (region, cat) => `${region}-${{green: 'green-', roasting: 'roast-', drip: 'drip-'}[cat] || ''}${Date.now().toString(36)}${(made++).toString(36)}`;
function blank(region, cat, month) {
  const id = newId(region, cat);
  if (cat === 'green') return {id, name: '', variety: null, origin: null, process: null, altitude: null, notes: [], price: null, weight: '公斤', tiers: [], series: null, sourceNumber: null, batch: month, currency: 'TWD', taxIncluded: false};
  return {id, name: '', variety: null, process: null, origin: null, altitude: null, weight: cat === 'roasting' ? '公斤' : null, price: null, notes: []};
}

// 把豆單上的每一列讀成商品欄位。asks：要請使用者留意的地方
function readRows(doc, cat, asks) {
  const rows = [], unit = text(doc.columns[0], 30), bad = (i, v) => { asks.push(`「${text(i.name, 30)}」的價格「${text(v, 20)}」看不懂，先當成洽詢`); return null; };
  const price = (i, v) => { const n = priceOf(v); return Number.isNaN(n) ? bad(i, v) : n; };
  for (const row of beansOf(doc)) {
    const i = {...row, ...Object.fromEntries(Object.entries(SAMPLE).filter(([k, v]) => row[k] === v).map(([k]) => [k, '']))};
    const name = text(i.name, 60); if (!name) { asks.push('有一款還沒有品名，不會放到官網'); continue; }
    const r = {ref: i.ref || '', item: row, on: i.on !== false, name, variety: text(i.variety), process: text(i.process), origin: text(i.origin), altitude: text(i.altitude), notes: notesOf(i.notes)};
    if (cat === 'green') { r.weight = '公斤'; r.no = /^\d+$/.test(str(i.no).trim()) ? +i.no : text(i.no, 20); r.tiers = doc.columns.map((c, n) => ({unitPrice: price(i, i.prices[n]), minimumKg: kgOf(c) || [1, 5, 30][n]})).filter(t => t.unitPrice != null).sort((a, b) => a.minimumKg - b.minimumKg); }
    else if (cat === 'roasting') { r.weight = '公斤'; r.price = price(i, i.prices[0]); r.out = !r.on; r.on = true; const m = /^(.*?)\s*[（(]([^（()）]+)[)）]$/.exec(r.origin); r.series = m ? m[2].trim() : ''; if (m) r.origin = m[1]; }
    else {
      const cols = doc.columns.map((c, n) => ({weight: n ? text(c, 30) : text(i.tag, 30) || unit || '半磅', price: price(i, i.prices[n])})), priced = cols.filter(o => o.price != null);
      r.offers = [...(priced.length ? priced : cols.slice(0, 1)), ...moreOffers(i.extra).map(o => Number.isNaN(o.price) ? {...o, price: bad(i, i.extra)} : o)].filter((o, n, l) => o.weight && l.findIndex(x => x.weight === o.weight) === n); r.weight = r.offers[0].weight;
    }
    rows.push(r);
  }
  return rows;
}

/* ---------- 一份豆單更新一個分類 ---------- */
// keep：官網上有、豆單上沒有的，要不要留著（預設下架，資料會保留）
function merge(old, rows, {region, cat, month, keep, changes, gone, icon}) {
  const pairs = pairUp(rows, old), seen = old.filter(p => !p.hidden), shown = [], used = new Set(), word = cat === 'drip' ? '耳掛 ' : '';
  for (const r of rows) {
    const was = pairs.get(r), p = was ? clone(was) : blank(region, cat, month); if (was) used.add(was.id);
    if (!r.on) {
      if (!was) continue; if (was.hidden) { shown.push(p); continue; } gone.push({id: p.id, name: p.name});
      if (keep) shown.push(p); else { shown.push({...p, hidden: true}); changes.push({kind: 'off', name: word + p.name, id: p.id, text: '在豆單上隱藏了'}); } continue;
    }
    if (cat === 'drip') { put(p, 'name', r.name); put(p, 'weight', r.weight); if ((p.price ?? null) !== r.price) p.price = r.price; } else fill(p, r, cat);
    delete p.hidden; shown.push(p); r.id = p.id;
    if (!was) { const art = icon && cat !== 'roasting' && icon(r, cat); if (art) p.icon = art; changes.push({kind: 'add', name: word + p.name, id: p.id, text: offersOf(p).map(o => `${o.weight} ${money(region, o.price)}`).join('、')}); continue; }
    const say = [], cost = priceChange(region, offersOf(was), offersOf(p)), edited = Object.keys(FIELD).filter(k => str(was[k]) !== str(p[k])), stock = !!was.soldOut !== !!p.soldOut;
    if (cost) say.push(cost); if (stock) say.push(p.soldOut ? '標成缺貨' : '恢復供應'); if (edited.length) say.push('改了' + edited.map(k => FIELD[k]).join('、'));
    if (was.hidden) changes.push({kind: 'on', name: word + p.name, id: p.id, text: [offersOf(p).map(o => `${o.weight} ${money(region, o.price)}`).join('、'), ...say.slice(cost ? 1 : 0)].join('，')});
    else if (say.length) changes.push({kind: cost ? 'price' : stock ? 'stock' : 'edit', name: word + p.name, id: p.id, text: say.join('，')});
  }
  const rest = old.filter(p => !used.has(p.id)), extra = [];
  for (const p of rest) { if (p.hidden) { extra.push(p); continue; } gone.push({id: p.id, name: p.name}); if (keep) extra.push(p); else { extra.push({...p, hidden: true}); changes.push({kind: 'off', name: word + p.name, id: p.id, text: '不在這份豆單上'}); } }
  // 看得到的順序沒變時，維持原本的排列，下架的商品也不搬動
  const list = [...shown.filter(p => !p.hidden), ...extra.filter(p => !p.hidden), ...shown.filter(p => p.hidden), ...extra.filter(p => p.hidden)], now = list.filter(p => !p.hidden).map(p => p.id), before = seen.map(p => p.id);
  if (!same(before.filter(id => now.includes(id)), now.filter(id => before.includes(id)))) changes.push({kind: 'order', name: cat === 'drip' ? '耳掛的順序' : '順序', text: '照豆單重新排列'});
  else if (now.every(id => old.some(p => p.id === id && !p.hidden))) { const next = new Map(list.map(p => [p.id, p])); return old.map(p => next.get(p.id)); }
  return list;
}

/* ---------- 標題、標語、分類標題和頁尾的字 ---------- */
// 官網上的豆單照著顯示（各站 app.js 的 beanSheet）。分類標題記在它下面第一款商品的編號上；ids 是豆單的品項 → 商品編號
const phrase = (v, max) => str(v).split('\u3000').map(s => text(s, max)).filter(Boolean).join('\u3000').slice(0, max);
function wordsOf(doc, ids) {
  const parts = []; let name = '';
  for (const i of doc.items) { if (i.type === 'section') { if (i.on !== false) name = phrase(i.name, 40); } else if (name && ids.has(i.id)) { parts.push({at: ids.get(i.id), name}); name = ''; } }
  return {title: phrase(doc.title, 40), headline: phrase(doc.headline, 60), tagline: phrase(doc.tagline, 120), note: phrase(doc.note, 120), parts};
}

const DRIP = /耳[掛挂]|[掛挂]耳|濾掛|滤挂|drip/i;
// 回傳 {catalog, changes, asks, gone, ids, stop}。catalog 是更新後的整份商品資料；gone 是官網上有、豆單上沒有的；
// ids 是豆單的品項 → 商品編號；stop 有字時不能更新，內容是原因
export function plan(doc, now, {region, cat, keep = false, icon = null}) {
  const next = clone(now), changes = [], asks = [], gone = [], ids = new Map(), key = CATS[cat].key, no = stop => ({catalog: next, changes, asks, gone, ids, stop});
  if (!SELLS[region].includes(cat)) return no(`${SITES[region]}沒有${CATS[cat].name}的頁面，這份豆單可以存成圖片或 PDF，但不會更新官網。`);
  if (doc.currency === 'US$') return no('這份豆單是美元報價，官網只有台幣和人民幣，不會更新官網。');
  const rows = readRows(doc, cat, asks); if (!rows.some(r => r.on)) return no('豆單上還沒有品項。');
  const ym = yearMonth(doc.headline) || yearMonth(doc.title) || yearMonth(doc.tagline), month = ym ? `${ym.y}-${ym.m.padStart(2, '0')}` : next.greenArrivalMonth || null;
  next[key] = merge(now[key] || [], rows, {region, cat, month, keep, changes, gone, icon}); for (const r of rows) if (r.id) ids.set(r.item.id, r.id);
  if (cat === 'roasted') {
    // 豆單下方的「耳掛與其他」：耳掛對到官網的耳掛；禮盒之類的只印在豆單上。一項耳掛都沒寫時，官網的耳掛不動
    const drips = [], old = now.dripBags || []; for (const x of doc.extras) { const name = text(x.name, 60), n = priceOf(x.price); if (!name) continue; if (!DRIP.test(name) && !old.some(p => p.id === x.ref || fold(p.name) === fold(name))) { asks.push(`「${name}」只印在豆單上，不會放到官網`); continue; } if (Number.isNaN(n)) asks.push(`「${name}」的價格「${text(x.price, 20)}」看不懂，先當成洽詢`); drips.push({ref: x.ref || '', on: true, name, weight: text(x.spec, 30), price: Number.isNaN(n) ? null : n}); }
    if (drips.length) next.dripBags = merge(old, drips, {region, cat: 'drip', keep: false, changes, gone: [], icon});
  }
  const info = (name, a, b) => changes.push({kind: 'info', name, text: a ? `${a} 改成 ${b}` : b});
  // 標題的年月和價格名稱
  if (ym && cat === 'roasted') { const word = region === 'cn' ? (/(?:展[场場]|批[发發]|零售|[优優]惠|[会會][员員]|[团團][购購]|特)[价價]/.exec(doc.headline) || [''])[0] : '', head = `${ym.y} 年 ${ym.m} 月${region === 'cn' ? '熟豆' + (toSimple(word) || '价目') : '熟豆單'}`; if (head !== str(next.roastedHeading)) { info('本期', str(next.roastedHeading), head); next.roastedHeading = head; } }
  if (ym && cat === 'green') { const head = `${ym.y} 年 ${ym.m} 月到港｜生豆代烘展場價`; if (month !== next.greenArrivalMonth) { info('到港月份', str(next.greenArrivalMonth), month); next.greenArrivalMonth = month; next.greenHeading = head; } }
  // 頁尾的提醒：免運條件、代烘費
  const free = /(?:[满滿]\s*(?:NT\$|[¥￥$])?\s*(\d[\d,]*)\s*元?\s*(?:以上)?\s*免[运運])|(?:(?:NT\$|[¥￥$])?\s*(\d[\d,]*)\s*元?\s*以上\s*免[运運])/i.exec(doc.note), least = free ? priceOf(free[1] || free[2]) : null;
  if (least && cat === 'green' && least !== next.greenShippingThreshold) { info('免運', next.greenShippingThreshold ? money(region, next.greenShippingThreshold) : '', money(region, least)); next.greenShippingThreshold = least; }
  if (least && cat === 'roasted' && next.shipping && least !== next.shipping.threshold) { info('免運', next.shipping.threshold ? money(region, next.shipping.threshold) : '', money(region, least)); next.shipping = {...next.shipping, threshold: least, sourceText: region === 'cn' ? `满 ¥${least.toLocaleString('en-US')} 免运` : `滿 NT$${least.toLocaleString('en-US')} 免運`}; }
  const fee = cat === 'roasting' && /代烘[^\d\n]{0,16}(\d[\d,]*)/.exec(doc.note), amount = fee ? priceOf(fee[1]) : null;
  if (amount != null && next.roastingFee && amount !== next.roastingFee.amount) { info('代烘費', next.roastingFee.amount == null ? '洽詢' : `${next.roastingFee.amount} 元`, `${amount} 元`); next.roastingFee = {...next.roastingFee, amount}; }
  // 豆單上其他的字。跟著月份、免運條件一起改的不重複列，只差空格的不算
  if (now.menus) {
    const was = now.menus[cat] || {}, is = wordsOf(doc, ids), bare = v => str(v).replace(/\s/g, ''), listed = (...names) => changes.some(c => c.kind === 'info' && names.includes(c.name));
    const say = (name, a, b) => { if (bare(a) !== bare(b)) info(name, a, b || '不放'); }, head = w => [w.title, w.headline].filter(Boolean).join(' '), parts = w => (w.parts || []).map(x => x.name).join('、');
    if (!listed('本期', '到港月份')) say('標題', head(was), head(is)); say('標語', str(was.tagline), is.tagline); if (!listed('免運', '代烘費')) say('頁尾', str(was.note), is.note);
    say('分類標題', parts(was), parts(is)); if (!changes.length && !same(was.parts || [], is.parts)) info('分類標題', '', '換了位置'); next.menus = {...now.menus, [cat]: is};
  }
  return {catalog: next, changes, asks: [...new Set(asks)], gone, ids, stop: ''};
}

/* ---------- 新豆子的圖 ---------- */
// 依風味挑一張內建的水彩插畫，同一份豆單裡盡量不重複。library 是 shared/product-icons.js 的 DURAS_ICONS
const ARTS = [['art-red-plum', /李子|红李|紅李|梅|樱桃|櫻桃|红宝石|紅寶石/], ['art-melon', /瓜/], ['art-blossom', /橙花|甜橙|香橙|柳橙|橙/], ['art-rose', /玫瑰|覆盆子/], ['art-mangosteen', /山竹|蓝莓|藍莓/], ['art-starfruit', /杨桃|楊桃/], ['art-apricot', /杏桃/], ['art-peach', /桃/], ['art-grapes', /葡萄/], ['art-lemon', /柠檬|檸檬|莱姆|萊姆|柚/], ['art-pear', /梨/], ['art-elderflower', /接骨木|白花|茉莉|花/], ['art-vanilla', /香草|香荚|枫糖|楓糖/], ['art-hazelnut', /榛|坚果|堅果|杏仁/], ['art-chocolate', /巧克力/], ['art-cacao', /可可/], ['art-blossom', /柑|橘|柚/], ['art-grapes', /莓|浆果|漿果/], ['art-starfruit', /糖|蜜/]];
export function artist(library, catalog, houseArt = {}) {
  const used = new Set(['roasted', 'green', 'dripBags'].flatMap(k => (catalog[k] || []).filter(p => !p.hidden).map(p => p.icon || (houseArt[str(p.id).replace(/^(?:tw|cn)-/, '')] ? 'art-' + houseArt[str(p.id).replace(/^(?:tw|cn)-/, '')] : ''))));
  return (r, cat) => {
    if (cat === 'drip') return ['art-drip-ivory', 'art-drip-green'].find(k => library[k] && !used.has(k)) || 'art-drip-ivory';
    const words = r.name + ' ' + r.notes.join(' '), fit = ARTS.filter(([k, re]) => library[k] && re.test(words)).map(([k]) => k), pick = fit.find(k => !used.has(k)) || fit[0] || (library['art-arabica'] ? 'art-arabica' : '');
    if (pick) used.add(pick); return pick;
  };
}
