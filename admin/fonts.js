// 豆單產生器：字體清單與載入。
// 字體都是 SIL OFL 授權，可商用、可印刷。只向 Google Fonts 要「豆單上用到的字」，每套約 70 KB；連不上時改用 jsDelivr 的整套切片。
import {COVER, SYMBOLS} from './cover.js?v=20270101d';

const one = [400, 400];
// tw / cn：繁體、簡體豆單各用哪一套；沒有列出的地區代表該字體缺字太多，不提供。w = [一般, 粗體]
export const CJK_FONTS = [
  {id: 'serif', name: '思源宋體', hint: '端正好讀，印刷首選', back: 'serif', tw: {g: 'Noto Serif TC', w: [400, 700]}, cn: {g: 'Noto Serif SC', w: [400, 700]}},
  {id: 'cactus', name: '仙人掌明體', hint: '活字印刷的老派韻味', back: 'serif', tw: {g: 'Cactus Classical Serif', w: one}, cn: {g: 'Cactus Classical Serif', w: one}},
  {id: 'wenkai', name: '霞鶩文楷', hint: '溫潤的楷書手感', back: 'serif', tw: {g: 'LXGW WenKai TC', w: [400, 700]}, cn: {g: 'LXGW WenKai TC', w: [400, 700]}},
  {id: 'sans', name: '思源黑體', hint: '乾淨俐落，小字清楚', back: 'sans', tw: {g: 'Noto Sans TC', w: [400, 700]}, cn: {g: 'Noto Sans SC', w: [400, 700]}},
  {id: 'round', name: '昭源圓體', hint: '圓潤親切', back: 'sans', tw: {g: 'Chiron GoRound TC', w: [400, 700]}, cn: {g: 'Chiron GoRound TC', w: [400, 700]}},
  {id: 'lubri', name: '滑油字', hint: '復古窄體，大標很有份量', back: 'sans', tw: {g: 'WDXL Lubrifont TC', w: one}, cn: {g: 'WDXL Lubrifont SC', w: one}},
  {id: 'marker', name: '霞鶩漫黑', hint: '像手寫招牌的麥克筆字', back: 'sans', tw: {g: 'LXGW Marker Gothic', w: one}, cn: {g: 'LXGW Marker Gothic', w: one}},
  {id: 'huninn', name: '粉圓體', hint: '軟糯可愛', back: 'sans', tw: {g: 'Huninn', w: one}},
  {id: 'iansui', name: '芫荽', hint: '鉛筆手寫感', back: 'serif', tw: {g: 'Iansui', w: one}},
  {id: 'mashan', name: '馬善政毛筆', hint: '毛筆大字，適合標題', back: 'serif', cn: {g: 'Ma Shan Zheng', w: one}},
  {id: 'xiaowei', name: '站酷小薇', hint: '纖細秀氣', back: 'serif', cn: {g: 'ZCOOL XiaoWei', w: one}}
];
// 只收數字等高的西文字體，價格才會對齊。scale 讓英數與中文字看起來一樣大
export const LATIN_FONTS = [
  {id: 'none', name: '跟中文字體一致', hint: '用中文字體自己的英數字'},
  {id: 'garamond', name: 'EB Garamond', hint: '書籍感，百搭', g: 'EB Garamond', w: [500, 600], scale: 1.13},
  {id: 'cormorant', name: 'Cormorant', hint: '纖細優雅', g: 'Cormorant Infant', w: [500, 700], scale: 1.2},
  {id: 'caslon', name: 'Libre Caslon', hint: '古典、份量足', g: 'Libre Caslon Text', w: [400, 700], scale: 1.0},
  {id: 'bodoni', name: 'Bodoni Moda', hint: '粗細對比強，時髦', g: 'Bodoni Moda', w: [500, 700], scale: 1.05},
  {id: 'marcellus', name: 'Marcellus', hint: '羅馬碑刻', g: 'Marcellus', w: one, scale: 1.05},
  {id: 'oranienbaum', name: 'Oranienbaum', hint: '窄身高挑', g: 'Oranienbaum', w: one, scale: 1.12},
  {id: 'josefin', name: 'Josefin Sans', hint: '裝飾藝術的幾何感', g: 'Josefin Sans', w: [400, 600], scale: 1.06},
  {id: 'jost', name: 'Jost', hint: '現代簡潔', g: 'Jost', w: [400, 600], scale: 1.03}
];
export const cjkFont = id => CJK_FONTS.find(f => f.id === id) || CJK_FONTS[0];
export const latinFont = id => LATIN_FONTS.find(f => f.id === id) || LATIN_FONTS[0];
export const fontsFor = region => CJK_FONTS.filter(f => f[region]);

const LATIN = new Set(LATIN_FONTS.map(f => f.g));
const slug = g => g.toLowerCase().replace(/ /g, '-');
const alias = (g, w) => `dm-${slug(g)}-${w}`;
const SYSTEM = {serif: '"Songti TC","Songti SC","Noto Serif CJK TC",serif', sans: '"PingFang TC","PingFang SC","Noto Sans CJK TC","Microsoft JhengHei",sans-serif'};
// 缺字時的後備：同風格的思源 SC（繁簡都收）
const BACK = {serif: ['Noto Serif SC', [400, 700]], sans: ['Noto Sans SC', [400, 700]]};

// 依樣式選出 Type 需要的 CSS font-family
export function facesFor(region, {title, body, latin}) {
  const pick = id => {
    const f = cjkFont(id)[region] ? cjkFont(id) : CJK_FONTS[0], s = f[region], b = BACK[f.back];
    const stack = i => `"${alias(s.g, s.w[i])}","${alias(b[0], b[1][i])}",${SYSTEM[f.back]}`;
    return {r: stack(0), b: stack(1)};
  };
  const l = latinFont(latin);
  return {title: pick(title), body: pick(body), latin: l.g ? {r: `"${alias(l.g, l.w[0])}"`, b: `"${alias(l.g, l.w[1])}"`, scale: l.scale} : null};
}

/* ---------- 載入 ---------- */
const FACES = new Map();     // alias → {g, w, have:Set, files:[ArrayBuffer], cdn:boolean, single:boolean}
for (const f of CJK_FONTS) for (const r of ['tw', 'cn']) if (f[r]) f[r].w.forEach(w => FACES.set(alias(f[r].g, w), {g: f[r].g, w, single: f[r].w[0] === f[r].w[1]}));
for (const f of LATIN_FONTS) if (f.g) f.w.forEach(w => FACES.set(alias(f.g, w), {g: f.g, w, single: f.w[0] === f.w[1], latin: true}));
for (const f of FACES.values()) { f.have = new Set(); f.files = []; f.wait = Promise.resolve(); }
export const faceInfo = name => FACES.get(name);

const bits = {}, marks = {};
function covers(g, ch) {
  const c = ch.codePointAt(0), data = COVER[g];
  if (c < 0xA1 || c === 0x3000) return true;
  if (c < 0x4E00 || c > 0x9FFF) {
    if (!SYMBOLS[g]) return true;
    if (!marks[g]) { let at = 0; marks[g] = SYMBOLS[g].split(',').map(t => { const [d, n = '0'] = t.split('.'), a = at + parseInt(d, 36); at = a + parseInt(n, 36); return [a, at]; }); }
    return marks[g].some(([a, b]) => c >= a && c <= b);
  }
  if (!data) return !LATIN.has(g);
  if (!bits[g]) bits[g] = Uint8Array.from(atob(data), x => x.charCodeAt(0));
  return !!(bits[g][(c - 0x4E00) >> 3] & (1 << ((c - 0x4E00) & 7)));
}
export function missingIn(region, id, text) {
  const s = cjkFont(id)[region];
  return s ? [...new Set(text)].filter(ch => !covers(s.g, ch)) : [];
}

const LATIN_SET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:;!?&@#%()/+-–—*\'"“”‘’…·×°$¥€~'].join('');
let failed = false, pause = 0;                    // 連不上時先停 30 秒，不要每打一個字就重試
export const fontTrouble = () => failed;
export const retryFonts = () => { pause = 0; failed = false; };

async function google(face, name, chars) {
  const fam = face.g.replace(/ /g, '+') + (face.single ? '' : `:wght@${face.w}`);
  const css = await (await fetchOk(`https://fonts.googleapis.com/css2?family=${fam}&text=${encodeURIComponent(chars)}`)).text();
  const url = (css.match(/url\((https:[^)]+)\)/) || [])[1];
  if (!url) throw new Error('no font url');
  const buf = await (await fetchOk(url)).arrayBuffer();
  const range = [...chars].map(c => 'U+' + c.codePointAt(0).toString(16)).join(',');
  const ff = new FontFace(name, buf.slice(0), {unicodeRange: range});
  await ff.load(); document.fonts.add(ff); face.files.push(buf);
}
async function cdn(face, name, chars) {
  if (!face.cdn) {
    // 大陸有些網路連不到 cdn 主站，換 jsDelivr 的另一個入口
    let base, css;
    for (const host of ['cdn', 'fastly']) try { base = `https://${host}.jsdelivr.net/npm/@fontsource/${slug(face.g)}@6/`; css = await (await fetchOk(`${base}${face.w}.css`)).text(); break; } catch (e) { if (host === 'fastly') throw e; }
    const st = document.createElement('style');
    st.textContent = css.replace(/font-family:\s*'[^']+'/g, `font-family:'${name}'`).replace(/font-weight:\s*\d+/g, 'font-weight:400').replace(/url\(\.\//g, `url(${base}`);
    document.head.append(st); face.cdn = true;
  }
  await document.fonts.load(`40px "${name}"`, chars);
}
async function fetchOk(url) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
  try { const r = await fetch(url, {signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer'}); if (!r.ok) throw new Error('HTTP ' + r.status); return r; }
  finally { clearTimeout(t); }
}
async function need(name, chars) {
  const face = FACES.get(name);
  if (!face || Date.now() < pause) return false;
  if (face.latin) chars = [...new Set([...chars, ...LATIN_SET])];
  const job = face.wait.then(async () => {
    const list = [...chars].filter(c => !face.have.has(c));
    if (!list.length) return false;
    for (let i = 0; i < list.length; i += 380) {
      const part = list.slice(i, i + 380).join('');
      try { if (face.cdn) await cdn(face, name, part); else await google(face, name, part); }
      catch { try { await cdn(face, name, part); } catch { failed = true; pause = Date.now() + 3e4; return false; } }
      for (const c of part) face.have.add(c);
    }
    failed = false;
    return true;
  });
  face.wait = job.catch(() => {});
  return job;
}

// 常用詞先一起抓，編輯時就不用每打一個字下載一次
const COMMON = {
  tw: '咖啡豆單熟生濾掛耳包禮盒精品莊園系列產地處理法海拔風味規格價格淺中深烘焙半磅一磅公斤克入盒元起免運滿以上未稅含訂購洽詢電話地址台北中南高雄市區路街號樓日曬水洗蜜厭氧發酵葡萄乾衣索比亞肯哥倫巴西瓜地馬拉宏都拉斯大黎加尼巴拿馬薩爾多瓦盧安達印藝伎卡杜艾度波旁鐵皮帕瑪原生種花香果茶柑橘檸檬莓藍黑草紅桃杏梅李蘋梨鳳梨芒荔枝熱帶堅核桃榛巧克力可焦糖蜂蜜奶油香草楓糖黃紅糖酒酸甜明亮柔順醇厚餘韻、，。：（）年月到港展場新品推薦限量',
  cn: '咖啡豆单熟生滤挂耳包礼盒精品庄园系列产地处理法海拔风味规格价格浅中深烘焙半磅一磅公斤克入盒元起免运满以上未税含订购咨询电话地址厦门市区路街号楼日晒水洗蜜厌氧发酵葡萄干埃塞俄比亚肯尼哥伦巴西危地马拉洪宏都拉斯达黎加尼巴拿马萨尔多瓦卢旺达印云南普洱艺伎瑰夏卡杜艾度波旁铁皮帕玛原生种花香果茶柑橘柠檬莓蓝黑草红桃杏梅李苹梨凤梨芒荔枝热带坚核桃榛巧克力可焦糖蜂蜜奶油香草枫糖黄红糖酒酸甜明亮柔顺醇厚余韵、，。：（）年月到港展场新品推荐限量'
};
// type.used 記錄了每個 font-family 用到的字；載入缺的字，有新字載入時回傳 true
export async function ensure(type, region) {
  const want = new Map(), add = (k, set) => { const s = want.get(k) || new Set(); for (const c of set) s.add(c); want.set(k, s); };
  for (const [css, set] of type.used) {
    const names = [...css.matchAll(/"(dm-[^"]+)"/g)].map(m => m[1]); let rest = [...set];
    names.forEach((name, i) => {
      const face = FACES.get(name); if (!face || !rest.length) return;
      if (face.latin) { const lat = c => c.codePointAt(0) < 0x2E80 && covers(face.g, c); add(name, rest.filter(lat)); rest = rest.filter(c => !lat(c)); return; }
      const here = rest.filter(c => covers(face.g, c)); rest = rest.filter(c => !covers(face.g, c));
      if (here.length) add(name, i === 0 || !names[0].startsWith('dm-') ? new Set([...here, ...COMMON[region]].filter(c => covers(face.g, c))) : here);
    });
  }
  const done = await Promise.all([...want].map(([k, s]) => need(k, s)));
  return done.some(Boolean);
}
