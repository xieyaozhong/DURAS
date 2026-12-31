// 業主更新官網前的內容檢查。業主的帳號只能改商品資料、豆單上的標題與說明、月份與免運條件、代烘費、商品照片、可下載的豆單 PDF 和圖片，
// 以及由商品資料產生的頁面；就算密碼外洩，也不能把程式碼、外部連結或其他檔案放進官網。
// 不認得的寫法一律退回，寧可擋錯也不放行。

export const REGIONS = ['tw', 'cn'], PAGES = ['index', 'coffee', 'roasting', 'story', 'journal', 'connect', 'contact', 'privacy'], SHEETS = ['roasted', 'roasting', 'green'];
const LISTS = ['roasted', 'roasting', 'green', 'dripBags'];
export const PHOTO = /^assets\/products\/[A-Za-z0-9_-][A-Za-z0-9_.-]{0,118}\.(?:jpe?g|png|webp)$/i, PIC = /^assets\/menu-(?:roasted|roasting|green)-[1-5]\.jpg$/;      // PHOTO：商品照片；PIC：豆單的圖片
const LABEL = {name: '名稱', variety: '品種', process: '處理法', origin: '產地', originEn: '英文產地', altitude: '海拔', weight: '包裝', price: '價格', notes: '風味', variants: '包裝與價格', tiers: '級距價格', series: '系列', image: '照片'};
const refuse = why => { throw new Error(why); };

/* ---------- catalog.js：只能是資料 ---------- */
const serialize = catalog => 'window.DURAS_CATALOG = ' + JSON.stringify(catalog, null, 2) + ';\n';
export const loose = text => JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
const FIELDS = new Set(['id', 'name', 'variety', 'process', 'origin', 'originEn', 'altitude', 'weight', 'price', 'notes', 'variants', 'tiers', 'series', 'sourceNumber', 'batch', 'currency', 'taxIncluded', 'image', 'icon', 'labelBrand', 'hidden', 'soldOut']);
const PARTS = {variants: ['weight', 'price'], tiers: ['unitPrice', 'minimumKg']}, NUMBERS = ['price', 'unitPrice', 'minimumKg'];
const text = (v, max = 120) => typeof v === 'string' && v.length <= max && !/[<>\u0000-\u001f\u007f\u2028\u2029]/.test(v);

function checkValue(key, v) {
  if (key === 'hidden' || key === 'soldOut') return typeof v === 'boolean';
  if (v === null || (typeof v === 'boolean' && !NUMBERS.includes(key))) return true;
  if (NUMBERS.includes(key)) return typeof v === 'number' && v >= 0 && v < 1e9;
  if (key === 'id') return typeof v === 'string' && /^[\w-]{1,80}$/.test(v);
  if (key === 'image') return v === '' || (typeof v === 'string' && PHOTO.test(v) && !v.includes('..'));
  if (key === 'notes') return Array.isArray(v) && v.length <= 40 && v.every(x => text(x, 60));
  if (PARTS[key]) return Array.isArray(v) && v.length <= 20 && v.every(x => x && typeof x === 'object' && !Array.isArray(x) && Object.entries(x).every(([k, y]) => PARTS[key].includes(k) && !Array.isArray(y) && checkValue(k, y)));
  return typeof v === 'number' ? Number.isFinite(v) : text(v);
}
// 商品以外可以跟著豆單改的設定：標題、到港月份、免運條件、代烘費、豆單上的字、豆單 PDF。其他一律要跟官網目前的一樣
const swap = (a, b, keys) => { const rest = o => JSON.stringify(o && typeof o === 'object' ? {...o, ...Object.fromEntries(keys.map(k => [k, 0]))} : o); return !!a && typeof a === 'object' && !Array.isArray(a) && keys.every(k => k in a) && rest(a) === rest(b); };
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v), only = (v, keys) => isObject(v) && Object.keys(v).every(k => keys.includes(k));
// 豆單的圖片：一頁一張，跟同一份豆單的 PDF 一起更新，?v= 也一樣。LINE 一次最多回五則，所以最多五張
const arePics = (cat, list) => Array.isArray(list) && list.length <= 5 && list.every((file, i) => typeof file === 'string' && new RegExp(`^menu-${cat}-${i + 1}\\.jpg\\?v=[a-z0-9]{1,20}$`).test(file));
// 官網目前這一份豆單的圖片檔名。PDF 換過了、圖片還是上一份的，就當成沒有，不拿舊的給客人看
export function sheetPics(catalog, cat) {
  const list = (catalog.sheetPics || {})[cat], pdf = (catalog.sheets || {})[cat], version = file => file.split('?v=')[1];
  return arePics(cat, list) && (!pdf || list.every(file => version(file) === version(pdf))) ? list : [];
}
const MORE = {
  roastedHeading: v => text(v, 60), greenHeading: v => text(v, 60),
  greenArrivalMonth: v => v === null || (typeof v === 'string' && /^20\d\d-(?:0[1-9]|1[0-2])$/.test(v)),
  greenShippingThreshold: v => checkValue('price', v),
  roastingFee: (v, old) => swap(v, old, ['amount']) && checkValue('price', v.amount),
  shipping: (v, old) => swap(v, old, ['threshold', 'sourceText']) && checkValue('price', v.threshold) && text(v.sourceText, 60),
  menus: v => only(v, SHEETS) && Object.values(v).every(m => only(m, ['title', 'headline', 'tagline', 'note', 'parts']) && ['title', 'headline', 'tagline', 'note'].every(k => text(m[k])) && Array.isArray(m.parts) && m.parts.length <= 60 && m.parts.every(x => only(x, ['at', 'name']) && checkValue('id', x.at) && text(x.name, 60))),
  sheets: v => !!v && typeof v === 'object' && !Array.isArray(v) && Object.entries(v).every(([k, file]) => SHEETS.includes(k) && typeof file === 'string' && (file === '' || new RegExp(`^menu-${k}\\.pdf\\?v=[a-z0-9]{1,20}$`).test(file))),
  sheetPics: v => only(v, SHEETS) && Object.entries(v).every(([k, list]) => arePics(k, list))
};
export function checkCatalog(next, now) {
  if (typeof next !== 'string' || next.length > 400000) refuse('catalog 太大');
  let data, old;
  try { data = JSON.parse(next.replace(/^window\.DURAS_CATALOG = /, '').replace(/;\n$/, '')); } catch { refuse('catalog 不是純資料'); }
  if (serialize(data) !== next) refuse('catalog 夾帶其他內容');
  try { old = loose(now); } catch { refuse('讀不懂官網目前的 catalog'); }
  if (Object.keys(data).sort().join() !== Object.keys(old).sort().join()) refuse('catalog 的欄位不同');
  const seen = new Set();
  for (const [key, value] of Object.entries(data)) {
    if (!LISTS.includes(key)) {
      if (JSON.stringify(value) === JSON.stringify(old[key]) || (Object.hasOwn(MORE, key) && MORE[key](value, old[key]))) continue;
      refuse('改到商品以外的設定：' + key);
    }
    if (!Array.isArray(value) || value.length > 300) refuse('商品清單格式不對');
    for (const p of value) {
      if (!p || typeof p !== 'object' || Array.isArray(p) || typeof p.id !== 'string' || !Array.isArray(p.notes) || seen.has(p.id)) refuse('商品格式不對');
      seen.add(p.id);
      for (const [k, v] of Object.entries(p)) if (!FIELDS.has(k) || !checkValue(k, v)) refuse(`商品「${String(p.name).slice(0, 20)}」的${LABEL[k] || ' ' + k.slice(0, 20) + ' '}有不能用的符號（< 或 >）、太長，或格式不對`);
    }
  }
  // 換掉的豆單 PDF 和圖片：要跟這次更新一起送來，免得連結打不開
  const newSheets = Object.keys(data.sheets || {}).filter(k => data.sheets[k] && data.sheets[k] !== (old.sheets || {})[k]);
  const pics = c => Object.values(c.sheetPics || {}).flat(), newPics = pics(data).filter(file => !pics(old).includes(file)).map(file => file.split('?')[0]);
  return {data, newSheets, newPics, pics: pics(data).map(file => file.split('?')[0])};
}

/* ---------- 頁面：只能換掉 <div id="app"> 裡面，而且只能是一般的文字與圖片標籤 ---------- */
const APP = /<div id="app">([\s\S]*)<\/div><noscript>/;           // 與 scripts/prerender-core.js 的 inject 相同
const TAG = /<(\/?)([a-z][a-z0-9]*)((?:\s+[a-z][a-z0-9:-]*(?:="[^"<>]*")?)*)\s*(\/?)>/iy;
const NEVER = new Set(['script', 'style', 'iframe', 'frame', 'object', 'embed', 'applet', 'base', 'link', 'meta', 'form', 'template', 'noscript', 'textarea', 'title', 'math', 'foreignobject', 'use', 'animate', 'set', 'video', 'audio', 'source']);
const SAME = new Set(['form', 'textarea']);                     // 聯絡頁本來就有的表單：跟目前官網上的一模一樣才可以
const TAGS = new Set('a article aside b br button circle dialog div dd dl dt ellipse em figcaption figure footer g h1 h2 h3 h4 header hr i img input label li line main nav ol option p path polygon polyline rect section select small span strong svg time ul'.split(' '));
const VOID = new Set(['br', 'hr', 'img', 'input']), SHAPE = new Set(['circle', 'ellipse', 'line', 'path', 'polygon', 'polyline', 'rect']);
const ATTRS = new Set('alt class cx cy d decoding disabled fetchpriority fill for height hidden id loading placeholder points r rel role rx ry selected stroke stroke-linecap stroke-linejoin stroke-width target type value viewbox width x x1 x2 y y1 y2'.split(' '));
const LOCAL = /^(?:#[\w-]*|(?:\.\.\/)?[\w%.-][\w%./-]*(?:\?[\w=&%.+-]*)?(?:#[\w-]*)?)$/;   // 站內的相對網址

// paired：檢查標籤有沒有成對，免得內容跑到 #app 外面
function scan(html, visit, paired = true) {
  const open = [];
  for (let i = 0; i < html.length;) {
    const lt = html.indexOf('<', i), words = html.slice(i, lt < 0 ? html.length : lt);
    if (words.includes('>')) refuse('頁面有不完整的標籤');
    if (lt < 0) break;
    TAG.lastIndex = lt; const m = TAG.exec(html); if (!m) refuse('頁面有看不懂的標籤');
    const tag = m[2].toLowerCase(); i = TAG.lastIndex;
    if (m[1]) { if (m[3].trim() || (open.pop() !== tag && paired)) refuse('頁面的標籤沒有成對'); continue; }
    if (m[4] && !SHAPE.has(tag) && !VOID.has(tag)) refuse('頁面的標籤沒有成對');
    visit(tag, [...m[3].matchAll(/\s+([a-z][a-z0-9:-]*)(?:="([^"<>]*)")?/gi)].map(a => [a[1].toLowerCase(), a[2] ?? '']));
    if (!VOID.has(tag) && !m[4]) open.push(tag);
  }
  if (open.length && paired) refuse('頁面的標籤沒有成對');
}
export function checkPage(next, now) {
  if (typeof next !== 'string' || next.length > 600000) refuse('頁面太大');
  const a = APP.exec(next), b = APP.exec(now);
  if (!a || !b || next.replace(APP, () => '') !== now.replace(APP, () => '')) refuse('改到頁面的其他部分');
  // 目前官網上就有的寫法（網站改版時加的）可以照用，但必須一模一樣
  const tags = new Set(TAGS), pairs = new Set(), known = new Set(), learn = (tag, attrs) => { tags.add(tag); if (SAME.has(tag)) known.add(tag + JSON.stringify(attrs)); for (const [k, v] of attrs) pairs.add(k + '=' + v); };
  let paired = true;
  try { scan(b[1], learn); } catch { paired = false; try { scan(b[1], learn, false); } catch { /* 看不懂的部分就不照用 */ } }
  scan(a[1], (tag, attrs) => {
    if ((NEVER.has(tag) || !tags.has(tag)) && !known.has(tag + JSON.stringify(attrs))) refuse(`頁面不能放 <${tag}>`);
    for (const [k, v] of attrs) {
      if (k.startsWith('on')) refuse('頁面不能放程式');
      if (pairs.has(k + '=' + v) || ATTRS.has(k) || /^(?:aria|data)-[a-z-]+$/.test(k)) continue;
      if ((k === 'href' || k === 'src') && LOCAL.test(v)) continue;
      refuse(`頁面不能放 ${k}="${v.slice(0, 40)}"`);
    }
  }, paired);
}

/* ---------- 照片：看檔頭確認真的是圖片 ---------- */
export function isPhoto(b) {
  const at = (i, ...v) => v.every((x, n) => b[i + n] === x);
  return b.length > 100 && (at(0, 0xff, 0xd8, 0xff) || at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) || (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)));
}

/* ---------- 豆單 PDF：只收豆單產生器做出來的 ---------- */
// PDF 可以夾帶連結、程式或附件，所以不是「看起來像 PDF」就收：照豆單產生器（admin/pdf.js）的寫法一個物件一個物件讀，
// 只准出現它會用到的名稱；圖片和文字外框放在 stream 裡，那裡面不會有這些東西。
const WORDS = new Set('Type XObject Subtype Image Width Height ColorSpace DeviceRGB DeviceGray BitsPerComponent SMask Filter FlateDecode DCTDecode Length Page Parent MediaBox Contents Resources Pages Kids Count Catalog ViewerPreferences DisplayDocTitle PrintScaling None Title Producer Size Root Info'.split(' '));
export function isSheet(b) {
  const at = (i, n) => String.fromCharCode(...b.subarray(i, i + n)), find = (word, from, max) => { const w = [...word].map(c => c.charCodeAt(0)), end = Math.min(b.length - w.length, from + max); for (let i = from; i <= end; i++) if (w.every((c, n) => b[i + n] === c)) return i; return -1; };
  const plain = s => /^[\x20-\x7e\n]*$/.test(s) && !/[(%#]/.test(s.replace('/Producer(DURAS Menu Maker)', '')) && (s.match(/\/[^\s<>[\]()/]*/g) || []).every(w => WORDS.has(w.slice(1)) || /^\/I\d{1,6}$/.test(w));
  if (b.length < 200 || !/^%PDF-1\.5\n%[\x80-\xff]{4,8}\n$/.test(at(0, find('\n', 9, 12) + 1))) return false;
  let i = find('\n', 9, 12) + 1, objects = 0;
  while (/^\d{1,6} 0 obj\n/.test(at(i, 16))) {
    if (++objects > 2000) return false;
    const end = find('\nendobj\n', i, 20000), stream = find('>>\nstream\n', i, 20000);
    if (stream >= 0 && (end < 0 || stream < end)) {
      const dict = at(i, stream + 2 - i), size = /\/Length (\d{1,8})>>$/.exec(dict); if (!size || !plain(dict)) return false;
      i = stream + 10 + Number(size[1]); if (at(i, 18) !== '\nendstream\nendobj\n') return false; i += 18;
    } else { if (end < 0 || !plain(at(i, end - i))) return false; i = end + 8; }
  }
  const tail = b.length - i < 200000 ? at2(b, i) : ''; return objects > 3 && /^xref\n0 \d+\n(?:\d{10} \d{5} [fn] \n)+trailer\n<<[^()]*>>\nstartxref\n\d+\n%%EOF$/.test(tail) && plain(tail.replace('%%EOF', ''));
}
const at2 = (b, i) => { let s = ''; for (; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
