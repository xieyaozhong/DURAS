// DURAS 商品後台：在瀏覽器裡編輯 tw／cn 的 catalog.js，並透過 GitHub API 一次寫回儲存庫。
const NE = "<svg class=\"ico-ne\" viewBox=\"0 0 16 16\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.35\"><path d=\"M4.5 11.5l7-7M6 4.5h5.5V10\"/></svg>";
const WARN_ICON = "<svg class=\"ico-warn\" viewBox=\"0 0 16 16\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.35\"><path d=\"M8 2.6 14.2 13.4H1.8L8 2.6Z\"/><path d=\"M8 6.6v3.2\"/><circle cx=\"8\" cy=\"11.6\" r=\".35\" fill=\"currentColor\"/></svg>";
// GitHub Pages 會在寫入後自動重新部署，官網約一分鐘內更新。登入資訊與未發布的草稿只存在使用者自己的瀏覽器。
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
  tw: {label: '台灣站', eyebrow: 'TAIWAN · 台灣站', currency: 'NT$', cats: ['roasted', 'roasting', 'green', 'drip'], inquiry: '台幣價格洽詢', lang: 'zh-Hant'},
  cn: {label: '大陸站', eyebrow: 'MAINLAND · 大陸站', currency: '¥', cats: ['roasted', 'drip'], inquiry: '价格咨询', lang: 'zh-Hans'}
};
// 商品標籤預設品牌，要和 tw/site-config.js、cn/site-config.js 的 labelBrand 一致。
const DEFAULT_BRAND = {tw: 'duras', cn: 'ljh'};
const BRANDS = ['duras', 'ljh'];
const brandOf = (region, p) => BRANDS.includes(p.labelBrand) ? p.labelBrand : DEFAULT_BRAND[region];
const CATS = {
  roasted: {label: '精品熟豆', key: 'roasted'},
  roasting: {label: '生豆代烘', key: 'roasting', page: 'roasting', pageName: '生豆代烘頁'},   // 每公斤一個價格，可以標缺貨；官網有自己的一頁
  green: {label: '到港生豆', key: 'green'},
  drip: {label: '精品耳掛', key: 'dripBags'}
};
// 與 app.js 的 originEN 相同：這些產地網站會自動顯示英文，不必另存 originEn。
const APP_ORIGIN_EN = {'巴拿馬': 'PANAMA', '宏都拉斯': 'HONDURAS', '洪都拉斯': 'HONDURAS', '哥斯大黎加': 'COSTA RICA', '哥斯达黎加': 'COSTA RICA', '印尼': 'INDONESIA', '衣索比亞': 'ETHIOPIA', '衣索比亚': 'ETHIOPIA', '埃塞俄比亚': 'ETHIOPIA', '瓜地馬拉': 'GUATEMALA', '危地马拉': 'GUATEMALA'};
const SUGGEST_EN = {...APP_ORIGIN_EN, '巴拿马': 'PANAMA', '哥倫比亞': 'COLOMBIA', '哥伦比亚': 'COLOMBIA', '肯亞': 'KENYA', '肯尼亚': 'KENYA', '巴西': 'BRAZIL', '秘魯': 'PERU', '秘鲁': 'PERU', '盧安達': 'RWANDA', '卢旺达': 'RWANDA', '薩爾瓦多': 'EL SALVADOR', '萨尔瓦多': 'EL SALVADOR', '尼加拉瓜': 'NICARAGUA', '墨西哥': 'MEXICO', '葉門': 'YEMEN', '也门': 'YEMEN', '台灣': 'TAIWAN', '雲南': 'YUNNAN', '云南': 'YUNNAN', '牙買加': 'JAMAICA', '牙买加': 'JAMAICA', '夏威夷': 'HAWAII'};
// 點選用的常用選項（admin/picks.js，豆單產生器共用）：畫面上先列這個地區用過的，再接這份清單
const NO_PICKS = {origin: [], process: [], variety: [], notes: [], weight: {}}, PICKS = window.DURAS_PICKS || {tw: NO_PICKS, cn: NO_PICKS};
const PHOTO_MAX = 1400, PHOTO_QUALITY = 0.85, MAX_FILE_BYTES = 30 * 1024 * 1024;
const SETTINGS_KEY = 'duras-admin-settings-v1', TOKEN_KEY = 'duras-admin-token-v1', LOGIN_KEY = 'duras-admin-login-v1', USER_KEY = 'duras-admin-user-v1';
const OAUTH_KEY = 'duras-admin-oauth-v2', ACCOUNT_KEY = 'duras-admin-account-v1', VIEW_KEY = 'duras-admin-view-v1', DRAFT_KEY = 'duras-admin-drafts-v1';
const OWNER_KEY = 'duras-admin-owner-v1', DOOR_KEY = 'duras-admin-door-v1', ROUTE_KEY = 'duras-admin-route-v1', BYE_KEY = 'duras-admin-bye-v1';
const safeImage = s => typeof s === 'string' && /^assets\/products\/[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp)$/i.test(s) && !s.includes('..') ? s : '';
function iconPreview(key) {
  const item = ICONS[key];
  if (item?.art) return `<img class="library-art" width="44" height="44" src="../shared/collection/${item.art}.webp" alt="" loading="lazy">`;
  return item?.svg ? `<svg viewBox="0 0 64 64" aria-hidden="true">${item.svg}</svg>` : '';
}
const fmt = n => Number(n).toLocaleString('zh-TW');
const feeOf = catalog => (catalog && catalog.roastingFee && catalog.roastingFee.amount) ?? null;      // 代烘費用＋包裝費
const feeText = n => n == null ? '洽詢' : `${fmt(n)} 元`;
const phone = matchMedia('(max-width:640px),(max-height:500px) and (pointer:coarse)');
// 在 LINE、微信等 App 裡打開網頁時，登入與草稿不會跟手機的瀏覽器共用，也可能不保留
// iPhone、iPad 的瀏覽器和 Mac 的 Safari：連續 7 天沒打開網站，會清掉網頁自己存的資料
const APPLE = /iP(?:hone|ad|od)/.test(navigator.userAgent) || (/Safari/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent));
const IN_APP = /\bLine\//i.test(navigator.userAgent) ? 'line' : /FBAN|FBAV|Instagram|MicroMessenger/i.test(navigator.userAgent) ? 'other' : '';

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
  const entrance = typeof c.entrance === 'string' ? c.entrance.trim().replace(/\/+$/, '') : '', entranceKey = typeof c.entranceKey === 'string' ? c.entranceKey.trim() : '';
  const home = typeof c.home === 'string' && /^https:\/\//.test(c.home) ? c.home.trim() : '';
  return clientId && /^https:\/\//.test(tokenProxy) ? {clientId, tokenProxy, home, account: typeof c.account === 'string' ? c.account.trim() : '', ...(/^https:\/\//.test(entrance) && /^[\w-]{87}$/.test(entranceKey) ? {entrance, entranceKey} : {}), google: typeof c.google === 'string' && /^[\w-]+\.apps\.googleusercontent\.com$/.test(c.google.trim()) ? c.google.trim() : ''} : null;
})();
// 後台有兩個網址：官網上的（home），和大陸也打得開的備用入口。備用入口代送同一份網頁（render.yaml），只給業主用帳號密碼登入；
// GitHub 只認官網上的網址，所以網站管理者還是到官網上的後台登入
const ENTRANCE_PAGE = LOGIN_CONFIG && LOGIN_CONFIG.entrance && LOGIN_CONFIG.home ? LOGIN_CONFIG.entrance + new URL(LOGIN_CONFIG.home).pathname : '';
const AT_ENTRANCE = !!ENTRANCE_PAGE && location.origin === LOGIN_CONFIG.entrance;
// 要用哪個 GitHub 帳號登入。登入成功會自動記住；空字串代表使用者刻意不指定
const cleanAccount = value => {
  const v = String(value ?? '').normalize('NFKC').trim().replace(/^@/, '').replace(/^https?:\/\/github\.com\//i, '').replace(/\/.*$/, '');
  return /^[A-Za-z0-9][A-Za-z0-9_-]{0,38}$/.test(v) || /^[^\s@]{1,60}@[^\s@]+\.[^\s@]{2,}$/.test(v) ? v : '';
};
const accountStore = {
  get() {
    try { const saved = localStorage.getItem(ACCOUNT_KEY); if (saved !== null) return cleanAccount(saved); } catch { /* 用預設值 */ }
    return cleanAccount(LOGIN_CONFIG && LOGIN_CONFIG.account);
  },
  set(value) { try { localStorage.setItem(ACCOUNT_KEY, value); } catch { /* 只在這次有效 */ } }
};
// 登入途中的一次性驗證碼。同時放 localStorage，GitHub App 或系統把回程開在新分頁時也對得起來
const oauthTicket = {
  save(ticket) {
    const text = JSON.stringify(ticket); let kept = false;
    for (const box of [() => sessionStorage, () => localStorage]) try { box().setItem(OAUTH_KEY, text); kept = true; } catch { /* 試下一個 */ }
    return kept;
  },
  take() {
    let found = null;
    for (const box of [() => sessionStorage, () => localStorage]) try { found = found || JSON.parse(box().getItem(OAUTH_KEY) || 'null'); box().removeItem(OAUTH_KEY); } catch { /* 試下一個 */ }
    return found && found.state && Date.now() - found.at < 15 * 60 * 1000 ? found : null;
  }
};
const loginStore = {
  get() {
    try {
      const saved = JSON.parse(localStorage.getItem(LOGIN_KEY) || sessionStorage.getItem(LOGIN_KEY) || 'null');
      return saved && saved.accessToken ? saved : null;
    } catch { return null; }
  },
  set(login, remember) {
    try {
      const now = this.get(), text = JSON.stringify(login);
      if (now && (now.at || 0) > (login.at || 0)) return;          // 別的分頁已經存了更新的
      sessionStorage.setItem(LOGIN_KEY, text);
      if (remember) localStorage.setItem(LOGIN_KEY, text); else localStorage.removeItem(LOGIN_KEY);
    } catch { /* 只保留在記憶體中 */ }
  },
  clear() { for (const key of [LOGIN_KEY, USER_KEY]) try { sessionStorage.removeItem(key); localStorage.removeItem(key); } catch { /* ignore */ } },
  remembered() { try { return !!localStorage.getItem(LOGIN_KEY); } catch { return false; } },
  // 使用者名稱分開存，才不會在寫名稱時把別的分頁剛換好的權杖蓋掉
  getUser() { try { return JSON.parse(localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY) || 'null') || {}; } catch { return {}; } },
  setUser(info) { try { (this.remembered() ? localStorage : sessionStorage).setItem(USER_KEY, JSON.stringify(info)); } catch { /* ignore */ } }
};
// 業主用帳號密碼登入時，這台裝置只存登入碼，不存密碼
const ownerStore = {
  get() {
    for (const box of [() => localStorage, () => sessionStorage]) try { const saved = JSON.parse(box().getItem(OWNER_KEY) || 'null'); if (saved && saved.token && saved.until > Date.now()) return saved; } catch { /* 試下一個 */ }
    return null;
  },
  set(owner, stay) { try { const text = JSON.stringify(owner); sessionStorage.setItem(OWNER_KEY, text); if (stay) localStorage.setItem(OWNER_KEY, text); else localStorage.removeItem(OWNER_KEY); } catch { /* 只保留在記憶體中 */ } },
  clear() { try { sessionStorage.removeItem(OWNER_KEY); localStorage.removeItem(OWNER_KEY); } catch { /* ignore */ } },
  remembered() { try { return !!localStorage.getItem(OWNER_KEY); } catch { return false; } }
};
// 登入視窗先開哪一邊：這台裝置上次用的；用過 GitHub 登入的裝置是網站管理者，其他都當業主
const doorStore = {
  get() { if (!LOGIN_CONFIG) return 'github'; try { return localStorage.getItem(DOOR_KEY) || (localStorage.getItem(ACCOUNT_KEY) === null ? 'owner' : 'github'); } catch { return 'owner'; } },
  set(door) { state.door = door; try { localStorage.setItem(DOOR_KEY, door); } catch { /* 只在這次有效 */ } }
};
const savedOwner = LOGIN_CONFIG ? ownerStore.get() : null;
const savedLogin = LOGIN_CONFIG && !savedOwner ? loginStore.get() : null, savedUser = savedLogin ? loginStore.getUser() : {};

const state = {
  settings: loadSettings(),
  login: savedLogin,               // {accessToken, refreshToken, expiresAt, refreshExpiresAt, at}；用 Token 連結時為 null
  token: savedLogin ? savedLogin.accessToken : savedOwner ? '' : tokenStore.get(),
  owner: savedOwner,               // 業主登入：{token, name, account, until}；用 GitHub 時為 null
  door: AT_ENTRANCE ? 'owner' : doorStore.get(),
  account: accountStore.get(),
  user: savedUser.user || '',
  branch: savedUser.branch || '',
  canPush: savedUser.canPush ?? null,
  isAdmin: !!savedUser.isAdmin,    // 可以管理業主帳號
  expired: false,                  // 登入真的到期（不是網路問題），要請使用者再登入一次
  region: 'tw',
  category: 'roasted',
  query: '',
  sorting: false,
  data: {tw: null, cn: null},      // {sourceText, catalog, draft}
  pending: new Map(),              // 'tw/assets/products/x.jpg' → {blob, url, published}
  previewSources: {},
  blessings: ''
};

/* ---------- 連到登入服務的兩條路 ---------- */
// 平常直接連 Cloudflare（tokenProxy）。大陸連不到 workers.dev，這時改走備用入口（entrance，見 render.yaml）請它轉送。
// 備用入口是別人的主機，所以內容先用登入服務的公鑰加密再交給它：它看不到帳號密碼，也改不了內容。格式見 cloudflare/box.js
async function sealBox(message) {
  const curve = {name: 'ECDH', namedCurve: 'P-256'}, enc = new TextEncoder(), raw = Uint8Array.from(atob(LOGIN_CONFIG.entranceKey.replace(/-/g, '+').replace(/_/g, '/') + '='), c => c.charCodeAt(0));
  const mine = await crypto.subtle.generateKey(curve, false, ['deriveBits']), head = new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey));
  const secret = await crypto.subtle.deriveBits({name: 'ECDH', public: await crypto.subtle.importKey('raw', raw, curve, false, [])}, mine.privateKey, 256);
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']), salt = new Uint8Array([...head, ...raw]);
  const key = (use, can) => crypto.subtle.deriveKey({name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('duras-box-1 ' + use)}, base, {name: 'AES-GCM', length: 256}, false, [can]);
  const iv = crypto.getRandomValues(new Uint8Array(12)), answer = await key('answer', 'decrypt');
  const text = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await key('ask', 'encrypt'), enc.encode(JSON.stringify(message))));
  return {
    body: new Blob([new Uint8Array([1]), head, iv, text], {type: 'text/plain'}),      // text/plain：瀏覽器才不會先多問一次 OPTIONS，轉送的主機不一定會回答
    async open(buffer) { const u8 = new Uint8Array(buffer); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: u8.subarray(0, 12)}, answer, u8.subarray(12)))); }
  };
}
const ROADS = {
  // 不管回什麼狀態，有回應就是連得到
  async direct(path, {token, body}, options) {
    const plain = path === '/owner/ping';
    const res = await fetch(LOGIN_CONFIG.tokenProxy + path, {...options, method: 'POST', cache: 'no-store', headers: plain ? {} : {'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {})}, body: JSON.stringify(body)});
    return {status: res.status, text: await res.text()};
  },
  async entrance(path, {token, body}, options) {
    const box = await sealBox({path, token, body}), res = await fetch(LOGIN_CONFIG.entrance + '/box', {...options, method: 'POST', cache: 'no-store', body: box.body});
    if (!res.ok) throw new Error('entrance ' + res.status);               // 還沒開通，或金鑰換過
    return box.open(await res.arrayBuffer());
  }
};
const road = {
  now: '', at: 0, finding: null,
  async go(name, path, message, {ms, keepalive}) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
    try { const got = await ROADS[name](path, message, {signal: stop.signal, keepalive}); this.at = Date.now(); return got; } finally { clearTimeout(timer); }
  },
  // 先試直接連；1.5 秒還沒回應就兩條一起試，誰先通就用誰。上次走備用入口的裝置，一開始就兩條一起試
  find() {
    if (!LOGIN_CONFIG.entrance) return Promise.resolve('direct');
    let saved = '', done = false; try { saved = localStorage.getItem(ROUTE_KEY) || ''; } catch { /* 沒有紀錄 */ }
    const hello = name => this.go(name, '/owner/ping', {body: {}}, {ms: 15000}).then(() => { done = true; return name; });
    const first = hello('direct'), quiet = first.then(() => {}, () => {});
    const second = Promise.race([quiet, sleep(saved === 'entrance' || AT_ENTRANCE ? 0 : 1500)]).then(() => done ? first : hello('entrance'));
    return Promise.any([first, second]).then(name => { try { localStorage.setItem(ROUTE_KEY, name); } catch { /* 下次再試 */ } return name; });
  },
  pick() {
    if (this.now) return Promise.resolve(this.now);
    if (!this.finding) this.finding = this.find().then(name => (this.now = name)).finally(() => { this.finding = null; });
    return this.finding;
  }
};
// 回傳 {status, text}；兩條路都連不到時丟出 network。again：連線斷掉可不可以換條路再送一次
async function relay(path, {token = '', body = {}, again = true, ms = 25000, keepalive = false, via = ''} = {}) {
  for (let turn = 0; ; turn++) {
    try { return await road.go(via && !turn ? via : await road.pick(), path, {token, body}, {ms, keepalive}); }
    catch { road.now = ''; if (!again || turn) throw new ApiError(0, '連不上登入服務，請確認網路後再試一次。', 'network'); }
  }
}
// 換了網路，或離開一陣子才回來（例如出國落地），重新找一次路
const lost = () => { road.now = ''; };
window.addEventListener('online', lost);
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - road.at > 10 * 60 * 1000) lost(); });

/* ---------- GitHub API ---------- */
class ApiError extends Error {
  constructor(status, message, code = '') { super(message); this.status = status; this.code = code; }
}
const encPath = path => path.split('/').map(encodeURIComponent).join('/');
function explain(res, data) {
  const msg = (data && data.message) || '';
  if (res.status === 401) return state.login ? '暫時無法跟 GitHub 確認登入，登入狀態已保留。請確認網路後再試一次。' : state.expired ? '登入已到期，請重新登入。' : 'Token 無效或已過期，請重新連結 GitHub。';
  if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') return 'GitHub 暫時限制查詢次數，請稍候幾分鐘，或先登入 GitHub。';
  if (res.status === 403) return state.login ? '你的 GitHub 帳號沒有這個網站的寫入權限，或 GitHub App 的 Contents 權限不是「Read and write」。' : 'Token 沒有寫入權限。請確認 Token 有選這個儲存庫，且 Contents 權限是「Read and write」。';
  if (res.status === 404) return state.login ? '找不到儲存庫。請確認 GitHub App 已安裝到這個儲存庫（Install App → Only select repositories），且你的帳號有權限。' : '找不到儲存庫或檔案。請確認 Token 有這個儲存庫的權限，或檢查「進階設定」。';
  if (res.status === 409) return `儲存庫目前無法更新${msg ? '（' + msg + '）' : ''}。`;
  if (res.status === 422) return `網站在發布期間剛好被其他人更新${msg ? '（' + msg + '）' : ''}，請再發布一次。`;
  return `GitHub 回應錯誤 ${res.status}${msg ? '：' + msg : ''}`;
}
async function gh(path, options = {}, retried = false) {
  if (state.owner) return deskRead(path, options);
  const {method = 'GET', body, raw = false} = options;
  // GitHub App 的登入權杖約 8 小時到期，到期前自動換新。
  if (!retried && state.login && dueSoon(state.login)) {
    try { await refreshLogin(state.login.accessToken); } catch { /* 交給下方請求回報 */ }
  }
  const {owner, repo} = state.settings;
  const url = path.startsWith('https://') ? path : `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}${path}`;
  const headers = {Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'};
  const sent = state.token;
  if (sent) headers.Authorization = `Bearer ${sent}`;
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
      try { await refreshLogin(sent); } catch { refreshed = false; }
      if (refreshed) return gh(path, options, true);
    }
    let data = {};
    try { data = await res.json(); } catch { /* 非 JSON 錯誤 */ }
    throw new ApiError(res.status, explain(res, data));
  }
  if (raw) return res.text();
  return res.status === 204 ? null : res.json();
}
const signedIn = () => !!(state.owner || (state.token && state.user));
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
    // 沒登入時 GitHub 公開 API 有次數限制；登入中但連不上時也一樣，改讀已發布的網站檔案。發布前會再對一次最新版本
    let res = null;
    try { res = await fetch(`../${path}?v=${Date.now()}`, {cache: 'no-store'}); } catch { /* 沒有網路 */ }
    if (!res || !res.ok) throw err;
    text = await res.text();
  }
  const catalog = parseCatalog(text), open = state.data[region], saved = drafts.saved[region];
  let draft = clone(catalog), base;
  delete drafts.saved[region];
  if (open) {                                                             // 重新讀取：還沒發布的修改留著
    draft = restoreDraft(open, text, catalog);
    base = restoreDraft({sourceText: open.sourceText, draft: drafts.base[region]}, text, catalog);
  } else if (saved) try { draft = restoreDraft(saved, text, catalog); drafts.restored = true; } catch { /* 舊草稿讀不出來就用官網資料 */ }
  state.data[region] = {sourceText: text, catalog, draft};
  drafts.base[region] = base || clone(draft);
  return state.data[region];
}
// 還原沒發布的修改；官網在這期間更新過的話，把修改逐項套到最新版本上
const restoreDraft = (saved, text, catalog) => !saved ? clone(catalog) : saved.sourceText === text ? clone(saved.draft) : rebaseDraft(parseCatalog(saved.sourceText), saved.draft, catalog);

/* ---------- 草稿自動存在這台裝置 ---------- */
// 手機切到別的 App 時，瀏覽器可能把這一頁關掉；每次修改都存進 IndexedDB，回來時還原
// 同時開好幾個分頁時共用同一份：存檔前先看別的分頁有沒有存過（stamp），有就先合併，才不會互相蓋掉
const drafts = {
  ok: true, saved: {}, base: {}, has: {}, editing: null, ownEditing: false, restored: false, photos: new Set(), timer: 0, stamp: '',
  run(mode, fn) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open('duras-admin', 1);
      open.onupgradeneeded = () => { open.result.createObjectStore('drafts'); open.result.createObjectStore('photos'); };
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result, tx = db.transaction(['drafts', 'photos'], mode), out = fn(tx.objectStore('drafts'), tx.objectStore('photos'));
        tx.oncomplete = () => { db.close(); resolve(out); };
        tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
  },
  latest() { try { return localStorage.getItem(DRAFT_KEY) || ''; } catch { return this.stamp; } },
  async read() {
    const got = await this.run('readonly', (d, p) => ({tw: d.get('tw'), cn: d.get('cn'), editing: d.get('editing'), keys: p.getAllKeys(), blobs: p.getAll()}));
    return {tw: got.tw.result, cn: got.cn.result, editing: got.editing.result, photos: got.keys.result.map((key, i) => [key, got.blobs.result[i]])};
  },
  addPhotos(list) { for (const [key, blob] of list) { this.photos.add(key); if (!state.pending.has(key)) state.pending.set(key, {blob, url: URL.createObjectURL(blob), published: false}); } },
  async load() {
    try {
      const stamp = this.latest(), got = await this.read(), used = new Set();
      for (const region of Object.keys(REGIONS)) if (got[region]) { this.saved[region] = got[region]; this.has[region] = true; for (const path of imagesOf(got[region].draft)) used.add(`${region}/${path}`); }
      if (got.editing && Date.now() - got.editing.at < 3 * 864e5) { this.editing = got.editing; used.add(`${got.editing.region}/${got.editing.form.photoPath}`); }
      this.stamp = stamp;
      this.addPhotos(got.photos.filter(([key]) => used.has(key)));
      const old = got.photos.filter(([key]) => !used.has(key));           // 已經發布或放棄的照片
      if (old.length) this.run('readwrite', (d, p) => { for (const [key] of old) p.delete(key); }).catch(() => {});
    } catch { this.ok = false; }
  },
  // 別的分頁存過新的修改：把這一頁還沒存的部分套上去，兩邊都留著
  async sync() {
    const stamp = this.latest();
    if (stamp === this.stamp) return false;
    let got, changed = false;
    try { got = await this.read(); } catch { return false; }
    this.stamp = stamp;
    this.addPhotos(got.photos);
    for (const region of Object.keys(REGIONS)) {
      const saved = got[region], d = state.data[region];
      this.has[region] = !!saved;
      if (!d) { if (saved) this.saved[region] = saved; else delete this.saved[region]; continue; }
      try {
        const base = this.base[region], theirs = restoreDraft(saved, d.sourceText, d.catalog), next = same(base, d.draft) ? theirs : rebaseDraft(base, d.draft, theirs);
        const gone = !saved && !same(base, d.catalog);                     // 別的分頁發布或放棄了
        if (!same(next, d.draft)) { d.draft = next; changed = true; }
        this.base[region] = clone(theirs);
        if (gone) loadRegion(region, {force: true}).then(showSynced).catch(() => {});
      } catch { /* 讀不出來就保留這一頁的 */ }
    }
    return changed;
  },
  soon() { clearTimeout(this.timer); this.timer = setTimeout(() => this.save(), 350); },
  async save() {
    clearTimeout(this.timer); this.timer = 0;
    if (await this.sync()) showSynced();
    const work = {}, used = new Set(edit && edit.photoPath ? [`${edit.region}/${edit.photoPath}`] : []);
    for (const region of Object.keys(REGIONS)) {
      const d = state.data[region];
      if (!d) continue;
      if (diff(region).length) { if (!this.has[region] || !same(d.draft, this.base[region])) work[region] = {sourceText: d.sourceText, draft: clone(d.draft)}; }
      else if (this.has[region]) work[region] = null;                     // 發布或放棄了，裝置上的草稿也清掉
      for (const path of imagesOf(d.draft)) used.add(`${region}/${path}`);
    }
    const photos = [...state.pending].filter(([key, p]) => !p.published && used.has(key) && !this.photos.has(key));
    const editing = edit && editor.open && editorChanged() ? {at: Date.now(), region: edit.region, cat: edit.cat, id: edit.id, isNew: edit.isNew, product: readForm(true).product, form: {imageMode: edit.imageMode, photoPath: edit.photoPath, icon: edit.icon, labelBrand: edit.labelBrand}} : null;
    if (!Object.keys(work).length && !photos.length && !editing && !this.ownEditing) return this.ok;
    try {
      await this.run('readwrite', (d, p) => {
        for (const [region, value] of Object.entries(work)) if (value) d.put(value, region); else d.delete(region);
        if (editing) d.put(editing, 'editing'); else if (this.ownEditing) d.delete('editing');
        for (const [key, {blob}] of photos) p.put(blob, key);
      });
      for (const [region, value] of Object.entries(work)) { this.has[region] = !!value; this.base[region] = value ? value.draft : clone(state.data[region].catalog); }
      for (const [key] of photos) this.photos.add(key);
      this.ownEditing = !!editing;
      if (Object.keys(work).length || photos.length) {
        this.stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        try { localStorage.setItem(DRAFT_KEY, this.stamp); } catch { /* 別的分頁不會跟著更新 */ }
      }
      this.ok = true;
    } catch { this.ok = false; }
    return this.ok;
  }
};
// 正在打價格時先等一下再重畫清單，重畫後游標留在同一格，鍵盤才不會被收掉
let typedAt = 0, refocusing = false;
function renderWhenIdle() {
  const el = document.activeElement, typing = !!el && el.matches('[data-price]') && document.hasFocus(), wait = 1500 - (Date.now() - typedAt);
  if (typing && (wait > 0 || el.getAttribute('aria-invalid') === 'true')) { renderBar(); setTimeout(renderWhenIdle, Math.max(wait, 800)); return; }
  renderAll();
  const again = typing && $(`[data-price="${el.dataset.price}"][data-id="${CSS.escape(el.dataset.id)}"]`);
  if (again) { refocusing = true; again.focus({preventScroll: true}); refocusing = false; again.setSelectionRange(again.value.length, again.value.length); }
}
function showSynced() {
  renderWhenIdle();
  if (!$('#publish-dialog').open || $('#publish-review').hidden) return;
  if (diff(state.region).length) openPublish(); else $('#publish-dialog').close();
}

// 發布時若網站資料已被別人更新，把「我的變更」逐項套用到最新版本上。
function rebaseDraft(base, mine, remote) {
  const out = clone(remote);
  if (feeOf(base) !== feeOf(mine) && out.roastingFee) out.roastingFee.amount = feeOf(mine);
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
        const only = key => same({...o, [key]: undefined}, {...p, [key]: undefined});
        out.push(only('hidden') ? {type: p.hidden ? 'hide' : 'show', label: p.hidden ? '下架' : '重新上架', p, cat} : only('soldOut') ? {type: 'stock', label: p.soldOut ? '標為缺貨' : '恢復供應', p, cat} : {type: 'edit', label: '修改', p, cat});
      }
    }
    for (const p of before) if (!afterById.has(p.id)) out.push({type: 'delete', label: '刪除', p, cat});
    const beforeOrder = before.map(p => p.id).filter(id => afterById.has(id));
    const afterOrder = after.map(p => p.id).filter(id => beforeById.has(id));
    if (!same(beforeOrder, afterOrder)) out.push({type: 'order', label: '排序', p: null, cat});
    if (cat === 'roasting' && feeOf(d.catalog) !== feeOf(d.draft)) out.push({type: 'fee', label: '代烘費', p: null, cat, text: `${feeText(feeOf(d.catalog))}改成 ${feeText(feeOf(d.draft))}`});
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
  return `<!doctype html><html lang="${REGIONS[region].lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${esc(base)}" target="_blank"><link rel="stylesheet" href="site.css"><link rel="stylesheet" href="premium.css"><link rel="stylesheet" href="../shared/roastery.css"><link rel="stylesheet" href="../shared/experience.css"><link rel="stylesheet" href="../shared/flavor-window.css"><style>html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--paper)}a,button{pointer-events:none}${css}</style></head><body data-region="${region}" data-page="${page}">${body}</body></html>`;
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
// 清單上可以直接改的價格：一般商品每種包裝一格，生豆每個公斤級距一格
function priceFields(p, cat) {
  if (cat === 'roasting') return [{label: '每公斤', value: p.price}];
  if (cat === 'green' && Array.isArray(p.tiers) && p.tiers.length) return p.tiers.map(t => ({label: `${fmt(t.minimumKg)} 公斤`, value: t.unitPrice}));
  return (p.variants && p.variants.length ? p.variants : [{weight: p.weight, price: p.price}]).map(s => ({label: s.weight || '價格', value: s.price}));
}
function setPrice(p, cat, i, value) {
  if (cat === 'green' && Array.isArray(p.tiers) && p.tiers.length) {
    p.tiers[i].unitPrice = value;
    p.price = (p.tiers.find(t => t.minimumKg === 1) || p.tiers[0]).unitPrice;
  } else {
    if (p.variants && p.variants.length) p.variants[i].price = value;
    if (i === 0) p.price = value;
  }
}
function thumb(region, p) {
  const photo = safeImage(p.image);
  if (photo) return `<span class="thumb"><img src="${esc(imageUrl(region, photo))}" alt="" loading="lazy"></span>`;
  if (ICONS[p.icon]) return `<span class="thumb">${iconPreview(p.icon)}</span>`;
  if (brandOf(region, p) === 'ljh') return '<span class="thumb label ljh"><img src="../shared/brand-ljh.webp" alt="" loading="lazy"></span>';
  return '<span class="thumb label">DURAS<i></i></span>';
}

function renderTabs() {
  const region = state.region;
  $('#cat-tabs').innerHTML = REGIONS[region].cats.map(cat => {
    const n = listItems('draft', region, cat).length;
    return `<button type="button" data-cat="${cat}" aria-pressed="${cat === state.category}">${CATS[cat].label}<b>${n}</b></button>`;
  }).join('');
}

const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ARROW_UP = svg('M12 18.5V6M6.5 11.5 12 6l5.5 5.5'), ARROW_DOWN = svg('M12 5.5V18M6.5 12.5 12 18l5.5-5.5'), GRIP = svg('M6 9h12M6 15h12');
const badges = (p, originals) => {
  const original = originals.find(x => x.id === p.id);
  return [!original ? '<span class="badge new">新增</span>' : !same(original, p) ? '<span class="badge edit">已修改</span>' : '', p.hidden ? '<span class="badge off">已下架</span>' : ''].join('');
};
function renderList() {
  const list = $('#product-list'), d = state.data[state.region];
  if (!d) { list.innerHTML = ''; $('#deleted-list').innerHTML = ''; return; }
  const all = listItems(), originals = listItems('catalog');
  const q = state.query.trim().toLowerCase();
  const rows = all.map((p, i) => ({p, i})).filter(({p}) => !q || [p.name, p.origin, p.process, p.variety, p.series, ...(p.notes || [])].join(' ').toLowerCase().includes(q));
  const name = p => esc(p.name || '未命名'), roast = state.category === 'roasting', fee = $('#fee-input');
  $('#fee-line').hidden = !roast || !!q || state.sorting;
  if (document.activeElement !== fee) { fee.value = feeOf(d.draft) ?? ''; fee.removeAttribute('aria-invalid'); }
  list.classList.toggle('sorting', state.sorting);
  list.innerHTML = rows.length ? rows.map(({p, i}) => {
    const fields = priceFields(p, state.category), meta = [p.origin, p.process, p.variety].filter(Boolean).map(esc).join('、');
    return `<li class="item${p.hidden ? ' is-hidden' : ''}${fields.length > 1 ? ' multi' : ''}${roast ? ' roast' : ''}${roast && p.soldOut ? ' is-out' : ''}" data-row="${esc(p.id)}">
      <button type="button" class="item-open" data-edit="${esc(p.id)}" aria-label="編輯 ${name(p)}">${roast ? '' : thumb(state.region, p)}<span class="item-main"><strong>${name(p)}</strong><small>${meta || '還沒有資料'}</small><span class="badges">${badges(p, originals)}</span></span></button>
      ${state.sorting ? `<span class="order"><button type="button" data-move="-1" data-id="${esc(p.id)}" aria-label="${name(p)} 往前移" ${i === 0 ? 'disabled' : ''}>${ARROW_UP}</button><button type="button" data-move="1" data-id="${esc(p.id)}" aria-label="${name(p)} 往後移" ${i === all.length - 1 ? 'disabled' : ''}>${ARROW_DOWN}</button><span class="grip" data-grip aria-hidden="true">${GRIP}</span></span>`
        : `<div class="item-prices">${fields.map((f, n) => `<label><span>${esc(f.label)}</span><input inputmode="decimal" enterkeyhint="next" autocomplete="off" data-price="${n}" data-id="${esc(p.id)}" value="${esc(f.value ?? '')}" placeholder="${state.category === 'green' ? '' : '洽詢'}" aria-label="${name(p)} ${esc(f.label)} 的價格"></label>`).join('')}</div>${roast ? `<button type="button" class="stock" data-stock="${esc(p.id)}" aria-pressed="${!p.soldOut}" aria-label="${name(p)}：${p.soldOut ? '缺貨，按一下恢復供應' : '有貨，按一下標為缺貨'}">${p.soldOut ? '缺貨' : '有貨'}</button>` : ''}`}
    </li>`;
  }).join('') : `<li class="empty">${q ? '找不到符合的商品。' : '這個分類還沒有商品，按「新增」開始上架。'}</li>`;
  const cur = REGIONS[state.region].currency;
  $('#list-hint').textContent = !rows.length || q ? '' : state.sorting ? '按住右邊的橫線拖曳，或按箭頭移動。' : state.category === 'green' ? `每公斤未稅價（${cur}）直接改，點名稱改其他資料` : roast ? `每公斤價格（${cur}）直接改；按「有貨」就會變成缺貨` : `價格（${cur}）直接改，留空就是洽詢；點名稱改其他資料`;
  $('#sort-mode').setAttribute('aria-pressed', String(state.sorting));
  $('#sort-mode span').textContent = state.sorting ? '排好了' : '調整順序';
  $('#sort-mode').hidden = all.length < 2 || !!q;

  const removed = originals.filter(p => !all.some(x => x.id === p.id));
  $('#deleted-list').innerHTML = removed.length ? `<section class="deleted"><h3>已刪除，發布後會從官網移除</h3><ul>${removed.map(p => `<li><span>${esc(p.name)}</span><button type="button" class="text-button" data-restore="${esc(p.id)}">復原</button></li>`).join('')}</ul></section>` : '';
}

function renderBar() {
  const changes = diff(state.region), here = REGIONS[state.region].label;
  const other = state.region === 'tw' ? 'cn' : 'tw', otherCount = diff(other).length, there = REGIONS[other].label;
  const bar = $('#publish-bar');
  bar.classList.toggle('dirty', changes.length > 0);
  bar.classList.toggle('idle', !changes.length && !otherCount);
  document.body.classList.toggle('no-bar', !changes.length && !otherCount);
  $('#change-summary').innerHTML = changes.length ? `<b>${changes.length}</b> 項修改還沒發布${otherCount ? `<small>${there}另有 ${otherCount} 項</small>` : ''}` : otherCount ? `${there}有 <b>${otherCount}</b> 項還沒發布` : `${here}沒有要發布的修改`;
  $('#publish').disabled = !changes.length && !otherCount;
  $('#publish').textContent = !changes.length && otherCount ? `切到${there}` : '發布到官網';
  $('#preview-page').disabled = !state.data[state.region];
  drafts.soon();
}

const accountLabel = account => account.includes('@') ? account : '@' + account;
function renderAccount() {
  const person = state.owner, connected = signedIn(), byGitHub = !LOGIN_CONFIG || state.door === 'github', login = !byGitHub ? '登入' : LOGIN_CONFIG ? state.account ? `用 ${accountLabel(state.account)} 登入` : '用 GitHub 登入' : '連結 GitHub';
  $('#account-button').classList.toggle('connected', connected);
  $('#account-label').textContent = person ? person.name : connected ? '@' + state.user : '登入';
  $('#connect-notice').hidden = connected;
  $('#connect-notice').classList.toggle('long', !!IN_APP || state.expired);
  $('#notice-title').textContent = IN_APP ? '請用手機的瀏覽器打開' : state.expired ? '登入已到期' : '登入後才能發布';
  $('#notice-text').textContent = IN_APP ? `你正在 ${IN_APP === 'line' ? 'LINE' : 'App'} 裡面開後台，登入和修改不會被記住。` : state.expired ? '再登入一次就能接著用，修改都還在。' : '不登入也可以先改，修改會留在這台裝置。';
  $('#notice-connect').textContent = IN_APP ? IN_APP === 'line' ? '用瀏覽器打開' : '複製網址' : login;
  $('#notice-switch').hidden = !!IN_APP || !byGitHub || !LOGIN_CONFIG || !state.account;
  $('#account-title').textContent = connected ? '帳號' : LOGIN_CONFIG ? '登入' : '連結 GitHub';
  $('#account-connected').hidden = !connected;
  $('#door').hidden = connected || !LOGIN_CONFIG || AT_ENTRANCE;
  $('#home-link').hidden = !AT_ENTRANCE;
  $$('#door input').forEach(el => { el.checked = el.value === state.door; });
  $('#owner-login').hidden = connected || byGitHub;
  $('#owner-google').hidden = connected || byGitHub || !GOOGLE_ID;
  $('#ways').hidden = !person || !GOOGLE_ID;
  if (person) {
    $('#way-google').textContent = person.google || (person.google === undefined ? '' : '還沒加');
    $('#way-password').textContent = person.password === undefined ? person.account : person.password ? `帳號 ${person.account}` : '還沒設';
    $('#add-google').hidden = person.google !== ''; $('#add-password').hidden = person.password !== false; $('#way-hint').hidden = person.password !== false;
  }
  $('#login-section').hidden = connected || !LOGIN_CONFIG || !byGitHub;
  $('#advanced').hidden = !byGitHub || !!person;
  $('#login-account').value = state.account;
  renderLoginButton();
  $('#token-area').hidden = connected || !byGitHub || (!!LOGIN_CONFIG && !state.showTokenForm);
  $('#show-token').hidden = !!state.showTokenForm;
  $('#login-setup-hint').hidden = connected || !!LOGIN_CONFIG;
  $('#login-switch').hidden = !LOGIN_CONFIG || !!person;
  $('#manage-owners').hidden = !!person || !state.login || !state.isAdmin;
  const kept = until => `這台裝置會保持登入到 ${new Date(until).toLocaleDateString('zh-TW', {year: 'numeric', month: 'numeric', day: 'numeric'})}。`, forgets = '這支瀏覽器如果連續 7 天沒打開後台，會清掉登入資料，那時要再登入一次。';
  $('#account-method').textContent = person ? (ownerStore.remembered() ? kept(person.until) + (AT_ENTRANCE || !APPLE ? '' : ENTRANCE_PAGE ? `iPhone 的瀏覽器如果連續 7 天沒打開後台，會提早登出；改從 ${LOGIN_CONFIG.entrance.replace('https://', '')} 進來就不會。` : forgets) : '沒有勾選保持登入，關掉這個分頁就會登出。') + (road.now === 'entrance' && !AT_ENTRANCE ? '目前經由備用入口連線。' : '')
    : !state.login ? '用 GitHub Token 連結。' : loginStore.remembered() ? '這台裝置會保持登入，半年內開過後台就會自動續期。' + (APPLE ? forgets : '') : '沒有勾選保持登入，關掉這個分頁就會登出。';
  $('#account-user').textContent = person ? person.name + (person.account ? `（帳號 ${person.account}）` : '') : '@' + state.user;
  $('#account-repo').hidden = !!person;
  const {owner, repo} = state.settings;
  $('#account-repo').textContent = `儲存庫：${owner}/${repo}（${state.branch || '預設分支'}）`;
  if (state.canPush === false) $('#account-repo').insertAdjacentHTML('beforeend', '　' + WARN_ICON + '這個帳號沒有寫入權限');
  $('#howto-repo').textContent = `${owner}/${repo}`;
  $('#set-owner').value = owner;
  $('#set-repo').value = repo;
  $('#set-branch').value = state.settings.branch;
}

function renderLoginButton() {
  const typed = $('#login-account').value.trim(), account = cleanAccount(typed);
  $('#login-section .login-button').textContent = account ? `用 ${accountLabel(account)} 登入` : '用 GitHub 登入';
}

function renderAll() {
  const region = state.region;
  try { localStorage.setItem(VIEW_KEY, JSON.stringify({region, category: state.category})); } catch { /* ignore */ }
  $$('.region-switch button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.region === region)));
  $('#region-eyebrow').textContent = REGIONS[region].eyebrow;
  const {page = 'coffee', pageName = '精品咖啡頁'} = CATS[state.category];
  $('#site-link').href = `../${region}/${page}.html`;
  $('#site-link .wide').textContent = `開啟官網${pageName}`;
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
  const prefix = `${region}-${{green: 'green-', drip: 'drip-', roasting: 'roast-'}[cat] || ''}`;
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
  return {id, name: '', variety: null, process: null, origin: null, altitude: null, weight: {drip: '10 入', roasting: '公斤'}[cat] || '半磅', price: null, notes: []};
}

function specRow(region, spec = {}) {
  return `<div class="spec-row"><label><span>包裝</span><input data-k="weight" value="${esc(spec.weight ?? '')}" maxlength="20" placeholder="半磅、100g" autocomplete="off" autocapitalize="none" enterkeyhint="next"></label><label><span>${edit && edit.cat === 'roasting' ? '每公斤價格' : '價格'}（${REGIONS[region].currency}）</span><input data-k="price" inputmode="decimal" value="${esc(spec.price ?? '')}" placeholder="留空＝洽詢" autocomplete="off" enterkeyhint="next"></label><button type="button" class="remove" data-remove-row aria-label="移除這種包裝">×</button><div class="picks" data-weights role="group" aria-label="常用包裝"></div></div>`;
}
function tierRow(region, tier = {}) {
  return `<div class="spec-row"><label><span>最低公斤數</span><input data-k="minimumKg" inputmode="decimal" value="${esc(tier.minimumKg ?? '')}" placeholder="例如 1" autocomplete="off" enterkeyhint="next"></label><label><span>每公斤單價（${REGIONS[region].currency}）</span><input data-k="unitPrice" inputmode="decimal" value="${esc(tier.unitPrice ?? '')}" placeholder="未稅單價" autocomplete="off" enterkeyhint="next"></label><button type="button" class="remove" data-remove-row aria-label="移除這個級距">×</button></div>`;
}
// 只有一列時不顯示移除鈕，把寬度留給輸入框
function refreshRemoveButtons() {
  for (const box of [$('#spec-rows'), $('#tier-rows')]) {
    const buttons = $$('[data-remove-row]', box);
    buttons.forEach(b => { b.hidden = buttons.length === 1; b.parentElement.classList.toggle('only', buttons.length === 1); });
  }
}

function iconGroup(key) {
  if (ICONS[key]?.art) return 'art';
  if (['flower','citrus','cocoa','honey','leaf','berries','stonefruit','almond','cherry','branch','sprout','aroma','taste-wheel','hive'].includes(key)) return 'taste';
  if (['coffee-list','globe','events','message','handset','parcel','favorite','prize','compass','gift','ribbon','chocolate','book'].includes(key)) return 'service';
  return 'brew';
}
function renderLibrary() {
  const grid = $('#icon-grid');
  const group = $('#icon-group').value;
  const options = Object.entries(ICONS).filter(([key]) => group === 'all' || iconGroup(key) === group);
  grid.innerHTML = options.map(([key, item]) => `<button type="button" role="radio" data-icon="${esc(key)}" aria-checked="${key === edit.icon}">${iconPreview(key)}<span>${esc(item[edit.region] || item.tw)}</span></button>`).join('');
  $('#library-count').textContent = options.length + ' 款';
}
$('#icon-group').addEventListener('change', renderLibrary);
function renderImagePanels() {
  const mode = edit.imageMode;
  $$('input[name=imageMode]').forEach(r => { r.checked = r.value === mode; });
  $$('.image-panel').forEach(panel => panel.classList.toggle('active', panel.dataset.panel === mode));
  $('#brand-choice').hidden = mode === 'photo';
  $$('input[name=labelBrand]').forEach(r => { r.checked = r.value === edit.labelBrand; });
  const photo = edit.photoPath;
  $('#image-now').innerHTML = thumb(edit.region, {image: mode === 'photo' ? photo : '', icon: mode === 'icon' ? edit.icon : '', labelBrand: edit.labelBrand});
  $('#image-mode-text').textContent = mode === 'photo' ? photo ? '實拍照片' : '還沒選照片' : mode === 'icon' ? `內建圖示：${ICONS[edit.icon] ? ICONS[edit.icon].tw : ''}` : `品牌標籤：${edit.labelBrand === 'ljh' ? 'L.J.H DURAS 龙津壕' : 'DURAS 獨樂思'}`;
  $('#photo-preview').innerHTML = photo ? `<img src="${esc(imageUrl(edit.region, photo))}" alt="商品照片預覽">` : '<span>尚未選擇照片</span>';
  if (mode === 'icon') renderLibrary();
}

function renderChips() {
  const input = $('#chip-input');
  $$('#chips .chip').forEach(chip => chip.remove());
  edit.notes.forEach((note, i) => input.insertAdjacentHTML('beforebegin', `<span class="chip${i < 3 ? ' top3' : ''}">${esc(note)}<button type="button" data-chip="${i}" aria-label="移除 ${esc(note)}">×</button></span>`));
  renderNotePicks();
}
function addChips(text) {
  const parts = String(text).split(/[、,，;；\n]+/).map(s => s.trim()).filter(Boolean);
  for (const part of parts) if (!edit.notes.includes(part) && edit.notes.length < 12) edit.notes.push(part.slice(0, 30));
  renderChips();
  schedulePreview();
}

/* 點選輸入：能點就不用打字 */
function ranked(region, get, more) {
  const count = new Map(), draft = state.data[region].draft;
  for (const {key} of Object.values(CATS)) for (const p of draft[key] || []) for (const v of [].concat(get(p) || [])) if (v) count.set(v, (count.get(v) || 0) + 1);
  return [...new Set([...[...count].sort((a, b) => b[1] - a[1]).map(([v]) => v), ...more])];
}
function buildPicks() {
  const {region, cat} = edit, base = PICKS[region], specsOf = p => p.variants && p.variants.length ? p.variants.map(v => v.weight) : p.weight;
  const weights = (state.data[region].draft[CATS[cat].key] || []).flatMap(specsOf).filter(Boolean);
  edit.picks = {
    'f-origin': ranked(region, p => p.origin, PICKS[region].origin), 'f-process': ranked(region, p => p.process, PICKS[region].process), 'f-variety': ranked(region, p => p.variety, base.variety),
    notes: ranked(region, p => p.notes, base.notes).filter(v => v.length > 1 && v.length < 9), weight: [...new Set([...(base.weight[cat] || []), ...weights])]
  };
}
const pickButton = (value, on) => `<button type="button" data-pick="${esc(value)}" aria-pressed="${on}">${esc(value)}</button>`;
function renderPicks() {
  for (const box of $$('[data-picks]', editor)) { const now = $('#' + box.dataset.picks).value.trim(); fillPicks(box, edit.picks[box.dataset.picks], now); }
  for (const box of $$('[data-weights]', editor)) fillPicks(box, edit.picks.weight, $('[data-k=weight]', box.parentElement).value.trim());
}
// 目前的值排在最前面，打開就看得到；只改選取狀態時不重畫，捲動位置不會跑掉
function fillPicks(box, list, now) {
  if (!box.childElementCount) box.innerHTML = [...new Set([...(list.includes(now) ? [now] : []), ...list])].map(v => pickButton(v, v === now)).join('');
  else for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.pick === now));
}
function renderNotePicks() {
  const typed = $('#chip-input').value.trim(), box = $('#note-picks');
  const list = edit.picks.notes.filter(v => !edit.notes.includes(v) && (!typed || v.includes(typed)));
  box.innerHTML = list.slice(0, 60).map(v => pickButton(v, false)).join('');
  box.hidden = !list.length || edit.notes.length >= 12;
  $('#chip-add').hidden = !typed;
}
function choosePick(button) {
  const value = button.dataset.pick, box = button.parentElement;
  if (box.id === 'note-picks') { const x = box.scrollLeft; $('#chip-input').value = ''; addChips(value); box.scrollLeft = x; return; }
  const input = box.dataset.picks ? $('#' + box.dataset.picks) : $('[data-k=weight]', box.parentElement);
  input.value = input.value.trim() === value ? '' : value;
  if (input.id === 'f-origin') updateOriginPlaceholder();
  renderPicks();
  schedulePreview();
}

/* 海拔拆成兩個數字，手機用數字鍵盤就能打；原本不是這種寫法的就維持文字欄 */
const ALTITUDE = /^\s*(\d{3,4})\s*(?:[–—\-~～至到]\s*(\d{3,4}))?\s*(?:m|公尺|米)?\s*$/i;
function showAltitude(value) {
  const text = value || '', m = text ? text.match(ALTITUDE) : [];
  $('#f-altitude').value = text;
  $('#f-altitude').hidden = !!m;
  $('#alt-range').hidden = !m;
  $('#alt-low').value = m && m[1] || '';
  $('#alt-high').value = m && m[2] || '';
}
function readAltitude() {
  const [low, high] = ['#alt-low', '#alt-high'].map(id => $(id).value.normalize('NFKC').replace(/\D/g, ''));
  $('#f-altitude').value = low && high ? `${low}–${high}m` : low || high ? `${low || high}m` : '';
}

function updateOriginPlaceholder() {
  const origin = $('#f-origin').value.trim();
  $('#f-origin-en').placeholder = SUGGEST_EN[origin] || (origin ? '例如 COLOMBIA' : '依產地自動帶入');
}

function fillEditor(p) {
  const {region, cat} = edit;
  $('#f-name').value = p.name || '';
  $('#f-origin').value = p.origin || '';
  $('#f-origin-en').value = p.originEn || '';
  $('#f-variety').value = p.variety || '';
  $('#f-process').value = p.process || '';
  $('#f-series').value = p.series || '';
  showAltitude(p.altitude);
  const specs = p.variants && p.variants.length ? p.variants : [{weight: p.weight, price: p.price}];
  $('#spec-rows').innerHTML = specs.map(s => specRow(region, s)).join('');
  $('#tier-rows').innerHTML = (Array.isArray(p.tiers) && p.tiers.length ? p.tiers : [{}]).map(t => tierRow(region, t)).join('');
  refreshRemoveButtons();
  $('#f-visible').checked = !p.hidden;
  $('#f-stock').checked = !p.soldOut;
  $('#chip-input').value = '';
  edit.notes = Array.isArray(p.notes) ? [...p.notes] : [];
  updateOriginPlaceholder();
  $$('.picks', editor).forEach(box => { box.innerHTML = ''; });
  renderPicks();
  renderImagePanels();
  renderChips();
}
const editorChanged = () => !!edit && JSON.stringify(readForm(true).product) !== edit.snapshot;

// resume：上次編輯到一半就離開的內容
function openEditor(id, resume) {
  const region = state.region, cat = state.category;
  if (!state.data[region]) return;
  const existing = id ? listItems().find(p => p.id === id) : null;
  if (id && !existing && !resume) return;
  const base = existing ? clone(existing) : resume ? {...newProduct(region, cat), id: resume.id} : newProduct(region, cat);
  edit = {
    region, cat, id: base.id, isNew: !existing, base,
    imageMode: safeImage(base.image) ? 'photo' : ICONS[base.icon] ? 'icon' : (existing ? 'label' : 'icon'),
    photoPath: safeImage(base.image),
    icon: ICONS[base.icon] ? base.icon : cat === 'drip' ? 'drip' : 'bean',
    labelBrand: brandOf(region, base),
    notes: []
  };
  buildPicks();
  $('#editor-title').textContent = edit.isNew ? `新增${CATS[cat].label}` : '編輯商品';
  $('#editor-meta').textContent = `商品 ID：${edit.id}`;
  const roast = cat === 'roasting';
  editor.dataset.cat = cat;
  $('#editor-lang').hidden = region !== 'cn';
  $('#series-field').hidden = region !== 'tw';
  $('#series-field span').textContent = roast ? '特別標示，例如 2026 COE No.1' : '系列';
  $('#origin-en-field').hidden = roast;
  $('#more-fields summary').textContent = roast ? '更多欄位（特別標示）' : region === 'tw' ? '更多欄位（英文產地、系列）' : '更多欄位（英文產地）';
  $('#notes-hint').textContent = `${roast ? '豆單上會全部列出' : '前三個會顯示在商品卡片上'}。可以一次貼上用「、」分開的多個風味。`;
  $('#image-fold').hidden = roast;
  $('#stock-field').hidden = !roast;
  const green = cat === 'green';
  $('#spec-block').hidden = green;
  $('#tier-block').hidden = !green;
  $('#spec-hint').textContent = roast ? '價格留空，官網會顯示「價格洽詢」。' : `價格留空，官網會顯示「${REGIONS[region].inquiry}」。有兩種以上包裝時，第一種會顯示在卡片上。`;
  $('#delete-product').hidden = edit.isNew;
  $('#editor-error').hidden = true;
  $('#icon-group').value = 'all';
  fillEditor(base);
  edit.snapshot = JSON.stringify(readForm(true).product);
  if (resume) { Object.assign(edit, resume.form); fillEditor(resume.product); if (resume.product.name === '商品名稱' && edit.isNew) $('#f-name').value = ''; }
  const order = listItems(), at = order.findIndex(p => p.id === edit.id);
  $('[data-step="-1"]').disabled = !order[(at < 0 ? order.length : at) - 1];
  $('[data-step="1"]').disabled = at < 0 || !order[at + 1];
  $('#more-fields').open = !!base.originEn || (roast && !!base.series);
  $('#image-fold').open = false;
  $('#preview-fold').open = !phone.matches;
  $('#card-preview').srcdoc = '';
  if (!editor.open) editor.showModal();
  $('.sheet-body', editor).scrollTop = 0;
  if (edit.isNew && !resume) setTimeout(() => { if (edit && !editor.contains(document.activeElement.closest('input, textarea'))) $('#f-name').focus(); }, 50);
  renderCardPreview();
}

function parseNumber(value) {
  const text = String(value ?? '').normalize('NFKC').replace(/[,\s]/g, '').replace(/^(NT\$|\$|¥)/i, '');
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

  if (edit.cat !== 'roasting') {                                          // 生豆代烘的豆單沒有英文產地
    const origin = p.origin || '', typedEn = (text('#f-origin-en') || '').toUpperCase();
    const finalEn = typedEn || (APP_ORIGIN_EN[origin] ? '' : SUGGEST_EN[origin] || '');
    if (finalEn && finalEn !== APP_ORIGIN_EN[origin]) p.originEn = finalEn; else delete p.originEn;
  }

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
    if (!specs.length) errors.push('請選或填一種包裝，例如 半磅、100g 或 10 入。');
    if (specs.some(s => !s.weight)) errors.push('每種包裝都要選或填名稱，例如 半磅、100g。');
    if (specs.some(s => Number.isNaN(s.price))) errors.push('價格只能填數字；留空代表洽詢。');
    if (new Set(specs.map(s => s.weight)).size !== specs.length) errors.push('兩種包裝的名稱一樣，請改掉一個。');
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

  if (edit.cat === 'roasting') {                                          // 豆單上不放圖片
    if ($('#f-stock').checked) delete p.soldOut; else p.soldOut = true;
  } else if (edit.imageMode === 'photo') {
    if (edit.photoPath) { p.image = edit.photoPath; delete p.icon; }
    else { errors.push('請上傳一張照片，或改選「內建圖示」／「品牌標籤」。'); delete p.image; delete p.icon; }
  } else if (edit.imageMode === 'icon') {
    p.icon = edit.icon; delete p.image;
  } else {
    delete p.image; delete p.icon;
  }
  // 標籤品牌：與該站預設相同時不寫入，資料保持精簡；照片模式不需要。
  if (edit.cat !== 'roasting' && edit.imageMode !== 'photo' && edit.labelBrand !== DEFAULT_BRAND[edit.region]) p.labelBrand = edit.labelBrand; else delete p.labelBrand;
  if ($('#f-visible').checked) delete p.hidden; else p.hidden = true;
  return {product: p, errors};
}

let previewTimer;
function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(renderCardPreview, 220);
  drafts.soon();
}
async function renderCardPreview() {
  if (!edit || !editor.open || !$('#preview-fold').open) return;   // 收起來時不算，手機打字才順
  const frame = $('#card-preview'), {region, cat} = edit;
  try {
    const sources = await previewSources(region);
    const {product} = readForm(true);
    delete product.hidden;
    const catalog = clone(state.data[region].draft);
    for (const {key} of Object.values(CATS)) catalog[key] = [];
    catalog[CATS[cat].key] = [product];
    if (cat === 'roasting') {
      const {html} = PR.renderApp({...sources, catalog: serializeCatalog(catalog)}, 'roasting', runScripts), list = new DOMParser().parseFromString(html, 'text/html').querySelector('#roast-list');
      frame.srcdoc = previewDoc(region, 'roasting', `<div class="roast-sheet"><ol class="roast-list">${list.innerHTML}</ol></div>`, 'body{padding:14px}.roast-sheet{margin:0 auto;max-width:560px}');
      return;
    }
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

// 把表單寫進草稿；沒填好時顯示原因並回傳 false
function commitEditor() {
  const {product, errors} = readForm(false);
  const box = $('#editor-error');
  if (errors.length) {
    box.innerHTML = errors.map(esc).join('<br>');
    box.hidden = false;
    if (!$('#f-name').value.trim()) $('#f-name').focus();
    return false;
  }
  if (product.hidden && !edit.base.hidden && linkedInStory(product.id) && !confirm(`確定下架「${product.name}」？${storyWarning}`)) return false;
  const list = draftList(edit.region, edit.cat);
  const i = list.findIndex(p => p.id === edit.id);
  if (i >= 0) list[i] = product; else list.push(product);
  return true;
}
function closeEditor() {
  edit = null;
  editor.close();
  drafts.soon();
}
function saveEditor() {
  const wasNew = edit.isNew, changed = wasNew || editorChanged();
  if (changed && !commitEditor()) return;
  closeEditor();
  renderAll();
  if (changed) toast(wasNew ? '已加入，還沒發布到官網' : '改好了，還沒發布到官網');
}
// 上一款／下一款：先把這一款存進草稿
function stepEditor(direction) {
  const list = listItems(), at = list.findIndex(p => p.id === edit.id), target = list[(at < 0 ? list.length : at) + direction];
  if (!target) return;
  const changed = editorChanged();
  if (changed && !commitEditor()) return;
  openEditor(target.id);
  renderAll();
  if (changed) toast('上一款已存好');
}

function requestCloseEditor() {
  if (!edit) { editor.close(); return; }
  if (editorChanged() && !confirm('放棄這次的修改？')) return;
  closeEditor();
}

function deleteProduct() {
  if (!edit) return;
  const name = $('#f-name').value.trim() || edit.base.name;
  if (!confirm(`確定刪除「${name}」？發布後會從官網移除。${linkedInStory(edit.id) ? storyWarning : ''}`)) return;
  const list = draftList(edit.region, edit.cat);
  const i = list.findIndex(p => p.id === edit.id);
  if (i >= 0) list.splice(i, 1);
  closeEditor();
  renderAll();
  toast('已刪除，還沒發布。清單最下面可以復原。');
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
    const page = CATS[category].page || 'coffee';
    let {html} = PR.renderApp({...sources, catalog: serializeCatalog(state.data[region].draft)}, page, runScripts, {category});
    html = html.replace(/data-category="(\w+)" aria-pressed="(?:true|false)"/g, (m, c) => `data-category="${c}" aria-pressed="${c === category}"`);
    frame.srcdoc = previewDoc(region, page, swapPending(region, html));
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
  const named = [...changes.filter(c => c.text), ...changes.filter(c => c.p)].map(c => c.p ? `${c.label}「${c.p.name}」` : c.label + c.text);
  let summary = named.slice(0, 4).join('、') + (named.length > 4 ? `等 ${named.length} 項` : '');
  if (changes.some(c => c.type === 'order')) summary += summary ? '，調整排序' : '調整商品排序';
  return `商品後台：更新${REGIONS[region].label}${summary ? '（' + summary + '）' : ''}\n\n由 admin/ 商品後台發布：同步 ${region}/catalog.js、商品照片與預先渲染頁面。`;
}

function undoChange({type, p, cat}) {
  const d = state.data[state.region], key = CATS[cat].key, list = draftList(state.region, cat), before = d.catalog[key] || [];
  const i = p ? list.findIndex(x => x.id === p.id) : -1, at = p ? before.findIndex(x => x.id === p.id) : -1;
  if (type === 'add') list.splice(i, 1);
  else if (type === 'delete') list.splice(Math.min(at, list.length), 0, clone(before[at]));
  else if (type === 'fee') d.draft.roastingFee = clone(d.catalog.roastingFee);
  else if (type === 'order') { const rank = new Map(before.map((x, n) => [x.id, n])); list.sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9)); }
  else list[i] = clone(before[at]);
}
function openPublish() {
  const changes = diff(state.region);
  if (!changes.length) { const other = state.region === 'tw' ? 'cn' : 'tw'; if (diff(other).length) showRegion(other); return; }
  if (!signedIn()) { openAccount(); toast('登入後就能發布，修改會保留'); return; }
  $('#publish-region').textContent = REGIONS[state.region].label;
  $('#publish-changes').innerHTML = changes.map((c, i) => `<li><b>${c.label}</b><span>${c.text ? esc(c.text) : `${c.p ? esc(c.p.name) + '，' : ''}${CATS[c.cat].label}`}</span><button type="button" class="text-button" data-undo="${i}" aria-label="復原：${c.label}${c.p ? ' ' + esc(c.p.name) : ''}">復原</button></li>`).join('');
  $('#publish-review').hidden = false;
  $('#publish-steps').hidden = true;
  $('#publish-result').hidden = true;
  $('#publish-confirm').disabled = false;
  $('#publish-confirm').textContent = '確認發布';
  if (!$('#publish-dialog').open) $('#publish-dialog').showModal();
}

async function publishOnce(region, step) {
  const d = state.data[region], all = PR.pagesFor ? PR.pagesFor(region) : PR.PAGES.filter(name => name !== 'roasting' || region === 'tw'), PAGES = state.owner ? all.filter(name => ['index', 'coffee', 'roasting'].includes(name)) : all;      // 業主只能動有商品的頁面，其他頁面本來就不會變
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
    ...PAGES.map(name => read(`${region}/${name}.html`))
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
    const data = await toBase64(pending.blob), blob = state.owner ? await desk('photo', {data}) : await gh('/git/blobs', {method: 'POST', body: {content: data, encoding: 'base64'}});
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
  PAGES.forEach((name, i) => {
    const {html} = PR.renderApp(sources, name, runScripts);
    const out = PR.inject(pages[i], html, `${region}/${name}.html`);
    if (out !== pages[i]) entries.push({path: `${region}/${name}.html`, mode: '100644', type: 'blob', content: out});
  });

  step(3);
  if (state.owner) return {catalogText, finalDraft, merged, uploaded, commit: await deskPublish(region, head, entries, commitMessage(region, diff(region)).split('\n')[0], catalogText)};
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
  const region = state.region, touched = new Set(diff(region).map(c => c.cat)), {page = 'coffee', pageName = '精品咖啡頁'} = touched.size === 1 ? CATS[[...touched][0]] : {};      // 只改一個分類時，直接開那一頁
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
      const site = new URL(`../${region}/${page}.html`, location.href).href;
      resultEl.innerHTML = `<div class="result ok"><p><strong>${state.owner ? '已經送出。' : '已同步到 GitHub。'}</strong>${result.merged ? '發布前也一併合併了其他人剛剛的更新。' : ''}</p><p class="live" id="live-status">官網部署中，通常 1 分鐘內完成⋯</p><a class="button wide" href="${esc(site)}" target="_blank" rel="noopener">開啟官網${pageName} ${NE}</a></div>`;
      resultEl.hidden = false;
      waitForLive(region, result.catalogText, $('#live-status'));
      return;
    } catch (err) {
      if (err.retryable && attempt === 0) continue;
      if (current >= 0) items[current].className = 'fail';
      resultEl.innerHTML = `<div class="result err"><p><strong>發布失敗，官網沒有被修改。</strong></p><p>${esc(err.message || String(err))}</p><p class="fine">修改都還在這台裝置，可以再發布一次。</p></div>`;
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
  if (!AT_ENTRANCE && !/\.github\.io$/i.test(location.hostname)) { el.textContent = '（目前不是在官網開啟後台，無法偵測部署進度。）'; return; }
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
  accountGoogle();
}
function forget() {
  tokenStore.clear();
  loginStore.clear();
  ownerStore.clear();
  state.token = ''; state.user = ''; state.login = null; state.canPush = null; state.isAdmin = false; state.owner = null;
}
// 登出時剛好沒有網路，記下來等連上再登出，不然 cookie 會把登入找回來
const bye = {
  get() { try { return localStorage.getItem(BYE_KEY) || ''; } catch { return ''; } },
  set(token) { try { if (token) localStorage.setItem(BYE_KEY, token); else localStorage.removeItem(BYE_KEY); } catch { /* ignore */ } },
  send() { const token = this.get(); return token ? desk('logout', {}, token).catch(err => { if (!err.status) throw err; }).then(() => { if (this.get() === token) this.set(''); }) : Promise.resolve(); }
};
function signOut() {
  if (state.owner) { bye.set(state.owner.token); bye.send().catch(() => { /* 下次打開再試 */ }); }
  forget();
  state.expired = false;
  renderAccount();
}

const adminUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');
const randomState = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const dueSoon = login => !!login.expiresAt && Date.now() > login.expiresAt - 120000;
function loginFromResponse(data) {
  const now = Date.now();
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    at: now,
    expiresAt: data.expires_in ? now + data.expires_in * 1000 : 0,
    refreshExpiresAt: data.refresh_token_expires_in ? now + data.refresh_token_expires_in * 1000 : 0
  };
}
function useLogin(login) {
  state.login = login; state.token = login.accessToken; state.expired = false;
}
function loginError(code) {
  const messages = {
    access_denied: '已取消 GitHub 登入。',
    bad_verification_code: '登入授權碼已失效，請再登入一次。',
    bad_refresh_token: '登入已到期，請重新登入。',
    github_unavailable: 'GitHub 暫時沒有回應，請稍後再試。',
    origin_not_allowed: '登入中繼不接受這個網址，請檢查 Cloudflare 的 ALLOWED_ORIGIN。',
    not_configured: '登入中繼尚未設定 GitHub App 的 Client ID／Client secret。',
    incorrect_client_credentials: 'GitHub App 的 Client ID 或 Client secret 不正確，請檢查 Cloudflare 的設定。',
    redirect_uri_mismatch: 'GitHub App 的 Callback URL 與後台網址不一致。',
    bad_redirect_uri: 'GitHub App 的 Callback URL 與後台網址不一致。'
  };
  return messages[code] || `GitHub 登入失敗${code ? '（' + code + '）' : ''}，請再試一次。`;
}
async function callLoginProxy(path, body) {
  const res = await relay(path, {body, again: false, keepalive: true});      // 授權碼和續期碼都只能用一次，不自動重送
  let data = {};
  try { data = JSON.parse(res.text); } catch { /* 非 JSON */ }
  if (res.status !== 200 || !data.access_token) throw new ApiError(res.status, loginError(data.error), data.error || 'exchange_failed');
  return data;
}
// GitHub 的續期碼用過一次就失效，所以同一時間只讓一個分頁換新，換之前先看別的分頁是不是剛換好。
// 分頁之間的儲存會慢一點點才同步，因此「續期碼失效」時也要再等一下、看有沒有別人換好的，確定沒有才算到期。
// 斷線、GitHub 忙線都保留登入。
// 手機會凍結背景分頁，萬一它剛好拿著鎖，最多等 8 秒就自己換
async function withLoginLock(fn) {
  if (!navigator.locks) return fn();
  const wait = new AbortController(), timer = setTimeout(() => wait.abort(), 8000);
  let held = false;
  try { return await navigator.locks.request('duras-admin-login', {signal: wait.signal}, () => { held = true; clearTimeout(timer); return fn(); }); }
  catch (err) { if (held || !wait.signal.aborted) throw err; return fn(); }
  finally { clearTimeout(timer); }
}
// 別的分頁換好的登入：跟手上失效的那一份不同、而且還沒到期
function adoptLogin(used) {
  const saved = loginStore.get();
  if (saved && saved.accessToken !== used && !dueSoon(saved)) useLogin(saved);
  return !!state.login && state.login.accessToken !== used && !dueSoon(state.login);
}
let refreshing = null;
function refreshLogin(used = state.login && state.login.accessToken) {
  if (!LOGIN_CONFIG || !state.login) return Promise.reject(new ApiError(401, '登入已到期，請重新登入。'));
  if (state.login.accessToken !== used && !dueSoon(state.login)) return Promise.resolve();
  if (!refreshing) {
    const asked = performance.now();
    refreshing = withLoginLock(async () => {
      if (performance.now() - asked > 8) await sleep(150);          // 有等到別人，讓儲存同步一下
      if (adoptLogin(used)) return;
      if (!state.login) throw new ApiError(401, '已登出。');
      const remember = loginStore.remembered(), code = state.login.refreshToken;
      for (let attempt = 0; ; attempt++) {
        try {
          useLogin(loginFromResponse(await callLoginProxy('/refresh', {refresh_token: code})));
          loginStore.set(state.login, remember);
          return;
        } catch (err) {
          if (err.code === 'bad_refresh_token') for (const ms of [200, 400, 800]) { await sleep(ms); if (adoptLogin(used)) return; }
          if (attempt >= 2 || !['network', 'github_unavailable'].includes(err.code)) throw err;
          await sleep(600 * (attempt + 1));
        }
      }
    }).catch(err => {
      if (err.code === 'bad_refresh_token') { forget(); state.expired = true; renderAccount(); }
      throw err;
    }).finally(() => { refreshing = null; });
  }
  return refreshing;
}
// 在別的分頁登入、登出或換新時，這個分頁跟著更新
window.addEventListener('storage', event => {
  if (event.key === DRAFT_KEY) { drafts.sync().then(changed => { if (changed) showSynced(); }); return; }
  if (event.key === OWNER_KEY && LOGIN_CONFIG) { const owner = ownerStore.get(); if (event.newValue && owner) useOwner(owner); else if (!event.newValue && state.owner) forget(); renderAccount(); return; }
  if (event.key !== LOGIN_KEY || !LOGIN_CONFIG) return;
  const saved = loginStore.get();
  if (saved && event.newValue) { if (!state.login || (saved.at || 0) >= (state.login.at || 0)) useLogin(saved); if (!state.user) checkLogin(); }
  else if (!event.newValue && state.login) { try { sessionStorage.removeItem(LOGIN_KEY); } catch { /* ignore */ } forget(); }
  renderAccount();
});

let leavingForLogin = false;
// link：替業主帳號連結 GitHub，回來後接著產生設定連結（name 是業主的稱呼）
async function startLogin({pick = false, link = null} = {}) {
  if (!LOGIN_CONFIG) { openAccount(); return; }
  const ticket = {state: randomState(), remember: $('#login-remember').checked, at: Date.now(), ...(link ? {link} : {})};
  if (!oauthTicket.save(ticket)) { openAccount('這個瀏覽器不允許暫存登入狀態（可能是無痕模式），請改用一般視窗。'); return; }
  const changed = Object.keys(REGIONS).some(region => diff(region).length);
  if (!(await drafts.save()) && changed && !confirm('這個瀏覽器不能暫存草稿，登入回來後，還沒發布的修改會不見。要繼續登入嗎？')) return;
  const url = new URL('https://github.com/login/oauth/authorize');
  url.searchParams.set('client_id', LOGIN_CONFIG.clientId);
  url.searchParams.set('redirect_uri', adminUrl());
  url.searchParams.set('state', ticket.state);
  if (link) url.searchParams.set('login', state.user);
  else if (pick) url.searchParams.set('prompt', 'select_account');          // GitHub 會列出帳號讓使用者選
  else if (state.account) url.searchParams.set('login', state.account);  // 指定帳號：登入頁會先填好，已登入別的帳號時會請使用者切換
  leavingForLogin = true;
  location.assign(url.href);
}
async function handleLoginCallback() {
  const params = new URLSearchParams(location.search);
  if (params.has('account') && !AT_ENTRANCE) { const account = cleanAccount(params.get('account')); if (account) { setAccount(account); doorStore.set('github'); } }
  if (!params.has('code') && !params.has('error')) return null;
  const ticket = oauthTicket.take();
  history.replaceState(null, '', adminUrl() + location.hash);
  if (params.get('error')) return loginError(params.get('error'));
  if (!LOGIN_CONFIG) return null;
  if (!ticket || params.get('state') !== ticket.state) return '登入驗證沒有對上，請再登入一次。';
  if (ticket.link) { state.linking = {code: params.get('code'), name: ticket.link.name || '', id: ticket.link.id || '', term: ticket.link.term || 365}; return null; }
  try {
    const data = await callLoginProxy('/token', {code: params.get('code'), redirect_uri: adminUrl()});
    forget();
    useLogin(loginFromResponse(data));
    loginStore.set(state.login, ticket.remember !== false); doorStore.set('github');
    if (ticket.remember !== false && !/firefox/i.test(navigator.userAgent) && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    return '';
  } catch (err) {
    return err.message;
  }
}
function setAccount(account) {
  state.account = account;
  accountStore.set(account);
}

async function connect(token, remember) {
  if (token !== undefined) {
    loginStore.clear();
    state.login = null;
    state.token = token;
  }
  const [user, repo] = await Promise.all([gh('https://api.github.com/user'), gh('')]);
  if (!state.token) throw new ApiError(401, '登入已到期，請重新登入。');   // 途中發現續期碼失效
  state.user = user.login;
  state.branch = state.settings.branch || repo.default_branch;
  state.canPush = repo.permissions ? !!repo.permissions.push : null;
  state.isAdmin = !!(repo.permissions && repo.permissions.admin) || user.login.toLowerCase() === state.settings.owner.toLowerCase();
  state.expired = false;
  if (token !== undefined) tokenStore.set(token, remember);
  else if (state.login) {
    loginStore.setUser({user: state.user, branch: state.branch, canPush: state.canPush, isAdmin: state.isAdmin});
    setAccount(state.user);
  }
  // 剛貼上 Token 時，沒有草稿的地區改讀儲存庫最新版本（用 GitHub 登入時，頁面重新載入就已經是最新的）。
  if (token !== undefined) for (const region of Object.keys(REGIONS)) {
    if (state.data[region] && !diff(region).length) {
      try { await loadRegion(region, {force: true}); } catch { /* 保留原資料 */ }
    }
  }
}

/* ---------- 業主帳號 ---------- */
// 業主的登入、讀取與發布都經過登入中繼（cloudflare/owner-desk.js），瀏覽器拿不到 GitHub 權杖。
function deskError(code, data) {
  const own = !!state.owner || !state.isAdmin;
  if (code === 'slow_down') return `試太多次了，請等 ${data.wait > 90 ? Math.ceil(data.wait / 60) + ' 分鐘' : Math.max(1, data.wait || 30) + ' 秒'}再試。忘記密碼的話，請網站管理者傳一條新的設定連結給你。`;
  if (code === 'weak_password') return {short: '密碼至少要 8 個字。', mix: '密碼要有英文字母，再加上數字或符號。', common: '這個密碼太常見，容易被猜到，請換一個。', account: '密碼不要跟帳號太像。'}[data.why] || '請換一個密碼。';
  if (code === 'google_unknown') return `${data.email || '這個 Google 帳號'}還沒有開通。請打開網站管理者傳給你的設定連結，在那裡按 Google 登入。`;
  if (code === 'refused') return `內容沒有通過檢查：${data.why || '有不能用的內容'}。`;
  if (code === 'other_account') return `GitHub 目前登入的是 @${data.login}，跟後台的 @${state.user} 不同。請先在 GitHub 換回 @${state.user}，再試一次。`;
  return {
    wrong_login: '帳號或密碼不對。',
    signed_out: '登入已到期，請重新登入。',
    invite_used: '這條設定連結已經用過或過期了。設定過的話，直接登入就好；還沒有的話，請網站管理者再傳一次。',
    bad_google: 'Google 登入沒有成功，請再按一次。',
    google_taken: '這個 Google 帳號已經給另一位業主用了，請換一個。',
    google_unavailable: '暫時連不到 Google 核對身分，請再按一次。',
    google_off: '還沒開通 Google 登入，請用帳號密碼。',
    has_it: '已經有這種登入方式了。要更換的話，請網站管理者重設。',
    bad_account: '帳號請用 2 到 40 個字，可以是英文、數字、中文或 Email，中間不要空格。',
    account_taken: '這個帳號已經有人用了，請換一個。',
    bad_name: '請填業主的稱呼。',
    too_many: '業主帳號最多 20 個，請先移除不用的。',
    admin_only: '只有網站管理者可以管理業主帳號，請用有管理權限的 GitHub 帳號登入。',
    not_linked: own ? '發布用的連線還沒設定好，請告訴網站管理者。你的修改都還在這台裝置。' : '還沒連結 GitHub。',
    link_broken: own ? '發布用的連線斷了，請網站管理者到「業主帳號」重新連結一次。你的修改都還在這台裝置。' : 'GitHub 連線斷了，請重新連結。',
    no_push: '這個 GitHub 帳號沒有寫入官網的權限。',
    github_unavailable: 'GitHub 暫時沒有回應，請稍後再試。',
    github_refused: own ? '官網不接受這次寫入，請告訴網站管理者。你的修改都還在這台裝置。' : 'GitHub 不讓後台寫入官網。請到 GitHub 的 Settings → Applications，在商品後台的 App 按 Configure，確認有選這個儲存庫，且 Contents 權限是「Read and write」，再試一次。',
    outdated: '網站在發布期間剛好被其他人更新，請再發布一次。',
    too_big: '檔案太大了，請換小一點的照片。',
    bad_photo: '這張照片的格式不能用，請換成 JPG 或 PNG。',
    not_found: '登入服務正在更新，請一分鐘後再試。',
    server_error: '登入服務暫時出錯，請一分鐘後再試。',
    bad_verification_code: '授權碼已失效，請再試一次。'
  }[code] || `登入服務沒有回應${code ? '（' + code + '）' : ''}，請稍後再試。`;
}
// 從備用入口的網址打開時，登入碼另外存一份在 cookie（只有伺服器讀得到），所以跟登入有關的都從同一個網址走。
// iPhone 的 Safari 連續 7 天沒打開網站會清掉網頁自己存的登入碼，cookie 不會被清，登入才能保持到期限
const SIGNING = new Set(['login', 'google', 'setup', 'me', 'back', 'logout']);
async function deskFetch(path, body, token) {
  // 設定、加登入方式和發布不自動重送，免得做兩次；照片大，多等一下
  const res = await relay('/owner/' + path, {token, body: AT_ENTRANCE && SIGNING.has(path) ? {keep: true, ...body} : body, via: AT_ENTRANCE && SIGNING.has(path) ? 'entrance' : '', again: !['setup', 'add', 'publish'].includes(path), ms: path === 'photo' || path === 'publish' ? 90000 : 25000});
  if (res.status >= 200 && res.status < 300) return res.text;
  let data = {}; try { data = JSON.parse(res.text); } catch { /* 非 JSON */ }
  const err = new ApiError(res.status, deskError(data.error, data), data.error || '');
  if (data.error === 'signed_out' && state.owner && token === state.owner.token) { forget(); state.expired = true; renderAccount(); }
  throw err;
}
const desk = async (path, body, token = state.owner ? state.owner.token : '') => JSON.parse(await deskFetch(path, body, token));
// 讀官網目前的檔案。登入中繼剛好在更新時會斷一下，再試一次就好
async function deskRead(path, {method = 'GET', raw = false} = {}) {
  if (method !== 'GET') throw new ApiError(400, deskError('refused', {}), 'refused');
  for (let attempt = 0; ; attempt++) {
    try {
      const text = await deskFetch('read', {path, raw}, state.owner.token);
      return raw ? text : JSON.parse(text);
    } catch (err) {
      if (attempt >= 2 || !state.owner || (err.status && err.status < 500)) throw err;
      await sleep(700 * (attempt + 1));
    }
  }
}
async function deskPublish(region, head, entries, summary, catalogText) {
  const job = {region, base: head, summary, catalog: catalogText, pages: {}, photos: [], remove: []}, inside = path => path.slice(region.length + 1);
  for (const e of entries) {
    const path = inside(e.path);
    if (e.sha === null) job.remove.push(path);
    else if (e.sha) job.photos.push({path, sha: e.sha});
    else if (path !== 'catalog.js') job.pages[path.replace(/\.html$/, '')] = e.content;
  }
  try { return await desk('publish', job); }
  catch (err) {
    if (err.code === 'outdated') err.retryable = true;
    // 送出後斷線：看一下官網是不是其實已經寫進去了
    if (!err.status || err.status >= 500) { const now = await readFile(`${region}/catalog.js`).catch(() => ''); if (now === catalogText) return {}; }
    throw err;
  }
}

function useOwner(owner) {
  tokenStore.clear(); loginStore.clear();
  Object.assign(state, {token: '', user: '', login: null, canPush: null, isAdmin: false, branch: '', expired: false, unsure: false, owner});
}
const ownerFrom = ({token, name, account, google, password, until}) => ({token, name, account, google, password, until});
function ownerIn(data, stay) {
  useOwner(ownerFrom(data));
  ownerStore.set(state.owner, stay); doorStore.set('owner');
  if (stay && !/firefox/i.test(navigator.userAgent) && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  renderAccount(); if (state.data[state.region]) renderBar();
}
// 在背景確認登入，順便延長期限。連不上時保留登入
function checkOwner() {
  const mine = state.owner;
  return desk('me', {stay: ownerStore.remembered()}).then(data => {
    if (state.owner !== mine) return;
    state.owner = ownerFrom({...mine, ...data});
    ownerStore.set(state.owner, ownerStore.remembered()); renderAccount();
  }).catch(() => { /* 到期已經處理；其他情況下次再確認 */ });
}
// 這台裝置自己存的登入碼不見了，用 cookie 找回來（只有從備用入口的網址打開時）
async function comeBack() {
  await bye.send();
  if (!AT_ENTRANCE || state.owner) return;
  const data = await desk('back', {}, '');
  if (!data.token || state.owner) return;
  useOwner(ownerFrom(data)); ownerStore.set(state.owner, true); renderAccount(); if (state.data[state.region]) renderBar();
}
const busy = async (button, text, fn) => { const label = button.textContent; button.disabled = true; button.textContent = text; try { return await fn(); } finally { button.disabled = false; button.textContent = label; } };
const complain = (el, message) => { el.textContent = message; el.hidden = !message; if (message) el.scrollIntoView({block: 'nearest'}); };
const hidePassword = id => { const input = $('#' + id), peek = $(`[data-peek="${id}"]`); input.value = ''; input.type = 'password'; peek.textContent = '顯示'; peek.setAttribute('aria-pressed', 'false'); };

$$('#door input').forEach(el => el.addEventListener('change', () => { state.door = el.value; $('#account-error').hidden = true; renderAccount(); accountGoogle(); }));
$('#owner-login').addEventListener('submit', async event => {
  event.preventDefault();
  const account = $('#owner-account').value.trim(), password = $('#owner-password').value, stay = $('#owner-stay').checked, error = $('#account-error');
  if (!account || !password) { complain(error, account ? '請輸入密碼。' : '請輸入帳號。'); $(account ? '#owner-password' : '#owner-account').focus(); return; }
  complain(error, '');
  try {
    ownerIn(await busy($('#owner-submit'), '登入中⋯', () => desk('login', {account, password, stay}, '')), stay);
    hidePassword('owner-password'); $('#account-dialog').close(); toast(`已登入，${state.owner.name}`);
  } catch (err) { complain(error, err.message); if (err.code === 'wrong_login') $('#owner-password').select(); }
});

/* 用 Google 登入：按鈕由 Google 的程式畫，選好帳號後拿到一張有 Google 簽名的身分證明，交給登入中繼核對（cloudflare/google-id.js） */
const GOOGLE_ID = (LOGIN_CONFIG && LOGIN_CONFIG.google) || '';
let googleReady = null;
function loadGoogle() {
  if (!googleReady) googleReady = new Promise((resolve, reject) => {
    const el = document.createElement('script'), done = () => { clearTimeout(timer); const id = window.google && window.google.accounts && window.google.accounts.id; if (id) resolve(id); else reject(new Error('google')); };
    const timer = setTimeout(() => { el.remove(); reject(new Error('google')); }, 8000);                    // 大陸連不到 Google，會一直等
    el.src = 'https://accounts.google.com/gsi/client?hl=zh-TW'; el.async = true; el.onload = el.onerror = done;
    document.head.append(el);
  }).catch(err => { googleReady = null; throw err; });
  return googleReady;
}
const b64url = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
// where：放按鈕的區塊。use({credential, secret})：拿到身分證明後要做的事。complainTo：顯示錯誤的地方
async function googleButton(where, complainTo, use) {
  if (!GOOGLE_ID || where.hidden) return;
  const box = where.querySelector('.google-button'), note = where.querySelector('.fine'), turn = where.turn = {}, show = text => { box.hidden = !!text; note.hidden = !text; note.textContent = text; where.classList.toggle('off', !!text); };
  if (IN_APP) { show('要用 Google 登入，請先用手機的瀏覽器打開這一頁。'); return; }
  show(''); box.className = 'google-button waiting'; box.textContent = '載入 Google 登入⋯';
  let google; try { google = await loadGoogle(); } catch { if (where.turn === turn) show('這裡連不到 Google（大陸的網路會擋），請用帳號密碼。'); return; }
  const secret = b64url(crypto.getRandomValues(new Uint8Array(32))), nonce = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))));
  if (where.turn !== turn) return;
  google.initialize({
    client_id: GOOGLE_ID, nonce, ux_mode: 'popup', use_fedcm_for_button: true, button_auto_select: true,
    callback: async ({credential}) => {
      complain(complainTo, ''); box.className = 'google-button waiting'; box.textContent = '登入中⋯';
      try { await use({credential, secret}); } catch (err) { complain(complainTo, err.message); googleButton(where, complainTo, use); }
    }
  });
  box.className = 'google-button'; box.textContent = '';
  google.renderButton(box, {type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'rectangular', logo_alignment: 'center', width: Math.min(400, Math.floor(where.clientWidth)), locale: 'zh-TW'});
}
// 帳號視窗裡的 Google 按鈕：還沒登入時是登入，登入後是多加一種登入方式
function accountGoogle() {
  const error = $('#account-error'), done = message => { $('#account-dialog').close(); toast(message); };
  googleButton($('#owner-google'), error, async proof => { const stay = $('#owner-stay').checked; ownerIn(await desk('google', {...proof, stay}, ''), stay); done(`已登入，${state.owner.name}`); });
  if (state.owner) googleButton($('#add-google'), error, async proof => { addedWay(await desk('add', proof)); done('加好了，之後可以用 Google 登入'); });
}
function addedWay(data) { state.owner = ownerFrom({...state.owner, ...data}); ownerStore.set(state.owner, ownerStore.remembered()); renderAccount(); }

/* 業主打開設定連結 */
async function openSetup(invite) {
  let who;
  try { who = await desk('invite', {token: invite}, ''); }
  catch (err) { if (state.owner) return; state.door = 'owner'; openAccount(err.message); return; }
  state.invite = invite;
  $('#setup-title').textContent = who.ready ? '重設登入方式' : '設定登入帳號';
  $('#setup-hello').textContent = who.ready ? `${who.name}，你好。重新設定後，原本的登入方式會失效，其他裝置也會登出。` : GOOGLE_ID ? `${who.name}，你好。按一下 Google 登入，就能在這裡更新官網的商品、價格和照片。` : `${who.name}，你好。設定好帳號密碼，就能在這裡更新官網的商品、價格和照片。`;
  const mine = state.login || state.token ? `這台裝置登入的是 @${state.user || state.account}。這條連結是給${who.name}用的，在這裡設定會改成用${who.name}的帳號登入。` : '';
  complain($('#setup-warn'), mine); complain($('#setup-error'), '');
  $('#setup-account').value = who.account; hidePassword('setup-password'); setupFor('invite');
  if ($('#account-dialog').open) $('#account-dialog').close();
  $('#setup-dialog').showModal();
  googleButton($('#setup-google'), $('#setup-error'), async proof => {
    const stay = $('#setup-stay').checked; ownerIn(await desk('setup', {token: state.invite, ...proof, stay}, ''), stay);
    state.invite = ''; toast(`設定好了，歡迎${state.owner.name}`); openPassword();
  });
}
// 同一個視窗兩種用途：打開設定連結（invite），或登入後再加一組帳號密碼（add）
function setupFor(use) {
  const add = use === 'add'; state.adding = add;
  $('#setup-google').hidden = add || !GOOGLE_ID; $('#setup-stay-line').hidden = add; $('#setup-later').hidden = !add; $('#setup-submit').textContent = add ? '設定' : '完成並登入';
}
function openPassword() {
  $('#setup-title').textContent = '再設一組帳號密碼'; $('#setup-hello').textContent = 'Google 在大陸連不到。先設好一組帳號密碼，在大陸換手機或重新登入時就能用。';
  complain($('#setup-warn'), ''); complain($('#setup-error'), ''); $('#setup-account').value = ''; hidePassword('setup-password'); setupFor('add');
  if ($('#account-dialog').open) $('#account-dialog').close();
  if (!$('#setup-dialog').open) $('#setup-dialog').showModal();
}
$('#setup-form').addEventListener('submit', async event => {
  event.preventDefault();
  const account = $('#setup-account').value.trim(), password = $('#setup-password').value, stay = $('#setup-stay').checked, error = $('#setup-error');
  if (!account || !password) { complain(error, account ? '請輸入密碼。' : '請輸入帳號。'); $(account ? '#setup-password' : '#setup-account').focus(); return; }
  complain(error, '');
  try {
    if (state.adding) { addedWay(await busy($('#setup-submit'), '設定中⋯', () => desk('add', {account, password}))); hidePassword('setup-password'); $('#setup-dialog').close(); toast('設定好了，在大陸也能用帳號密碼登入'); return; }
    ownerIn(await busy($('#setup-submit'), '設定中⋯', () => desk('setup', {token: state.invite, account, password, stay}, '')), stay);
    state.invite = ''; hidePassword('setup-password'); $('#setup-dialog').close(); toast(`設定好了，歡迎${state.owner.name}`);
  } catch (err) { complain(error, err.message); if (['bad_account', 'account_taken'].includes(err.code)) $('#setup-account').focus(); else if (err.code === 'weak_password') $('#setup-password').focus(); }
});
for (const [from, to] of [['#owner-account', '#owner-password'], ['#setup-account', '#setup-password']]) $(from).addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); $(to).focus(); } });

/* 網站管理者：新增、重設、移除業主 */
async function deskAdmin(body) {
  if (state.login && dueSoon(state.login)) await refreshLogin(state.login.accessToken).catch(() => {});
  try { return await desk('admin', body, state.token); }
  catch (err) { if (err.status !== 401 || !state.login) throw err; await refreshLogin(state.token); return desk('admin', body, state.token); }
}
const day = t => new Date(t).toLocaleDateString('zh-TW', {...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : {year: 'numeric'}), month: 'numeric', day: 'numeric'});
// 登入期限、設定連結的期限，最長一年（跟 cloudflare/owner-desk.js 的 TERMS 一致）
const TERMS = {7: '7 天', 30: '30 天', 90: '90 天', 180: '半年', 365: '一年'};
const termOptions = now => Object.entries(TERMS).map(([n, text]) => `<option value="${n}"${+n === now ? ' selected' : ''}>${text}</option>`).join('');
// 給業主的網址用備用入口：台灣、大陸都打得開。還沒開通或暫時連不上，就用官網上的
let ownerPage = '';
async function findOwnerPage() {
  if (!ENTRANCE_PAGE) return;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 6000);
  try { ownerPage = (await fetch(ENTRANCE_PAGE, {method: 'HEAD', cache: 'no-store', signal: stop.signal})).ok ? ENTRANCE_PAGE : ''; } catch { ownerPage = ''; } finally { clearTimeout(timer); }
}
const inviteUrl = token => `${ownerPage || adminUrl()}?openExternalBrowser=1#invite=${token}`;      // LINE 看到這個參數會用手機的瀏覽器打開
function renderOwners(info, {error = '', invite = null} = {}) {
  const box = $('#owners-body');
  if (!info) { box.innerHTML = error ? `<p class="form-error" role="alert">${esc(error)}</p><button type="button" class="button outline wide" data-owner="reload">再試一次</button>` : '<p class="fine">讀取中⋯</p>'; return; }
  state.owners = info;
  const {link, owners} = info, down = link && !link.ok;
  const row = o => {
    const facts = o.ready ? [o.google ? `Google ${esc(o.google)}` : '', o.account ? `帳號 ${esc(o.account)}` : '', o.lastLogin ? `${day(o.lastLogin)} 登入過` : '', o.lastPublish ? `${day(o.lastPublish)} 發布過` : '還沒發布過', o.inviteUntil > Date.now() ? '已產生重設連結' : ''] : [o.inviteUntil > Date.now() ? `還沒設定，連結到 ${day(o.inviteUntil)} 有效` : '還沒設定，連結過期了'];
    return `<li><div><b>${esc(o.name)}</b><small>${facts.filter(Boolean).join('，')}</small><label class="term">登入期限<select data-owner-term="${esc(o.id)}">${termOptions(o.term || 365)}</select></label></div><button type="button" class="text-button" data-owner="reset" data-id="${esc(o.id)}">${o.ready ? '重設登入' : '重傳連結'}</button><button type="button" class="text-button warn" data-owner="remove" data-id="${esc(o.id)}">移除</button></li>`;
  };
  box.innerHTML = `${error ? `<p class="form-error" role="alert">${esc(error)}</p>` : ''}
    ${invite ? `<section class="invite-card" id="invite-card"><h3>把這條連結傳給${esc(invite.name)}</h3><p class="fine">${esc(invite.name)}點開後，${GOOGLE_ID ? '按 Google 登入，或自己設定帳號密碼就可以' : '自己設定帳號和密碼就能登入'}。連結只能用一次，你不會看到密碼。${ownerPage ? '台灣、大陸都打得開。' : ''}</p><label class="term">連結期限<select id="invite-days">${termOptions(invite.days || 7)}</select></label><div class="qr" id="invite-qr" aria-hidden="true"></div><div class="row-buttons">${navigator.share ? '<button type="button" class="button" data-owner="share">傳給業主</button>' : ''}<button type="button" class="button${navigator.share ? ' outline' : ''}" data-owner="copy">複製連結</button></div></section>` : ''}
    ${down ? '<div class="notice-line"><p>發布用的 GitHub 連線斷了，業主暫時不能發布。</p><button type="button" class="button small" data-owner="relink">重新連結</button></div>' : ''}
    ${owners.length ? `<ul class="owner-list">${owners.map(row).join('')}</ul>` : ''}
    ${ownerPage && owners.some(o => o.ready) ? `<p class="fine owner-page">業主平常的登入網址，台灣、大陸都打得開：<br><button type="button" class="text-button inline" data-owner="page">${esc(LOGIN_CONFIG.entrance.replace('https://', ''))}</button></p>` : ''}
    <form id="owner-add" novalidate><label class="field"><span>${owners.length ? '再新增一位，怎麼稱呼' : '怎麼稱呼業主'}</span><input id="owner-name" maxlength="20" placeholder="例如 王小姐" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done"></label><label class="field"><span>登入期限，到期才要重新登入</span><select id="owner-term">${termOptions(365)}</select></label><button type="submit" class="button wide${invite ? ' outline' : ''}" id="owner-create">產生設定連結</button></form>
    <p class="fine">業主只能更新商品、價格和照片，並發布到官網；改不到網站的程式、公司資料，也看不到你的 GitHub。${link ? '' : '第一次會先到 GitHub 確認是你本人，之後就不用了。'}</p>
    ${link ? `<p class="fine">發布時用 @${esc(link.login)} 的 GitHub 連線寫入。<button type="button" class="text-button inline" data-owner="unlink">停用業主發布</button></p>` : ''}`;
  if (invite) drawQr(inviteUrl(invite.token));
}
async function drawQr(text) {
  try {
    const {default: qrcode} = await import('./menu/vendor/qrcode.js?v=20261230a'), code = qrcode(0, 'M'), box = $('#invite-qr'); code.addData(text); code.make(); if (!box) return;
    const n = code.getModuleCount(); let d = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (code.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    box.innerHTML = `<svg viewBox="-3 -3 ${n + 6} ${n + 6}" shape-rendering="crispEdges"><path d="M-3-3h${n + 6}v${n + 6}h-${n + 6}z" fill="#fff"/><path d="${d}" fill="#2d2520"/></svg><p class="fine">在旁邊的話，也可以用業主的手機掃描。</p>`;
  } catch { /* 沒有 QR Code 也能傳連結 */ }
}
async function openOwners() {
  if (!$('#owners-dialog').open) $('#owners-dialog').showModal();
  state.sharing = null; renderOwners(null);
  try { const [info] = await Promise.all([deskAdmin({action: 'list'}), findOwnerPage()]); renderOwners(info); } catch (err) { renderOwners(null, {error: err.message}); }
}
function showInvite(info) { state.sharing = info.invite; renderOwners(info, {invite: info.invite}); $('#invite-card').scrollIntoView({block: 'start'}); }
// 從 GitHub 回來：存好連線，接著做原本要做的事
async function finishLink() {
  const {code, name, id, term} = state.linking; state.linking = null;
  if (!state.user) return;
  $('#owners-dialog').showModal(); renderOwners(null);
  try {
    let [info] = await Promise.all([deskAdmin({action: 'link', code, redirect_uri: adminUrl()}), findOwnerPage()]);
    if (name || id) { info = await deskAdmin(id ? {action: 'reset', id} : {action: 'invite', name, term}); showInvite(info); return; }
    renderOwners(info); toast('已重新連結，業主可以發布了');
  } catch (err) { const info = await deskAdmin({action: 'list'}).catch(() => null); renderOwners(info, {error: err.message}); if (name && info) $('#owner-name').value = name; }
}
$('#owners-body').addEventListener('submit', async event => {
  event.preventDefault();
  const name = $('#owner-name').value.trim(), term = +$('#owner-term').value; if (!name) { $('#owner-name').focus(); return; }
  if (!state.owners.link) { await busy($('#owner-create'), '前往 GitHub⋯', () => startLogin({link: {name, term}})); return; }
  try { showInvite(await busy($('#owner-create'), '產生中⋯', () => deskAdmin({action: 'invite', name, term}))); }
  catch (err) { renderOwners(state.owners, {error: err.message, invite: state.sharing}); const input = $('#owner-name'); if (input) input.value = name; }
});
// 改期限：登入期限（每位業主），或剛產生的設定連結
$('#owners-body').addEventListener('change', async event => {
  const el = event.target, id = el.dataset.ownerTerm, invite = state.sharing, value = +el.value;
  if (!id && el.id !== 'invite-days') return;
  el.disabled = true;
  try {
    const info = await deskAdmin(id ? {action: 'term', id, term: value} : {action: 'extend', id: invite.id, days: value});
    if (!id) state.sharing = {...invite, days: value};
    renderOwners(info, {invite: state.sharing}); toast(id ? `登入期限改成${TERMS[value]}` : `連結期限改成${TERMS[value]}`);
  } catch (err) { renderOwners(state.owners, {error: err.message, invite}); }
});
async function ownerAction(action, id, button) {
  const who = ((state.owners && state.owners.owners) || []).find(o => o.id === id), invite = state.sharing;
  if (action === 'reload') { openOwners(); return; }
  if (action === 'relink') { startLogin({link: {}}); return; }
  if (action === 'page') { try { await navigator.clipboard.writeText(LOGIN_CONFIG.entrance); toast('登入網址已複製'); } catch { prompt('業主的登入網址', LOGIN_CONFIG.entrance); } return; }
  if (action === 'share' || action === 'copy') {
    const url = inviteUrl(invite.token), text = `${invite.name}你好，這是 DURAS 官網後台的設定連結。點開後${GOOGLE_ID ? '按 Google 登入，或設定自己的帳號密碼' : '設定自己的帳號和密碼'}，就能更新商品、價格和照片（${TERMS[invite.days || 7]}內有效，只能用一次）：\n${url}`;
    if (action === 'share') { try { await navigator.share({text}); return; } catch (err) { if (err.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(action === 'share' ? text : url); toast('連結已複製，貼給業主就可以'); } catch { prompt('複製這條連結傳給業主', url); }
    return;
  }
  if (action === 'remove' && !confirm(`移除「${who.name}」？移除後就不能登入，正在使用的裝置也會登出。已經發布的內容不受影響。`)) return;
  if (action === 'reset' && who.ready && !confirm(`產生「${who.name}」的重設連結？重新設定之前，原本的登入方式還能用；設定後就失效。`)) return;
  if (action === 'unlink' && !confirm('停用後，業主仍可登入修改，但不能發布。之後重新連結就能恢復。確定停用？')) return;
  try {
    const info = await busy(button, '處理中⋯', () => deskAdmin({action, id}));
    if (info.invite) showInvite(info); else { state.sharing = null; renderOwners(info); toast(action === 'remove' ? `已移除「${who.name}」` : '已停用業主發布'); }
  } catch (err) { renderOwners(state.owners, {error: err.message, invite}); }
}

/* ---------- 事件 ---------- */
document.addEventListener('click', event => {
  const el = event.target.closest('button, [data-open-account]');
  if (!el) return;
  if (el.dataset.region) { if (el.dataset.region !== state.region) { state.sorting = false; showRegion(el.dataset.region); } return; }
  if (el.dataset.cat) { state.category = el.dataset.cat; state.sorting = false; renderAll(); return; }
  if (el.dataset.pick && edit) { choosePick(el); return; }
  if (el.dataset.step && edit) { stepEditor(Number(el.dataset.step)); return; }
  if (el.dataset.undo) {
    const change = diff(state.region)[Number(el.dataset.undo)];
    if (change) undoChange(change);
    renderAll();
    if (diff(state.region).length) openPublish(); else { $('#publish-dialog').close(); toast('已全部復原'); }
    return;
  }
  if (el.dataset.edit) { openEditor(el.dataset.edit); return; }
  if (el.dataset.stock) {
    const p = draftList(state.region, 'roasting').find(x => x.id === el.dataset.stock);
    if (!p) return;
    if (p.soldOut) delete p.soldOut; else p.soldOut = true;
    renderAll();
    const again = $(`[data-stock="${CSS.escape(p.id)}"]`);
    if (again) again.focus({preventScroll: true});
    return;
  }
  if (el.dataset.move) {
    const list = draftList(state.region, state.category), i = list.findIndex(p => p.id === el.dataset.id), j = i + Number(el.dataset.move);
    if (i >= 0 && j >= 0 && j < list.length) {
      [list[i], list[j]] = [list[j], list[i]];
      renderAll();
      const again = $(`[data-row="${CSS.escape(el.dataset.id)}"] [data-move="${el.dataset.move}"]`);
      if (again && !again.disabled) again.focus({preventScroll: true});
    }
    return;
  }
  if (el.dataset.restore) {
    const original = listItems('catalog'), index = original.findIndex(p => p.id === el.dataset.restore);
    const list = draftList(state.region, state.category);
    if (index >= 0 && !list.some(p => p.id === el.dataset.restore)) list.splice(Math.min(index, list.length), 0, clone(original[index]));
    renderAll();
    return;
  }
  if (el.id === 'notice-connect' && IN_APP) { openOutside(); return; }
  if (el.hasAttribute('data-login')) { loginFromForm(); return; }
  if (el.id === 'notice-connect') { if (LOGIN_CONFIG && state.door === 'github') startLogin(); else openAccount(); return; }
  if (el.dataset.peek) { const input = $('#' + el.dataset.peek), show = input.type === 'password'; input.type = show ? 'text' : 'password'; el.setAttribute('aria-pressed', String(show)); el.textContent = show ? '隱藏' : '顯示'; return; }
  if (el.dataset.owner) { ownerAction(el.dataset.owner, el.dataset.id, el); return; }
  if (el.hasAttribute('data-open-account') || el.id === 'account-button') { openAccount(); return; }
  if (el.hasAttribute('data-close')) {
    const dialog = el.closest('dialog');
    if (dialog === editor) requestCloseEditor(); else dialog.close();
    return;
  }
  if (el.dataset.icon && edit) {
    edit.icon = el.dataset.icon;
    renderImagePanels();
    $('#icon-grid [aria-checked="true"]')?.focus({preventScroll: true});
    schedulePreview();
    return;
  }
  if (el.dataset.chip && edit) { edit.notes.splice(Number(el.dataset.chip), 1); renderChips(); schedulePreview(); return; }
  if (el.hasAttribute('data-remove-row')) { el.closest('.spec-row').remove(); refreshRemoveButtons(); schedulePreview(); return; }
  switch (el.id) {
    case 'add-product': openEditor(null); break;
    case 'add-spec': $('#spec-rows').insertAdjacentHTML('beforeend', specRow(edit.region)); refreshRemoveButtons(); renderPicks(); $('#spec-rows .spec-row:last-child').scrollIntoView({block: 'nearest', behavior: 'smooth'}); break;
    case 'add-tier': $('#tier-rows').insertAdjacentHTML('beforeend', tierRow(edit.region)); refreshRemoveButtons(); $('#tier-rows .spec-row:last-child input').focus(); break;
    case 'delete-product': deleteProduct(); break;
    case 'preview-page': openPagePreview(); break;
    case 'publish': openPublish(); break;
    case 'sort-mode': state.sorting = !state.sorting; renderList(); break;
    case 'chip-add': addChips($('#chip-input').value); $('#chip-input').value = ''; renderNotePicks(); break;
    case 'login-pick': case 'login-switch': startLogin({pick: true}); break;
    case 'manage-owners': $('#account-dialog').close(); openOwners(); break;
    case 'add-password': openPassword(); break;
    case 'discard-all': {
      const n = diff(state.region).length;
      if (!confirm(`放棄${REGIONS[state.region].label}還沒發布的 ${n} 項修改？這個動作不能復原。`)) return;
      state.data[state.region].draft = clone(state.data[state.region].catalog);
      $('#publish-dialog').close();
      renderAll();
      toast('已放棄修改');
      break;
    }
    case 'publish-confirm': runPublish(); break;
    case 'sign-out':
      signOut();
      toast('已登出');
      break;
    case 'show-token':
      state.showTokenForm = true;
      renderAccount();
      $('#token-input').focus();
      break;
    case 'save-settings': {
      const settings = {owner: $('#set-owner').value.trim(), repo: $('#set-repo').value.trim(), branch: $('#set-branch').value.trim()};
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* ignore */ }
      drafts.save().finally(() => location.reload());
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
    renderNotePicks();
  } else if (event.target.tagName === 'INPUT') { event.preventDefault(); nextField(event.target); }
});
function nextField(from) {
  const fields = $$('input', editor).filter(el => !['radio', 'checkbox', 'file'].includes(el.type) && el.offsetParent !== null);
  const next = fields[fields.indexOf(from) + 1];
  if (next) next.focus(); else from.blur();
}
$('#chip-input').addEventListener('keydown', event => {
  if (event.key === 'Backspace' && !event.target.value && edit && edit.notes.length) { edit.notes.pop(); renderChips(); schedulePreview(); }
});
$('#chip-input').addEventListener('input', event => {
  if (event.isComposing) return;
  if (/[、,，;；\n]/.test(event.target.value)) { addChips(event.target.value); event.target.value = ''; }
  renderNotePicks();
});
$('#chip-input').addEventListener('compositionend', renderNotePicks);
$('#chip-input').addEventListener('blur', event => {
  // 點「加入」或建議字時由按鈕處理；其他情況離開欄位就收下
  setTimeout(() => { if (edit && event.target.value.trim() && document.activeElement !== event.target) { addChips(event.target.value); event.target.value = ''; renderNotePicks(); } }, 180);
});
$('#editor-form').addEventListener('input', event => {
  const el = event.target;
  if (el.id === 'f-origin') updateOriginPlaceholder();
  if (el.id === 'alt-low' || el.id === 'alt-high') { readAltitude(); if (el.id === 'alt-low' && el.value.length === 4) $('#alt-high').focus(); }
  if (['f-origin', 'f-process', 'f-variety'].includes(el.id) || el.dataset.k === 'weight') renderPicks();
  $('#editor-error').hidden = true;
  if (el.id !== 'photo-input') schedulePreview();
});
$('#preview-fold').addEventListener('toggle', renderCardPreview);
$('#editor-form').addEventListener('change', event => {
  if (event.target.name === 'imageMode' && edit) { edit.imageMode = event.target.value; renderImagePanels(); schedulePreview(); }
  if (event.target.name === 'labelBrand' && edit && BRANDS.includes(event.target.value)) { edit.labelBrand = event.target.value; renderImagePanels(); schedulePreview(); }
  if (event.target.id === 'f-visible' || event.target.id === 'f-stock') schedulePreview();
});
$('#photo-input').addEventListener('change', event => {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  choosePhoto(file);
});
$('#fee-input').addEventListener('input', event => {
  const d = state.data[state.region], n = parseNumber(event.target.value), bad = Number.isNaN(n);
  event.target.setAttribute('aria-invalid', String(bad));
  if (bad || !d) return;
  d.draft.roastingFee = {...(d.draft.roastingFee || {currency: 'TWD', billingUnit: null, note: '代烘費用＋包裝費'}), amount: n};
  renderBar();
});
$('#fee-input').addEventListener('focus', event => setTimeout(() => event.target.select(), 0));
$('#fee-input').addEventListener('keydown', event => { if (event.key === 'Enter') event.target.blur(); });
$('#fee-input').addEventListener('blur', event => { if (event.target.getAttribute('aria-invalid') === 'true') toast('代烘費只能填數字，已改回原本的'); const d = state.data[state.region]; if (d) event.target.value = feeOf(d.draft) ?? ''; event.target.removeAttribute('aria-invalid'); });
$('#search').addEventListener('input', event => { state.query = event.target.value; state.sorting = false; renderList(); });
$('#search').addEventListener('keydown', event => { if (event.key === 'Enter') event.target.blur(); });

/* 清單上直接改價 */
const productList = $('#product-list');
const priceTarget = el => el.dataset && el.dataset.price != null ? listItems().find(p => p.id === el.dataset.id) : null;
// 點進價格就全選，直接打新的。不能在 focusin 當下就選：Safari 放開手指時會取消選取，新舊數字會接在一起。
// 手機慢半拍、還沒選到就開始打時，第一個按鍵先補選；開始打之後就不再選，才不會把剛打的數字蓋掉
let fresh = null;
const selectFresh = el => { if (fresh === el && document.activeElement === el) el.select(); };
productList.addEventListener('focusin', event => {
  const el = event.target;
  if (!priceTarget(el) || refocusing) return;
  fresh = el;
  setTimeout(() => selectFresh(el), 0);
});
productList.addEventListener('pointerdown', event => { if (event.target === document.activeElement) fresh = null; }, true);   // 再點一次是要移動游標
productList.addEventListener('keydown', event => {
  if (event.target !== fresh || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key.length === 1 || event.key === 'Unidentified' || event.keyCode === 229) selectFresh(event.target);
  fresh = null;
}, true);
productList.addEventListener('input', event => {
  const el = event.target, p = priceTarget(el);
  if (!p) return;
  typedAt = Date.now();
  fresh = null;
  const n = parseNumber(el.value), bad = Number.isNaN(n) || (n == null && state.category === 'green');
  el.setAttribute('aria-invalid', String(bad));
  if (bad) return;                                   // 還沒打完或打錯：保留上一個正確的價格
  setPrice(p, state.category, Number(el.dataset.price), n);
  const row = el.closest('.item'), mark = $('.badges', row);
  mark.innerHTML = badges(p, listItems('catalog'));
  renderBar();
});
productList.addEventListener('focusout', event => {
  const el = event.target, p = priceTarget(el);
  if (!p || el.getAttribute('aria-invalid') !== 'true') return;
  el.value = priceFields(p, state.category)[Number(el.dataset.price)].value ?? '';
  el.removeAttribute('aria-invalid');
  toast(state.category === 'green' ? '生豆每個級距都要有價格，已改回原本的數字' : '價格只能填數字，已改回原本的');
});
productList.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || !priceTarget(event.target)) return;
  event.preventDefault();
  const all = $$('[data-price]', productList), next = all[all.indexOf(event.target) + 1];
  if (next) next.focus(); else event.target.blur();
});
// Android 長按商品圖不跳「複製圖片」選單（iPhone 由 CSS 處理）
document.addEventListener('contextmenu', event => { if (event.pointerType && event.pointerType !== 'mouse' && event.target.closest('button, .item, .tool-link, .site-link')) event.preventDefault(); });
productList.addEventListener('pointerdown', event => {
  const grip = event.target.closest('[data-grip]');
  if (!grip || event.button) return;
  event.preventDefault();
  const li = grip.closest('.item'), rows = $$('.item', productList), from = rows.indexOf(li), base = scrollY, y0 = event.clientY;
  const box = rows.map(r => { const b = r.getBoundingClientRect(); return {top: b.top, h: b.height}; }), gap = rows[1] ? box[1].top - box[0].top - box[0].h : 0;
  let y = y0, to = from, raf = 0;
  try { grip.setPointerCapture(event.pointerId); } catch { /* 舊瀏覽器 */ }
  li.classList.add('drag');
  const place = () => {
    const dy = y - y0 + scrollY - base, mid = box[from].top + box[from].h / 2 + dy;
    li.style.transform = `translateY(${dy}px)`;
    to = from;
    rows.forEach((r, i) => { const c = box[i].top + box[i].h / 2; if (i < from && mid < c) to = Math.min(to, i); if (i > from && mid > c) to = Math.max(to, i); });
    rows.forEach((r, i) => { if (r !== li) r.style.transform = i >= to && i < from ? `translateY(${box[from].h + gap}px)` : i <= to && i > from ? `translateY(${-box[from].h - gap}px)` : ''; });
  };
  const tick = () => { const v = y < 90 ? (y - 90) / 5 : y > innerHeight - 110 ? (y - innerHeight + 110) / 5 : 0; if (v) { scrollBy(0, Math.max(-14, Math.min(14, v))); place(); } raf = requestAnimationFrame(tick); };
  const move = e => { y = e.clientY; place(); };
  const end = e => {
    cancelAnimationFrame(raf);
    ['pointermove', 'pointerup', 'pointercancel'].forEach((t, i) => grip.removeEventListener(t, i ? end : move));
    if (e.type === 'pointerup' && to !== from) { const list = draftList(state.region, state.category), [p] = list.splice(from, 1); list.splice(to, 0, p); renderAll(); }
    else { li.classList.remove('drag'); rows.forEach(r => { r.style.transform = ''; }); }
  };
  grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
  raf = requestAnimationFrame(tick);
});

/* 登入表單 */
function loginFromForm() {
  const typed = $('#login-account').value.trim(), account = cleanAccount(typed), error = $('#account-error');
  if (typed && !account) { error.textContent = '帳號名稱只會有英文、數字和「-」，也可以填註冊的 Email。'; error.hidden = false; $('#login-account').focus(); return; }
  setAccount(account);
  startLogin();
}
$('#login-account').addEventListener('input', () => { $('#account-error').hidden = true; renderLoginButton(); });
$('#login-account').addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); loginFromForm(); } });
function openOutside() {
  const url = adminUrl();
  if (IN_APP === 'line') { location.href = url + '?openExternalBrowser=1'; return; }
  const done = () => toast('網址已複製，到 Safari 或 Chrome 貼上打開');
  if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, () => toast(url)); else toast(url);
}

/* 手機鍵盤打開時，把視窗縮到鍵盤上方，標題與「完成」都看得到 */
const vv = window.visualViewport;
if (vv) {
  const fit = () => {
    if (vv.scale > 1.05) return;                     // 使用者正在放大畫面
    const open = innerHeight - vv.height > 120, root = document.documentElement;
    document.body.classList.toggle('keyboard', open);
    if (open) { root.style.setProperty('--vvh', Math.round(vv.height) + 'px'); root.style.setProperty('--vvt', Math.round(vv.offsetTop) + 'px'); }
    else { root.style.removeProperty('--vvh'); root.style.removeProperty('--vvt'); }
    const el = document.activeElement;
    if (open && editor.open && editor.contains(el) && el.tagName === 'INPUT') requestAnimationFrame(() => el.scrollIntoView({block: 'nearest'}));
  };
  vv.addEventListener('resize', fit);
  vv.addEventListener('scroll', fit);
}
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
  if (leavingForLogin || drafts.ok) return;           // 草稿已經存在這台裝置，離開不用提醒
  if (Object.keys(REGIONS).some(region => diff(region).length)) { event.preventDefault(); event.returnValue = ''; }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { if (drafts.timer || edit) drafts.save(); return; }
  drafts.sync().then(changed => { if (changed) showSynced(); });
  if (state.login && (state.unsure || dueSoon(state.login))) checkLogin();
});
window.addEventListener('online', () => { if (state.login && state.unsure) checkLogin(); });

/* ---------- 啟動 ---------- */
// 在背景確認登入。連不上時保留登入，等網路恢復或回到這一頁再試
let checking = null;
function checkLogin() {
  if (!checking) {
    checking = connect().then(() => { state.unsure = false; return ''; }).catch(err => {
      if (state.expired) return '';                                     // 真的到期：畫面上已經有「再登入一次」
      if (!state.login && err.status === 401) { forget(); return err.message; }
      state.unsure = true;
      return err.status === 403 || err.status === 404 ? err.message : '';
    }).then(message => { checking = null; renderAccount(); if (message) openAccount(message); return message; });
  }
  return checking;
}
(async function start() {
  if (!PR) { setStatus('缺少 scripts/prerender-core.js，後台無法運作。', true); return; }
  const invite = LOGIN_CONFIG ? (location.hash.match(/^#invite=([\w-]{43})$/) || [])[1] : '';
  if (invite || /openExternalBrowser/.test(location.search)) history.replaceState(null, '', adminUrl());
  try { const view = JSON.parse(localStorage.getItem(VIEW_KEY) || 'null'); if (view && REGIONS[view.region]) { state.region = view.region; if (CATS[view.category]) state.category = view.category; } } catch { /* 用預設分類 */ }
  if (AT_ENTRANCE) $('#home-link a').href = LOGIN_CONFIG.home;
  renderAccount();
  fetch('../our-story/assets/blessings.js', {cache: 'no-cache'}).then(r => r.ok ? r.text() : '').then(text => { state.blessings = text; }).catch(() => {});
  await drafts.load();
  const loginMessage = await handleLoginCallback();
  renderAccount();
  const resume = drafts.editing;
  if (resume && REGIONS[resume.region]) { state.region = resume.region; state.category = resume.cat; }
  if (LOGIN_CONFIG && (state.owner || invite || state.door === 'owner')) road.pick().catch(() => {});      // 先找好路，登入時才不用等
  if (state.owner) checkOwner();
  else if (state.token) checkLogin().then(message => {
    if (state.linking) { finishLink(); return; }
    if (loginMessage !== '' || message || !state.user) return;
    if (state.canPush === false) openAccount(`@${state.user} 沒有這個網站的寫入權限，不能發布。請換別的帳號。`); else toast(`已登入：@${state.user}`);
  });
  if (!state.owner && LOGIN_CONFIG && !invite && (AT_ENTRANCE || bye.get())) comeBack().catch(() => { /* 沒有網路 */ });
  await showRegion(state.region);
  const other = state.region === 'tw' ? 'cn' : 'tw';
  if (drafts.saved[other]) loadRegion(other).then(renderBar).catch(() => {});
  if (resume && state.data[state.region]) { openEditor(resume.id, resume); drafts.ownEditing = true; toast('接著編輯上次還沒存好的商品'); }
  else if (drafts.restored && diff(state.region).length) toast(`已還原 ${diff(state.region).length} 項還沒發布的修改`);
  if (invite) openSetup(invite); else if (loginMessage) openAccount(loginMessage);
})();
})();
