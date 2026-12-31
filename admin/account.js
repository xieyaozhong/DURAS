// 登入與業主帳號。業主用 Google 或帳號密碼；網站管理者用 GitHub，備用的是貼 Token。
// 這裡也負責跟官網的儲存庫說話：gh() 讀寫 GitHub，業主的則由登入服務（cloudflare/owner-desk.js）代為讀寫，瀏覽器拿不到 GitHub 權杖。
// 登入資料只存在使用者自己的瀏覽器。豆單本身的操作在 menu.js，更新官網在 publish.js。
import {$, $$, ICON, esc, sleep, toast, busy, complain, copyText, day} from './common.js?v=20270101b';

const TOKEN_KEY = 'duras-admin-token-v1', LOGIN_KEY = 'duras-admin-login-v1', USER_KEY = 'duras-admin-user-v1', OAUTH_KEY = 'duras-admin-oauth-v2', ACCOUNT_KEY = 'duras-admin-account-v1';
const OWNER_KEY = 'duras-admin-owner-v1', DOOR_KEY = 'duras-admin-door-v1', ROUTE_KEY = 'duras-admin-route-v1', BYE_KEY = 'duras-admin-bye-v1';
// 在微信、LINE 等 App 裡打開網頁時，存在裝置上的東西跟手機的瀏覽器是分開的，App 登出或清除資料時會一起不見
export const IN_APP = /MicroMessenger/i.test(navigator.userAgent) ? 'wechat' : /\bLine\//i.test(navigator.userAgent) ? 'line' : /FBAN|FBAV|Instagram|Barcelona|\bQQ\/|Weibo|DingTalk|aweme|BytedanceWebview|xhsdiscover/i.test(navigator.userAgent) ? 'other' : '';
export const APP_NAME = {wechat: '微信', line: ' LINE ', other: '這個 App '}[IN_APP] || '';
// iPhone、iPad 的瀏覽器和 Mac 的 Safari：連續 7 天沒打開網站，會清掉網頁自己存的資料
const APPLE = /iP(?:hone|ad|od)/.test(navigator.userAgent) || (/Safari/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent));
// iPhone 的微信：登出微信時，會清掉所有網頁自己存的資料（微信的開發文件寫的）
export const APP_CLEARS = IN_APP === 'wechat' && APPLE;

/* ---------- 設定與這台裝置記住的登入 ---------- */
const REPO = (() => { const host = location.hostname.match(/^([^.]+)\.github\.io$/i), first = location.pathname.split('/').filter(Boolean)[0]; return host && first && first !== 'admin' ? {owner: host[1], repo: first} : {owner: 'xieyaozhong', repo: 'DURAS'}; })();
// admin/login-config.js 填入 GitHub App 的 Client ID 與登入中繼網址後，才有業主登入與「用 GitHub 登入」
const LOGIN_CONFIG = (() => {
  const c = window.DURAS_ADMIN_LOGIN || {}, str = v => typeof v === 'string' ? v.trim() : '', url = v => str(v).replace(/\/+$/, '');
  const clientId = str(c.clientId), tokenProxy = url(c.tokenProxy), entrance = url(c.entrance), entranceKey = str(c.entranceKey), google = str(c.google);
  return clientId && /^https:\/\//.test(tokenProxy) ? {clientId, tokenProxy, home: /^https:\/\//.test(str(c.home)) ? str(c.home) : '', account: str(c.account), ...(/^https:\/\//.test(entrance) && /^[\w-]{87}$/.test(entranceKey) ? {entrance, entranceKey} : {}), google: /^[\w-]+\.apps\.googleusercontent\.com$/.test(google) ? google : ''} : null;
})();
// 後台有兩個網址：官網上的（home），和大陸也打得開的備用入口。備用入口代送同一份網頁（render.yaml），只給業主登入；
// GitHub 只認官網上的網址，所以網站管理者還是到官網上的後台登入
const ENTRANCE_PAGE = LOGIN_CONFIG && LOGIN_CONFIG.entrance && LOGIN_CONFIG.home ? LOGIN_CONFIG.entrance + new URL(LOGIN_CONFIG.home).pathname : '';
export const AT_ENTRANCE = !!ENTRANCE_PAGE && location.origin === LOGIN_CONFIG.entrance;

const tokenStore = {
  get() { try { return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } },
  set(token, remember) { try { sessionStorage.setItem(TOKEN_KEY, token); if (remember) localStorage.setItem(TOKEN_KEY, token); else localStorage.removeItem(TOKEN_KEY); } catch { /* 只保留在記憶體中 */ } },
  clear() { try { sessionStorage.removeItem(TOKEN_KEY); localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } }
};
// 要用哪個 GitHub 帳號登入。登入成功會自動記住；空字串代表使用者刻意不指定
const cleanAccount = value => {
  const v = String(value ?? '').normalize('NFKC').trim().replace(/^@/, '').replace(/^https?:\/\/github\.com\//i, '').replace(/\/.*$/, '');
  return /^[A-Za-z0-9][A-Za-z0-9_-]{0,38}$/.test(v) || /^[^\s@]{1,60}@[^\s@]+\.[^\s@]{2,}$/.test(v) ? v : '';
};
const accountStore = {
  get() { try { const saved = localStorage.getItem(ACCOUNT_KEY); if (saved !== null) return cleanAccount(saved); } catch { /* 用預設值 */ } return cleanAccount(LOGIN_CONFIG && LOGIN_CONFIG.account); },
  set(value) { try { localStorage.setItem(ACCOUNT_KEY, value); } catch { /* 只在這次有效 */ } }
};
// 登入途中的一次性驗證碼。同時放 localStorage，GitHub App 或系統把回程開在新分頁時也對得起來
const oauthTicket = {
  save(ticket) { const text = JSON.stringify(ticket); let kept = false; for (const box of [() => sessionStorage, () => localStorage]) try { box().setItem(OAUTH_KEY, text); kept = true; } catch { /* 試下一個 */ } return kept; },
  take() {
    let found = null; for (const box of [() => sessionStorage, () => localStorage]) try { found = found || JSON.parse(box().getItem(OAUTH_KEY) || 'null'); box().removeItem(OAUTH_KEY); } catch { /* 試下一個 */ }
    return found && found.state && Date.now() - found.at < 15 * 60 * 1000 ? found : null;
  }
};
const loginStore = {
  get() { try { const saved = JSON.parse(localStorage.getItem(LOGIN_KEY) || sessionStorage.getItem(LOGIN_KEY) || 'null'); return saved && saved.accessToken ? saved : null; } catch { return null; } },
  set(login, remember) {
    try {
      const now = this.get(), text = JSON.stringify(login); if (now && (now.at || 0) > (login.at || 0)) return;          // 別的分頁已經存了更新的
      sessionStorage.setItem(LOGIN_KEY, text); if (remember) localStorage.setItem(LOGIN_KEY, text); else localStorage.removeItem(LOGIN_KEY);
    } catch { /* 只保留在記憶體中 */ }
  },
  clear() { for (const key of [LOGIN_KEY, USER_KEY]) try { sessionStorage.removeItem(key); localStorage.removeItem(key); } catch { /* ignore */ } },
  remembered() { try { return !!localStorage.getItem(LOGIN_KEY); } catch { return false; } },
  // 使用者名稱分開存，才不會在寫名稱時把別的分頁剛換好的權杖蓋掉
  getUser() { try { return JSON.parse(localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY) || 'null') || {}; } catch { return {}; } },
  setUser(info) { try { (this.remembered() ? localStorage : sessionStorage).setItem(USER_KEY, JSON.stringify(info)); } catch { /* ignore */ } }
};
// 業主登入時，這台裝置只存登入碼，不存密碼
const ownerStore = {
  get() { for (const box of [() => localStorage, () => sessionStorage]) try { const saved = JSON.parse(box().getItem(OWNER_KEY) || 'null'); if (saved && saved.token && saved.until > Date.now()) return saved; } catch { /* 試下一個 */ } return null; },
  set(owner, stay) { try { const text = JSON.stringify(owner); sessionStorage.setItem(OWNER_KEY, text); if (stay) localStorage.setItem(OWNER_KEY, text); else localStorage.removeItem(OWNER_KEY); } catch { /* 只保留在記憶體中 */ } },
  clear() { try { sessionStorage.removeItem(OWNER_KEY); localStorage.removeItem(OWNER_KEY); } catch { /* ignore */ } },
  remembered() { try { return !!localStorage.getItem(OWNER_KEY); } catch { return false; } }
};
// 登入視窗先開哪一邊：這台裝置上次用的；用過 GitHub 登入的裝置是網站管理者，其他都當業主
const doorStore = {
  get() { if (!LOGIN_CONFIG) return 'github'; try { return localStorage.getItem(DOOR_KEY) || (localStorage.getItem(ACCOUNT_KEY) === null ? 'owner' : 'github'); } catch { return 'owner'; } },
  set(door) { state.door = door; try { localStorage.setItem(DOOR_KEY, door); } catch { /* 只在這次有效 */ } }
};
const savedOwner = LOGIN_CONFIG ? ownerStore.get() : null, savedLogin = LOGIN_CONFIG && !savedOwner ? loginStore.get() : null, savedUser = savedLogin ? loginStore.getUser() : {};
const state = {
  login: savedLogin,               // {accessToken, refreshToken, expiresAt, refreshExpiresAt, at}；用 Token 連結時為 null
  token: savedLogin ? savedLogin.accessToken : savedOwner ? '' : tokenStore.get(),
  owner: savedOwner,               // 業主登入：{token, name, account, until}；用 GitHub 時為 null
  door: AT_ENTRANCE ? 'owner' : doorStore.get(), account: accountStore.get(),
  user: savedUser.user || '', branch: savedUser.branch || '', canPush: savedUser.canPush ?? null, isAdmin: !!savedUser.isAdmin,      // isAdmin：可以管理業主帳號
  expired: false                   // 登入真的到期（不是網路問題），要請使用者再登入一次
};
const signedIn = () => !!(state.owner || (state.token && state.user));
// 目前登入的人；沒登入是 null。keeps：豆單紀錄能不能存到後台（貼 Token 的沒辦法向登入服務證明身分，只存在裝置上）
export const me = () => state.owner ? {name: state.owner.name, by: 'owner', keeps: true} : signedIn() ? {name: '@' + state.user, by: 'github', keeps: !!state.login} : null;
const watchers = []; export const onChange = fn => watchers.push(fn);
let last = ''; const changed = () => { const now = JSON.stringify([me(), state.expired]); if (now !== last) { last = now; watchers.forEach(fn => fn()); } };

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

/* ---------- 官網的儲存庫 ---------- */
export class ApiError extends Error {
  constructor(status, message, code = '') { super(message); this.status = status; this.code = code; }
}
const encPath = path => path.split('/').map(encodeURIComponent).join('/');
function explain(res, data) {
  const msg = (data && data.message) || '';
  if (res.status === 401) return state.login ? '暫時無法跟 GitHub 確認登入，登入狀態已保留。請確認網路後再試一次。' : state.expired ? '登入已到期，請重新登入。' : 'Token 無效或已過期，請重新連結 GitHub。';
  if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') return 'GitHub 暫時限制查詢次數，請稍候幾分鐘再試。';
  if (res.status === 403) return state.login ? '你的 GitHub 帳號沒有這個網站的寫入權限，或 GitHub App 的 Contents 權限不是「Read and write」。' : 'Token 沒有寫入權限。請確認 Token 有選這個儲存庫，且 Contents 權限是「Read and write」。';
  if (res.status === 404) return state.login ? '找不到儲存庫。請確認 GitHub App 已安裝到這個儲存庫（Install App → Only select repositories），且你的帳號有權限。' : '找不到儲存庫或檔案。請確認 Token 有這個儲存庫的權限。';
  if (res.status === 409) return `儲存庫目前無法更新${msg ? '（' + msg + '）' : ''}。`;
  if (res.status === 422) return `官網剛好被其他人更新${msg ? '（' + msg + '）' : ''}，請再試一次。`;
  return `GitHub 回應錯誤 ${res.status}${msg ? '：' + msg : ''}`;
}
export async function gh(path, options = {}, retried = false) {
  if (state.owner) return deskRead(path, options);
  const {method = 'GET', body, raw = false} = options;
  if (!retried && state.login && dueSoon(state.login)) try { await refreshLogin(state.login.accessToken); } catch { /* 交給下方請求回報 */ }      // GitHub App 的登入權杖約 8 小時到期，到期前自動換新
  const url = path.startsWith('https://') ? path : `https://api.github.com/repos/${encodeURIComponent(REPO.owner)}/${encodeURIComponent(REPO.repo)}${path}`, sent = state.token;
  const headers = {Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(sent ? {Authorization: `Bearer ${sent}`} : {}), ...(body ? {'Content-Type': 'application/json'} : {})};
  let res; try { res = await fetch(url, {method, headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store'}); } catch { throw new ApiError(0, '網路連線失敗，請確認網路後再試一次。', 'network'); }
  if (!res.ok) {
    if (res.status === 401 && state.login && !retried) { let fresh = true; try { await refreshLogin(sent); } catch { fresh = false; } if (fresh) return gh(path, options, true); }
    let data = {}; try { data = await res.json(); } catch { /* 非 JSON 錯誤 */ } throw new ApiError(res.status, explain(res, data));
  }
  return raw ? res.text() : res.status === 204 ? null : res.json();
}
export const readFile = (path, ref) => gh(`/contents/${encPath(path)}${ref ? '?ref=' + encodeURIComponent(ref) : ''}`, {raw: true});
export async function branch() { if (!state.branch) state.branch = (await gh('')).default_branch; return state.branch; }

/* ---------- 登入視窗 ---------- */
const accountLabel = account => account.includes('@') ? account : '@' + account;
function renderAccount() {
  const person = state.owner, connected = signedIn(), byGitHub = !LOGIN_CONFIG || state.door === 'github';
  $('#account-button').classList.toggle('on', connected); $('#account-label').textContent = person ? person.name : connected ? '@' + state.user : '登入';
  $('#account-title').textContent = connected ? '帳號' : LOGIN_CONFIG ? '登入' : '連結 GitHub';
  $('#why').hidden = connected || !LOGIN_CONFIG; $('#account-work').hidden = !connected || !me().keeps; $('#open-outside').hidden = !IN_APP; $('#open-outside').textContent = IN_APP === 'line' ? '用瀏覽器打開' : '複製網址';
  $('#account-connected').hidden = !connected; $('#door').hidden = connected || !LOGIN_CONFIG || AT_ENTRANCE; $('#home-link').hidden = !AT_ENTRANCE;
  $$('#door input').forEach(el => { el.checked = el.value === state.door; });
  $('#owner-login').hidden = connected || byGitHub; $('#owner-google').hidden = connected || byGitHub || !GOOGLE_ID; $('#ways').hidden = !person || !GOOGLE_ID;
  if (person) {
    $('#way-google').textContent = person.google || (person.google === undefined ? '' : '還沒加'); $('#way-password').textContent = person.password === undefined ? person.account : person.password ? `帳號 ${person.account}` : '還沒設';
    $('#add-google').hidden = person.google !== ''; $('#add-password').hidden = person.password !== false; $('#way-hint').hidden = person.password !== false;
  }
  $('#login-section').hidden = connected || !LOGIN_CONFIG || !byGitHub; $('#login-account').value = state.account; renderLoginButton();
  $('#token-area').hidden = connected || !byGitHub || (!!LOGIN_CONFIG && !state.showTokenForm); $('#show-token').hidden = !!state.showTokenForm; $('#login-setup-hint').hidden = connected || !!LOGIN_CONFIG;
  $('#login-switch').hidden = !LOGIN_CONFIG || !!person; $('#manage-owners').hidden = !!person || !state.login || !state.isAdmin;
  const kept = until => `這台裝置會保持登入到 ${new Date(until).toLocaleDateString('zh-TW', {year: 'numeric', month: 'numeric', day: 'numeric'})}。`, forgets = `${APP_CLEARS ? '登出微信，或' : '這支瀏覽器如果'}連續 7 天沒打開後台，會清掉登入資料，那時要再登入一次。`;
  $('#account-method').textContent = person ? (ownerStore.remembered() ? kept(person.until) + (APP_CLEARS ? forgets : AT_ENTRANCE || !APPLE ? '' : ENTRANCE_PAGE ? `iPhone 的瀏覽器如果連續 7 天沒打開後台，會提早登出；改從 ${LOGIN_CONFIG.entrance.replace('https://', '')} 進來就不會。` : forgets) : '沒有勾選保持登入，關掉這個分頁就會登出。') + (road.now === 'entrance' && !AT_ENTRANCE ? '目前經由備用入口連線。' : '')
    : !state.login ? '用 GitHub Token 連結。做過的豆單只會存在這台裝置。' : loginStore.remembered() ? '這台裝置會保持登入，半年內開過後台就會自動續期。' + (APPLE ? forgets : '') : '沒有勾選保持登入，關掉這個分頁就會登出。';
  $('#account-user').textContent = person ? person.name + (person.account ? `（帳號 ${person.account}）` : '') : '@' + state.user;
  $('#account-repo').hidden = !!person || state.canPush !== false; $('#howto-repo').textContent = `${REPO.owner}/${REPO.repo}`;
  changed();
}
function renderLoginButton() { const account = cleanAccount($('#login-account').value.trim()); $('#login-section [data-login]').textContent = account ? `用 ${accountLabel(account)} 登入` : '用 GitHub 登入'; }
export function openAccount(message) {
  renderAccount(); complain($('#account-error'), message || ''); $('#token-error').hidden = true;
  if (!$('#account-dialog').open) $('#account-dialog').showModal(); accountGoogle();
}
// 要登入才能做的事：已經登入就直接做；還沒的話先打開登入視窗，登入後接著做。key 讓「用 GitHub 登入」離開頁面再回來時也接得上
let waiting = null;
export function whenSignedIn(key, fn, message) { if (signedIn()) { fn(); return; } waiting = {key, fn}; openAccount(message); }
const resume = () => { const next = waiting; waiting = null; if (next && signedIn()) next.fn(); };
function forget() { tokenStore.clear(); loginStore.clear(); ownerStore.clear(); Object.assign(state, {token: '', user: '', login: null, canPush: null, isAdmin: false, owner: null}); }
// 登出時剛好沒有網路，記下來等連上再登出，不然 cookie 會把登入找回來
const bye = {
  get() { try { return localStorage.getItem(BYE_KEY) || ''; } catch { return ''; } },
  set(token) { try { if (token) localStorage.setItem(BYE_KEY, token); else localStorage.removeItem(BYE_KEY); } catch { /* ignore */ } },
  send() { const token = this.get(); return token ? desk('logout', {}, token).catch(err => { if (!err.status) throw err; }).then(() => { if (this.get() === token) this.set(''); }) : Promise.resolve(); }
};
function signOut() { if (state.owner) { bye.set(state.owner.token); bye.send().catch(() => { /* 下次打開再試 */ }); } forget(); state.expired = false; renderAccount(); }

/* ---------- 用 GitHub 登入 ---------- */
const adminUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');
const randomState = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const dueSoon = login => !!login.expiresAt && Date.now() > login.expiresAt - 120000;
function loginFromResponse(data) {
  const now = Date.now();
  return {accessToken: data.access_token, refreshToken: data.refresh_token || '', at: now, expiresAt: data.expires_in ? now + data.expires_in * 1000 : 0, refreshExpiresAt: data.refresh_token_expires_in ? now + data.refresh_token_expires_in * 1000 : 0};
}
const useLogin = login => { state.login = login; state.token = login.accessToken; state.expired = false; };
const loginError = code => ({
  access_denied: '已取消 GitHub 登入。', bad_verification_code: '登入授權碼已失效，請再登入一次。', bad_refresh_token: '登入已到期，請重新登入。', github_unavailable: 'GitHub 暫時沒有回應，請稍後再試。',
  origin_not_allowed: '登入中繼不接受這個網址，請檢查 Cloudflare 的 ALLOWED_ORIGIN。', not_configured: '登入中繼尚未設定 GitHub App 的 Client ID／Client secret。', incorrect_client_credentials: 'GitHub App 的 Client ID 或 Client secret 不正確，請檢查 Cloudflare 的設定。',
  redirect_uri_mismatch: 'GitHub App 的 Callback URL 與後台網址不一致。', bad_redirect_uri: 'GitHub App 的 Callback URL 與後台網址不一致。'
}[code] || `GitHub 登入失敗${code ? '（' + code + '）' : ''}，請再試一次。`);
async function callLoginProxy(path, body) {
  const res = await relay(path, {body, again: false, keepalive: true});      // 授權碼和續期碼都只能用一次，不自動重送
  let data = {}; try { data = JSON.parse(res.text); } catch { /* 非 JSON */ }
  if (res.status !== 200 || !data.access_token) throw new ApiError(res.status, loginError(data.error), data.error || 'exchange_failed');
  return data;
}
// GitHub 的續期碼用過一次就失效，所以同一時間只讓一個分頁換新，換之前先看別的分頁是不是剛換好。
// 分頁之間的儲存會慢一點點才同步，因此「續期碼失效」時也要再等一下、看有沒有別人換好的，確定沒有才算到期。
// 斷線、GitHub 忙線都保留登入。手機會凍結背景分頁，萬一它剛好拿著鎖，最多等 8 秒就自己換
async function withLoginLock(fn) {
  if (!navigator.locks) return fn();
  const wait = new AbortController(), timer = setTimeout(() => wait.abort(), 8000); let held = false;
  try { return await navigator.locks.request('duras-admin-login', {signal: wait.signal}, () => { held = true; clearTimeout(timer); return fn(); }); }
  catch (err) { if (held || !wait.signal.aborted) throw err; return fn(); }
  finally { clearTimeout(timer); }
}
// 別的分頁換好的登入：跟手上失效的那一份不同、而且還沒到期
function adoptLogin(used) { const saved = loginStore.get(); if (saved && saved.accessToken !== used && !dueSoon(saved)) useLogin(saved); return !!state.login && state.login.accessToken !== used && !dueSoon(state.login); }
let refreshing = null;
function refreshLogin(used = state.login && state.login.accessToken) {
  if (!LOGIN_CONFIG || !state.login) return Promise.reject(new ApiError(401, '登入已到期，請重新登入。'));
  if (state.login.accessToken !== used && !dueSoon(state.login)) return Promise.resolve();
  if (!refreshing) {
    const asked = performance.now();
    refreshing = withLoginLock(async () => {
      if (performance.now() - asked > 8) await sleep(150);          // 有等到別人，讓儲存同步一下
      if (adoptLogin(used)) return; if (!state.login) throw new ApiError(401, '已登出。');
      const remember = loginStore.remembered(), code = state.login.refreshToken;
      for (let attempt = 0; ; attempt++) {
        try { useLogin(loginFromResponse(await callLoginProxy('/refresh', {refresh_token: code}))); loginStore.set(state.login, remember); return; }
        catch (err) {
          if (err.code === 'bad_refresh_token') for (const ms of [200, 400, 800]) { await sleep(ms); if (adoptLogin(used)) return; }
          if (attempt >= 2 || !['network', 'github_unavailable'].includes(err.code)) throw err; await sleep(600 * (attempt + 1));
        }
      }
    }).catch(err => { if (err.code === 'bad_refresh_token') { forget(); state.expired = true; renderAccount(); } throw err; }).finally(() => { refreshing = null; });
  }
  return refreshing;
}
// 在別的分頁登入、登出或換新時，這個分頁跟著更新
window.addEventListener('storage', event => {
  if (event.key === OWNER_KEY && LOGIN_CONFIG) { const owner = ownerStore.get(); if (event.newValue && owner) useOwner(owner); else if (!event.newValue && state.owner) forget(); renderAccount(); return; }
  if (event.key !== LOGIN_KEY || !LOGIN_CONFIG) return; const saved = loginStore.get();
  if (saved && event.newValue) { if (!state.login || (saved.at || 0) >= (state.login.at || 0)) useLogin(saved); if (!state.user) checkLogin(); }
  else if (!event.newValue && state.login) { try { sessionStorage.removeItem(LOGIN_KEY); } catch { /* ignore */ } forget(); }
  renderAccount();
});
// link：替業主帳號連結 GitHub，回來後接著產生設定連結（name 是業主的稱呼）
async function startLogin({pick = false, link = null} = {}) {
  if (!LOGIN_CONFIG) { openAccount(); return; }
  const ticket = {state: randomState(), remember: $('#login-remember').checked, at: Date.now(), ...(link ? {link} : {}), ...(waiting ? {next: waiting.key} : {})};
  if (!oauthTicket.save(ticket)) { openAccount('這個瀏覽器不允許暫存登入狀態（可能是無痕模式），請改用一般視窗。'); return; }
  const url = new URL('https://github.com/login/oauth/authorize'), set = (k, v) => url.searchParams.set(k, v);
  set('client_id', LOGIN_CONFIG.clientId); set('redirect_uri', adminUrl()); set('state', ticket.state);
  if (link) set('login', state.user); else if (pick) set('prompt', 'select_account');          // GitHub 會列出帳號讓使用者選
  else if (state.account) set('login', state.account);                                          // 指定帳號：登入頁會先填好，已登入別的帳號時會請使用者切換
  location.assign(url.href);
}
// 回傳 null：不是從登入回來；空字串：成功；其他是要顯示的錯誤
async function handleLoginCallback() {
  const params = new URLSearchParams(location.search);
  if (params.has('account') && !AT_ENTRANCE) { const account = cleanAccount(params.get('account')); if (account) { setAccount(account); doorStore.set('github'); } }
  if (!params.has('code') && !params.has('error')) return null;
  const ticket = oauthTicket.take(); history.replaceState(null, '', adminUrl() + location.hash);
  if (params.get('error')) return loginError(params.get('error')); if (!LOGIN_CONFIG) return null;
  if (!ticket || params.get('state') !== ticket.state) return '登入驗證沒有對上，請再登入一次。';
  if (ticket.link) { state.linking = {code: params.get('code'), name: ticket.link.name || '', id: ticket.link.id || '', term: ticket.link.term || 365}; return null; }
  try {
    const data = await callLoginProxy('/token', {code: params.get('code'), redirect_uri: adminUrl()});
    forget(); useLogin(loginFromResponse(data)); loginStore.set(state.login, ticket.remember !== false); doorStore.set('github'); if (ticket.remember !== false) keepStorage(); state.next = ticket.next || '';
    return '';
  } catch (err) { return err.message; }
}
const keepStorage = () => { if (!/firefox/i.test(navigator.userAgent) && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); };
function setAccount(account) { state.account = account; accountStore.set(account); }
async function connect(token, remember) {
  if (token !== undefined) { loginStore.clear(); state.login = null; state.token = token; }
  const [user, repo] = await Promise.all([gh('https://api.github.com/user'), gh('')]);
  if (!state.token) throw new ApiError(401, '登入已到期，請重新登入。');   // 途中發現續期碼失效
  Object.assign(state, {user: user.login, branch: repo.default_branch, canPush: repo.permissions ? !!repo.permissions.push : null, isAdmin: !!(repo.permissions && repo.permissions.admin) || user.login.toLowerCase() === REPO.owner.toLowerCase(), expired: false});
  if (token !== undefined) tokenStore.set(token, remember); else if (state.login) { loginStore.setUser({user: state.user, branch: state.branch, canPush: state.canPush, isAdmin: state.isAdmin}); setAccount(state.user); }
}
// 在背景確認登入。連不上時保留登入，等網路恢復或回到這一頁再試
let checking = null;
function checkLogin() {
  if (!checking) checking = connect().then(() => { state.unsure = false; return ''; }).catch(err => {
    if (state.expired) return '';                                     // 真的到期：畫面上已經有「登入」
    if (!state.login && err.status === 401) { forget(); return err.message; }
    state.unsure = true; return err.status === 403 || err.status === 404 ? err.message : '';
  }).then(message => { checking = null; renderAccount(); if (message) openAccount(message); return message; });
  return checking;
}

/* ---------- 業主 ---------- */
function deskError(code, data) {
  const own = !!state.owner || !state.isAdmin;
  if (code === 'slow_down') return `試太多次了，請等 ${data.wait > 90 ? Math.ceil(data.wait / 60) + ' 分鐘' : Math.max(1, data.wait || 30) + ' 秒'}再試。忘記密碼的話，請網站管理者傳一條新的設定連結給你。`;
  if (code === 'weak_password') return {short: '密碼至少要 8 個字。', mix: '密碼要有英文字母，再加上數字或符號。', common: '這個密碼太常見，容易被猜到，請換一個。', account: '密碼不要跟帳號太像。'}[data.why] || '請換一個密碼。';
  if (code === 'google_unknown') return `${data.email || '這個 Google 帳號'}還沒有開通。請打開網站管理者傳給你的設定連結，在那裡按 Google 登入。`;
  if (code === 'refused') return `內容沒有通過檢查：${data.why || '有不能用的內容'}。`;
  if (code === 'line_form') return data.why === 'id' ? 'Channel ID 是一串 10 個數字左右的號碼，請再看一次。' : 'Channel secret 是 32 個字的英文和數字，請整串複製。';
  if (code === 'line_no') return `LINE 沒有接受這個設定${data.why ? `（${data.why}）` : ''}。`;
  if (code === 'line_unheard') return `LINE 試著送訊息過來，但沒有收到回應${data.why ? `（${data.why}）` : ''}。請過一分鐘再打開一次。`;
  if (code === 'line_rejected') return `LINE 沒有接受這次更新${data.why ? `（${data.why}）` : ''}。原本的選單不受影響。`;
  if (code === 'other_account') return `GitHub 目前登入的是 @${data.login}，跟後台的 @${state.user} 不同。請先在 GitHub 換回 @${state.user}，再試一次。`;
  return {
    wrong_login: '帳號或密碼不對。', signed_out: '登入已到期，請重新登入。', invite_used: '這條設定連結已經用過或過期了。設定過的話，直接登入就好；還沒有的話，請網站管理者再傳一次。',
    bad_google: 'Google 登入沒有成功，請再按一次。', google_taken: '這個 Google 帳號已經給另一位業主用了，請換一個。', google_unavailable: '暫時連不到 Google 核對身分，請再按一次。', google_off: '還沒開通 Google 登入，請用帳號密碼。', has_it: '已經有這種登入方式了。要更換的話，請網站管理者重設。',
    bad_account: '帳號請用 2 到 40 個字，可以是英文、數字、中文或 Email，中間不要空格。', account_taken: '這個帳號已經有人用了，請換一個。', bad_name: '請填業主的稱呼。', too_many: '業主帳號最多 20 個，請先移除不用的。',
    admin_only: '只有網站管理者可以做這件事，請用有管理權限的 GitHub 帳號登入。', not_linked: own ? '更新官網用的連線還沒設定好，請告訴網站管理者。你的豆單都還在。' : '還沒連結 GitHub。', link_broken: own ? '更新官網用的連線斷了，請網站管理者到「業主帳號」重新連結一次。你的豆單都還在。' : 'GitHub 連線斷了，請重新連結。',
    no_push: '這個 GitHub 帳號沒有寫入官網的權限。', github_unavailable: 'GitHub 暫時沒有回應，請稍後再試。', github_refused: own ? '官網不接受這次寫入，請告訴網站管理者。你的豆單都還在。' : 'GitHub 不讓後台寫入官網。請到 GitHub 的 Settings → Applications，在後台的 App 按 Configure，確認有選這個儲存庫，且 Contents 權限是「Read and write」，再試一次。',
    outdated: '官網剛好被其他人更新，請再試一次。', too_big: '檔案太大了，請換小一點的。', bad_photo: '這張照片的格式不能用，請換成 JPG 或 PNG。', bad_pdf: '豆單 PDF 沒有通過檢查，請再試一次。', no_menu: '這份豆單已經不在紀錄裡了。', menus_full: '豆單紀錄滿了，請先刪掉不用的。',
    line_off: '還沒連結 LINE 官方帳號。', line_refused: 'LINE 說這組 Channel ID 和 Channel secret 不對。請回到 LINE 後台的「Messaging API」那一頁，兩個都重新複製一次。', line_not_bot: '這是別種服務的 Channel（例如 LINE 登入）。請用 LINE 官方帳號管理後台「Messaging API」那一頁的。', line_broken: 'LINE 的連結失效了，多半是 Channel secret 重新產生過，請重新連結一次。',
    line_busy: 'LINE 說剛剛換太多次了，請過一陣子再試，最久一小時。LINE 上原本的設定不受影響。', line_unavailable: 'LINE 暫時沒有回應，請稍後再試。LINE 上原本的設定不受影響。', line_taken: '客人的訊息目前送到別的服務。', line_bad: '選單沒有通過檢查，請重新整理網頁再試一次。', line_need: '別台裝置剛好也在更新，請再試一次。',
    not_found: '登入服務正在更新，請一分鐘後再試。', server_error: '登入服務暫時出錯，請一分鐘後再試。', bad_verification_code: '授權碼已失效，請再試一次。'
  }[code] || `登入服務沒有回應${code ? '（' + code + '）' : ''}，請稍後再試。`;
}
// 從備用入口的網址打開時，登入碼另外存一份在 cookie（只有伺服器讀得到），所以跟登入有關的都從同一個網址走。
// iPhone 的 Safari 連續 7 天沒打開網站會清掉網頁自己存的登入碼，cookie 不會被清，登入才能保持到期限
const SIGNING = new Set(['login', 'google', 'setup', 'me', 'back', 'logout']), HEAVY = new Set(['photo', 'pdf', 'publish', 'menu']);
async function deskFetch(path, body, token, options = {}) {
  // 設定、加登入方式和更新官網不自動重送，免得做兩次；檔案大的多等一下
  const res = await relay('/owner/' + path, {token, body: AT_ENTRANCE && SIGNING.has(path) ? {keep: true, ...body} : body, via: AT_ENTRANCE && SIGNING.has(path) ? 'entrance' : '', again: !['setup', 'add', 'publish'].includes(path), ms: HEAVY.has(path) ? 90000 : 25000, ...options});
  if (res.status >= 200 && res.status < 300) return res.text;
  let data = {}; try { data = JSON.parse(res.text); } catch { /* 非 JSON */ }
  const code = data.error || (path === 'read' ? 'github_unavailable' : '');      // 讀官網的檔案時，GitHub 回什麼就原樣轉回來，沒有錯誤代碼
  const err = Object.assign(new ApiError(res.status, deskError(code, data), code), {why: data.why || ''});
  if (data.error === 'signed_out' && state.owner && token === state.owner.token) { forget(); state.expired = true; renderAccount(); }
  throw err;
}
export const desk = async (path, body, token = state.owner ? state.owner.token : '', options) => JSON.parse(await deskFetch(path, body, token, options));
// 讀官網目前的檔案。登入中繼剛好在更新時會斷一下，再試一次就好
async function deskRead(path, {method = 'GET', raw = false} = {}) {
  if (method !== 'GET') throw new ApiError(400, deskError('refused', {}), 'refused');
  for (let attempt = 0; ; attempt++) {
    try { const text = await deskFetch('read', {path, raw}, state.owner.token); return raw ? text : JSON.parse(text); }
    catch (err) { if (attempt >= 2 || !state.owner || (err.status && err.status < 500)) throw err; await sleep(700 * (attempt + 1)); }
  }
}
// 業主和用 GitHub 登入的人都能做的事（豆單紀錄、做到一半的豆單），或只有網站管理者能做的（業主帳號）
export async function staff(path, body, options) {
  if (state.owner) return desk(path, body, state.owner.token, options); if (state.login && dueSoon(state.login)) await refreshLogin(state.login.accessToken).catch(() => {});
  try { return await desk(path, body, state.token, options); }
  catch (err) { if (err.status !== 401 || !state.login) throw err; await refreshLogin(state.token); return desk(path, body, state.token, options); }
}
function useOwner(owner) { tokenStore.clear(); loginStore.clear(); Object.assign(state, {token: '', user: '', login: null, canPush: null, isAdmin: false, branch: '', expired: false, unsure: false, owner}); }
const ownerFrom = ({token, name, account, google, password, until}) => ({token, name, account, google, password, until});
function ownerIn(data, stay) { useOwner(ownerFrom(data)); ownerStore.set(state.owner, stay); doorStore.set('owner'); if (stay) keepStorage(); if (/^#invite=/.test(location.hash)) keepInvite(''); renderAccount(); }
// 在背景確認登入，順便延長期限。連不上時保留登入
function checkOwner() {
  const mine = state.owner;
  return desk('me', {stay: ownerStore.remembered()}).then(data => { if (state.owner !== mine) return; state.owner = ownerFrom({...mine, ...data}); ownerStore.set(state.owner, ownerStore.remembered()); renderAccount(); }).catch(() => { /* 到期已經處理；其他情況下次再確認 */ });
}
// 這台裝置自己存的登入碼不見了，用 cookie 找回來（只有從備用入口的網址打開時）
async function comeBack() {
  await bye.send(); if (!AT_ENTRANCE || state.owner) return;
  const data = await desk('back', {}, ''); if (!data.token || state.owner) return;
  useOwner(ownerFrom(data)); ownerStore.set(state.owner, true); renderAccount();
}
const hidePassword = id => { const input = $('#' + id), peek = $(`[data-peek="${id}"]`); input.value = ''; input.type = 'password'; peek.textContent = '顯示'; peek.setAttribute('aria-pressed', 'false'); };
$$('#door input').forEach(el => el.addEventListener('change', () => { state.door = el.value; $('#account-error').hidden = true; renderAccount(); accountGoogle(); }));
const welcome = () => { $('#account-dialog').close(); toast(`已登入，${state.owner.name}`); };
$('#owner-login').addEventListener('submit', async event => {
  event.preventDefault(); const account = $('#owner-account').value.trim(), password = $('#owner-password').value, stay = $('#owner-stay').checked, error = $('#account-error');
  if (!account || !password) { complain(error, account ? '請輸入密碼。' : '請輸入帳號。'); $(account ? '#owner-password' : '#owner-account').focus(); return; }
  complain(error, '');
  try { ownerIn(await busy($('#owner-submit'), '登入中⋯', () => desk('login', {account, password, stay}, '')), stay); hidePassword('owner-password'); const next = waiting; welcome(); waiting = next; resume(); }
  catch (err) { complain(error, err.message); if (err.code === 'wrong_login') $('#owner-password').select(); }
});

/* 用 Google 登入：按鈕由 Google 的程式畫，選好帳號後拿到一張有 Google 簽名的身分證明，交給登入中繼核對（cloudflare/google-id.js） */
const GOOGLE_ID = (LOGIN_CONFIG && LOGIN_CONFIG.google) || '';
let googleReady = null;
function loadGoogle() {
  if (!googleReady) googleReady = new Promise((ok, no) => {
    const el = document.createElement('script'), done = () => { clearTimeout(timer); const id = window.google && window.google.accounts && window.google.accounts.id; if (id) ok(id); else no(new Error('google')); };
    const timer = setTimeout(() => { el.remove(); no(new Error('google')); }, 8000);                    // 大陸連不到 Google，會一直等
    el.src = 'https://accounts.google.com/gsi/client?hl=zh-TW'; el.async = true; el.onload = el.onerror = done; document.head.append(el);
  }).catch(err => { googleReady = null; throw err; });
  return googleReady;
}
const b64url = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
// where：放按鈕的區塊。use({credential, secret})：拿到身分證明後要做的事。complainTo：顯示錯誤的地方
async function googleButton(where, complainTo, use) {
  if (!GOOGLE_ID || where.hidden) return;
  const box = where.querySelector('.google-button'), note = where.querySelector('.fine'), turn = where.turn = {}, show = text => { box.hidden = !!text; note.hidden = !text; note.textContent = text; where.classList.toggle('off', !!text); };
  if (IN_APP) { show(where.id === 'owner-google' ? 'App 裡不能用 Google 登入，請用帳號密碼。還沒設密碼的話，先用手機的瀏覽器打開後台，用 Google 登入，再按右上角的名字加一組。' : '要用 Google 登入，請先用手機的瀏覽器打開這一頁。'); return; }
  show(''); box.className = 'google-button waiting'; box.textContent = '載入 Google 登入⋯';
  let google; try { google = await loadGoogle(); } catch { if (where.turn === turn) show('這裡連不到 Google（大陸的網路會擋），請用帳號密碼。'); return; }
  const secret = b64url(crypto.getRandomValues(new Uint8Array(32))), nonce = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))));
  if (where.turn !== turn) return;
  google.initialize({
    client_id: GOOGLE_ID, nonce, ux_mode: 'popup', use_fedcm_for_button: true, button_auto_select: true,
    callback: async ({credential}) => { complain(complainTo, ''); box.className = 'google-button waiting'; box.textContent = '登入中⋯'; try { await use({credential, secret}); } catch (err) { complain(complainTo, err.message); googleButton(where, complainTo, use); } }
  });
  box.className = 'google-button'; box.textContent = '';
  google.renderButton(box, {type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'rectangular', logo_alignment: 'center', width: Math.min(400, Math.floor(where.clientWidth)), locale: 'zh-TW'});
}
// 帳號視窗裡的 Google 按鈕：還沒登入時是登入，登入後是多加一種登入方式
function accountGoogle() {
  const error = $('#account-error');
  googleButton($('#owner-google'), error, async proof => { const stay = $('#owner-stay').checked; ownerIn(await desk('google', {...proof, stay}, ''), stay); const next = waiting; welcome(); waiting = next; resume(); });
  if (state.owner) googleButton($('#add-google'), error, async proof => { addedWay(await desk('add', proof)); $('#account-dialog').close(); toast('加好了，之後可以用 Google 登入'); });
}
function addedWay(data) { state.owner = ownerFrom({...state.owner, ...data}); ownerStore.set(state.owner, ownerStore.remembered()); renderAccount(); }

/* 業主打開設定連結 */
// 連結裡的密碼不留在網址列。微信等 App 裡例外：用選單的「在瀏覽器打開」時要靠它帶過去，設定好或連結失效了才拿掉
const keepInvite = invite => history.replaceState(null, '', adminUrl() + (invite && IN_APP ? '#invite=' + invite : ''));
async function openSetup(invite) {
  let who; try { who = await desk('invite', {token: invite}, ''); } catch (err) { if (err.status >= 400 && err.status < 500) keepInvite(''); if (state.owner) return; state.door = 'owner'; openAccount(err.message); return; }
  state.invite = invite; $('#setup-title').textContent = who.ready ? '重設登入方式' : '設定登入帳號';
  $('#setup-hello').textContent = who.ready ? `${who.name}，你好。重新設定後，原本的登入方式會失效，其他裝置也會登出。` : `${who.name}，你好。${GOOGLE_ID && !IN_APP ? '按一下 Google 登入' : '設一組帳號密碼'}，就能在這裡做豆單，並把豆單更新到官網。`;
  complain($('#setup-warn'), state.login || state.token ? `這台裝置登入的是 @${state.user || state.account}。這條連結是給${who.name}用的，在這裡設定會改成用${who.name}的帳號登入。` : ''); complain($('#setup-error'), '');
  if (IN_APP) { $('#setup-outside .fine').textContent = `${APP_NAME}裡不能用 Google 登入。${IN_APP === 'line' ? '按下面的按鈕，用手機的瀏覽器打開這一頁' : '複製連結，到手機的瀏覽器貼上打開'}，就可以按 Google 登入。Google 在大陸連不到。`; $('#setup-copy').textContent = IN_APP === 'line' ? '用瀏覽器打開' : '複製連結'; }
  $('#setup-account').value = who.account; hidePassword('setup-password'); setupFor('invite'); if ($('#account-dialog').open) $('#account-dialog').close(); $('#setup-dialog').showModal();
  googleButton($('#setup-google'), $('#setup-error'), async proof => { const stay = $('#setup-stay').checked; ownerIn(await desk('setup', {token: state.invite, ...proof, stay}, ''), stay); state.invite = ''; toast(`設定好了，歡迎${state.owner.name}`); openPassword(); });
}
// 同一個視窗兩種用途：打開設定連結（invite），或登入後再加一組帳號密碼（add）
function setupFor(use) { const add = use === 'add'; state.adding = add; $('#setup-google').hidden = add || !GOOGLE_ID || !!IN_APP; $('#setup-outside').hidden = add || !GOOGLE_ID || !IN_APP; $('#setup-stay-line').hidden = add; $('#setup-later').hidden = !add; $('#setup-submit').textContent = add ? '設定' : '完成並登入'; }
function openPassword() {
  $('#setup-title').textContent = '再設一組帳號密碼'; $('#setup-hello').textContent = 'Google 在大陸連不到。先設好一組帳號密碼，在大陸換手機或重新登入時就能用。';
  complain($('#setup-warn'), ''); complain($('#setup-error'), ''); $('#setup-account').value = ''; hidePassword('setup-password'); setupFor('add');
  if ($('#account-dialog').open) $('#account-dialog').close(); if (!$('#setup-dialog').open) $('#setup-dialog').showModal();
}
$('#setup-form').addEventListener('submit', async event => {
  event.preventDefault(); const account = $('#setup-account').value.trim(), password = $('#setup-password').value, stay = $('#setup-stay').checked, error = $('#setup-error');
  if (!account || !password) { complain(error, account ? '請輸入密碼。' : '請輸入帳號。'); $(account ? '#setup-password' : '#setup-account').focus(); return; }
  complain(error, '');
  try {
    if (state.adding) { addedWay(await busy($('#setup-submit'), '設定中⋯', () => desk('add', {account, password}))); hidePassword('setup-password'); $('#setup-dialog').close(); toast('設定好了，在大陸也能用帳號密碼登入'); return; }
    ownerIn(await busy($('#setup-submit'), '設定中⋯', () => desk('setup', {token: state.invite, account, password, stay}, '')), stay); state.invite = ''; hidePassword('setup-password'); $('#setup-dialog').close(); toast(`設定好了，歡迎${state.owner.name}`);
  } catch (err) { complain(error, err.message); if (['bad_account', 'account_taken'].includes(err.code)) $('#setup-account').focus(); else if (err.code === 'weak_password') $('#setup-password').focus(); }
});
for (const [from, to] of [['#owner-account', '#owner-password'], ['#setup-account', '#setup-password']]) $(from).addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); $(to).focus(); } });

/* ---------- 網站管理者：新增、重設、移除業主 ---------- */
const deskAdmin = body => staff('admin', body);
// 登入期限、設定連結的期限，最長一年（跟 cloudflare/owner-desk.js 的 TERMS 一致）
const TERMS = {7: '7 天', 30: '30 天', 90: '90 天', 180: '半年', 365: '一年'}, termOptions = now => Object.entries(TERMS).map(([n, text]) => `<option value="${n}"${+n === now ? ' selected' : ''}>${text}</option>`).join('');
// 給業主的網址用備用入口：台灣、大陸都打得開。還沒開通或暫時連不上，就用官網上的
let ownerPage = '';
async function findOwnerPage() {
  if (!ENTRANCE_PAGE) return; const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 6000);
  try { ownerPage = (await fetch(ENTRANCE_PAGE, {method: 'HEAD', cache: 'no-store', signal: stop.signal})).ok ? ENTRANCE_PAGE : ''; } catch { ownerPage = ''; } finally { clearTimeout(timer); }
}
const inviteUrl = token => `${ownerPage || adminUrl()}?openExternalBrowser=1#invite=${token}`;      // LINE 看到這個參數會用手機的瀏覽器打開
function renderOwners(info, {error = '', invite = null} = {}) {
  const box = $('#owners-body'); if (!info) { box.innerHTML = error ? `<p class="form-error" role="alert">${esc(error)}</p><button type="button" class="btn quiet wide" data-owner="reload">再試一次</button>` : '<p class="fine">讀取中⋯</p>'; return; }
  state.owners = info; const {link, owners} = info, down = link && !link.ok;
  const row = o => {
    const facts = o.ready ? [o.google ? `Google ${esc(o.google)}` : '', o.account ? `帳號 ${esc(o.account)}` : '', o.lastLogin ? `${day(o.lastLogin)} 登入過` : '', o.lastPublish ? `${day(o.lastPublish)} 更新過官網` : '還沒更新過官網', o.inviteUntil > Date.now() ? '已產生重設連結' : ''] : [o.inviteUntil > Date.now() ? `還沒設定，連結到 ${day(o.inviteUntil)} 有效` : '還沒設定，連結過期了'];
    return `<li><div><b>${esc(o.name)}</b><small>${facts.filter(Boolean).join('，')}</small><label class="term">登入期限<select data-owner-term="${esc(o.id)}">${termOptions(o.term || 365)}</select></label></div><button type="button" class="link" data-owner="reset" data-id="${esc(o.id)}">${o.ready ? '重設登入' : '重傳連結'}</button><button type="button" class="link warn" data-owner="remove" data-id="${esc(o.id)}">移除</button></li>`;
  };
  box.innerHTML = `${error ? `<p class="form-error" role="alert">${esc(error)}</p>` : ''}
    ${invite ? `<section class="invite-card" id="invite-card"><h3>把這條連結傳給${esc(invite.name)}</h3><p class="fine">${esc(invite.name)}點開後，${GOOGLE_ID ? '按 Google 登入，或自己設定帳號密碼就可以' : '自己設定帳號和密碼就能登入'}。${GOOGLE_ID ? '微信裡不能用 Google，直接設帳號密碼。' : ''}連結只能用一次，你不會看到密碼。${ownerPage ? '台灣、大陸都打得開。' : ''}</p><label class="term">連結期限<select id="invite-days">${termOptions(invite.days || 7)}</select></label><div class="qr" id="invite-qr" aria-hidden="true"></div><div class="btns">${navigator.share ? '<button type="button" class="btn" data-owner="share">傳給業主</button>' : ''}<button type="button" class="btn${navigator.share ? ' quiet' : ''}" data-owner="copy">複製連結</button></div></section>` : ''}
    ${down ? '<div class="notice"><p>更新官網用的 GitHub 連線斷了，業主暫時不能更新官網。</p><div class="btns"><button type="button" class="btn" data-owner="relink">重新連結</button></div></div>' : ''}
    ${owners.length ? `<ul class="owner-list">${owners.map(row).join('')}</ul>` : ''}
    ${ownerPage && owners.some(o => o.ready) ? `<p class="fine owner-page">業主平常的登入網址，台灣、大陸都打得開：<br><button type="button" class="link" data-owner="page">${esc(LOGIN_CONFIG.entrance.replace('https://', ''))}</button></p>` : ''}
    <form id="owner-add" novalidate><label class="field"><span>${owners.length ? '再新增一位，怎麼稱呼' : '怎麼稱呼業主'}</span><input type="text" id="owner-name" maxlength="20" placeholder="例如 王小姐" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done"></label><label class="field"><span>登入期限，到期才要重新登入</span><select id="owner-term">${termOptions(365)}</select></label><button type="submit" class="btn wide${invite ? ' quiet' : ''}" id="owner-create">產生設定連結</button></form>
    <p class="fine">業主可以做豆單、看豆單紀錄，並把豆單更新到官網；改不到網站的程式和公司資料，也看不到你的 GitHub。${link ? '' : '第一次會先到 GitHub 確認是你本人，之後就不用了。'}</p>
    ${link ? `<p class="fine">更新官網時用 @${esc(link.login)} 的 GitHub 連線寫入。<button type="button" class="link" data-owner="unlink">停用業主更新官網</button></p>` : ''}`;
  if (invite) drawQr(inviteUrl(invite.token));
}
async function drawQr(text) {
  try {
    const {default: qrcode} = await import('./vendor/qrcode.js?v=20270101b'), code = qrcode(0, 'M'), box = $('#invite-qr'); code.addData(text); code.make(); if (!box) return;
    const n = code.getModuleCount(); let d = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (code.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    box.innerHTML = `<svg viewBox="-3 -3 ${n + 6} ${n + 6}" shape-rendering="crispEdges"><path d="M-3-3h${n + 6}v${n + 6}h-${n + 6}z" fill="#fff"/><path d="${d}" fill="#2d2520"/></svg><p class="fine">在旁邊的話，也可以用業主的手機掃描。</p>`;
  } catch { /* 沒有 QR Code 也能傳連結 */ }
}
async function openOwners() {
  if (!$('#owners-dialog').open) $('#owners-dialog').showModal(); state.sharing = null; renderOwners(null);
  try { const [info] = await Promise.all([deskAdmin({action: 'list'}), findOwnerPage()]); renderOwners(info); } catch (err) { renderOwners(null, {error: err.message}); }
}
function showInvite(info) { state.sharing = info.invite; renderOwners(info, {invite: info.invite}); $('#invite-card').scrollIntoView({block: 'start'}); }
// 從 GitHub 回來：存好連線，接著做原本要做的事
async function finishLink() {
  const {code, name, id, term} = state.linking; state.linking = null; if (!state.user) return;
  $('#owners-dialog').showModal(); renderOwners(null);
  try {
    let [info] = await Promise.all([deskAdmin({action: 'link', code, redirect_uri: adminUrl()}), findOwnerPage()]);
    if (name || id) { info = await deskAdmin(id ? {action: 'reset', id} : {action: 'invite', name, term}); showInvite(info); return; }
    renderOwners(info); toast('已重新連結，業主可以更新官網了');
  } catch (err) { const info = await deskAdmin({action: 'list'}).catch(() => null); renderOwners(info, {error: err.message}); if (name && info) $('#owner-name').value = name; }
}
$('#owners-body').addEventListener('submit', async event => {
  event.preventDefault(); const name = $('#owner-name').value.trim(), term = +$('#owner-term').value; if (!name) { $('#owner-name').focus(); return; }
  if (!state.owners.link) { await busy($('#owner-create'), '前往 GitHub⋯', () => startLogin({link: {name, term}})); return; }
  try { showInvite(await busy($('#owner-create'), '產生中⋯', () => deskAdmin({action: 'invite', name, term}))); }
  catch (err) { renderOwners(state.owners, {error: err.message, invite: state.sharing}); const input = $('#owner-name'); if (input) input.value = name; }
});
// 改期限：登入期限（每位業主），或剛產生的設定連結
$('#owners-body').addEventListener('change', async event => {
  const el = event.target, id = el.dataset.ownerTerm, invite = state.sharing, value = +el.value; if (!id && el.id !== 'invite-days') return; el.disabled = true;
  try { const info = await deskAdmin(id ? {action: 'term', id, term: value} : {action: 'extend', id: invite.id, days: value}); if (!id) state.sharing = {...invite, days: value}; renderOwners(info, {invite: state.sharing}); toast(id ? `登入期限改成${TERMS[value]}` : `連結期限改成${TERMS[value]}`); }
  catch (err) { renderOwners(state.owners, {error: err.message, invite}); }
});
async function ownerAction(action, id, button) {
  const who = ((state.owners && state.owners.owners) || []).find(o => o.id === id), invite = state.sharing;
  if (action === 'reload') { openOwners(); return; } if (action === 'relink') { startLogin({link: {}}); return; }
  if (action === 'page') { if (await copyText(LOGIN_CONFIG.entrance)) toast('登入網址已複製'); else prompt('業主的登入網址', LOGIN_CONFIG.entrance); return; }
  if (action === 'share' || action === 'copy') {
    const url = inviteUrl(invite.token), text = `${invite.name}你好，這是 DURAS 官網後台的設定連結。點開後${GOOGLE_ID ? '按 Google 登入，或設定自己的帳號密碼' : '設定自己的帳號和密碼'}，就能做豆單，並把豆單更新到官網（${TERMS[invite.days || 7]}內有效，只能用一次）：\n${url}`;
    if (action === 'share') try { await navigator.share({text}); return; } catch (err) { if (err.name === 'AbortError') return; }
    if (await copyText(action === 'share' ? text : url)) toast('連結已複製，貼給業主就可以'); else prompt('複製這條連結傳給業主', url);
    return;
  }
  if (action === 'remove' && !confirm(`移除「${who.name}」？移除後就不能登入，正在使用的裝置也會登出。已經更新到官網的內容和豆單紀錄不受影響。`)) return;
  if (action === 'reset' && who.ready && !confirm(`產生「${who.name}」的重設連結？重新設定之前，原本的登入方式還能用；設定後就失效。`)) return;
  if (action === 'unlink' && !confirm('停用後，業主仍可登入做豆單，但不能更新官網。之後重新連結就能恢復。確定停用？')) return;
  try { const info = await busy(button, '處理中⋯', () => deskAdmin({action, id})); if (info.invite) showInvite(info); else { state.sharing = null; renderOwners(info); toast(action === 'remove' ? `已移除「${who.name}」` : '已停用業主更新官網'); } }
  catch (err) { renderOwners(state.owners, {error: err.message, invite}); }
}

/* ---------- 操作 ---------- */
function loginFromForm() {
  const typed = $('#login-account').value.trim(), account = cleanAccount(typed), error = $('#account-error');
  if (typed && !account) { complain(error, '帳號名稱只會有英文、數字和「-」，也可以填註冊的 Email。'); $('#login-account').focus(); return; }
  setAccount(account); startLogin();
}
// 在 App 裡改用手機的瀏覽器：LINE 可以直接叫出來，其他的只能複製網址。invite：還沒用的設定連結，一起帶過去
export async function openOutside(invite = '') {
  const url = adminUrl() + (invite || IN_APP === 'line' ? '?openExternalBrowser=1' : '') + (invite ? '#invite=' + invite : ''); if (IN_APP === 'line') { location.href = url; return; }
  if (await copyText(url)) toast(`${invite ? '連結' : '網址'}已複製，到手機的瀏覽器貼上打開`); else prompt('複製這條網址，到手機的瀏覽器貼上打開', url);
}
const ACT = {
  'account-button': () => openAccount(), 'login-pick': () => startLogin({pick: true}), 'login-switch': () => startLogin({pick: true}), 'manage-owners': () => { $('#account-dialog').close(); openOwners(); }, 'add-password': () => openPassword(), 'open-outside': () => openOutside(), 'setup-copy': () => openOutside(state.invite),
  'sign-out': () => { signOut(); toast('已登出'); }, 'show-token': () => { state.showTokenForm = true; renderAccount(); $('#token-input').focus(); }
};
document.addEventListener('click', event => {
  const el = event.target.closest('button'); if (!el || el.disabled) return;
  if (el.hasAttribute('data-close')) { el.closest('dialog').close(); return; } if (el.hasAttribute('data-login')) { loginFromForm(); return; } if (el.dataset.owner) { ownerAction(el.dataset.owner, el.dataset.id, el); return; }
  if (el.dataset.peek) { const input = $('#' + el.dataset.peek), show = input.type === 'password'; input.type = show ? 'text' : 'password'; el.setAttribute('aria-pressed', String(show)); el.textContent = show ? '隱藏' : '顯示'; return; }
  if (Object.hasOwn(ACT, el.id)) ACT[el.id]();
});
// 點視窗外面就關掉；沒有登入就關掉視窗，等著要做的事也取消
document.addEventListener('click', event => { const d = event.target; if (d.tagName !== 'DIALOG' || !d.classList.contains('win') || d.hasAttribute('data-busy')) return; const r = d.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) d.close(); });
$('#account-dialog').addEventListener('close', () => { if (!signedIn()) waiting = null; });
$('#login-account').addEventListener('input', () => { $('#account-error').hidden = true; renderLoginButton(); });
$('#login-account').addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); loginFromForm(); } });
$('#token-form').addEventListener('submit', async event => {
  event.preventDefault(); const token = $('#token-input').value.trim(), error = $('#token-error'); if (!token) return; error.hidden = true;
  try {
    await busy($('#token-submit'), '連結中⋯', () => connect(token, $('#remember-token').checked)); $('#token-input').value = ''; renderAccount();
    if (state.canPush === false) { complain(error, '已連線，但這個帳號沒有官網的寫入權限，不能更新官網。'); return; }
    const next = waiting; $('#account-dialog').close(); toast(`已連結 GitHub：@${state.user}`); waiting = next; resume();
  } catch (err) { Object.assign(state, {token: '', user: '', login: null}); complain(error, err.message); renderAccount(); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.login && (state.unsure || dueSoon(state.login))) checkLogin(); });
window.addEventListener('online', () => { if (state.login && state.unsure) checkLogin(); });
// 手機鍵盤打開時，把視窗縮到鍵盤上方，標題與按鈕都看得到
const vv = window.visualViewport;
if (vv) {
  const fit = () => {
    if (vv.scale > 1.05) return; const open = innerHeight - vv.height > 120, root = document.documentElement;                     // 放大畫面時不動
    if (open) { root.style.setProperty('--vvh', Math.round(vv.height) + 'px'); root.style.setProperty('--vvt', Math.round(vv.offsetTop) + 'px'); } else { root.style.removeProperty('--vvh'); root.style.removeProperty('--vvt'); }
  };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
}

/* ---------- 啟動 ---------- */
// resumes：登入前想做的事（whenSignedIn 的 key → 要執行的），用 GitHub 登入離開頁面再回來時接著做
export async function startAccount(resumes = {}) {
  const invite = LOGIN_CONFIG ? (location.hash.match(/^#invite=([\w-]{43})$/) || [])[1] : '';
  if (invite || /openExternalBrowser/.test(location.search)) keepInvite(invite);
  if (AT_ENTRANCE) $('#home-link a').href = LOGIN_CONFIG.home;
  renderAccount(); const message = await handleLoginCallback(); renderAccount();
  if (LOGIN_CONFIG && (state.owner || invite || state.door === 'owner')) road.pick().catch(() => {});      // 先找好路，登入時才不用等
  if (state.owner) checkOwner();
  else if (state.token) checkLogin().then(bad => {
    if (state.linking) { finishLink(); return; } if (message !== '' || bad || !state.user) return;
    if (state.canPush === false) { openAccount(`@${state.user} 沒有這個網站的寫入權限，不能更新官網。請換別的帳號。`); return; }
    toast(`已登入：@${state.user}`); const next = resumes[state.next]; state.next = ''; if (next) next();
  });
  if (!state.owner && LOGIN_CONFIG && !invite && (AT_ENTRANCE || bye.get())) comeBack().catch(() => { /* 沒有網路 */ });
  if (invite) openSetup(invite); else if (message) openAccount(message);
}
