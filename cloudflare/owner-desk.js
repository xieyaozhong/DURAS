// 業主帳號：讓沒有 GitHub 的業主，用 Google 帳號或自己的帳號密碼登入商品後台並發布。
//
// - 網站管理者（儲存庫擁有者，或有 admin 權限的 GitHub 帳號）在後台新增業主，得到一條只能用一次的設定連結。
//   業主打開連結，按 Google 登入，或自己設定帳號密碼；管理者看不到密碼。
// - 登入一次可以用多久由管理者決定，最長一年（term）。到期或管理者重設、移除後，要重新登入。
// - 發布時由這裡代寫 GitHub，用的是管理者授權給這支程式的連線。業主的瀏覽器拿不到 GitHub 權杖。
// - 每次發布都先檢查內容（owner-check.js）：只收商品資料、代烘費、商品照片與商品頁面。
//
// 資料放在 Durable Object（wrangler deploy 會自動建立，不必在 Cloudflare 手動設定）：
//   link             代寫用的 GitHub 權杖，以 Client secret 衍生的金鑰加密
//   owner:<id>       業主：稱呼、帳號、密碼雜湊（PBKDF2＋鹽）、Google 帳號的代號與 Email、登入期限、設定連結的雜湊
//   session:<雜湊>   登入中的裝置。只存雜湊，拿到資料庫也無法冒用
//   strike:<誰>      猜錯密碼的次數（同一個網路、同一個帳號各算各的）
//   photo:<sha>      剛上傳、等著發布的照片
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
//   /owner/photo     登入中 {data}                     → {sha}
//   /owner/publish   登入中 {region, base, summary, catalog, pages, photos, remove} → {sha}
//   /owner/admin     Bearer 為 GitHub 登入權杖 {action: list|link|unlink|invite|reset|remove|term|extend, …}
//   /owner/ping      試試看連不連得到。經過 /box 而且帶著登入 cookie 時多回 kept: true，用來確認轉送的主機有把 cookie 送過來
//   /owner/key       → {key} 加密信封用的公鑰
//   /box             加密信封：裡面是上面任何一個，或 /token、/refresh
//
// cookie：後台從備用入口的網址打開時（render.yaml），登入碼另外存一份在 cookie（login、google、setup、me 帶 keep: true）。
// iPhone 的 Safari 連續 7 天沒打開網站，會清掉網頁自己存的資料，伺服器設定的 cookie 不會被清，登入才能保持到期限。

import {DurableObject} from 'cloudflare:workers';
import {exchange, signIn} from './github-token.js';
import {newLock, loadLock, openBox} from './box.js';
import {googleUser} from './google-id.js';
import {REGIONS, PAGES, PHOTO, checkCatalog, checkPage, isPhoto} from './owner-check.js';

const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const VISIT = 12 * HOUR, ROUNDS = 100000;      // VISIT：沒勾選保持登入。ROUNDS：Workers 允許的上限
const TERMS = [7, 30, 90, 180, 365], days = (v, fallback) => TERMS.includes(v) ? v : fallback;      // 登入期限與設定連結期限可以選的天數，最長一年
const BODY_MAX = 7 * 1024 * 1024, PHOTO_MAX = 4 * 1024 * 1024, OWNERS_MAX = 20, DEVICES_MAX = 10;

class Refuse extends Error {
  constructor(status, code, more) { super(code); this.status = status; this.code = code; this.more = more; }
}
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
  constructor(ctx, env) { super(ctx, env); this.db = ctx.storage; this.renewing = null; this.bosses = new Map(); this.seen = new Set(); this.rush = {at: 0, n: 0}; }

  async fetch(request) {
    const path = new URL(request.url).pathname.replace(/\/+$/, ''), ip = request.headers.get('CF-Connecting-IP') || '';
    if (path === '/box') return this.box(request, ip);
    let out;
    try {
      const input = parse(await new Blob(await take(request, limit(path))).text());
      out = await this.run(path, input, (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim(), ip);
    } catch (err) { out = failed(err); }
    return new Response(out.text ?? JSON.stringify(out.data), {status: out.status, headers: {'Content-Type': out.type || 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'}});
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
    const me = await this.who(bearer);
    if (path === 'me') return me.stay ? signed(about(me.owner, me.until)) : ok(about(me.owner, me.until));
    if (path === 'add') return ok(about(await this.add(input, me.owner.id), me.until));
    if (path === 'logout') { await this.db.delete(me.key); return {status: 200, data: {}, cookie: ['', 0]}; }
    if (path === 'read') return this.read(input);
    if (path === 'photo') return ok(await this.photo(input));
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
  // 確認權杖是發給這個後台的（不是別的網站拿來的），而且是儲存庫的擁有者或有 admin 權限
  async boss(token) {
    const key = token ? await digest(token) : '', known = this.bosses.get(key); if (known && known.until > Date.now()) return known.login;
    if (!token) throw new Refuse(401, 'admin_only');
    const {GITHUB_CLIENT_ID: id, GITHUB_CLIENT_SECRET: secret, GITHUB_REPO: repo} = this.env;
    const [seen, home] = await Promise.all([
      call(`/applications/${id}/token`, {method: 'POST', auth: 'Basic ' + btoa(`${id}:${secret}`), body: {access_token: token}}),
      call(`/repos/${repo}`, {auth: 'Bearer ' + token})
    ]);
    if (seen.status >= 500 || home.status >= 500) throw new Refuse(502, 'github_unavailable');
    const info = seen.ok ? await seen.json() : null, about = home.ok ? await home.json() : null, login = info && info.user && info.user.login;
    if (!login) throw new Refuse(401, 'admin_only', {why: 'token', status: seen.status});
    if (!about || !(login.toLowerCase() === repo.split('/')[0].toLowerCase() || (about.permissions && about.permissions.admin))) throw new Refuse(403, 'admin_only', {why: 'repo'});
    this.bosses.clear(); this.bosses.set(key, {login, until: Date.now() + 5 * MINUTE});
    return login;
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
      case 'remove': if (!owner) throw new Refuse(404, 'no_owner'); await this.db.delete('owner:' + owner.id); await this.kick(owner.id); break;
      default: throw new Refuse(400, 'bad_request');
    }
    const link = await this.db.get('link');
    return {
      link: link ? {login: link.login, at: link.at, ok: !link.broken} : null, invite,
      owners: (await this.owners()).map(o => ({id: o.id, name: o.name, account: o.account, google: o.google ? o.google.email : '', ready: !!(o.hash || o.google), term: days(o.term, 365), at: o.at, inviteUntil: o.invite ? o.invite.until : 0, lastLogin: o.lastLogin || 0, lastPublish: o.lastPublish || 0}))
    };
  }

  /* ---------- 代寫用的 GitHub 連線 ---------- */
  async sealKey() {
    if (!this.aes) this.aes = crypto.subtle.importKey('raw', bytes(this.env.GITHUB_CLIENT_SECRET), 'HKDF', false, ['deriveKey'])
      .then(k => crypto.subtle.deriveKey({name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: bytes('duras-owner-link')}, k, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']));
    return this.aes;
  }
  async store(login, at, got) {
    const now = Date.now(), iv = random(12), data = {access: got.access_token, until: got.expires_in ? now + got.expires_in * SECOND : 0, refresh: got.refresh_token || ''};
    const box = b64(new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await this.sealKey(), bytes(JSON.stringify(data)))));
    await this.db.put('link', {login, at, renewed: now, iv: b64(iv), box}); await this.db.sync();
    return data.access;
  }
  async unseal({iv, box}) { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64(iv)}, await this.sealKey(), unb64(box)))); }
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
  async photo({data}) {
    let b; try { b = unb64(data); } catch { throw new Refuse(400, 'bad_photo'); }
    if (b.length > PHOTO_MAX) throw new Refuse(413, 'too_big'); if (!isPhoto(b)) throw new Refuse(400, 'bad_photo');
    const {sha} = await this.api('/git/blobs', {method: 'POST', body: {content: b64(b), encoding: 'base64'}});
    await this.db.put('photo:' + sha, Date.now() + DAY); return {sha};
  }
  async publish({region, base, summary, catalog, pages, photos, remove}, owner) {
    const bad = why => { throw new Refuse(400, 'refused', {why}); }, branch = this.env.GITHUB_BRANCH || 'main';
    if (!REGIONS.includes(region)) bad('地區不對');
    const head = (await this.api('/git/ref/heads/' + branch)).object.sha; if (base !== head) throw new Refuse(409, 'outdated');
    const now = path => this.api(`/contents/${region}/${path}?ref=${head}`, {raw: true}), entry = (path, more) => ({path: `${region}/${path}`, mode: '100644', type: 'blob', ...more}), tree = [];
    let data; const old = await now('catalog.js'); try { data = checkCatalog(catalog, old); } catch (err) { bad(err.message); }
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
    for (const path of Array.isArray(remove) ? remove.slice(0, 60) : []) { if (typeof path !== 'string' || !PHOTO.test(path) || path.includes('..') || used.has(path)) bad('不能移除這個檔案'); tree.push(entry(path, {sha: null})); }
    const line = (typeof summary === 'string' ? summary : '').replace(/[\r\n]+/g, ' ').replace(/@/g, '＠').replace(/\[/g, '［').replace(/\]/g, '］').trim().slice(0, 300) || '商品後台：更新商品';
    const {tree: {sha: root}} = await this.api('/git/commits/' + head), made = await this.api('/git/trees', {method: 'POST', body: {base_tree: root, tree}});
    const done = await this.api('/git/commits', {method: 'POST', body: {message: `${line}\n\n業主在 admin/ 商品後台發布：同步 ${region}/catalog.js、商品照片與預先渲染頁面。`, tree: made.sha, parents: [head]}});
    await this.api('/git/refs/heads/' + branch, {method: 'PATCH', body: {sha: done.sha, force: false}});
    const fresh = await this.db.get('owner:' + owner.id); if (fresh) await this.save({...fresh, lastPublish: Date.now()});
    return {sha: done.sha};
  }

  /* ---------- 每週整理 ---------- */
  async keep() {
    const now = Date.now(), dead = [];
    for (const [k, s] of await this.db.list({prefix: 'session:'})) if (s.until < now) dead.push(k);
    for (const [k, s] of await this.db.list({prefix: 'strike:'})) if (now - s.at > DAY) dead.push(k);
    for (const [k, until] of await this.db.list({prefix: 'photo:'})) if (until < now) dead.push(k);
    for (let i = 0; i < dead.length; i += 100) await this.db.delete(dead.slice(i, i + 100));
    const link = await this.db.get('link');
    if (link && !link.broken && now - link.renewed > 3 * DAY) await this.renew().catch(() => {});
  }
}

const limit = path => path === '/owner/photo' || path === '/owner/publish' ? BODY_MAX : 20000;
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
