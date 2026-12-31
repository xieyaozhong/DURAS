// 豆單產生器：配色、Logo、豆單資料（官網商品 → 豆單、貼上文字 → 豆單）。
import {SAMPLE} from './sync.js?v=20261231e';

/* ---------- 配色 ---------- */
// accent 主色、gold 金線、ink 內文、muted 次要字、tint 淡底、line 細線、deep 深色底、glow 深色底上的主色
export const PALETTES = [
  {id: 'wine', name: '酒紅', accent: '#71302F', gold: '#B28A45', ink: '#2A211E', muted: '#75675E', tint: '#F8F2EC', line: '#E2D5C8', deep: '#2B1113', glow: '#DDB870'},
  {id: 'red', name: '龙津紅', accent: '#C4230B', gold: '#B98237', ink: '#241B18', muted: '#77675F', tint: '#FCF3EF', line: '#EBD9D0', deep: '#4A0D07', glow: '#F0C983'},
  {id: 'roast', name: '焙棕', accent: '#6B452E', gold: '#B78A50', ink: '#2A221C', muted: '#776A5E', tint: '#F6F0E7', line: '#E3D8C9', deep: '#231712', glow: '#D9B27A'},
  {id: 'estate', name: '莊園綠', accent: '#2C5040', gold: '#A98A3F', ink: '#1F2622', muted: '#66716A', tint: '#EFF4EF', line: '#D3DFD6', deep: '#12241C', glow: '#D8BE76'},
  {id: 'night', name: '夜藍', accent: '#23405E', gold: '#B08B4C', ink: '#1C242D', muted: '#65707C', tint: '#EFF3F8', line: '#D3DCE6', deep: '#0F1C2B', glow: '#DCC08A'},
  {id: 'mono', name: '墨黑', accent: '#1D1D1D', gold: '#7A7A7A', ink: '#1D1D1D', muted: '#6B6B6B', tint: '#F3F3F3', line: '#D9D9D9', deep: '#171717', glow: '#EDEDED'}
];
export const PAPERS = [
  {id: 'white', name: '白', color: '#FFFFFF'},
  {id: 'ivory', name: '象牙', color: '#FBF7EE'},
  {id: 'kraft', name: '牛皮', color: '#E8DAC2'},
  {id: 'dark', name: '深色', color: null}
];

/* ---------- Logo ---------- */
// 換色與換造型的畫法在 logo.js；這裡的圖檔只在選「原色」時使用。vector：沒有圖檔，都用向量畫
export const LOGOS = [
  {id: 'plaque-duras', name: '獨樂思 牌匾', for: 'tw', w: 1000, h: 865},
  {id: 'card-duras', name: '獨樂思 金框', for: 'tw', w: 1400, h: 862},
  {id: 'lockup-duras', name: '獨樂思 金字', for: 'tw', w: 954, h: 685},
  {id: 'plaque-duras-ornate', name: '獨樂思 典藏', for: 'tw', w: 1000, h: 981},
  {id: 'mark-duras', name: 'DURAS 橢圓', for: 'tw', vector: true},
  {id: 'plaque-ljh', name: '龙津壕 牌匾', for: 'cn', w: 960, h: 833},
  {id: 'mark-ljh', name: 'L.J.H 橢圓', for: 'cn', vector: true}
];
for (const l of LOGOS) if (!l.vector) { l.src = `logos/${l.id}.webp`; l.thumb = `logos/thumb/${l.id}.webp`; }

/* ---------- 用詞 ---------- */
export const LABELS = {
  tw: {name: '品項', variety: '品種', process: '處理法', altitude: '海拔', origin: '產地', notes: '風味', price: '價格', spec: '規格', ask: '洽詢', no: '編號', page: '頁'},
  cn: {name: '品项', variety: '品种', process: '处理法', altitude: '海拔', origin: '产地', notes: '风味', price: '价格', spec: '规格', ask: '咨询', no: '编号', page: '页'}
};
export const QR = {
  line: {name: 'LINE 官方帳號', url: 'https://line.me/R/ti/p/%40688qnldb', label: {tw: '加 LINE 詢問', cn: '加 LINE 咨询'}},
  wechat: {name: '微信（名片）', url: 'https://u.wechat.com/kC7eGysIYA_nW5inHfTdTyg', label: {tw: '微信詢問', cn: '微信扫码咨询'}},
  site: {name: '官網豆單頁', url: {tw: 'https://xieyaozhong.github.io/DURAS/tw/coffee.html', cn: 'https://xieyaozhong.github.io/DURAS/cn/coffee.html'}, label: {tw: '看線上豆單', cn: '查看线上豆单'}},
  custom: {name: '自訂網址', url: '', label: {tw: '掃碼看更多', cn: '扫码了解更多'}},
  none: {name: '不放', url: '', label: {tw: '', cn: ''}}
};

/* ---------- 官網商品 → 豆單 ---------- */
export const DOCS = [
  {id: 'cn-roasted', region: 'cn', name: '大陸熟豆', cat: 'roasted'},
  {id: 'tw-roasted', region: 'tw', name: '台灣熟豆', cat: 'roasted'},
  {id: 'tw-roasting', region: 'tw', name: '生豆代烘', cat: 'roasting'},
  {id: 'tw-green', region: 'tw', name: '到港生豆', cat: 'green'},
  {id: 'blank', region: 'tw', name: '空白', cat: null}
];
const grab = (text, name) => JSON.parse(text.slice(text.indexOf('{', text.indexOf(name + ' =')), text.lastIndexOf('}') + 1));
const cache = {};
export async function siteData(region, fresh) {
  if (!cache[region] || fresh) cache[region] = Promise.all(['catalog.js', 'site-config.js'].map(f => fetch(`../${region}/${f}`, {cache: 'no-cache'}).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })))
    .then(([c, s]) => ({catalog: justSent(region, grab(c, 'window.DURAS_CATALOG')), site: grab(s, 'window.DURAS_SITE')})).catch(e => { delete cache[region]; throw e; });
  return cache[region];
}
// 剛更新過官網時，網站要一兩分鐘才會換成新的；這段時間重新打開後台，也先用剛剛送出去的內容
const JUST = 'duras_menu_site_v1', sent = () => { try { return JSON.parse(localStorage.getItem(JUST)) || {}; } catch { return {}; } };
const recent = region => { const s = sent()[region]; return s && Array.isArray(s.older) && Date.now() - s.at < 15 * 60 * 1000 ? s : null; }, sign = catalog => short(JSON.stringify(catalog));
const justSent = (region, live) => { const s = recent(region); return s && s.older.includes(sign(live)) ? s.catalog : live; };
export function setSite(region, catalog, before) {
  const s = recent(region), older = [...(s ? [...s.older, sign(s.catalog)] : []), sign(before)], next = siteData(region).then(d => ({...d, catalog}));
  cache[region] = next; next.catch(() => { if (cache[region] === next) delete cache[region]; });
  try { localStorage.setItem(JUST, JSON.stringify({...sent(), [region]: {at: Date.now(), catalog, older}})); } catch { /* 只在這次有效 */ }
}
let seq = 0;
export const uid = () => 'i' + Date.now().toString(36) + (seq++).toString(36);
const str = v => v == null ? '' : String(v);
export const newItem = (over = {}) => ({id: uid(), type: 'bean', on: true, no: '', name: '', variety: '', process: '', altitude: '', origin: '', notes: '', tag: '', prices: ['', '', ''], extra: '', ...over});
export const newSection = text => ({id: uid(), type: 'section', on: true, name: text});

const mode = list => { const c = {}; let best = ''; for (const v of list) { c[v] = (c[v] || 0) + 1; if (!best || c[v] > c[best]) best = v; } return best; };
// ref 是官網上的商品編號：更新官網時靠它認出是同一款（見 sync.js）
export function beansFrom(catalog, cat, list = (catalog[cat] || []).filter(p => !p.hidden)) {
  const sep = '、';
  if (cat === 'green') {
    const kgs = [...new Set(list.flatMap(p => (p.tiers || []).map(t => t.minimumKg)))].sort((a, b) => a - b).slice(0, 3), steps = kgs.length ? kgs : [1, 5, 30];
    return {
      columns: steps.map(kg => `${kg} 公斤`),
      items: list.map(p => newItem({ref: p.id, no: str(p.sourceNumber), name: p.name, variety: str(p.variety), process: str(p.process), altitude: str(p.altitude), origin: str(p.origin), notes: (p.notes || []).join(sep),
        prices: [0, 1, 2].map(n => str((p.tiers || []).find(t => t.minimumKg === steps[n])?.unitPrice ?? (n ? '' : p.price)))}))
    };
  }
  // 缺貨的也帶進來，但先關掉不顯示；到貨時打開就好
  if (cat === 'roasting') return {
    columns: ['公斤'], fee: catalog.roastingFee && catalog.roastingFee.amount,
    items: list.map(p => newItem({ref: p.id, on: !p.soldOut, name: p.name, variety: str(p.variety), process: str(p.process), altitude: str(p.altitude), origin: str(p.origin) + (p.series ? `（${p.series}）` : ''), notes: (p.notes || []).join(sep), prices: [str(p.price), '', '']}))
  };
  const unit = mode(list.map(p => str(p.weight)).filter(Boolean)) || '半磅';
  return {
    columns: [unit],
    items: list.map(p => {
      const v = (p.variants || []).filter(x => x.weight !== p.weight);
      return newItem({ref: p.id, name: p.name, variety: str(p.variety), process: str(p.process), altitude: str(p.altitude), origin: str(p.origin), notes: (p.notes || []).join(sep),
        tag: p.weight && p.weight !== unit ? p.weight : '', prices: [str(p.price), '', ''], extra: v.map(x => x.price == null ? x.weight : `${x.weight} ${x.price}`).join(sep)});
    })
  };
}
// 把官網上的一款（例如已經下架的）加進現有的豆單：包裝、級距照這份豆單的欄位擺
export function itemFrom(p, doc, cat) {
  const i = beansFrom({[cat]: [p]}, cat, [p]).items[0]; i.on = true;
  if (cat === 'green') { const kg = c => parseFloat(c) || 0; i.prices = [0, 1, 2].map(n => str((p.tiers || []).find(t => doc.columns[n] && t.minimumKg === kg(doc.columns[n]))?.unitPrice)); }
  else if (cat === 'roasted') i.tag = p.weight && p.weight !== doc.columns[0] ? p.weight : '';
  return i;
}
const yearMonth = s => (str(s).match(/\d{4}\s*年\s*\d{1,2}\s*月/) || [''])[0];
export async function docFromSite(docId, fresh) {
  const {region, cat} = DOCS.find(d => d.id === docId);
  return cat ? docFrom(docId, await siteData(region, fresh)) : blankDoc();
}
export function docFrom(docId, {catalog, site}) {
  const {region, cat} = DOCS.find(d => d.id === docId), cn = region === 'cn', green = cat === 'green', roast = cat === 'roasting', b = beansFrom(catalog, cat);
  const ym = yearMonth(green ? catalog.greenHeading : catalog.roastedHeading), priced = b.items.some(i => i.prices[0]);
  const ship = catalog.shipping || {}, word = cn && (/熟豆(.+价)$/.exec(str(catalog.roastedHeading)) || [])[1], mine = (catalog.menus || {})[cat], start = new Map(((mine || {}).parts || []).map(x => [x.at, x.name]));      // mine：上次更新官網時豆單上的標題、標語、分類標題和頁尾
  const doc = {
    v: 1, id: docId, region, stamp: stampOf(b, catalog),
    title: cn ? '龙津壕' : '獨樂思',
    headline: roast ? '生豆代烘' : ym + (cn ? `到港${word ? `（${word}）` : ''}` : green ? '到港（展場價）' : '熟豆單'),
    tagline: roast ? '' : cn ? '绽放庄园珍藏系列　曾获 2019 年 COE 第二名' : '綻放莊園珍藏系列　曾獲 2019 年 COE 第二名',
    columns: b.columns, currency: cn ? '¥' : 'NT$', items: b.items.flatMap(i => start.has(i.ref) ? [newSection(start.get(i.ref)), i] : [i]),
    extras: green || roast ? [] : (catalog.dripBags || []).filter(p => !p.hidden).map(p => ({id: uid(), ref: p.id, name: p.name, spec: str(p.weight), price: str(p.price)})),
    note: roast ? b.fee == null ? '' : `代烘費用＋包裝費：${Number(b.fee).toLocaleString('en-US')} 元` : green ? `NT$${(catalog.greenShippingThreshold || 0).toLocaleString('en-US')} 以上免運　以上報價皆為未稅價` : cn || ship.threshold ? str(ship.sourceText) : priced ? '' : '台幣售價與運費請洽詢',
    contact: [site.company, [site.contactPerson, site.phone].filter(Boolean).join('　'), site.address].filter(Boolean).join('\n'),
    qr: cn ? 'wechat' : 'line', qrUrl: '', qrLabel: QR[cn ? 'wechat' : 'line'].label[region]
  };
  if (mine) for (const k of ['title', 'headline', 'tagline', 'note']) doc[k] = str(mine[k]);
  return level(doc, doc.stamp);
}
export function blankDoc() {
  return {v: 1, id: 'blank', region: 'tw', stamp: '', title: '獨樂思', headline: '精品咖啡豆單', tagline: '', columns: ['半磅'], currency: 'NT$',
    items: [newItem({...SAMPLE})],
    extras: [], note: '', contact: '', qr: 'line', qrUrl: '', qrLabel: QR.line.label.tw};
}
// 用來判斷官網商品在豆單建立後有沒有更新
export function stampOf(b, catalog) {
  const s = JSON.stringify([b.columns, b.items.map(({id, ref, ...r}) => r), (catalog.dripBags || []).map(p => [p.name, p.weight, p.price, p.hidden]), ...('fee' in b ? [b.fee] : [])]);
  return short(s);
}
const short = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
// 豆單裡會影響官網的內容。was 是上次跟官網一致時的樣子，還一樣就表示之後沒有改過，官網更新時可以直接跟上
export const traceOf = doc => short(JSON.stringify([doc.columns, doc.currency, doc.headline, doc.note, doc.items.map(i => i.type === 'section' ? [i.name] : [i.on !== false, i.no, i.name, i.variety, i.process, i.altitude, i.origin, i.notes, i.tag, i.extra, i.prices].map(v => v ?? '')), doc.extras.map(x => [x.name, x.spec, x.price])]));
export const level = (doc, stamp) => Object.assign(doc, {stamp, was: traceOf(doc)});

/* ---------- 貼上文字 → 豆單 ---------- */
// 認得三種來源：
//   1. 原本的豆單：「绽放翡翠｜艺伎｜日晒｜1450～1750m｜宏都拉斯 (100g)」，下一行風味、再下一行價格
//   2. 試算表（Tab 或逗號分欄），有標題列時依標題對欄位
//   3. 一行一款：「耶加雪菲 水洗 衣索比亞 380」
const PROCESS = /^(?:(?:[\u4e00-\u9fffA-Za-z\d]{0,8})(?:日[曬晒]|水洗|蜜(?:[處处]理)?|[處处]理法?|厭氧|厌氧|[發发]酵|[濕湿][剝剥刨]法?|浸漬|浸渍)[\u4e00-\u9fff]{0,4}|(?:washed|natural|honey|anaerobic))$/i;
const ALT = /^(?:海拔\s*)?\d[\d,]*\s*(?:[-–—～~至到]\s*\d[\d,]*)?\s*(?:m|M|公尺|米|masl)\.?$/;
const ORIGIN = /^(?:衣索比亞|埃塞俄比亚|肯亞|肯尼亚|宏都拉斯|洪都拉斯|哥斯大黎加|哥斯达黎加|瓜地馬拉|危地马拉|哥倫比亞|哥伦比亚|巴西|巴拿馬|巴拿马|印尼|印度尼西亚|蘇門答臘|苏门答腊|薩爾瓦多|萨尔瓦多|尼加拉瓜|盧安達|卢旺达|蒲隆地|布隆迪|坦尚尼亞|坦桑尼亚|葉門|也门|祕魯|秘魯|秘鲁|墨西哥|厄瓜多爾?|厄瓜多尔|玻利維亞|玻利维亚|印度|越南|寮國|老挝|泰國|泰国|緬甸|缅甸|台灣|臺灣|台湾|雲南|云南|牙買加|牙买加|夏威夷|剛果|刚果|烏干達|乌干达)$/;
const PRICE = /^(?:NT\$|US\$|HK\$|RMB|TWD|[¥￥$])?\s*(\d[\d,]*(?:\.\d+)?)\s*(?:元|圓)?$/i;
const WEIGHT = /^(?:(?:半|一|二|兩|两|\d+(?:\.\d+)?)\s*(?:磅|公斤|斤|kg|g|克|lb)|\d+\s*入)(?:裝|装|包)?$/i;
const HEAD = [
  ['no', /^(?:編號|编号|序號|序号|no\.?|#)$/i], ['name', /^(?:品名|品項|品项|名稱|名称|豆名|咖啡豆?|商品(?:名稱|名称)?|name)$/i], ['variety', /^(?:品種|品种|豆種|豆种|variety)$/i], ['process', /^(?:處理法?|处理法?|處理方式|处理方式|process)$/i],
  ['altitude', /^(?:海拔(?:高度)?|altitude)$/i], ['origin', /^(?:產地|产地|產區|产区|國家|国家|origin|country)$/i], ['notes', /^(?:風味(?:描述|特色)?|风味(?:描述|特色)?|口感|杯測|杯测|notes?|flavou?rs?)$/i], ['tag', /^(?:規格|规格|重量|包裝|包装)$/i],
  ['price', /(?:價|价|price)|^(?:NT\$|[¥￥$])$/i]
];
const bare = v => v.replace(/,/g, '');
const listOf = v => v.replace(/\s*(?:[，;；]|,(?!\d{3}))\s*/g, '、').replace(/[。.]$/, '');
const headOf = c => { const h = HEAD.find(([, re]) => re.test(c)); return h ? h[0] : WEIGHT.test(c) ? 'price' : ''; };
export function parseMenu(text) {
  const items = [], loose = [], head = []; let cur = null, map = null, names = [];
  const lines = String(text).replace(/\r/g, '').replace(/[\u200b\ufeff]/g, '').split('\n').map(s => s.replace(/[ \u00a0]{2,}/g, ' ').replace(/^ +| +$/g, '')).filter(s => s.trim());
  const commas = lines.filter(l => !l.includes('\t') && (l.match(/,/g) || []).length >= 2 && !/[｜|]/.test(l)).length, csv = commas >= 2 && lines.some(l => l.split(',').filter(c => headOf(c.trim())).length >= 2);
  const push = o => { cur = newItem(o); items.push(cur); return cur; };
  const other = l => { (items.length ? loose : head).push(l.trim()); if (cur && (cur.notes || cur.prices[0])) cur = null; };
  for (const raw of lines) {
    const tab = raw.includes('\t'), all = raw.split(tab ? '\t' : csv && raw.includes(',') ? ',' : /[｜|]/.test(raw) ? /\s*[｜|]\s*/ : /\s+[/／]\s+/).map(s => s.trim()), cells = all.filter(Boolean), line = raw.trim();
    // 標題列：品項｜品種｜處理法⋯
    const heads = cells.flatMap(c => c.split(/[／/]/)).filter(c => headOf(c.trim()));
    if (cells.length > 1 && heads.length >= 2 && heads.length >= cells.length - 1) { if (tab || csv) { map = all.map(headOf); names = all.filter((c, i) => map[i] === 'price' && WEIGHT.test(c)); } else names = cells.filter(c => WEIGHT.test(c)); continue; }
    if (!items.length && WEIGHT.test(line)) { names = [line]; continue; }
    if (map && (tab || csv) && cells.length > 1) {
      const it = push(); let p = 0;
      all.forEach((c, i) => { const k = map[i]; if (!c || !k) return; if (k === 'price') { const m = c.match(PRICE); if (p < 3) it.prices[p] = m ? bare(m[1]) : c; } else it[k] = k === 'notes' ? listOf(c) : c; if (k === 'price') p++; });
      if (!it.name) { items.pop(); cur = null; } continue;
    }
    if (cells.length >= 3 || (cells.length === 2 && cells.slice(1).some(c => ALT.test(c) || PROCESS.test(c) || PRICE.test(c)))) {
      const it = push(); let tail = '', p = 0;
      const rest = cells.map(c => { const m = c.match(/^(.*?)[\s.．]*[（(]\s*([^（()）]+?)\s*[)）]$/); if (m && m[1] && /\d/.test(m[2])) { tail = m[2]; return m[1]; } return c; });
      let name = rest.shift(); if (/^\d{1,3}$/.test(name) && rest.length > 1) { it.no = name; name = rest.shift(); }
      const no = name.match(/^(\d{1,3})\s*[)）.、]\s*(.+)$/); if (no) { it.no = no[1]; name = no[2]; }
      it.name = name; it.tag = tail;
      for (const c of rest) {
        const pr = c.match(PRICE);
        if (ALT.test(c)) it.altitude = c.replace(/\s+/g, '');
        else if (pr && p < 3) it.prices[p++] = bare(pr[1]);
        else if (PROCESS.test(c) && !it.process) it.process = c;
        else if (ORIGIN.test(c) && !it.origin) it.origin = c;
        else if (WEIGHT.test(c) && !it.tag) it.tag = c;
        else if (/[、，,;；]/.test(c) && !it.notes) it.notes = listOf(c);
        else if (!it.variety) it.variety = c;
        else if (!it.origin && c.length <= 10) it.origin = c;
        else if (!it.notes) it.notes = listOf(c);
      }
      continue;
    }
    if (/免[運运]|以上|[滿满]\s*(?:NT)?\s*[$¥￥]?\s*\d|耳[掛挂]|[掛挂]耳|電話|电话|地址|https?:|^\*/.test(line)) { other(line); continue; }
    const nums = line.split(/[\s/／]+/).filter(Boolean);
    if (cur && nums.length <= 3 && nums.every(x => PRICE.test(x))) { const at = cur.prices.findIndex(v => !v); nums.forEach((x, i) => { if (at >= 0 && at + i < 3) cur.prices[at + i] = bare(x.match(PRICE)[1]); }); continue; }
    if (cur && !cur.notes && /[、，]|,(?!\d{3})/.test(line)) { cur.notes = listOf(line.replace(/^(?:風味|风味)\s*[：:]\s*/, '')); continue; }
    // 只有品名，括號內是另一種包裝價格：「龙津壕13号精品咖啡豆. (一磅 150)」
    const solo = line.match(/^(.{2,24}?)[\s.．]*[（(]\s*([^（()）]*\d[^（()）]*)\s*[)）]$/);
    if (solo && items.length && !/[：:]/.test(line)) { const o = {name: solo[1].trim()}; if (WEIGHT.test(solo[2])) o.tag = solo[2]; else o.extra = solo[2].replace(/\s+/g, ' ').trim(); push(o); continue; }
    // 一行一款，最後是價格
    const flat = line.match(/^(.{2,40}?)[\s.．·…\-—]*(?:NT\$|[¥￥$])?\s*(\d[\d,]{1,7}(?:\.\d+)?)\s*(?:元|圓)?$/), words = (flat ? flat[1] : line).trim().split(/[\s\u3000]+/);
    if ((flat && !/[年月日：:]/.test(flat[1])) || (words.length > 1 && words.slice(1).some(w => PROCESS.test(w) || ALT.test(w)))) {
      const it = push(); if (flat) it.prices[0] = bare(flat[2]);
      while (words.length > 1) { const w = words[words.length - 1]; if (PROCESS.test(w) && !it.process) it.process = w; else if (ALT.test(w) && !it.altitude) it.altitude = w; else if (ORIGIN.test(w) && !it.origin) it.origin = w; else if (WEIGHT.test(w) && !it.tag) it.tag = w; else if (/、/.test(w) && !it.notes) it.notes = w; else break; words.pop(); }
      if (/^\d{1,3}[.、)]?$/.test(words[0]) && words.length > 1) it.no = words.shift().replace(/\D/g, '');
      it.name = words.join(' '); continue;
    }
    other(line);
  }
  // 每一款都寫同一個規格時，它就是價格欄的名稱
  const tags = new Set(items.map(i => i.tag)); if (items.length > 1 && tags.size === 1 && !tags.has('')) { if (!names.length) names = [...tags]; for (const i of items) i.tag = ''; }
  const cols = Math.max(1, ...items.map(i => i.prices.reduce((n, v, j) => v ? j + 1 : n, 0))), extras = [], tail = loose.join('　');
  for (const m of tail.matchAll(/((?:[\u4e00-\u9fff]{0,4})(?:[掛挂]耳|耳[掛挂])包?)\s*(\d+\s*(?:入|包))\s*(?:NT\$|[¥￥$])?\s*(\d[\d,]*)/g)) extras.push({id: uid(), name: m[1], spec: m[2].replace(/\s+/g, ' '), price: bare(m[3])});
  const ship = tail.match(/[滿满]?\s*(?:NT\$|[¥￥$])?\s*(\d[\d,]*)\s*元?\s*以上\s*(免[運运])|([滿满])\s*(?:NT\$|[¥￥$])?\s*(\d[\d,]*)\s*元?\s*(免[運运])/), out = {items, cols, names: names.slice(0, 3), extras, ship: ship ? {amount: bare(ship[1] || ship[4]), word: ship[2] || ship[5]} : null, title: '', headline: '', tagline: '', loose};
  for (const h of head) { const m = h.match(/^(?:(\S{2,8})\s+)?(\d{4}\s*年.*)$/); if (m && !out.headline) { out.title = m[1] || ''; out.headline = m[2].replace(/\s+/g, ' ').replace(/(\d)\s*年\s*(\d+)\s*月\s*/, '$1 年 $2 月'); } else if (!out.tagline && !WEIGHT.test(h)) out.tagline = h; }
  return out;
}
