// DURAS 商品後台：在瀏覽器裡編輯 tw／cn 的 catalog.js，並透過 GitHub API 一次寫回儲存庫。
// GitHub Pages 會在寫入後自動重新部署，官網約一分鐘內更新。Token 只存在使用者自己的瀏覽器。
(() => {
'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const ICONS = window.DURAS_ICONS || {};
const PR = window.DURAS_PRERENDER;

const REGIONS = {
  tw: {label: '台灣站', eyebrow: 'TAIWAN · 台灣站', currency: 'NT$', cats: ['roasted', 'green', 'drip'], inquiry: '台幣價格洽詢', lang: 'zh-Hant'},
  cn: {label: '大陸站', eyebrow: 'MAINLAND · 大陸站', currency: '¥', cats: ['roasted', 'drip'], inquiry: '价格咨询', lang: 'zh-Hans'}
};
const CATS = {
  roasted: {label: '精品熟豆', key: 'roasted'},
  green: {label: '生豆代烘', key: 'green'},
  drip: {label: '精品耳掛', key: 'dripBags'}
};
// 與 app.js 的 originEN 相同：這些產地網站會自動顯示英文，不必另存 originEn。
const APP_ORIGIN_EN = {'巴拿馬': 'PANAMA', '宏都拉斯': 'HONDURAS', '洪都拉斯': 'HONDURAS', '哥斯大黎加': 'COSTA RICA', '哥斯达黎加': 'COSTA RICA', '印尼': 'INDONESIA', '衣索比亞': 'ETHIOPIA', '衣索比亚': 'ETHIOPIA', '埃塞俄比亚': 'ETHIOPIA', '瓜地馬拉': 'GUATEMALA', '危地马拉': 'GUATEMALA'};
const SUGGEST_EN = {...APP_ORIGIN_EN, '巴拿马': 'PANAMA', '哥倫比亞': 'COLOMBIA', '哥伦比亚': 'COLOMBIA', '肯亞': 'KENYA', '肯尼亚': 'KENYA', '巴西': 'BRAZIL', '秘魯': 'PERU', '秘鲁': 'PERU', '盧安達': 'RWANDA', '卢旺达': 'RWANDA', '薩爾瓦多': 'EL SALVADOR', '萨尔瓦多': 'EL SALVADOR', '尼加拉瓜': 'NICARAGUA', '墨西哥': 'MEXICO', '葉門': 'YEMEN', '也门': 'YEMEN', '台灣': 'TAIWAN', '雲南': 'YUNNAN', '云南': 'YUNNAN', '牙買加': 'JAMAICA', '牙买加': 'JAMAICA', '夏威夷': 'HAWAII'};
const ORIGINS = {
  tw: ['宏都拉斯', '哥斯大黎加', '衣索比亞', '瓜地馬拉', '巴拿馬', '哥倫比亞', '肯亞', '巴西', '印尼', '台灣'],
  cn: ['洪都拉斯', '哥斯达黎加', '埃塞俄比亚', '危地马拉', '巴拿马', '哥伦比亚', '肯尼亚', '巴西', '印尼', '云南']
};
const PROCESSES = {
  tw: ['日曬', '水洗', '蜜處理', '厭氧', '葡萄乾蜜處理', '半水洗'],
  cn: ['日晒', '水洗', '蜜处理', '厌氧', '葡萄干蜜处理', '半水洗']
};
// 快捷選單的常用詞。實際顯示時，會把目前商品已用過的詞排在前面，再補上這些常用詞。
const VARIETIES = {
  tw: ['藝伎', '帕卡瑪拉', '波旁', '粉紅波旁', '卡杜拉', '卡杜艾', '紅卡度艾', '黃卡杜艾', '帕卡斯', '鐵比卡', '帕萊內馬', '原生種', 'SL28', 'SL34'],
  cn: ['瑰夏', '艺伎', '帕卡马拉', '波旁', '粉红波旁', '卡杜拉', '卡杜艾', '红卡度艾', '黄卡杜艾', '帕卡斯', '铁皮卡', '帕莱内马', '原生种', 'SL28', 'SL34']
};
// 風味分組對應官網的四個「風味方向」，另加口感與酸質。
const FLAVOR_GROUPS = {
  tw: [
    ['花香・茶感', ['花香', '白花', '茉莉花', '橙花', '玫瑰', '接骨木', '佛手柑', '紅茶', '烏龍茶', '伯爵茶']],
    ['明亮果韻', ['柑橘', '檸檬', '香橙', '橘子醬', '葡萄柚', '莓果', '藍莓', '覆盆子', '草莓', '葡萄', '楊桃', '山竹', '桃子香', '杏桃', '西洋梨', '李子', '梅子', '甜瓜', '熱帶水果', '百香果', '芒果', '蘋果']],
    ['堅果・可可', ['堅果', '杏仁', '榛果', '可可', '可可茶', '巧克力', '黑巧克力', '牛奶巧克力']],
    ['蜂蜜・糖香', ['蜂蜜', '焦糖', '紅糖', '黑糖', '棕糖', '黃糖', '蔗糖甜', '楓糖', '太妃糖', '香草', '奶油']],
    ['口感・酸質', ['口感飽和', '飽滿立體', '濃郁絲滑', '果汁感', '乾淨', '圓潤', '明亮的酸值', '清爽的果酸', '柑橘酸甜', '尾韻悠長', '酒釀發酵香氣']]
  ],
  cn: [
    ['花香・茶感', ['花香', '白花', '茉莉花', '橙花', '玫瑰', '接骨木', '佛手柑', '红茶', '乌龙茶', '伯爵茶']],
    ['明亮果韵', ['柑橘', '柠檬', '香橙', '橘子酱', '葡萄柚', '莓果', '蓝莓', '覆盆子', '草莓', '葡萄', '杨桃', '山竹', '桃子香', '杏桃', '西洋梨', '李子', '梅子', '甜瓜', '热带水果', '百香果', '芒果', '苹果']],
    ['坚果・可可', ['坚果', '杏仁', '榛果', '可可', '可可茶', '巧克力', '黑巧克力', '牛奶巧克力']],
    ['蜂蜜・糖香', ['蜂蜜', '焦糖', '红糖', '黑糖', '棕糖', '黄糖', '蔗糖甜', '枫糖', '太妃糖', '香草', '奶油']],
    ['口感・酸质', ['口感饱和', '饱满立体', '浓郁丝滑', '果汁感', '干净', '圆润', '明亮的酸值', '清爽的果酸', '柑橘酸甜', '尾韵悠长', '酒酿发酵香气']]
  ]
};
const PHOTO_MAX = 1400, PHOTO_QUALITY = 0.85, MAX_FILE_BYTES = 30 * 1024 * 1024;
const SETTINGS_KEY = 'duras-admin-settings-v1', TOKEN_KEY = 'duras-admin-token-v1', LOGIN_KEY = 'duras-admin-login-v1';
const OAUTH_STATE_KEY = 'duras-admin-oauth-state', OAUTH_REMEMBER_KEY = 'duras-admin-oauth-remember', STASH_KEY = 'duras-admin-stash-v1';
const safeImage = s => typeof s === 'string' && /^assets\/products\/[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp)$/i.test(s) && !s.includes('..') ? s : '';
const iconSvg = key => ICONS[key] ? `<svg viewBox="0 0 64 64" aria-hidden="true">${ICONS[key].svg}</svg>` : '';
const fmt = n => Number(n).toLocaleString('zh-TW');

/* ---------- 設定與 Token ---------- */
function detectRepo() {
  const host = location.hostname.match(/^([^.]+)\.github\.io$/i);
  const first = location.pathname.split('/').filter(Boolean)[0];
  return host && first && first !== 'admin' ? {owner: host[1], repo: first} : {owner: 'xieyaozhong', repo: 'DURAS'};
}
function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {}; } catch { /* 無法使用瀏覽器儲存時用預設值 */ }
  const detected = detectRepo();
  return {owner: saved.owner || detected.owner, repo: saved.repo || detected.repo, branch: saved.branch || ''};
}
const tokenStore = {
  get() { try { return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } },
  set(token, remember) {
    try {
      sessionStorage.setItem(TOKEN_KEY, token);
      if (remember) localStorage.setItem(TOKEN_KEY, token); else localStorage.removeItem(TOKEN_KEY);
    } catch { /* 只保留在記憶體中 */ }
  },
  clear() { try { sessionStorage.removeItem(TOKEN_KEY); localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } },
  remembered() { try { return !!localStorage.getItem(TOKEN_KEY); } catch { return false; } }
};

// 「用 GitHub 登入」：admin/login-config.js 填入 GitHub App 的 Client ID 與 Cloudflare 登入中繼網址後啟用。
const LOGIN_CONFIG = (() => {
  const c = window.DURAS_ADMIN_LOGIN || {};
  const clientId = typeof c.clientId === 'string' ? c.clientId.trim() : '';
  const tokenProxy = typeof c.tokenProxy === 'string' ? c.tokenProxy.trim().replace(/\/+$/, '') : '';
  return clientId && /^https:\/\//.test(tokenProxy) ? {clientId, tokenProxy} : null;
})();
const loginStore = {
  get() {
    try {
      const saved = JSON.parse(localStorage.getItem(LOGIN_KEY) || sessionStorage.getItem(LOGIN_KEY) || 'null');
      return saved && saved.accessToken ? saved : null;
    } catch { return null; }
  },
  set(login, remember) {
    try {
      const text = JSON.stringify(login);
      sessionStorage.setItem(LOGIN_KEY, text);
      if (remember) localStorage.setItem(LOGIN_KEY, text); else localStorage.removeItem(LOGIN_KEY);
    } catch { /* 只保留在記憶體中 */ }
  },
  clear() { try { sessionStorage.removeItem(LOGIN_KEY); localStorage.removeItem(LOGIN_KEY); } catch { /* ignore */ } },
  remembered() { try { return !!localStorage.getItem(LOGIN_KEY); } catch { return false; } }
};
const savedLogin = LOGIN_CONFIG ? loginStore.get() : null;

const state = {
  settings: loadSettings(),
  login: savedLogin,               // {accessToken, refreshToken, expiresAt, refreshExpiresAt}；用 Token 連結時為 null
  token: savedLogin ? savedLogin.accessToken : tokenStore.get(),
  user: '',
  branch: '',
  canPush: null,
  region: 'tw',
  category: 'roasted',
  query: '',
  data: {tw: null, cn: null},      // {sourceText, catalog, draft}
  pending: new Map(),              // 'tw/assets/products/x.jpg' → {blob, url, published}
  previewSources: {},
  blessings: ''
};

/* ---------- GitHub API ---------- */
class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const encPath = path => path.split('/').map(encodeURIComponent).join('/');
function explain(res, data) {
  const msg = (data && data.message) || '';
  if (res.status === 401) return state.login ? 'GitHub 登入已過期，請重新登入。' : 'Token 無效或已過期，請重新連結 GitHub。';
  if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') return 'GitHub 暫時限制查詢次數，請稍候幾分鐘，或先登入 GitHub。';
  if (res.status === 403) return state.login ? '你的 GitHub 帳號沒有這個網站的寫入權限，或 GitHub App 的 Contents 權限不是「Read and write」。' : 'Token 沒有寫入權限。請確認 Token 有選這個儲存庫，且 Contents 權限是「Read and write」。';
  if (res.status === 404) return state.login ? '找不到儲存庫。請確認 GitHub App 已安裝到這個儲存庫（Install App → Only select repositories），且你的帳號有權限。' : '找不到儲存庫或檔案。請確認 Token 有這個儲存庫的權限，或檢查「進階設定」。';
  if (res.status === 409) return `儲存庫目前無法更新${msg ? '（' + msg + '）' : ''}。`;
  if (res.status === 422) return `網站在發布期間剛好被其他人更新${msg ? '（' + msg + '）' : ''}，請再發布一次。`;
  return `GitHub 回應錯誤 ${res.status}${msg ? '：' + msg : ''}`;
}
async function gh(path, options = {}, retried = false) {
  const {method = 'GET', body, raw = false} = options;
  // GitHub App 的登入權杖約 8 小時到期，到期前自動換新。
  if (!retried && state.login && state.login.expiresAt && Date.now() > state.login.expiresAt - 120000) {
    try { await refreshLogin(); } catch { /* 交給下方請求回報 */ }
  }
  const {owner, repo} = state.settings;
  const url = path.startsWith('https://') ? path : `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}${path}`;
  const headers = {Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'};
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  if (body) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(url, {method, headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store'});
  } catch {
    throw new ApiError(0, '網路連線失敗，請確認網路後再試一次。');
  }
  if (!res.ok) {
    if (res.status === 401 && state.login && !retried) {
      let refreshed = true;
      try { await refreshLogin(); } catch { refreshed = false; }
      if (refreshed) return gh(path, options, true);
    }
    let data = {};
    try { data = await res.json(); } catch { /* 非 JSON 錯誤 */ }
    throw new ApiError(res.status, explain(res, data));
  }
  if (raw) return res.text();
  return res.status === 204 ? null : res.json();
}
const readFile = (path, ref) => gh(`/contents/${encPath(path)}${ref ? '?ref=' + encodeURIComponent(ref) : ''}`, {raw: true});

/* ---------- catalog.js ---------- */
function parseCatalog(text) {
  const start = text.indexOf('{'), end = text.lastIndexOf('}');
  if (/window\.DURAS_CATALOG\s*=/.test(text.slice(0, Math.max(start, 0))) && end > start) {
    try { return JSON.parse(text.slice(start, end + 1)); } catch { /* 交給下方以腳本方式讀取 */ }
  }
  const sandbox = {};
  new Function('window', text)(sandbox);
  if (!sandbox.DURAS_CATALOG) throw new Error('catalog.js 的格式無法辨識。');
  return clone(sandbox.DURAS_CATALOG);
}
const serializeCatalog = catalog => 'window.DURAS_CATALOG = ' + JSON.stringify(catalog, null, 2) + ';\n';
function imagesOf(catalog) {
  const used = new Set();
  for (const {key} of Object.values(CATS)) for (const p of catalog[key] || []) if (safeImage(p.image)) used.add(p.image);
  return used;
}

async function loadRegion(region, {force = false} = {}) {
  if (state.data[region] && !force) return state.data[region];
  const path = `${region}/catalog.js`;
  let text;
  try {
    text = await readFile(path, state.token ? state.branch : '');
  } catch (err) {
    if (state.token) throw err;
    // 未連結時 GitHub 公開 API 有次數限制，改讀已發布的網站檔案。
    const res = await fetch(`../${path}?v=${Date.now()}`, {cache: 'no-store'});
    if (!res.ok) throw err;
    text = await res.text();
  }
  const catalog = parseCatalog(text);
  state.data[region] = {sourceText: text, catalog, draft: clone(catalog)};
  return state.data[region];
}

// 發布時若網站資料已被別人更新，把「我的變更」逐項套用到最新版本上。
function rebaseDraft(base, mine, remote) {
  const out = clone(remote);
  for (const {key} of Object.values(CATS)) {
    const b = base[key] || [], m = mine[key] || [];
    if (!b.length && !m.length) continue;
    const list = out[key] || (out[key] = []);
    const baseById = new Map(b.map(p => [p.id, p]));
    const mineIds = new Set(m.map(p => p.id));
    for (const p of b) if (!mineIds.has(p.id)) { const i = list.findIndex(x => x.id === p.id); if (i >= 0) list.splice(i, 1); }
    for (const p of m) {
      const original = baseById.get(p.id);
      if (original && same(original, p)) continue;
      const i = list.findIndex(x => x.id === p.id);
      if (i >= 0) list[i] = clone(p); else list.push(clone(p));
    }
    const baseOrder = b.map(p => p.id).filter(id => mineIds.has(id));
    const mineOrder = m.map(p => p.id).filter(id => baseById.has(id));
    if (!same(baseOrder, mineOrder)) {
      const rank = new Map(m.map((p, i) => [p.id, i]));
      list.sort((x, y) => (rank.has(x.id) ? rank.get(x.id) : 1e9) - (rank.has(y.id) ? rank.get(y.id) : 1e9));
    }
  }
  return out;
}

function diff(region) {
  const d = state.data[region];
  if (!d) return [];
  const out = [];
  for (const cat of REGIONS[region].cats) {
    const key = CATS[cat].key, before = d.catalog[key] || [], after = d.draft[key] || [];
    const beforeById = new Map(before.map(p => [p.id, p])), afterById = new Map(after.map(p => [p.id, p]));
    for (const p of after) {
      const o = beforeById.get(p.id);
      if (!o) out.push({type: 'add', label: '新增', p, cat});
      else if (!same(o, p)) {
        const onlyVisibility = same({...o, hidden: undefined}, {...p, hidden: undefined});
        out.push(onlyVisibility ? {type: p.hidden ? 'hide' : 'show', label: p.hidden ? '下架' : '重新上架', p, cat} : {type: 'edit', label: '修改', p, cat});
      }
    }
    for (const p of before) if (!afterById.has(p.id)) out.push({type: 'delete', label: '刪除', p, cat});
    const beforeOrder = before.map(p => p.id).filter(id => afterById.has(id));
    const afterOrder = after.map(p => p.id).filter(id => beforeById.has(id));
    if (!same(beforeOrder, afterOrder)) out.push({type: 'order', label: '排序', p: null, cat});
  }
  return out;
}

/* ---------- 預覽（與官網相同的頁面範本） ---------- */
async function previewSources(region) {
  if (state.previewSources[region]) return state.previewSources[region];
  const get = async path => {
    const res = await fetch(`../${path}`, {cache: 'no-cache'});
    if (!res.ok) throw new Error(`無法讀取 ${path}`);
    return res.text();
  };
  const [app, siteConfig, icons] = await Promise.all([get(`${region}/app.js`), get(`${region}/site-config.js`), get('shared/product-icons.js').catch(() => '')]);
  return (state.previewSources[region] = {app, siteConfig, icons});
}
function runScripts(scripts, globals) {
  const names = Object.keys(globals);
  new Function(...names, scripts.join('\n;\n'))(...names.map(name => globals[name]));
}
function imageUrl(region, path) {
  const pending = state.pending.get(`${region}/${path}`);
  return pending ? pending.url : `../${region}/${path}`;
}
function swapPending(region, html) {
  for (const [key, value] of state.pending) {
    if (!key.startsWith(region + '/')) continue;
    html = html.split(`src="${key.slice(region.length + 1)}"`).join(`src="${value.url}"`);
  }
  return html;
}
function previewDoc(region, page, body, css = '') {
  const base = new URL(`../${region}/`, location.href).href;
  return `<!doctype html><html lang="${REGIONS[region].lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${esc(base)}" target="_blank"><link rel="stylesheet" href="site.css"><link rel="stylesheet" href="premium.css"><style>html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--paper)}a,button{pointer-events:none}${css}</style></head><body data-region="${region}" data-page="${page}">${body}</body></html>`;
}

/* ---------- 畫面 ---------- */
const listItems = (which = 'draft', region = state.region, cat = state.category) => {
  const d = state.data[region];
  return d ? d[which][CATS[cat].key] || [] : [];
};
function draftList(region, cat) {
  const draft = state.data[region].draft, key = CATS[cat].key;
  return draft[key] || (draft[key] = []);
}
function priceText(region, p, cat) {
  const cur = REGIONS[region].currency;
  if (cat === 'green' && Array.isArray(p.tiers) && p.tiers.length) {
    const first = [...p.tiers].sort((a, b) => a.minimumKg - b.minimumKg)[0];
    return `${cur}${fmt(first.unitPrice)}／公斤起（未稅）`;
  }
  const specs = p.variants && p.variants.length ? p.variants : [{weight: p.weight, price: p.price}];
  return specs.map(s => `${s.weight || '—'} ${Number.isFinite(s.price) ? cur + fmt(s.price) : '洽詢'}`).join('｜');
}
function thumb(region, p) {
  const photo = safeImage(p.image);
  if (photo) return `<span class="thumb"><img src="${esc(imageUrl(region, photo))}" alt="" loading="lazy"></span>`;
  if (ICONS[p.icon]) return `<span class="thumb">${iconSvg(p.icon)}</span>`;
  return '<span class="thumb label">DURAS<i></i></span>';
}

function renderTabs() {
  const region = state.region;
  $('#cat-tabs').innerHTML = REGIONS[region].cats.map(cat => {
    const n = listItems('draft', region, cat).length;
    return `<button type="button" data-cat="${cat}" aria-pressed="${cat === state.category}">${CATS[cat].label}<b>${n}</b></button>`;
  }).join('');
}

function renderList() {
  const list = $('#product-list'), d = state.data[state.region];
  if (!d) { list.innerHTML = ''; $('#deleted-list').innerHTML = ''; return; }
  const all = listItems(), originals = listItems('catalog');
  const q = state.query.trim().toLowerCase();
  const rows = all.map((p, i) => ({p, i})).filter(({p}) => !q || [p.name, p.origin, p.process, p.variety, p.series, ...(p.notes || [])].join(' ').toLowerCase().includes(q));
  list.innerHTML = rows.length ? rows.map(({p, i}) => {
    const original = originals.find(x => x.id === p.id);
    const badges = [!original ? '<span class="badge new">新增・未發布</span>' : !same(original, p) ? '<span class="badge edit">已修改・未發布</span>' : '', p.hidden ? '<span class="badge off">已下架</span>' : ''].join('');
    const meta = [p.origin, p.process, priceText(state.region, p, state.category)].filter(Boolean).map(esc).join(' · ');
    return `<li class="item${p.hidden ? ' is-hidden' : ''}">
      <button type="button" class="item-open" data-edit="${esc(p.id)}" aria-label="編輯 ${esc(p.name)}">${thumb(state.region, p)}<span class="item-main"><strong>${esc(p.name)}</strong><small>${meta}</small>${badges ? `<span class="badges">${badges}</span>` : ''}</span></button>
      <span class="order"><button type="button" data-move="-1" data-id="${esc(p.id)}" aria-label="${esc(p.name)} 往前移" ${q || i === 0 ? 'disabled' : ''}>↑</button><button type="button" data-move="1" data-id="${esc(p.id)}" aria-label="${esc(p.name)} 往後移" ${q || i === all.length - 1 ? 'disabled' : ''}>↓</button></span>
    </li>`;
  }).join('') : `<li class="empty">${q ? '找不到符合的商品。' : `這個分類還沒有商品，按「新增商品」開始上架。`}</li>`;

  const removed = originals.filter(p => !all.some(x => x.id === p.id));
  $('#deleted-list').innerHTML = removed.length ? `<section class="deleted"><h3>已刪除，發布後會從官網移除</h3><ul>${removed.map(p => `<li><span>${esc(p.name)}</span><button type="button" class="text-button" data-restore="${esc(p.id)}">復原</button></li>`).join('')}</ul></section>` : '';
}

function renderBar() {
  const changes = diff(state.region);
  const other = state.region === 'tw' ? 'cn' : 'tw', otherCount = diff(other).length;
  $('#publish-bar').classList.toggle('dirty', changes.length > 0);
  $('#change-summary').innerHTML = (changes.length ? `<b>${changes.length}</b> 項變更尚未發布到${REGIONS[state.region].label}` : `${REGIONS[state.region].label}沒有未發布的變更`) + (otherCount ? `<br><small>${REGIONS[other].label}另有 ${otherCount} 項未發布</small>` : '');
  $('#publish').disabled = !changes.length;
  $('#preview-page').disabled = !state.data[state.region];
}

function renderAccount() {
  const connected = !!(state.token && state.user);
  $('#account-button').classList.toggle('connected', connected);
  $('#account-label').textContent = connected ? '@' + state.user : LOGIN_CONFIG ? '用 GitHub 登入' : '連結 GitHub';
  $('#connect-notice').hidden = connected;
  $('#notice-title').textContent = LOGIN_CONFIG ? '要同步到官網，請先用 GitHub 登入' : '要同步到官網，請先連結 GitHub';
  $('#notice-connect').textContent = LOGIN_CONFIG ? '用 GitHub 登入' : '連結 GitHub';
  $('#account-connected').hidden = !connected;
  $('#login-section').hidden = connected || !LOGIN_CONFIG;
  $('#token-area').hidden = connected || (!!LOGIN_CONFIG && !state.showTokenForm);
  $('#show-token').hidden = !!state.showTokenForm;
  $('#login-setup-hint').hidden = connected || !!LOGIN_CONFIG;
  $('#account-method').textContent = state.login ? '登入方式：GitHub 登入（到期前自動續期）' : '登入方式：GitHub Token';
  $('#account-user').textContent = '@' + state.user;
  const {owner, repo} = state.settings;
  $('#account-repo').textContent = `儲存庫：${owner}/${repo}（${state.branch || '預設分支'}）` + (state.canPush === false ? '　⚠ 這個帳號沒有寫入權限' : '');
  $('#howto-repo').textContent = `${owner}/${repo}`;
  $('#set-owner').value = owner;
  $('#set-repo').value = repo;
  $('#set-branch').value = state.settings.branch;
}

function renderAll() {
  const region = state.region;
  $$('.region-switch button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.region === region)));
  $('#region-eyebrow').textContent = REGIONS[region].eyebrow;
  $('#site-link').href = `../${region}/coffee.html`;
  renderTabs();
  renderList();
  renderBar();
}

let toastTimer;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3800);
}
function setStatus(message, error = false) {
  const el = $('#load-status');
  el.textContent = message;
  el.hidden = !message;
  el.classList.toggle('error', error);
}

async function showRegion(region) {
  state.region = region;
  if (!REGIONS[region].cats.includes(state.category)) state.category = 'roasted';
  renderAll();
  if (state.data[region]) { setStatus(''); return; }
  setStatus('載入商品中⋯');
  try {
    await loadRegion(region);
    setStatus('');
  } catch (err) {
    setStatus(`商品載入失敗：${err.message}`, true);
  }
  if (state.region === region) renderAll();
}

/* ---------- 編輯器 ---------- */
let edit = null;
const editor = $('#editor');

function uniqueId(region, cat) {
  const taken = new Set(Object.values(CATS).flatMap(({key}) => (state.data[region].draft[key] || []).concat(state.data[region].catalog[key] || []).map(p => p.id)));
  const prefix = `${region}-${cat === 'green' ? 'green-' : cat === 'drip' ? 'drip-' : ''}`;
  let id = prefix + Date.now().toString(36);
  while (taken.has(id)) id = prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  return id;
}
function newProduct(region, cat) {
  const id = uniqueId(region, cat);
  if (cat === 'green') {
    return {id, name: '', variety: null, origin: null, process: null, altitude: null, notes: [], price: null, weight: '公斤',
      tiers: [{unitPrice: null, minimumKg: 1}, {unitPrice: null, minimumKg: 5}, {unitPrice: null, minimumKg: 30}],
      series: null, sourceNumber: null, batch: state.data[region].catalog.greenArrivalMonth || null, currency: 'TWD', taxIncluded: false};
  }
  return {id, name: '', variety: null, process: null, origin: null, altitude: null, weight: cat === 'drip' ? '10 入' : '半磅', price: null, notes: []};
}

function specRow(region, spec = {}) {
  return `<div class="spec-row"><label><span>規格</span><input data-k="weight" value="${esc(spec.weight ?? '')}" maxlength="20" placeholder="半磅、100g、10 入" autocomplete="off"></label><label><span>價格（${REGIONS[region].currency}）</span><input data-k="price" inputmode="decimal" value="${esc(spec.price ?? '')}" placeholder="空白＝洽詢" autocomplete="off"></label><button type="button" class="remove" data-remove-row aria-label="移除這個規格">×</button></div>`;
}
function tierRow(region, tier = {}) {
  return `<div class="spec-row"><label><span>最低公斤數</span><input data-k="minimumKg" inputmode="decimal" value="${esc(tier.minimumKg ?? '')}" placeholder="例如 1" autocomplete="off"></label><label><span>每公斤單價（${REGIONS[region].currency}）</span><input data-k="unitPrice" inputmode="decimal" value="${esc(tier.unitPrice ?? '')}" placeholder="未稅單價" autocomplete="off"></label><button type="button" class="remove" data-remove-row aria-label="移除這個級距">×</button></div>`;
}
function refreshRemoveButtons() {
  for (const box of [$('#spec-rows'), $('#tier-rows')]) {
    const buttons = $$('[data-remove-row]', box);
    buttons.forEach(b => { b.disabled = buttons.length === 1; });
  }
}

function renderImagePanels() {
  const mode = edit.imageMode;
  $$('input[name=imageMode]').forEach(r => { r.checked = r.value === mode; });
  $$('.image-panel').forEach(panel => panel.classList.toggle('active', panel.dataset.panel === mode));
  const photo = edit.photoPath;
  $('#photo-preview').innerHTML = photo ? `<img src="${esc(imageUrl(edit.region, photo))}" alt="商品照片預覽">` : '<span>尚未選擇照片</span>';
  $('#icon-grid').innerHTML = Object.entries(ICONS).map(([key, icon]) => `<button type="button" role="radio" data-icon="${esc(key)}" aria-checked="${key === edit.icon}">${iconSvg(key)}<span>${esc(icon.tw)}</span></button>`).join('');
}

function renderChips() {
  const input = $('#chip-input');
  $$('#chips .chip').forEach(chip => chip.remove());
  edit.notes.forEach((note, i) => input.insertAdjacentHTML('beforebegin', `<span class="chip${i < 3 ? ' top3' : ''}">${esc(note)}<button type="button" data-chip="${i}" aria-label="移除 ${esc(note)}">×</button></span>`));
  $$('#note-picks [data-note-pick]').forEach(b => b.setAttribute('aria-pressed', String(edit.notes.includes(b.dataset.notePick))));
}

/* ---------- 快捷選單 ---------- */
const splitMulti = text => String(text || '').split(/\s*[＋+、,，\/]\s*/).map(s => s.trim()).filter(Boolean);
// 目前這個地區所有商品（含草稿）用過的值，依使用次數排序。
function usedValues(region, key, multi) {
  const d = state.data[region], count = new Map();
  if (!d) return [];
  for (const source of [d.draft, d.catalog]) for (const {key: k} of Object.values(CATS)) for (const p of source[k] || []) {
    const raw = p[key];
    const values = Array.isArray(raw) ? raw : multi ? splitMulti(raw) : [raw];
    for (const v of values) if (typeof v === 'string' && v.trim()) count.set(v.trim(), (count.get(v.trim()) || 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1]).map(([v]) => v);
}
function pickOptions(region, key) {
  const defaults = key === 'origin' ? ORIGINS[region] : key === 'process' ? PROCESSES[region] : VARIETIES[region];
  return [...new Set([...usedValues(region, key, key === 'variety'), ...defaults])].slice(0, 30);
}
function syncPicks(box) {
  const input = $('#' + box.dataset.pickFor);
  const current = box.dataset.mode === 'multi' ? splitMulti(input.value) : [input.value.trim()];
  $$('[data-pick]', box).forEach(b => b.setAttribute('aria-pressed', String(current.includes(b.dataset.pick))));
}
// 風味：常用詞依分組顯示；目前商品用過、但不在常用詞裡的，依字面歸到最接近的分組。
function noteGroups(region) {
  const groups = FLAVOR_GROUPS[region].map(([label, items]) => ({label, items: [...items]}));
  const known = new Set(groups.flatMap(g => g.items));
  const other = {label: region === 'cn' ? '其他（目前商品用过）' : '其他（目前商品用過）', items: []};
  const rules = [/花|茶/, /果|柑|橘|莓|桃|檸|柠|檬|葡萄|梨|李|梅|瓜|芒|蘋|苹|楊|杨|山竹|橙/, /堅|坚|巧克力|可可|杏仁|榛/, /糖|蜜|甜|香草|奶|焦/, /口感|酸|滑|飽|饱|醇|乾淨|干净|尾韻|尾韵|發酵|发酵/];
  for (const note of usedValues(region, 'notes')) {
    if (known.has(note)) continue;
    const i = rules.findIndex(r => r.test(note));
    (i >= 0 ? groups[i] : other).items.push(note);
  }
  return other.items.length ? [...groups, other] : groups;
}
function renderPicks() {
  for (const box of $$('#editor .picks[data-pick-for]')) {
    box.innerHTML = pickOptions(edit.region, box.dataset.key).map(v => `<button type="button" class="pick" data-pick="${esc(v)}" aria-pressed="false">${esc(v)}</button>`).join('');
    syncPicks(box);
  }
  $('#note-picks').innerHTML = noteGroups(edit.region).map(g => `<div class="pick-group"><b>${esc(g.label)}</b><div class="picks">${g.items.map(v => `<button type="button" class="pick" data-note-pick="${esc(v)}" aria-pressed="${edit.notes.includes(v)}">${esc(v)}</button>`).join('')}</div></div>`).join('');
}
function choosePick(button) {
  const box = button.closest('.picks[data-pick-for]'), input = $('#' + box.dataset.pickFor), value = button.dataset.pick;
  if (box.dataset.mode === 'multi') {
    const list = splitMulti(input.value), i = list.indexOf(value);
    if (i >= 0) list.splice(i, 1); else list.push(value);
    input.value = list.join('＋');
  } else {
    input.value = input.value.trim() === value ? '' : value;
  }
  input.dispatchEvent(new Event('input', {bubbles: true}));
}
function toggleNote(value) {
  const i = edit.notes.indexOf(value);
  if (i >= 0) edit.notes.splice(i, 1);
  else if (edit.notes.length >= 12) { toast('風味最多 12 個，請先移除一個。'); return; }
  else edit.notes.push(value);
  renderChips();
  schedulePreview();
}
function addChips(text) {
  const parts = String(text).split(/[、,，;；\n]+/).map(s => s.trim()).filter(Boolean);
  for (const part of parts) if (!edit.notes.includes(part) && edit.notes.length < 12) edit.notes.push(part.slice(0, 30));
  renderChips();
  schedulePreview();
}

function updateOriginPlaceholder() {
  const origin = $('#f-origin').value.trim();
  $('#f-origin-en').placeholder = SUGGEST_EN[origin] || (origin ? '例如 COLOMBIA' : '依產地自動帶入');
}

function openEditor(id) {
  const region = state.region, cat = state.category;
  if (!state.data[region]) return;
  const existing = id ? listItems().find(p => p.id === id) : null;
  if (id && !existing) return;
  const base = existing ? clone(existing) : newProduct(region, cat);
  edit = {
    region, cat, id: base.id, isNew: !existing, base,
    imageMode: safeImage(base.image) ? 'photo' : ICONS[base.icon] ? 'icon' : (existing ? 'label' : 'icon'),
    photoPath: safeImage(base.image),
    icon: ICONS[base.icon] ? base.icon : cat === 'drip' ? 'drip' : 'bean',
    notes: Array.isArray(base.notes) ? [...base.notes] : []
  };
  $('#editor-title').textContent = edit.isNew ? `新增${CATS[cat].label}` : '編輯商品';
  $('#editor-meta').textContent = `${REGIONS[region].label} · ${CATS[cat].label} · 商品 ID：${edit.id}（建立後不變）` + (region === 'cn' ? ' · 大陸站內容請使用簡體字' : '');
  $('#f-name').value = base.name || '';
  $('#f-origin').value = base.origin || '';
  $('#f-origin-en').value = base.originEn || '';
  $('#f-variety').value = base.variety || '';
  $('#f-process').value = base.process || '';
  $('#f-altitude').value = base.altitude || '';
  $('#f-series').value = base.series || '';
  $('#series-field').hidden = region !== 'tw';
  $('#origin-list').innerHTML = ORIGINS[region].map(o => `<option value="${esc(o)}">`).join('');
  $('#process-list').innerHTML = PROCESSES[region].map(o => `<option value="${esc(o)}">`).join('');
  updateOriginPlaceholder();

  const green = cat === 'green';
  $('#spec-block').hidden = green;
  $('#tier-block').hidden = !green;
  const specs = base.variants && base.variants.length ? base.variants : [{weight: base.weight, price: base.price}];
  $('#spec-rows').innerHTML = specs.map(s => specRow(region, s)).join('');
  $('#tier-rows').innerHTML = (Array.isArray(base.tiers) && base.tiers.length ? base.tiers : [{}]).map(t => tierRow(region, t)).join('');
  $('#spec-hint').textContent = `價格留空，官網會顯示「${REGIONS[region].inquiry}」。第一個規格是卡片上的預設規格；有多個規格時，訪客可在商品詳情裡切換。`;
  refreshRemoveButtons();

  $('#f-visible').checked = !base.hidden;
  $('#delete-product').hidden = edit.isNew;
  $('#editor-error').hidden = true;
  $('#chip-input').value = '';
  renderImagePanels();
  renderChips();
  renderPicks();
  edit.snapshot = JSON.stringify(readForm(true).product);
  $('#card-preview').srcdoc = '';
  editor.showModal();
  $('.sheet-body', editor).scrollTop = 0;
  if (edit.isNew) setTimeout(() => $('#f-name').focus(), 50);
  renderCardPreview();
}

function parseNumber(value) {
  const text = String(value ?? '').trim().replace(/[,，\s]/g, '').replace(/^(NT\$|\$|¥|￥)/i, '');
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}
// 空白欄位維持原本的 null／空字串，避免沒改的商品被標成「已修改」。
function setField(p, key, value) {
  if (value == null) {
    if (p[key] === '' || p[key] == null) return;
    p[key] = null;
  } else p[key] = value;
}

function readForm(lenient) {
  const errors = [];
  const p = clone(edit.base);
  const text = selector => $(selector).value.trim() || null;
  p.name = $('#f-name').value.trim();
  if (!p.name) { errors.push('請填寫商品名稱。'); if (lenient) p.name = '商品名稱'; }
  setField(p, 'variety', text('#f-variety'));
  setField(p, 'process', text('#f-process'));
  setField(p, 'origin', text('#f-origin'));
  setField(p, 'altitude', text('#f-altitude'));
  if (edit.region === 'tw') setField(p, 'series', text('#f-series'));

  const origin = p.origin || '', typedEn = (text('#f-origin-en') || '').toUpperCase();
  const finalEn = typedEn || (APP_ORIGIN_EN[origin] ? '' : SUGGEST_EN[origin] || '');
  if (finalEn && finalEn !== APP_ORIGIN_EN[origin]) p.originEn = finalEn; else delete p.originEn;

  p.notes = [...edit.notes];
  const pendingNote = $('#chip-input').value.trim();
  if (pendingNote && lenient) p.notes.push(...pendingNote.split(/[、,，;；]+/).map(s => s.trim()).filter(Boolean));

  if (edit.cat === 'green') {
    let tiers = $$('#tier-rows .spec-row').map(row => ({unitPrice: parseNumber($('[data-k=unitPrice]', row).value), minimumKg: parseNumber($('[data-k=minimumKg]', row).value)}))
      .filter(t => !(t.unitPrice == null && t.minimumKg == null));
    const valid = tiers.filter(t => Number.isFinite(t.unitPrice) && Number.isFinite(t.minimumKg) && t.minimumKg > 0);
    if (!tiers.length) errors.push('至少需要一個公斤級距。');
    else if (valid.length !== tiers.length) errors.push('每個級距都要填「最低公斤數」與「每公斤單價」，而且只能是數字。');
    if (new Set(valid.map(t => t.minimumKg)).size !== valid.length) errors.push('級距的最低公斤數不可重複。');
    tiers = (lenient ? valid : tiers).sort((a, b) => a.minimumKg - b.minimumKg).map(t => ({unitPrice: t.unitPrice, minimumKg: t.minimumKg}));
    if (tiers.length) {
      p.tiers = tiers;
      p.price = (tiers.find(t => t.minimumKg === 1) || tiers[0]).unitPrice;
    } else if (lenient) { delete p.tiers; p.price = null; }
    p.weight = p.weight || '公斤';
  } else {
    let specs = $$('#spec-rows .spec-row').map(row => ({weight: $('[data-k=weight]', row).value.trim(), price: parseNumber($('[data-k=price]', row).value)}))
      .filter(s => s.weight || s.price != null);
    if (!specs.length) errors.push('請至少填寫一個規格，例如 半磅、100g 或 10 入。');
    if (specs.some(s => !s.weight)) errors.push('每個規格都要填寫名稱，例如 半磅、100g。');
    if (specs.some(s => Number.isNaN(s.price))) errors.push('價格只能填數字；留空代表洽詢。');
    if (new Set(specs.map(s => s.weight)).size !== specs.length) errors.push('規格名稱不可重複。');
    if (lenient) {
      specs = specs.map(s => ({weight: s.weight || '規格', price: Number.isFinite(s.price) ? s.price : null}));
      if (!specs.length) specs = [{weight: p.weight || '半磅', price: null}];
    }
    if (specs.length) {
      p.weight = specs[0].weight;
      p.price = specs[0].price;
      if (specs.length > 1) p.variants = specs.map(s => ({weight: s.weight, price: s.price})); else delete p.variants;
    }
  }

  if (edit.imageMode === 'photo') {
    if (edit.photoPath) { p.image = edit.photoPath; delete p.icon; }
    else { errors.push('請上傳一張照片，或改選「內建圖示」／「品牌標籤」。'); delete p.image; delete p.icon; }
  } else if (edit.imageMode === 'icon') {
    p.icon = edit.icon; delete p.image;
  } else {
    delete p.image; delete p.icon;
  }
  if ($('#f-visible').checked) delete p.hidden; else p.hidden = true;
  return {product: p, errors};
}

let previewTimer;
function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(renderCardPreview, 220);
}
async function renderCardPreview() {
  if (!edit || !editor.open) return;
  const frame = $('#card-preview'), {region, cat} = edit;
  try {
    const sources = await previewSources(region);
    const {product} = readForm(true);
    delete product.hidden;
    const catalog = clone(state.data[region].draft);
    for (const {key} of Object.values(CATS)) catalog[key] = [];
    catalog[CATS[cat].key] = [product];
    const {results} = PR.renderApp({...sources, catalog: serializeCatalog(catalog)}, 'coffee', runScripts, {category: cat});
    frame.srcdoc = previewDoc(region, 'coffee', `<div class="catalog-layout"><div class="coffee-grid">${swapPending(region, results)}</div></div>`, 'body{padding:16px}.catalog-layout{display:block}.coffee-grid{display:block;max-width:330px;margin:0 auto}');
  } catch (err) {
    frame.srcdoc = previewDoc(region, 'coffee', `<p style="padding:20px;font:14px sans-serif">預覽暫時無法顯示：${esc(err.message)}</p>`);
  }
}

function linkedInStory(id) {
  return state.blessings.includes(`'${id}'`) || state.blessings.includes(`"${id}"`);
}
const storyWarning = '\n\n注意：品牌故事的「咖啡風味翻牌」有卡片連到這款商品，之後那張卡片的商品連結會打不開。';

function saveEditor() {
  const {product, errors} = readForm(false);
  const box = $('#editor-error');
  if (errors.length) {
    box.innerHTML = errors.map(esc).join('<br>');
    box.hidden = false;
    box.scrollIntoView({behavior: 'smooth', block: 'center'});
    return;
  }
  if (product.hidden && !edit.base.hidden && linkedInStory(product.id) && !confirm(`確定下架「${product.name}」？${storyWarning}`)) return;
  const list = draftList(edit.region, edit.cat);
  if (edit.isNew) list.push(product);
  else {
    const i = list.findIndex(p => p.id === edit.id);
    if (i >= 0) list[i] = product; else list.push(product);
  }
  const wasNew = edit.isNew;
  edit = null;
  editor.close();
  renderAll();
  toast(wasNew ? '已加入草稿。完成所有修改後，按「發布到官網」。' : '已更新草稿，尚未發布。');
}

function requestCloseEditor() {
  if (!edit) { editor.close(); return; }
  const changed = JSON.stringify(readForm(true).product) !== edit.snapshot;
  if (changed && !confirm('放棄這次的修改？')) return;
  edit = null;
  editor.close();
}

function deleteProduct() {
  if (!edit) return;
  const name = $('#f-name').value.trim() || edit.base.name;
  if (!confirm(`確定刪除「${name}」？發布後會從官網移除。${linkedInStory(edit.id) ? storyWarning : ''}`)) return;
  const list = draftList(edit.region, edit.cat);
  const i = list.findIndex(p => p.id === edit.id);
  if (i >= 0) list.splice(i, 1);
  edit = null;
  editor.close();
  renderAll();
  toast('已刪除（尚未發布），可在列表下方復原。');
}

async function choosePhoto(file) {
  if (!file || !edit) return;
  const preview = $('#photo-preview');
  preview.innerHTML = '<span>照片處理中⋯</span>';
  try {
    const blob = await compressPhoto(file);
    if (!edit) return;
    const path = `assets/products/${edit.id}-${Date.now().toString(36)}.jpg`;
    state.pending.set(`${edit.region}/${path}`, {blob, url: URL.createObjectURL(blob), published: false});
    edit.photoPath = path;
    edit.imageMode = 'photo';
    renderImagePanels();
    schedulePreview();
    toast(`照片已壓縮為 ${Math.max(1, Math.round(blob.size / 1024))} KB`);
  } catch (err) {
    renderImagePanels();
    toast(err.message);
  }
}
async function compressPhoto(file) {
  if (file.type && !file.type.startsWith('image/')) throw new Error('請選擇圖片檔。');
  if (file.size > MAX_FILE_BYTES) throw new Error('照片超過 30MB，請換一張較小的照片。');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('這張照片無法讀取，請換成 JPG 或 PNG。'));
      image.src = url;
    });
    const scale = Math.min(1, PHOTO_MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale)), height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f7f4ee';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);
    return await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('照片壓縮失敗，請再試一次。')), 'image/jpeg', PHOTO_QUALITY));
  } finally {
    URL.revokeObjectURL(url);
  }
}
const toBase64 = blob => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1]);
  reader.onerror = () => reject(new Error('照片讀取失敗。'));
  reader.readAsDataURL(blob);
});

/* ---------- 整頁預覽 ---------- */
async function renderPagePreview() {
  const region = state.region, category = $('#preview-category').value || 'roasted', frame = $('#page-preview');
  try {
    const sources = await previewSources(region);
    let {html} = PR.renderApp({...sources, catalog: serializeCatalog(state.data[region].draft)}, 'coffee', runScripts, {category});
    html = html.replace(/data-category="(\w+)" aria-pressed="(?:true|false)"/g, (m, c) => `data-category="${c}" aria-pressed="${c === category}"`);
    frame.srcdoc = previewDoc(region, 'coffee', swapPending(region, html));
  } catch (err) {
    frame.srcdoc = previewDoc(region, 'coffee', `<p style="padding:20px;font:14px sans-serif">預覽暫時無法顯示：${esc(err.message)}</p>`);
  }
}
function openPagePreview() {
  if (!state.data[state.region]) return;
  $('#preview-category').innerHTML = REGIONS[state.region].cats.map(cat => `<option value="${cat}" ${cat === state.category ? 'selected' : ''}>${CATS[cat].label}</option>`).join('');
  $('#page-preview').srcdoc = '';
  $('#preview-dialog').showModal();
  renderPagePreview();
}

/* ---------- 發布 ---------- */
const STEPS = ['讀取網站最新版本', '上傳商品照片', '產生網頁內容', '寫入官網'];
function commitMessage(region, changes) {
  const named = changes.filter(c => c.p).map(c => `${c.label}「${c.p.name}」`);
  let summary = named.slice(0, 4).join('、') + (named.length > 4 ? `等 ${named.length} 項` : '');
  if (changes.some(c => c.type === 'order')) summary += summary ? '，調整排序' : '調整商品排序';
  return `商品後台：更新${REGIONS[region].label}${summary ? '（' + summary + '）' : ''}\n\n由 admin/ 商品後台發布：同步 ${region}/catalog.js、商品照片與預先渲染頁面。`;
}

function openPublish() {
  if (!state.token || !state.user) { openAccount('發布前請先連結 GitHub。'); return; }
  const changes = diff(state.region);
  if (!changes.length) return;
  $('#publish-region').textContent = REGIONS[state.region].label;
  $('#publish-changes').innerHTML = changes.map(c => `<li><b>${c.label}</b><span>${c.p ? esc(c.p.name) : ''}${c.p ? ' · ' : ''}${CATS[c.cat].label}</span></li>`).join('');
  $('#publish-review').hidden = false;
  $('#publish-steps').hidden = true;
  $('#publish-result').hidden = true;
  $('#publish-confirm').disabled = false;
  $('#publish-confirm').textContent = '確認發布';
  $('#publish-dialog').showModal();
}

async function publishOnce(region, step) {
  const d = state.data[region];
  step(0);
  if (!state.branch) state.branch = (await gh('')).default_branch;
  const ref = await gh(`/git/ref/heads/${encPath(state.branch)}`);
  const head = ref.object.sha;
  const commit = await gh(`/git/commits/${head}`);
  const read = path => readFile(path, head);
  const remoteText = await read(`${region}/catalog.js`);
  const remoteCatalog = parseCatalog(remoteText);
  const merged = remoteText !== d.sourceText;
  const finalDraft = merged ? rebaseDraft(d.catalog, d.draft, remoteCatalog) : clone(d.draft);
  const catalogText = serializeCatalog(finalDraft);
  const [app, siteConfig, icons, ...pages] = await Promise.all([
    read(`${region}/app.js`), read(`${region}/site-config.js`), read('shared/product-icons.js').catch(() => ''),
    ...PR.PAGES.map(name => read(`${region}/${name}.html`))
  ]);
  const files = await gh(`/git/trees/${commit.tree.sha}?recursive=1`);
  const existing = new Set(files.tree.filter(x => x.type === 'blob').map(x => x.path));

  step(1);
  const entries = [], uploaded = [];
  const used = imagesOf(finalDraft);
  for (const path of used) {
    const full = `${region}/${path}`;
    if (existing.has(full)) continue;
    const pending = state.pending.get(full);
    if (!pending) continue;
    const blob = await gh('/git/blobs', {method: 'POST', body: {content: await toBase64(pending.blob), encoding: 'base64'}});
    entries.push({path: full, mode: '100644', type: 'blob', sha: blob.sha});
    uploaded.push(full);
  }
  // 換掉或刪除商品後，不再被使用的後台照片一併移除。
  for (const path of imagesOf(remoteCatalog)) {
    const full = `${region}/${path}`;
    if (!used.has(path) && existing.has(full)) entries.push({path: full, mode: '100644', type: 'blob', sha: null});
  }

  step(2);
  entries.push({path: `${region}/catalog.js`, mode: '100644', type: 'blob', content: catalogText});
  const sources = {app, siteConfig, icons, catalog: catalogText};
  PR.PAGES.forEach((name, i) => {
    const {html} = PR.renderApp(sources, name, runScripts);
    const out = PR.inject(pages[i], html, `${region}/${name}.html`);
    if (out !== pages[i]) entries.push({path: `${region}/${name}.html`, mode: '100644', type: 'blob', content: out});
  });

  step(3);
  const tree = await gh('/git/trees', {method: 'POST', body: {base_tree: commit.tree.sha, tree: entries}});
  const created = await gh('/git/commits', {method: 'POST', body: {message: commitMessage(region, diff(region)), tree: tree.sha, parents: [head]}});
  try {
    await gh(`/git/refs/heads/${encPath(state.branch)}`, {method: 'PATCH', body: {sha: created.sha, force: false}});
  } catch (err) {
    if (err.status === 422) err.retryable = true;
    throw err;
  }
  return {catalogText, finalDraft, merged, uploaded, commit: created};
}

async function runPublish() {
  const region = state.region;
  $('#publish-confirm').disabled = true;
  $('#publish-review').hidden = true;
  const stepsEl = $('#publish-steps');
  stepsEl.innerHTML = STEPS.map(s => `<li>${s}</li>`).join('');
  stepsEl.hidden = false;
  const items = $$('li', stepsEl);
  let current = -1;
  const step = i => { items.forEach((li, n) => { li.className = n < i ? 'done' : n === i ? 'active' : ''; }); current = i; };
  const resultEl = $('#publish-result');
  for (let attempt = 0; ; attempt++) {
    try {
      const result = await publishOnce(region, step);
      items.forEach(li => { li.className = 'done'; });
      const d = state.data[region];
      d.sourceText = result.catalogText;
      d.catalog = clone(result.finalDraft);
      d.draft = clone(result.finalDraft);
      for (const key of result.uploaded) { const p = state.pending.get(key); if (p) p.published = true; }
      renderAll();
      const site = new URL(`../${region}/coffee.html`, location.href).href;
      resultEl.innerHTML = `<div class="result ok"><p><strong>已同步到 GitHub。</strong>${result.merged ? '發布前也一併合併了其他人剛剛的更新。' : ''}</p><p class="live" id="live-status">官網部署中，通常 1 分鐘內完成⋯</p><a class="button wide" href="${esc(site)}" target="_blank" rel="noopener">開啟官網精品咖啡頁 ↗</a></div>`;
      resultEl.hidden = false;
      waitForLive(region, result.catalogText, $('#live-status'));
      return;
    } catch (err) {
      if (err.retryable && attempt === 0) continue;
      if (current >= 0) items[current].className = 'fail';
      resultEl.innerHTML = `<div class="result err"><p><strong>發布失敗，官網沒有被修改。</strong></p><p>${esc(err.message || String(err))}</p><p class="fine">你的草稿都還在，可以修正後再發布一次。</p></div>`;
      resultEl.hidden = false;
      $('#publish-review').hidden = false;
      $('#publish-confirm').disabled = false;
      $('#publish-confirm').textContent = '再試一次';
      return;
    }
  }
}

async function waitForLive(region, text, el) {
  if (!el) return;
  if (!/\.github\.io$/i.test(location.hostname)) { el.textContent = '（目前不是在官網開啟後台，無法偵測部署進度。）'; return; }
  const started = Date.now();
  while (Date.now() - started < 5 * 60 * 1000) {
    await sleep(6000);
    try {
      const res = await fetch(`../${region}/catalog.js?v=${Date.now()}`, {cache: 'no-store'});
      if (res.ok && (await res.text()) === text) {
        el.textContent = '官網已更新 ✓ 重新整理官網就能看到。';
        el.classList.add('ready');
        return;
      }
    } catch { /* 繼續等待 */ }
  }
  el.textContent = '官網仍在部署，請稍候再重新整理官網。';
}

/* ---------- 連結 GitHub ---------- */
function openAccount(message) {
  renderAccount();
  const error = $('#account-error');
  error.textContent = message || '';
  error.hidden = !message;
  $('#token-error').hidden = true;
  if (!$('#account-dialog').open) $('#account-dialog').showModal();
}
function signOut() {
  tokenStore.clear();
  loginStore.clear();
  state.token = ''; state.user = ''; state.login = null; state.canPush = null;
  renderAccount();
}

const adminUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');
const randomState = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
function loginFromResponse(data) {
  const now = Date.now();
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    expiresAt: data.expires_in ? now + data.expires_in * 1000 : 0,
    refreshExpiresAt: data.refresh_token_expires_in ? now + data.refresh_token_expires_in * 1000 : 0
  };
}
function loginError(code) {
  const messages = {
    access_denied: '已取消 GitHub 登入。',
    bad_verification_code: '登入授權碼已失效，請再按一次「用 GitHub 登入」。',
    bad_refresh_token: '登入已過期，請重新用 GitHub 登入。',
    origin_not_allowed: '登入中繼不接受這個網址，請檢查 Cloudflare 的 ALLOWED_ORIGIN。',
    not_configured: '登入中繼尚未設定 GitHub App 的 Client ID／Client secret。',
    incorrect_client_credentials: 'GitHub App 的 Client ID 或 Client secret 不正確，請檢查 Cloudflare 的設定。',
    redirect_uri_mismatch: 'GitHub App 的 Callback URL 與後台網址不一致。',
    bad_redirect_uri: 'GitHub App 的 Callback URL 與後台網址不一致。'
  };
  return messages[code] || `GitHub 登入失敗${code ? '（' + code + '）' : ''}，請再試一次。`;
}
async function callLoginProxy(path, body) {
  let res;
  try {
    res = await fetch(LOGIN_CONFIG.tokenProxy + path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body), cache: 'no-store'});
  } catch {
    throw new ApiError(0, '無法連到登入中繼，請稍後再試，或請管理員確認 login-config.js 的網址。');
  }
  let data = {};
  try { data = await res.json(); } catch { /* 非 JSON */ }
  if (!res.ok || !data.access_token) throw new ApiError(res.status || 400, loginError(data.error));
  return data;
}
let refreshing = null;
function refreshLogin() {
  if (!LOGIN_CONFIG || !state.login || !state.login.refreshToken) return Promise.reject(new ApiError(401, 'GitHub 登入已過期，請重新登入。'));
  if (!refreshing) {
    const remember = loginStore.remembered();
    refreshing = callLoginProxy('/refresh', {refresh_token: state.login.refreshToken})
      .then(data => { state.login = loginFromResponse(data); state.token = state.login.accessToken; loginStore.set(state.login, remember); })
      .catch(err => { signOut(); throw err; })
      .finally(() => { refreshing = null; });
  }
  return refreshing;
}

// 登入會離開後台到 GitHub 授權頁，先把未發布的草稿與照片暫存，回來後還原。
const blobToDataUrl = blob => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});
async function stashDrafts() {
  const data = {};
  for (const region of Object.keys(REGIONS)) if (state.data[region] && diff(region).length) data[region] = state.data[region];
  try { sessionStorage.removeItem(STASH_KEY); } catch { return false; }
  if (!Object.keys(data).length) return true;
  const photos = {};
  for (const [key, pending] of state.pending) if (!pending.published) photos[key] = await blobToDataUrl(pending.blob);
  const stash = {region: state.region, category: state.category, data, photos};
  try { sessionStorage.setItem(STASH_KEY, JSON.stringify(stash)); return true; }
  catch {
    try { sessionStorage.setItem(STASH_KEY, JSON.stringify({...stash, photos: {}})); } catch { /* 空間不足 */ }
    return false;
  }
}
async function restoreStash() {
  let stash = null;
  try { stash = JSON.parse(sessionStorage.getItem(STASH_KEY) || 'null'); sessionStorage.removeItem(STASH_KEY); } catch { return false; }
  if (!stash || !stash.data) return false;
  for (const region of Object.keys(REGIONS)) if (stash.data[region]) state.data[region] = stash.data[region];
  for (const [key, dataUrl] of Object.entries(stash.photos || {})) {
    try {
      const blob = await (await fetch(dataUrl)).blob();
      state.pending.set(key, {blob, url: URL.createObjectURL(blob), published: false});
    } catch { /* 照片需重新上傳 */ }
  }
  if (REGIONS[stash.region]) state.region = stash.region;
  if (CATS[stash.category]) state.category = stash.category;
  return true;
}

let leavingForLogin = false;
async function startLogin() {
  if (!LOGIN_CONFIG) { openAccount(); return; }
  const loginState = randomState();
  try {
    sessionStorage.setItem(OAUTH_STATE_KEY, loginState);
    sessionStorage.setItem(OAUTH_REMEMBER_KEY, $('#login-remember').checked ? '1' : '0');
  } catch {
    openAccount('這個瀏覽器不允許暫存登入狀態（可能是無痕模式），請改用一般視窗。');
    return;
  }
  const stashed = await stashDrafts();
  if (!stashed && !confirm('尚未發布的照片太大無法暫存，登入回來後需要重新上傳。要繼續登入嗎？')) return;
  const url = new URL('https://github.com/login/oauth/authorize');
  url.searchParams.set('client_id', LOGIN_CONFIG.clientId);
  url.searchParams.set('redirect_uri', adminUrl());
  url.searchParams.set('state', loginState);
  leavingForLogin = true;
  location.assign(url.href);
}
async function handleLoginCallback() {
  const params = new URLSearchParams(location.search);
  if (!params.has('code') && !params.has('error')) return null;
  let expected = '', remember = true;
  try {
    expected = sessionStorage.getItem(OAUTH_STATE_KEY) || '';
    remember = sessionStorage.getItem(OAUTH_REMEMBER_KEY) !== '0';
    sessionStorage.removeItem(OAUTH_STATE_KEY);
    sessionStorage.removeItem(OAUTH_REMEMBER_KEY);
  } catch { /* ignore */ }
  history.replaceState(null, '', adminUrl() + location.hash);
  if (params.get('error')) return loginError(params.get('error'));
  if (!LOGIN_CONFIG) return null;
  if (!expected || params.get('state') !== expected) return '登入驗證失敗，請再按一次「用 GitHub 登入」。';
  try {
    const data = await callLoginProxy('/token', {code: params.get('code'), redirect_uri: adminUrl()});
    tokenStore.clear();
    state.login = loginFromResponse(data);
    state.token = state.login.accessToken;
    loginStore.set(state.login, remember);
    return '';
  } catch (err) {
    return err.message;
  }
}

async function connect(token, remember) {
  if (token !== undefined) {
    loginStore.clear();
    state.login = null;
    state.token = token;
  }
  const [user, repo] = await Promise.all([gh('https://api.github.com/user'), gh('')]);
  state.user = user.login;
  state.branch = state.settings.branch || repo.default_branch;
  state.canPush = repo.permissions ? !!repo.permissions.push : null;
  if (token !== undefined) tokenStore.set(token, remember);
  // 未連結時讀到的是已發布版本；沒有草稿的地區改讀儲存庫最新版本。
  for (const region of Object.keys(REGIONS)) {
    if (state.data[region] && !diff(region).length) {
      try { await loadRegion(region, {force: true}); } catch { /* 保留原資料 */ }
    }
  }
}

/* ---------- 事件 ---------- */
document.addEventListener('click', event => {
  const el = event.target.closest('button, [data-open-account]');
  if (!el) return;
  if (el.dataset.region) { if (el.dataset.region !== state.region) showRegion(el.dataset.region); return; }
  if (el.dataset.cat) { state.category = el.dataset.cat; renderAll(); return; }
  if (el.dataset.edit) { openEditor(el.dataset.edit); return; }
  if (el.dataset.move) {
    const list = draftList(state.region, state.category), i = list.findIndex(p => p.id === el.dataset.id), j = i + Number(el.dataset.move);
    if (i >= 0 && j >= 0 && j < list.length) { [list[i], list[j]] = [list[j], list[i]]; renderAll(); }
    return;
  }
  if (el.dataset.restore) {
    const original = listItems('catalog'), index = original.findIndex(p => p.id === el.dataset.restore);
    const list = draftList(state.region, state.category);
    if (index >= 0 && !list.some(p => p.id === el.dataset.restore)) list.splice(Math.min(index, list.length), 0, clone(original[index]));
    renderAll();
    return;
  }
  if (el.hasAttribute('data-login') || el.id === 'notice-connect') { if (LOGIN_CONFIG) startLogin(); else openAccount(); return; }
  if (el.hasAttribute('data-open-account') || el.id === 'account-button') { openAccount(); return; }
  if (el.hasAttribute('data-close')) {
    const dialog = el.closest('dialog');
    if (dialog === editor) requestCloseEditor(); else dialog.close();
    return;
  }
  if (el.dataset.icon && edit) {
    edit.icon = el.dataset.icon;
    $$('#icon-grid [data-icon]').forEach(b => b.setAttribute('aria-checked', String(b === el)));
    schedulePreview();
    return;
  }
  if (el.dataset.chip && edit) { edit.notes.splice(Number(el.dataset.chip), 1); renderChips(); schedulePreview(); return; }
  if (el.dataset.pick !== undefined && edit) { choosePick(el); return; }
  if (el.dataset.notePick !== undefined && edit) { toggleNote(el.dataset.notePick); return; }
  if (el.hasAttribute('data-remove-row')) { el.closest('.spec-row').remove(); refreshRemoveButtons(); schedulePreview(); return; }
  switch (el.id) {
    case 'add-product': openEditor(null); break;
    case 'add-spec': $('#spec-rows').insertAdjacentHTML('beforeend', specRow(edit.region)); refreshRemoveButtons(); $('#spec-rows .spec-row:last-child input').focus(); break;
    case 'add-tier': $('#tier-rows').insertAdjacentHTML('beforeend', tierRow(edit.region)); refreshRemoveButtons(); $('#tier-rows .spec-row:last-child input').focus(); break;
    case 'delete-product': deleteProduct(); break;
    case 'preview-page': openPagePreview(); break;
    case 'publish': openPublish(); break;
    case 'publish-confirm': runPublish(); break;
    case 'sign-out':
      signOut();
      toast('已登出，這個瀏覽器不再保存登入資訊。');
      break;
    case 'show-token':
      state.showTokenForm = true;
      renderAccount();
      $('#token-input').focus();
      break;
    case 'save-settings': {
      const settings = {owner: $('#set-owner').value.trim(), repo: $('#set-repo').value.trim(), branch: $('#set-branch').value.trim()};
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* ignore */ }
      if (Object.keys(REGIONS).some(r => diff(r).length) && !confirm('重新載入會清除尚未發布的草稿，確定嗎？')) return;
      location.reload();
      break;
    }
  }
});

editor.addEventListener('cancel', event => { event.preventDefault(); requestCloseEditor(); });
$('#editor-form').addEventListener('submit', event => { event.preventDefault(); saveEditor(); });
$('#editor-form').addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
  if (event.target.id === 'chip-input') {
    event.preventDefault();
    addChips(event.target.value);
    event.target.value = '';
  } else if (event.target.tagName === 'INPUT') event.preventDefault();
});
$('#chip-input').addEventListener('keydown', event => {
  if (event.key === 'Backspace' && !event.target.value && edit && edit.notes.length) { edit.notes.pop(); renderChips(); schedulePreview(); }
});
$('#chip-input').addEventListener('input', event => {
  if (/[、,，;；\n]/.test(event.target.value)) { addChips(event.target.value); event.target.value = ''; }
});
$('#chip-input').addEventListener('blur', event => {
  if (event.target.value.trim()) { addChips(event.target.value); event.target.value = ''; }
});
$('#editor-form').addEventListener('input', event => {
  if (event.target.id === 'f-origin') updateOriginPlaceholder();
  const pickBox = event.target.id && $(`.picks[data-pick-for="${event.target.id}"]`);
  if (pickBox) syncPicks(pickBox);
  if (event.target.id !== 'photo-input') schedulePreview();
});
$('#editor-form').addEventListener('change', event => {
  if (event.target.name === 'imageMode' && edit) { edit.imageMode = event.target.value; renderImagePanels(); schedulePreview(); }
  if (event.target.id === 'f-visible') schedulePreview();
});
$('#photo-input').addEventListener('change', event => {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  choosePhoto(file);
});
$('#search').addEventListener('input', event => { state.query = event.target.value; renderList(); });
$('#preview-category').addEventListener('change', renderPagePreview);
$('#token-form').addEventListener('submit', async event => {
  event.preventDefault();
  const token = $('#token-input').value.trim(), error = $('#token-error'), button = $('#token-submit');
  if (!token) return;
  button.disabled = true;
  button.textContent = '連結中⋯';
  error.hidden = true;
  try {
    await connect(token, $('#remember-token').checked);
    $('#token-input').value = '';
    renderAccount();
    renderAll();
    toast(`已連結 GitHub：@${state.user}`);
    if (state.canPush === false) { error.textContent = '已連線，但這個帳號對儲存庫沒有寫入權限，無法發布。'; error.hidden = false; }
    else $('#account-dialog').close();
  } catch (err) {
    state.token = ''; state.user = ''; state.login = null;
    error.textContent = err.message;
    error.hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = '連結';
  }
});
$$('dialog').forEach(dialog => dialog.addEventListener('click', event => {
  if (event.target !== dialog || dialog === editor) return;
  const r = dialog.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
}));
window.addEventListener('beforeunload', event => {
  if (leavingForLogin) return;
  if (Object.keys(REGIONS).some(region => diff(region).length)) { event.preventDefault(); event.returnValue = ''; }
});

/* ---------- 啟動 ---------- */
(async function start() {
  if (!PR) { setStatus('缺少 scripts/prerender-core.js，後台無法運作。', true); return; }
  renderAccount();
  fetch('../our-story/assets/blessings.js', {cache: 'no-cache'}).then(r => r.ok ? r.text() : '').then(text => { state.blessings = text; }).catch(() => {});
  const loginMessage = await handleLoginCallback();
  const restored = await restoreStash();
  if (state.token) {
    try {
      await connect();
      if (loginMessage === '') toast(`已用 GitHub 登入：@${state.user}${restored ? '，草稿已還原' : ''}`);
    } catch (err) {
      signOut();
      openAccount(err.message);
    }
    renderAccount();
  }
  if (loginMessage) openAccount(loginMessage);
  await showRegion(state.region);
})();
})();
