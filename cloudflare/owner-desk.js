// 業主帳號：讓沒有 GitHub 的業主，用 Google 帳號或自己的帳號密碼登入後台（豆單產生器），把豆單更新到官網。
// 豆單紀錄：後台做過的豆單都留一份在這裡，業主和網站管理者看到的是同一份。
// 做到一半的豆單：每個帳號各存各的，在微信、LINE、瀏覽器或別台裝置登入都能接著改。
//
// - 網站管理者（儲存庫擁有者，或有 admin 權限的 GitHub 帳號）在後台新增業主，得到一條只能用一次的設定連結。
//   業主打開連結，按 Google 登入，或自己設定帳號密碼；管理者看不到密碼。
// - 登入一次可以用多久由管理者決定，最長一年（term）。到期或管理者重設、移除後，要重新登入。
// - 發布時由這裡代寫 GitHub，用的是管理者授權給這支程式的連線。業主的瀏覽器拿不到 GitHub 權杖。
// - 每次發布都先檢查內容（owner-check.js）：只收商品資料、豆單的月份與免運條件、代烘費、商品照片、豆單 PDF 與官網頁面。
//
// 資料放在 Durable Object（wrangler deploy 會自動建立，不必在 Cloudflare 手動設定）：
//   link             代寫用的 GitHub 權杖，以 Client secret 衍生的金鑰加密
//   owner:<id>       業主：稱呼、帳號、密碼雜湊（PBKDF2＋鹽）、Google 帳號的代號與 Email、登入期限、設定連結的雜湊
//   session:<雜湊>   登入中的裝置。只存雜湊，拿到資料庫也無法冒用
//   strike:<誰>      猜錯密碼的次數（同一個網路、同一個帳號各算各的）
//   photo:<sha>      剛上傳、等著發布的照片；pdf:<sha> 是等著發布的豆單 PDF，pic:<sha> 是豆單的圖片
//   menu:<編號>      豆單紀錄的清單：名稱、哪一站、幾款、做成什麼、誰做的；thumb:<編號> 是縮圖
//   sheet:<編號>     那一份豆單本身：內容、版型、自己上傳的 Logo
//   work:<誰>:<哪一份> 做到一半的豆單：內容與版型。誰：業主是 o.<id>，用 GitHub 登入的是 g.<帳號>
//   file:<誰>:<編號>  裡面用到的圖：自己上傳的 Logo、要放上官網的照片；pack:<誰> 是這些圖的清單
//   line、line-menu、line-reply  連結的 LINE 官方帳號、掛在上面的圖文選單、自動回覆豆單圖片（line-desk.js）
//   lock             加密信封（box.js）用的一對鑰匙，第一次用到時產生
//
// 端點（POST、JSON；需要登入的帶 Authorization: Bearer <登入碼>）：
//   /owner/login     {account, password, stay}         → {token, name, account, google, password, until}
//   /owner/google    {credential, secret, stay}        → 同 login。credential 是 Google 的 ID 權杖，見 google-id.js
//   /owner/invite    {token}                           → {name, account, ready}
//   /owner/setup     {token, stay, account, password 或 credential, secret} → 同 login
//   /owner/me        登入中                            → {name, account, google, password, until}
//   /owner/add       登入中 {account, password 或 credential, secret} → 多加一種登入方式，回傳同 me
//   /owner/logout    登入中
//   /owner/back      只能經過 /box：用 cookie 找回登入 → 同 login，沒有就回 {}
//   /owner/read      登入中 {path, raw}                → 讀官網儲存庫（公開內容）
//   /owner/photo     登入中 {data, pic}                → {sha}。pic: true 是豆單的圖片，只收 1 MB 以內的 JPG
//   /owner/pdf       登入中 {data}                     → {sha} 豆單 PDF，只收豆單產生器做的
//   /owner/publish   登入中 {region, base, summary, catalog, pages, photos, remove, sheets, pics} → {sha}
//   /owner/menu      登入中，或 Bearer 為 GitHub 登入權杖 {action: list|get|put|mark|remove|restore, …} 豆單紀錄
//   /owner/work      跟 menu 一樣的人 {action: list|put|file|pack, …} 做到一半的豆單
//   /owner/line      跟 menu 一樣的人 {action: status|link|show|off|reply|unlink, …} LINE 官方帳號，見 line-desk.js
//   /owner/admin     Bearer 為 GitHub 登入權杖 {action: list|link|unlink|invite|reset|remove|term|extend, …}
//   /owner/ping      試試看連不連得到。經過 /box 而且帶著登入 cookie 時多回 kept: true，用來確認轉送的主機有把 cookie 送過來
//   /owner/key       → {key} 加密信封用的公鑰
//   /line/hook       LINE 送來的客人訊息，不用登入，看 LINE 的簽章（line-desk.js 的 hook）
//   /box             加密信封：裡面是上面任何一個，或 /token、/refresh
//
// cookie：後台從備用入口的網址打開時（render.yaml），登入碼另外存一份在 cookie（login、google、setup、me 帶 keep: true）。
// iPhone 的 Safari 連續 7 天沒打開網站，會清掉網頁自己存的資料，伺服器設定的 cookie 不會被清，登入才能保持到期限。

import {DurableObject} from 'cloudflare:workers';
import {exchange, signIn} from './github-token.js';
import {newLock, loadLock, openBox} from './box.js';
import {googleUser} from './google-id.js';
import {Refuse} from './refuse.js';
import {LineDesk} from './line-desk.js';
import {REGIONS, PAGES, PHOTO, PIC, SHEETS, checkCatalog, checkPage, isPhoto, isSheet} from './owner-check.js';

const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const VISIT = 12 * HOUR, ROUNDS = 100000;      // VISIT：沒勾選保持登入。ROUNDS：Workers 允許的上限
const TERMS = [7, 30, 90, 180, 365], days = (v, fallback) => TERMS.includes(v) ? v : fallback;      // 登入期限與設定連結期限可以選的天數，最長一年
const BODY_MAX = 7 * 1024 * 1024, HOOK_MAX = 2 * 1024 * 1024, PHOTO_MAX = 4 * 1024 * 1024, PIC_MAX = 1024 * 1024, OWNERS_MAX = 20, DEVICES_MAX = 10;
const MENUS_MAX = 2000, SHEET_MAX = 1.8 * 1024 * 1024, THUMB_MAX = 90000, MADE = ['png', 'pdf', 'print', 'draft'], WORK_MAX = 400 * 1024, FILES_MAX = 40;      // 資料庫一格最多 2 MB，豆單存成 UTF-8（直接存中文字串會佔兩倍）

const bytes = s => new TextEncoder().encode(s);
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const random = n => crypto.getRandomValues(new Uint8Array(n));
const ticket = () => b64(random(32)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const digest = async s => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(s))));
const same = (a, b) => { const x = bytes(a), y = bytes(b); return x.length === y.length && crypto.subtle.timingSafeEqual(x, y); };
async function stretch(password, salt) {
  const key = await crypto.subtle.importKey('raw', bytes(password), 'PBKDF2', false, ['deriveBits']);
  return b64(new Uint8Array(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: unb64(salt), iterations: ROUNDS}, key, 256)));
}
const NOBODY = b64(new Uint8Array(16)), COOKIE = '__Secure-duras';
const term = owner => days(owner.term, 365) * DAY;
const about = (owner, until) => ({name: owner.name, account: owner.account, google: owner.google ? owner.google.email : '', password: !!owner.hash, until});

// 帳號不分大小寫、全形半形；密碼把全形轉半形，手機輸入法打出來的才會一樣
const cleanAccount = v => { const s = typeof v === 'string' ? v.normalize('NFKC').trim().toLowerCase() : ''; return /^[\p{L}\p{N}][\p{L}\p{N}._@+-]{1,39}$/u.test(s) ? s : ''; };
const cleanPassword = v => typeof v === 'string' && v.length <= 200 ? v.normalize('NFKC') : '';
const cleanName = v => typeof v === 'string' ? v.normalize('NFC').replace(/[<>\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20) : '';
// 只有數字的密碼多半是電話或生日，官網上就查得到電話，所以要有英文字母
export function weakPassword(p, account = '') {
  if (p.length < 8) return 'short';
  if (!/\p{L}/u.test(p) || !/[\p{N}\p{P}\p{S}]/u.test(p)) return 'mix';
  const plain = p.toLowerCase();
  if (new Set(plain).size < 5 || /^(?:[a-z]{1,2}(?:12345678?9?0?|87654321)|(?:abc|qwe|asd|zxc|aaa)\d+|pass?word\W?\d*|qwerty\w*|1q2w3e4r\w*|iloveyou\W?\d*|duras\W?\d*)$/.test(plain)) return 'common';
  return account.length > 3 && plain.includes(account) && plain.length < account.length + 5 ? 'account' : '';
}

export class OwnerDesk extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.db = ctx.storage; this.renewing = null; this.bosses = new Map(); this.seen = new Set(); this.rush = {at: 0, n: 0}; this.aes = new Map();
    this.line = new LineDesk({db: this.db, env, seal: data => this.seal(data, 'duras-line-link'), unseal: sealed => this.unseal(sealed, 'duras-line-link')});
  }

  async fetch(request) {
    const path = new URL(request.url).pathname.replace(/\/+$/, ''), ip = request.headers.get('CF-Connecting-IP') || '';
    if (path === '/box') return this.box(request, ip); if (path === '/line/hook') return this.heard(request);
    let out;
    try {
      const input = parse(await new Blob(await take(request, limit(path))).text());
      out = await this.run(path, input, (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim(), ip);
    } catch (err) { out = failed(err); }
    return new Response(out.text ?? JSON.stringify(out.data), {status: out.status, headers: {'Content-Type': out.type || 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'}});
  }
  // LINE 送來的客人訊息。LINE 只看狀態碼，不用回內容
  async heard(request) {
    let status = 200; try { await this.line.hook(new Uint8Array(await new Blob(await take(request, HOOK_MAX)).arrayBuffer()), request.headers.get('X-Line-Signature') || ''); } catch (err) { status = failed(err).status; }
    return new Response(null, {status});
  }
  // 回傳 {status, data} 或 {status, text, type}；cookie: [登入碼, 期限] 只有經過 /box 時才會設定
  async run(url, input, bearer, ip, passed = '', kept = '') {
    const ok = data => ({status: 200, data}), path = url.replace(/^\/owner\//, ''), stay = input.stay !== false;
    const signed = data => ({status: 200, data, ...(input.keep === true && stay ? {cookie: [data.token || bearer, data.until]} : {})});
    if (path === 'ping') return ok({ok: true, ...(kept ? {kept: true} : {})});
    if (path === 'key') return ok({key: (await this.lock()).pub});
    if (path === 'login') return signed(await this.login(input, ip, passed));
    if (path === 'google') return signed(await this.viaGoogle(input));
    if (path === 'invite') { const o = await this.invited(input.token); return ok({name: o.name, account: o.account || '', ready: !!(o.hash || o.google)}); }
    if (path === 'setup') return signed(await this.setup(input));
    if (path === 'back' && passed) { const me = kept && await this.who(kept).catch(() => null); return me ? ok({token: kept, ...about(me.owner, me.until)}) : {status: 200, data: {}, cookie: ['', 0]}; }
    if (path === 'admin') return ok(await this.admin(input, bearer));
    if (path === 'menu') return ok(await this.menus(input, (await this.staff(bearer)).name));
    if (path === 'work') return ok(await this.work(input, (await this.staff(bearer)).who));
    if (path === 'line') return ok(await this.line.run(input, (await this.staff(bearer)).name));
    const me = await this.who(bearer);
    if (path === 'me') return me.stay ? signed(about(me.owner, me.until)) : ok(about(me.owner, me.until));
    if (path === 'add') return ok(about(await this.add(input, me.owner.id), me.until));
    if (path === 'logout') { await this.db.delete(me.key); return {status: 200, data: {}, cookie: ['', 0]}; }
    if (path === 'read') return this.read(input);
    if (path === 'photo') return ok(await this.photo(input));
    if (path === 'pdf') return ok(await this.pdf(input));
    if (path === 'publish') return ok(await this.publish(input, me.owner));
    throw new Refuse(404, 'not_found');
  }

  /* ---------- 加密信封（大陸的入口） ---------- */
  lock() {
    if (!this.opening) this.opening = (async () => {
      let saved = await this.db.get('lock');
      if (!saved) { saved = await newLock(); await this.db.put('lock', saved); }
      return loadLock(saved);
    })().catch(err => { this.opening = null; throw err; });
    return this.opening;
  }
  async box(request, ip) {
    let box;
    try {
      box = await openBox(new Uint8Array(await new Blob(await take(request, BODY_MAX + 4096)).arrayBuffer()), await this.lock());
      if (this.seen.has(box.id)) throw new Refuse(409, 'seen');               // 同一包不收兩次
      if (this.seen.size >= 5000) this.seen.clear();
      this.seen.add(box.id);
    } catch (err) { return Response.json({error: err instanceof Refuse ? err.code : 'bad_box'}, {status: err instanceof Refuse ? err.status : 400, headers: {'Cache-Control': 'no-store'}}); }
    let out; const kept = (new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{43})(?:;|$)`).exec(request.headers.get('Cookie') || '') || [])[1] || '';
    try {
      const {path, token, body} = box.message || {}, url = typeof path === 'string' ? path : '';
      if (!body || typeof body !== 'object' || JSON.stringify(body).length > limit(url)) throw new Refuse(400, 'bad_request');
      if (url === '/token' || url === '/refresh') { const {status, ...data} = await signIn(this.env, url, body); out = {status, data}; }
      else if (url.startsWith('/owner/')) out = await this.run(url, body, typeof token === 'string' ? token : '', ip, 'box ' + (request.headers.get('X-Forwarded-For') || ''), kept);
      else throw new Refuse(404, 'not_found');
    } catch (err) { out = failed(err); }
    const headers = new Headers({'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'});
    if (out.cookie) headers.set('Set-Cookie', `${COOKIE}=${out.cookie[0]}; Path=/box; Max-Age=${Math.max(0, Math.floor((out.cookie[1] - Date.now()) / SECOND))}; Secure; HttpOnly; SameSite=Strict`);
    return new Response(await box.reply(JSON.stringify({status: out.status, text: out.text ?? JSON.stringify(out.data)})), {headers});
  }

  /* ---------- 業主登入 ---------- */
  async owners() { return [...(await this.db.list({prefix: 'owner:'})).values()].sort((a, b) => a.at - b.at); }
  save(owner) { return this.db.put('owner:' + owner.id, owner); }

  // 先記一次再核對密碼，同時送很多個也躲不掉；猜對了才清掉。超過次數後，每次要等的時間加倍，最多等 cap
  async attempt(key, free, cap) {
    const now = Date.now(), old = await this.db.get('strike:' + key), s = old && now - old.at < DAY ? old : {n: 0, until: 0};
    if (s.until > now) throw new Refuse(429, 'slow_down', {wait: Math.ceil((s.until - now) / SECOND)});
    s.n++; s.at = now; s.until = s.n >= free ? now + Math.min(cap, 30 * SECOND * 2 ** Math.min(10, s.n - free)) : 0;
    await this.db.put('strike:' + key, s);
  }
  // 不分來源，全部加起來每分鐘最多 60 次
  calm() { const now = Date.now(); if (now - this.rush.at > MINUTE) this.rush = {at: now, n: 0}; if (++this.rush.n > 60) throw new Refuse(429, 'slow_down', {wait: 60}); }
  // passed：從加密信封來的。這時看到的 IP 是轉送的主機，大家共用，所以改用「它回報的來源＋帳號」分開算，免得業主互相影響；
  // 來源可以假造，因此另外限制全部加起來每分鐘的次數。真正擋住亂猜的是下面每個帳號的次數
  async login({account, password, stay}, ip, passed) {
    const name = cleanAccount(account), word = cleanPassword(password), net = passed ? `${ip} ${passed} ${name}` : ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip;      // IPv6 同一戶會換號碼，只看前半
    if (passed) this.calm();
    const owner = name ? (await this.owners()).find(o => o.account === name && o.hash) : null, here = 'ip:' + (await digest(net)).slice(0, 16), all = 'to:' + (owner ? owner.id : 'nobody');
    await this.attempt(here, 6, HOUR); await this.attempt(all, 40, 5 * MINUTE);      // 帳號被別人亂猜時，業主自己最多等 5 分鐘
    const hash = await stretch(word, owner ? owner.salt : NOBODY);          // 沒有這個帳號也算一次，看不出帳號存不存在
    if (!owner || !same(hash, owner.hash)) throw new Refuse(401, 'wrong_login');
    await this.db.delete(['strike:' + here, 'strike:' + all]);
    return this.open(owner.id, stay);
  }
  async open(id, stay) {
    const owner = await this.db.get('owner:' + id); if (!owner) throw new Refuse(401, 'signed_out');
    const token = ticket(), key = 'session:' + await digest(token), now = Date.now(), until = now + (stay === false ? VISIT : term(owner));
    const mine = [...await this.db.list({prefix: 'session:'})].filter(([, s]) => s.owner === id).sort((a, b) => b[1].at - a[1].at), old = mine.slice(DEVICES_MAX - 1).map(([k]) => k);
    if (old.length) await this.db.delete(old);
    await this.db.put(key, {owner: id, at: now, until, stay: stay !== false});
    await this.save({...owner, lastLogin: now});
    return {token, ...about(owner, until)};
  }
  async who(token) {
    const key = token ? 'session:' + await digest(token) : '', s = key && await this.db.get(key), owner = s ? await this.db.get('owner:' + s.owner) : null;
    const until = owner && s.stay ? s.at + term(owner) : s ? s.until : 0;                   // 從登入那天算起；管理者改了期限，已經登入的裝置也跟著改
    if (!owner || until <= Date.now()) throw new Refuse(401, 'signed_out');
    if (until !== s.until) await this.db.put(key, {...s, until});
    return {key, owner, until, stay: !!s.stay};
  }
  async kick(id) { const keys = [...await this.db.list({prefix: 'session:'})].filter(([, s]) => s.owner === id).map(([k]) => k); if (keys.length) await this.db.delete(keys); }

  /* ---------- 設定連結 ---------- */
  async invited(token) {
    const hash = typeof token === 'string' && token.length === 43 ? await digest(token) : '', now = Date.now();
    const owner = hash ? (await this.owners()).find(o => o.invite && o.invite.hash === hash && o.invite.until > now) : null;
    if (!owner) throw new Refuse(410, 'invite_used');
    return owner;
  }
  // 重新設定時，舊的登入和原本的登入方式全部失效，也解除猜錯太多次的限制
  async setup(input) {
    await this.invited(input.token);
    const how = await this.way(input), owner = await this.invited(input.token); await this.free(how, owner.id);
    await this.kick(owner.id); await this.db.delete('strike:to:' + owner.id);
    await this.save({...owner, account: '', salt: '', hash: '', google: null, ...how, invite: null, since: owner.since || Date.now()});
    return this.open(owner.id, input.stay);
  }
  // 登入中再加一種登入方式。已經有的不能在這裡換，要請管理者重設，免得撿到手機的人把帳號換成自己的
  async add(input, id) {
    const how = await this.way(input), owner = await this.db.get('owner:' + id); if (!owner) throw new Refuse(401, 'signed_out');
    if (how.google ? owner.google : owner.hash) throw new Refuse(409, 'has_it');
    await this.free(how, id); const next = {...owner, ...how}; await this.save(next); return next;
  }
  // 登入方式：Google 帳號，或帳號密碼
  async way({account, password, credential, secret}) {
    if (credential !== undefined) return {google: await this.google(credential, secret)};
    const name = cleanAccount(account), word = cleanPassword(password); if (!name) throw new Refuse(400, 'bad_account');
    const weak = weakPassword(word, name); if (weak) throw new Refuse(400, 'weak_password', {why: weak});
    const salt = b64(random(16)); return {account: name, salt, hash: await stretch(word, salt)};
  }
  async free({account, google}, id) {
    const others = (await this.owners()).filter(o => o.id !== id);
    if (google && others.some(o => o.google && o.google.sub === google.sub)) throw new Refuse(409, 'google_taken');
    if (account && others.some(o => o.account === account)) throw new Refuse(409, 'account_taken');
  }

  /* ---------- 用 Google 登入 ---------- */
  async google(credential, secret) {
    if (!this.env.GOOGLE_CLIENT_ID) throw new Refuse(400, 'google_off'); this.calm();
    let user; try { user = await googleUser(this.env, credential, secret); } catch (err) { console.error(err && err.message); throw new Refuse(502, 'google_unavailable'); }
    if (!user) throw new Refuse(401, 'bad_google');
    return user;
  }
  async viaGoogle({credential, secret, stay}) {
    const user = await this.google(credential, secret), owner = (await this.owners()).find(o => o.google && o.google.sub === user.sub);
    if (!owner) throw new Refuse(403, 'google_unknown', {email: user.email});
    if (owner.google.email !== user.email) await this.save({...owner, google: user});
    return this.open(owner.id, stay);
  }

  /* ---------- 網站管理者 ---------- */
  // 確認權杖是發給這個後台的（不是別的網站拿來的），而且是儲存庫的擁有者或有 admin 權限；push 為 true 時，有寫入權限就可以
  async boss(token, push = false) {
    const key = token ? await digest(token) : '', known = this.bosses.get(key); if (known && known.until > Date.now() && (push || known.admin)) return known.login;
    if (!token) throw new Refuse(401, 'admin_only');
    const {GITHUB_CLIENT_ID: id, GITHUB_CLIENT_SECRET: secret, GITHUB_REPO: repo} = this.env;
    const [seen, home] = await Promise.all([
      call(`/applications/${id}/token`, {method: 'POST', auth: 'Basic ' + btoa(`${id}:${secret}`), body: {access_token: token}}),
      call(`/repos/${repo}`, {auth: 'Bearer ' + token})
    ]);
    if (seen.status >= 500 || home.status >= 500) throw new Refuse(502, 'github_unavailable');
    const info = seen.ok ? await seen.json() : null, about = home.ok ? await home.json() : null, login = info && info.user && info.user.login;
    if (!login) throw new Refuse(401, 'admin_only', {why: 'token', status: seen.status});
    const can = (about && about.permissions) || {}, admin = !!about && (login.toLowerCase() === repo.split('/')[0].toLowerCase() || !!can.admin);
    if (!admin && !(push && can.push)) throw new Refuse(403, 'admin_only', {why: 'repo'});
    if (this.bosses.size > 20) this.bosses.clear(); this.bosses.set(key, {login, admin, until: Date.now() + 5 * MINUTE});
    return login;
  }
  // 後台的使用者：業主，或用 GitHub 登入、可以寫入官網的人。name 是顯示用的稱呼，who 用來分開存各人做到一半的豆單
  async staff(token) {
    if (/^gh[a-z]_\w+$/.test(token)) { const login = await this.boss(token, true); return {name: '@' + login, who: 'g.' + login.toLowerCase()}; }
    const {owner} = await this.who(token); return {name: owner.name, who: 'o.' + owner.id};
  }
  async admin(input, bearer) {
    const boss = await this.boss(bearer), owner = typeof input.id === 'string' ? await this.db.get('owner:' + input.id) : null; let invite;
    const welcome = async o => { const token = ticket(), until = Date.now() + 7 * DAY; await this.save({...o, invite: {hash: await digest(token), until}}); invite = {token, until, id: o.id, name: o.name}; };
    switch (input.action) {
      case 'list': break;
      case 'link': await this.link(input, boss); break;
      case 'unlink': await this.unlink(); break;
      case 'invite': {
        const name = cleanName(input.name); if (!name) throw new Refuse(400, 'bad_name');
        if (!await this.db.get('link')) throw new Refuse(409, 'not_linked');
        if ((await this.owners()).length >= OWNERS_MAX) throw new Refuse(409, 'too_many');
        await welcome({id: ticket().slice(0, 12), name, account: '', term: days(input.term, 365), at: Date.now()}); break;
      }
      case 'reset': if (!owner) throw new Refuse(404, 'no_owner'); await welcome(owner); break;
      case 'extend': {                                                              // 設定連結可以用多久
        if (!owner || !owner.invite) throw new Refuse(404, 'no_owner'); if (!TERMS.includes(input.days)) throw new Refuse(400, 'bad_request');
        await this.save({...owner, invite: {...owner.invite, until: Date.now() + input.days * DAY}}); break;
      }
      case 'term': {                                                                // 登入一次可以用多久，已經登入的裝置一起改
        if (!owner) throw new Refuse(404, 'no_owner'); if (!TERMS.includes(input.term)) throw new Refuse(400, 'bad_request');
        await this.save({...owner, term: input.term});
        for (const [k, s] of await this.db.list({prefix: 'session:'})) if (s.owner === owner.id && s.stay) await this.db.put(k, {...s, until: s.at + input.term * DAY});
        break;
      }
      case 'remove': if (!owner) throw new Refuse(404, 'no_owner'); await this.db.delete('owner:' + owner.id); await this.kick(owner.id); await this.forget('o.' + owner.id); break;
      default: throw new Refuse(400, 'bad_request');
    }
    const link = await this.db.get('link');
    return {
      link: link ? {login: link.login, at: link.at, ok: !link.broken} : null, invite,
      owners: (await this.owners()).map(o => ({id: o.id, name: o.name, account: o.account, google: o.google ? o.google.email : '', ready: !!(o.hash || o.google), term: days(o.term, 365), at: o.at, inviteUntil: o.invite ? o.invite.until : 0, lastLogin: o.lastLogin || 0, lastPublish: o.lastPublish || 0}))
    };
  }

  /* ---------- 代寫用的 GitHub 連線 ---------- */
  // 存進資料庫前先加密。use：GitHub 的連線和 LINE 的連線各用各的金鑰
  sealKey(use) {
    if (!this.aes.has(use)) this.aes.set(use, crypto.subtle.importKey('raw', bytes(this.env.GITHUB_CLIENT_SECRET), 'HKDF', false, ['deriveKey'])
      .then(k => crypto.subtle.deriveKey({name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: bytes(use)}, k, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt'])));
    return this.aes.get(use);
  }
  async seal(data, use = 'duras-owner-link') { const iv = random(12); return {iv: b64(iv), box: b64(new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await this.sealKey(use), bytes(JSON.stringify(data)))))}; }
  async unseal({iv, box}, use = 'duras-owner-link') { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64(iv)}, await this.sealKey(use), unb64(box)))); }
  async store(login, at, got) {
    const now = Date.now(), data = {access: got.access_token, until: got.expires_in ? now + got.expires_in * SECOND : 0, refresh: got.refresh_token || ''};
    await this.db.put('link', {login, at, renewed: now, ...await this.seal(data)}); await this.db.sync();
    return data.access;
  }
  async link({code, redirect_uri}, boss) {
    if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(code)) throw new Refuse(400, 'bad_request');
    const got = await exchange(this.env, {code, ...(typeof redirect_uri === 'string' ? {redirect_uri} : {})}); if (got.error) throw new Refuse(got.status, got.error);
    const auth = 'Bearer ' + got.access_token, [me, repo] = await Promise.all([call('/user', {auth}), call('/repos/' + this.env.GITHUB_REPO, {auth})].map(async r => (r = await r).ok ? r.json() : null));
    if (!me || !repo) throw new Refuse(502, 'github_unavailable');
    if (me.login !== boss) throw new Refuse(403, 'other_account', {login: me.login});
    if (!repo.permissions || !repo.permissions.push) throw new Refuse(403, 'no_push');
    // 先試寫一小段沒有掛在任何版本上的內容（官網看不到）。GitHub App 沒裝好的話，現在就知道，不會等業主發布才發現
    const trial = await call(`/repos/${this.env.GITHUB_REPO}/git/blobs`, {method: 'POST', auth, body: {content: 'DURAS', encoding: 'utf-8'}});
    if (!trial.ok) throw trial.status >= 500 ? new Refuse(502, 'github_unavailable') : new Refuse(403, 'github_refused', {status: trial.status});
    await this.unlink(); await this.store(me.login, Date.now(), got);
  }
  async unlink() {
    const old = await this.db.get('link'); if (!old) return;
    await this.db.delete('link');
    try { const {access} = await this.unseal(old), {GITHUB_CLIENT_ID: id, GITHUB_CLIENT_SECRET: secret} = this.env; await call(`/applications/${id}/token`, {method: 'DELETE', auth: 'Basic ' + btoa(`${id}:${secret}`), body: {access_token: access}}); } catch { /* 刪不掉也沒關係，權杖 8 小時就到期 */ }
  }
  // 快到期就先換新。GitHub 的續期碼只能用一次，所以同一時間只換一次
  renew() {
    if (!this.renewing) this.renewing = (async () => {
      const link = await this.db.get('link'); if (!link) throw new Refuse(409, 'not_linked');
      const broke = async why => { await this.db.put('link', {...link, broken: why}); throw new Refuse(409, 'link_broken'); };
      let old; try { old = await this.unseal(link); } catch { return broke('sealed'); }
      if (!old.refresh) return broke('expired');
      const got = await exchange(this.env, {grant_type: 'refresh_token', refresh_token: old.refresh});
      if (got.error === 'bad_refresh_token') return broke(got.error);
      if (got.error) throw new Refuse(502, 'github_unavailable');
      return this.store(link.login, link.at, got);
    })().finally(() => { this.renewing = null; });
    return this.renewing;
  }
  async token() {
    if (this.renewing) return this.renewing;
    const link = await this.db.get('link'); if (!link) throw new Refuse(409, 'not_linked'); if (link.broken) throw new Refuse(409, 'link_broken');
    let t; try { t = await this.unseal(link); } catch { return this.renew(); }
    return t.until && Date.now() > t.until - 5 * MINUTE ? this.renew() : t.access;
  }
  async github(path, options) {
    const send = async token => call(`/repos/${this.env.GITHUB_REPO}${path}`, {...options, auth: 'Bearer ' + token}); let res = await send(await this.token());
    if (res.status === 401) res = await send(await this.renew());
    return res;
  }
  async api(path, options) {
    const res = await this.github(path, options); if (res.ok) return options && options.raw ? res.text() : res.json();
    console.error('github', res.status, options && options.method || 'GET', path.slice(0, 60), (await res.text()).slice(0, 300));
    if (res.status === 409 || res.status === 422) throw new Refuse(409, 'outdated');
    throw new Refuse(502, res.status === 403 || res.status === 404 ? 'github_refused' : 'github_unavailable');
  }

  /* ---------- 讀取與發布 ---------- */
  async read({path, raw}) {
    const branch = this.env.GITHUB_BRANCH || 'main';
    if (typeof path !== 'string' || path.includes('..') || !(path === '' || path === '/git/ref/heads/' + branch || /^\/git\/commits\/[0-9a-f]{40}$/.test(path) || /^\/git\/trees\/[0-9a-f]{40}\?recursive=1$/.test(path) || /^\/contents\/(?:tw|cn|shared)\/[\w./-]+(?:\?ref=[\w.-]+)?$/.test(path))) throw new Refuse(400, 'bad_request');
    const res = await this.github(path, {raw: !!raw});
    return {status: res.status, text: await res.text(), type: res.headers.get('Content-Type') || 'text/plain'};
  }
  async photo({data, pic}) {
    let b; try { b = unb64(data); } catch { throw new Refuse(400, 'bad_photo'); }
    if (b.length > (pic ? PIC_MAX : PHOTO_MAX)) throw new Refuse(413, 'too_big'); if (!isPhoto(b) || (pic && b[0] !== 0xff)) throw new Refuse(400, 'bad_photo');
    const {sha} = await this.api('/git/blobs', {method: 'POST', body: {content: b64(b), encoding: 'base64'}});
    await this.db.put((pic ? 'pic:' : 'photo:') + sha, Date.now() + DAY); return {sha};
  }
  async pdf({data}) {
    let b; try { b = unb64(data); } catch { throw new Refuse(400, 'bad_pdf'); }
    if (b.length > PHOTO_MAX) throw new Refuse(413, 'too_big'); if (!isSheet(b)) throw new Refuse(400, 'bad_pdf');
    const {sha} = await this.api('/git/blobs', {method: 'POST', body: {content: b64(b), encoding: 'base64'}});
    await this.db.put('pdf:' + sha, Date.now() + DAY); return {sha};
  }
  async publish({region, base, summary, catalog, pages, photos, remove, sheets, pics}, owner) {
    const bad = why => { throw new Refuse(400, 'refused', {why}); }, branch = this.env.GITHUB_BRANCH || 'main';
    if (!REGIONS.includes(region)) bad('地區不對');
    const head = (await this.api('/git/ref/heads/' + branch)).object.sha; if (base !== head) throw new Refuse(409, 'outdated');
    const now = path => this.api(`/contents/${region}/${path}?ref=${head}`, {raw: true}), entry = (path, more) => ({path: `${region}/${path}`, mode: '100644', type: 'blob', ...more}), tree = [];
    let data, newSheets, newPics, kept; const old = await now('catalog.js'); try { ({data, newSheets, newPics, pics: kept} = checkCatalog(catalog, old)); } catch (err) { bad(err.message); }
    tree.push(entry('catalog.js', {content: catalog}));
    for (const [name, html] of Object.entries(pages && typeof pages === 'object' ? pages : {})) {
      if (!PAGES.includes(name)) bad('不能改這個頁面'); const before = await now(name + '.html');
      try { checkPage(html, before); } catch (err) { bad(err.message); }
      tree.push(entry(name + '.html', {content: html}));
    }
    const used = new Set(Object.values(data).flat().map(p => p && p.image).filter(Boolean));
    for (const p of Array.isArray(photos) ? photos.slice(0, 60) : []) {
      if (!p || !PHOTO.test(p.path) || p.path.includes('..') || !used.has(p.path)) bad('照片的位置不對');
      if (!/^[0-9a-f]{40}$/.test(p.sha) || !await this.db.get('photo:' + p.sha)) bad('照片要重新上傳');
      tree.push(entry(p.path, {sha: p.sha}));
    }
    for (const s of Array.isArray(sheets) ? sheets.slice(0, 3) : []) {
      if (!s || !SHEETS.includes(s.cat) || !newSheets.includes(s.cat)) bad('豆單 PDF 的位置不對');
      if (!/^[0-9a-f]{40}$/.test(s.sha) || !await this.db.get('pdf:' + s.sha)) bad('豆單 PDF 要重新上傳');
      newSheets.splice(newSheets.indexOf(s.cat), 1); tree.push(entry(`assets/menu-${s.cat}.pdf`, {sha: s.sha}));
    }
    if (newSheets.length) bad('缺少豆單 PDF');
    for (const s of Array.isArray(pics) ? pics.slice(0, 15) : []) {
      if (!s || !newPics.includes(s.file)) bad('豆單圖片的位置不對');
      if (!/^[0-9a-f]{40}$/.test(s.sha) || !await this.db.get('pic:' + s.sha)) bad('豆單圖片要重新上傳');
      newPics.splice(newPics.indexOf(s.file), 1); tree.push(entry('assets/' + s.file, {sha: s.sha}));
    }
    if (newPics.length) bad('缺少豆單圖片');
    for (const path of Array.isArray(remove) ? remove.slice(0, 60) : []) {
      const pic = typeof path === 'string' && PIC.test(path) && !kept.includes(path.slice(7)), photo = typeof path === 'string' && PHOTO.test(path) && !path.includes('..') && !used.has(path);
      if (!pic && !photo) bad('不能移除這個檔案'); tree.push(entry(path, {sha: null}));
    }
    const line = (typeof summary === 'string' ? summary : '').replace(/[\r\n]+/g, ' ').replace(/@/g, '＠').replace(/\[/g, '［').replace(/\]/g, '］').trim().slice(0, 300) || '豆單產生器：更新官網';
    const {tree: {sha: root}} = await this.api('/git/commits/' + head), made = await this.api('/git/trees', {method: 'POST', body: {base_tree: root, tree}});
    const done = await this.api('/git/commits', {method: 'POST', body: {message: `${line}\n\n業主在後台的豆單產生器更新：同步 ${region}/catalog.js、豆單 PDF 與圖片、商品照片與預先渲染頁面。`, tree: made.sha, parents: [head]}});
    await this.api('/git/refs/heads/' + branch, {method: 'PATCH', body: {sha: done.sha, force: false}});
    const fresh = await this.db.get('owner:' + owner.id); if (fresh) await this.save({...fresh, lastPublish: Date.now()});
    return {sha: done.sha};
  }

  /* ---------- 豆單紀錄 ---------- */
  // 做好圖片、PDF、列印或更新官網時，後台會自動送一份過來。編號以時間開頭，照字母排就是照時間排。
  // 刪除只是先標記，30 天後每週整理時才真的清掉，這段時間都能復原
  async menus(input, name) {
    const id = typeof input.id === 'string' && /^[0-9a-z]{8,9}-[0-9a-z]{6}$/.test(input.id) ? input.id : '', now = Date.now(), old = id ? await this.db.get('menu:' + id) : null;
    const need = () => { if (!old) throw new Refuse(404, 'no_menu'); return old; }, save = async m => { await this.db.put('menu:' + id, m); return {menu: m}; }, set = v => [...new Set((Array.isArray(v) ? v : []).filter(k => MADE.includes(k)))];
    const line = (v, max) => typeof v === 'string' ? v.normalize('NFC').replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim().slice(0, max) : '', site = v => v && REGIONS.includes(v.region) && SHEETS.includes(v.cat) ? {region: v.region, cat: v.cat, at: now, by: name} : null;
    switch (input.action) {
      case 'list': {
        // 一次給一頁，before 是上一頁最後一筆的編號
        const size = Math.min(60, Math.max(1, Number(input.limit) || 24)), items = []; let end = typeof input.before === 'string' && /^[0-9a-z-]{1,20}$/.test(input.before) ? input.before : '', more = true;
        while (items.length <= size && more) {
          const got = [...(await this.db.list({prefix: 'menu:', reverse: true, limit: size + 1, ...(end ? {end: 'menu:' + end} : {})})).values()];
          more = got.length > size; if (got.length) end = got[got.length - 1].id; items.push(...got.filter(m => !m.gone));
        }
        const page = items.slice(0, size), pics = page.length ? await this.db.get(page.map(m => 'thumb:' + m.id)) : new Map();
        return {menus: page.map(m => ({...m, thumb: pics.get('thumb:' + m.id) || ''})), more: items.length > size};
      }
      case 'get': { const m = need(), sheet = await this.db.get('sheet:' + id); if (m.gone || !sheet) throw new Refuse(404, 'no_menu'); return {menu: m, sheet: JSON.parse(new TextDecoder().decode(sheet))}; }
      case 'put': {
        const m = input.menu, sheet = bytes(JSON.stringify(input.sheet ?? null)); if (!id || !m || typeof m !== 'object' || !input.sheet || typeof input.sheet !== 'object') throw new Refuse(400, 'bad_request');
        if (sheet.length > SHEET_MAX || (typeof m.thumb === 'string' && m.thumb.length > THUMB_MAX)) throw new Refuse(413, 'too_big');
        if (!old && (await this.db.list({prefix: 'menu:', limit: MENUS_MAX})).size >= MENUS_MAX) throw new Refuse(409, 'menus_full');
        const at = Number(m.at), next = {
          id, at: old ? old.at : at > 1.7e12 && at < now + DAY ? Math.floor(at) : now, by: old ? old.by : name, title: line(m.title, 80), headline: line(m.headline, 80), region: REGIONS.includes(m.region) ? m.region : 'tw', cat: SHEETS.includes(m.cat) ? m.cat : '',
          count: Math.min(500, Math.max(0, Math.floor(Number(m.count)) || 0)), fp: /^[0-9a-z]{1,20}$/.test(m.fp) ? m.fp : '', made: set([...(old ? old.made : []), ...set(m.made)]), site: site(m.site) || (old ? old.site : null)
        };
        await this.db.put({['menu:' + id]: next, ['sheet:' + id]: sheet, ['thumb:' + id]: typeof m.thumb === 'string' && /^data:image\/(?:jpeg|webp|png);base64,[A-Za-z0-9+/]+=*$/.test(m.thumb) ? m.thumb : ''}); return {menu: next};
      }
      case 'mark': { const m = need(); if (m.gone) throw new Refuse(404, 'no_menu'); return save({...m, made: set([...m.made, ...set(input.made)]), site: site(input.site) || m.site}); }
      case 'remove': return save({...need(), gone: now});
      case 'restore': { const {gone, ...m} = need(); return save(m); }
      default: throw new Refuse(400, 'bad_request');
    }
  }

  /* ---------- 做到一半的豆單 ---------- */
  // 每存一次 rev 就換新。送來的 base 不是目前這一份，表示別台裝置先存過了：把目前的還給他，由後台合併好再送（admin/work.js）。at 是使用者修改的時間
  async work(input, who) {
    const now = Date.now(), home = `work:${who}:`, id = typeof input.id === 'string' && /^[a-z]{2,12}(?:-[a-z]{2,12})?$/.test(input.id) ? input.id : '', file = typeof input.file === 'string' && /^[\w-]{1,40}$/.test(input.file) ? input.file : '';
    const whole = (k, w) => ({id: k, rev: w.rev, at: w.at, sheet: JSON.parse(new TextDecoder().decode(w.data))}), all = async () => [...await this.db.list({prefix: home})].map(([k, w]) => [k.slice(home.length), w]), pack = async () => await this.db.get('pack:' + who) || {};
    switch (input.action) {
      // have：{哪一份: 他手上的 rev}，一樣的就不用再送一次內容
      case 'list': { const have = input.have && typeof input.have === 'object' ? input.have : {}; return {who, now, work: (await all()).map(([k, w]) => have[k] === w.rev ? {id: k, rev: w.rev, at: w.at} : whole(k, w)), files: Object.keys(await pack())}; }
      case 'put': {
        if (!id || !input.sheet || typeof input.sheet !== 'object' || typeof input.base !== 'string') throw new Refuse(400, 'bad_request');
        const old = await this.db.get(home + id), data = bytes(JSON.stringify(input.sheet)); if (data.length > WORK_MAX) throw new Refuse(413, 'too_big');
        if ((old ? old.rev : '') !== input.base) return {who, now, stale: old ? whole(id, old) : {id, rev: ''}};
        if (!old && (await all()).length >= 12) throw new Refuse(409, 'too_many');
        const at = Math.floor(Number(input.at)), next = {rev: ticket().slice(0, 12), at: at > 1.7e12 && at < now ? at : now, files: [...new Set((Array.isArray(input.files) ? input.files : []).filter(f => typeof f === 'string' && /^[\w-]{1,40}$/.test(f)))].slice(0, 100), data};
        await this.db.put(home + id, next); return {who, now, rev: next.rev, at: next.at};
      }
      case 'file': { const f = file && await this.db.get(`file:${who}:${file}`); if (!f) throw new Refuse(404, 'no_file'); return {file, kind: f.kind, name: f.name, cut: f.cut, type: f.type, data: b64(f.data)}; }
      case 'pack': {
        let data; try { data = unb64(input.data); } catch { throw new Refuse(400, 'bad_photo'); }
        if (!file || !data.length || !['logo', 'photo'].includes(input.kind) || !/^image\/[\w.+-]{1,20}$/.test(input.type)) throw new Refuse(400, 'bad_photo'); if (data.length > SHEET_MAX) throw new Refuse(413, 'too_big');
        if (Object.keys(await pack()).length >= FILES_MAX) await this.unpack(who); const list = await pack(); if (!list[file] && Object.keys(list).length >= FILES_MAX) throw new Refuse(409, 'too_many');
        await this.db.put({[`file:${who}:${file}`]: {kind: input.kind, name: cleanName(input.name), cut: input.cut === true, type: input.type, data}, ['pack:' + who]: {...list, [file]: now}}); return {file};
      }
      default: throw new Refuse(400, 'bad_request');
    }
  }
  // 清掉沒有豆單在用的圖。剛上傳一天內的先留著，用到它的豆單可能還在路上
  async unpack(who, old = DAY) {
    const list = await this.db.get('pack:' + who); if (!list) return; const used = new Set([...(await this.db.list({prefix: `work:${who}:`})).values()].flatMap(w => w.files || []));
    const dead = Object.keys(list).filter(f => !used.has(f) && Date.now() - list[f] >= old); if (!dead.length) return;
    for (const f of dead) delete list[f]; await this.db.delete(dead.map(f => `file:${who}:${f}`)); await this.db.put('pack:' + who, list);
  }
  async forget(who) { const works = [...(await this.db.list({prefix: `work:${who}:`})).keys()]; if (works.length) await this.db.delete(works); await this.unpack(who, 0); await this.db.delete('pack:' + who); }

  /* ---------- 每週整理 ---------- */
  async keep() {
    const now = Date.now(), dead = [];
    for (const [k, s] of await this.db.list({prefix: 'session:'})) if (s.until < now) dead.push(k);
    for (const [k, s] of await this.db.list({prefix: 'strike:'})) if (now - s.at > DAY) dead.push(k);
    for (const prefix of ['photo:', 'pdf:', 'pic:']) for (const [k, until] of await this.db.list({prefix})) if (until < now) dead.push(k);
    for (const [k, m] of await this.db.list({prefix: 'menu:'})) if (m.gone && now - m.gone > 30 * DAY) dead.push(k, 'sheet:' + m.id, 'thumb:' + m.id);
    for (let i = 0; i < dead.length; i += 100) await this.db.delete(dead.slice(i, i + 100));
    for (const k of (await this.db.list({prefix: 'pack:'})).keys()) await this.unpack(k.slice(5));
    const link = await this.db.get('link');
    if (link && !link.broken && now - link.renewed > 3 * DAY) await this.renew().catch(() => {});
    await this.line.tidy().catch(() => {});
  }
}

const limit = path => ['/owner/photo', '/owner/pdf', '/owner/publish', '/owner/line'].includes(path) ? BODY_MAX : path === '/owner/menu' ? SHEET_MAX + 200000 : path === '/owner/work' ? Math.ceil(SHEET_MAX * 4 / 3) + 2000 : 20000;
function parse(text) {
  let input; try { input = JSON.parse(text); } catch { throw new Refuse(400, 'bad_json'); }
  if (!input || typeof input !== 'object') throw new Refuse(400, 'bad_json');
  return input;
}
function failed(err) {
  if (err instanceof Refuse) return {status: err.status, data: {error: err.code, ...err.more}};
  console.error(err && err.stack || err);
  return {status: 500, data: {error: 'server_error'}};
}
// 讀請求內容，超過上限就不讀了
async function take(request, max) {
  const parts = []; let size = 0;
  if (Number(request.headers.get('Content-Length') || 0) > max) throw new Refuse(413, 'too_big');
  for await (const part of request.body || []) { size += part.length; if (size > max) throw new Refuse(413, 'too_big'); parts.push(part); }
  return parts;
}
async function call(path, {method = 'GET', body, raw, auth}) {
  try {
    return await fetch('https://api.github.com' + path, {
      method,
      headers: {Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'duras-admin-login', Authorization: auth, ...(body ? {'Content-Type': 'application/json'} : {})},
      body: body ? JSON.stringify(body) : undefined
    });
  } catch { throw new Refuse(502, 'github_unavailable'); }
}
