// LINE 官方帳號（Messaging API）：客人問豆單時自動回最新的圖片、新客人加入時送上介紹卡片，以及把豆單做成聊天室下方的圖文選單。
// LINE 不讓瀏覽器直接連它的 API，Channel secret 也不該留在瀏覽器裡，所以放在登入服務做。
//
// 自動回覆
// 客人問豆單時（怎麼問才算，見 line-asks.js），回官網目前那一份豆單的圖片（tw/catalog.js 的 sheetPics）。業主更新官網，圖片就跟著換。
// - 說了是哪一種：一句話、官網連結和圖片。剛好傳「熟豆」「生豆」「生豆代烘」時，那句話和連結由 LINE 管理後台的「自動回應訊息」回，這裡只補圖片；
//   這裡萬一壞了，客人還是收得到連結。那邊要一模一樣的字才會回，圖片也不會跟著官網換，所以其他的都在這裡做。
// - 只說要豆單：先問是哪一種，附上可以直接點的按鈕。
// - 第一次加入，或傳「介紹」：四張介紹卡片（line-cards.js）。歡迎文字由 LINE 管理後台的「加入好友的歡迎訊息」送。
// LINE 把客人的訊息送到 /line/hook，核對簽章之後才看內容，而且只判斷是不是在問豆單。訊息內容、是誰傳的都不保存，也不寫進紀錄。
//
// 圖文選單
// 一份豆單一個分頁。在 LINE 上，一個分頁就是一個圖文選單，用別名互相切換（duras-roasted、duras-roasting、duras-green），第一個分頁是所有人的預設。
// 做好的選單不能換圖，所以每次都是：先做好新的 → 別名和預設換過去 → 再刪掉舊的。中途失敗，客人看到的還是原本那一組。
// 客人切過分頁後，LINE 會替他記住那一個；舊的刪掉，他下次進聊天室才會換成新的。
// 在 LINE 官方帳號管理後台做的圖文選單不會動到：這裡的拿掉後，它會自己回來。
//
// 選單上的連結由這裡組：只能換分頁、打開官網的頁面、打開鍵盤傳訊息。後台送不進別的網址。
//
// 資料放在業主帳號的 Durable Object（owner-desk.js）：
//   line       連結的官方帳號：Channel ID、加密的 Channel secret、帳號名稱與 ID、聊天功能有沒有開
//   line-menu  掛在 LINE 上的：{on, first: 預設的選單, tabs: {哪一份: {menu, fp: 內容的指紋, chat}}, old: 等著刪掉的舊選單, at, by}
//   line-reply 自動回覆：{on, hook: LINE 有沒有把訊息送過來, at, by, sent: 上次回覆的時間, lost: 上次沒回成功的時間}
//              hook：ready 有；idle 網址設好了，但管理後台的 Webhook 還沒打開；moved 網址被改成別的
//   line-pics  上次在官網看到的豆單圖片、款數和最低價 {pics, facts}，官網一時連不上時用
//
// /owner/line 的動作（登入中的業主，或用 GitHub 登入、可以寫入官網的人）：
//   status                         目前的情況。check：先跟 LINE 確認連結還能不能用、聊天有沒有開
//   link    {id, secret}           連結官方帳號。先跟 LINE 換一次權杖，確定能用才存
//   show    {tabs: [{cat, fp}], menus: [{cat, size, areas, type, data}], text}  掛上去或換新。內容沒變的分頁不用送圖
//   off                            拿掉這裡的選單，換回管理後台原本的
//   reply   {on, force}            打開或關掉自動回覆。force：訊息目前送到別的服務，也照樣改成送來這裡
//   unlink  {force}                拿掉選單並忘記 Channel secret。force：連不上 LINE 也照樣取消連結
import {Refuse} from './refuse.js';
import {SHEETS, isPhoto, loose, sheetPics} from './owner-check.js';
import {allowedOrigins} from './github-token.js';
import {WHICH, understand} from './line-asks.js';
import {factsOf, welcome} from './line-cards.js';

const API = 'https://api.line.me', MENU = API + '/v2/bot/richmenu', ALIAS = MENU + '/alias', ALL = API + '/v2/bot/user/all/richmenu', CONTENT = 'https://api-data.line.me/v2/bot/richmenu', HOOK = API + '/v2/bot/channel/webhook', SAY = API + '/v2/bot/message';
const LISTS = {roasted: {name: '熟豆單', page: 'coffee.html#coffee-results', say: '熟豆'}, green: {name: '到港生豆豆單', page: 'coffee.html?category=green#coffee-results', say: '生豆'}, roasting: {name: '生豆代烘豆單', page: 'roasting.html#roast-list', say: '生豆代烘'}}, MINUTE = 60 * 1000;      // say：反問時按鈕送出的字，要是 LINE 後台有的關鍵字
const IMAGE_MAX = 1024 * 1024, FRESH = 10 * 60 * 1000;                       // LINE 的圖片上限 1 MB；權杖 15 分鐘到期，10 分鐘就換新
const PAGE = /^(?:coffee|roasting|contact)\.html(?:\?category=(?:roasted|green|drip))?$/, HELLO = '您好，我想詢問：', BAR = '看豆單與價格';
const nameOf = cat => 'duras-' + cat, unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const words = (v, max) => typeof v === 'string' ? [...v.normalize('NFC').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()].slice(0, max).join('') : '';

async function call(url, {method = 'POST', token, json, body, type} = {}) {
  let res, text = '', data = {};
  try {
    res = await fetch(url, {method, signal: AbortSignal.timeout(25000), body: json ? JSON.stringify(json) : body, headers: {...(token ? {Authorization: 'Bearer ' + token} : {}), ...(json ? {'Content-Type': 'application/json'} : type ? {'Content-Type': type} : {})}});
    text = await res.text();
  } catch { throw new Refuse(502, 'line_unavailable'); }
  try { data = JSON.parse(text); } catch { /* 不是 JSON */ }
  if (res.status === 429) throw new Refuse(429, 'line_busy');
  if (res.status >= 500) throw new Refuse(502, 'line_unavailable');
  return {ok: res.ok, status: res.status, data, why: words(data.message || data.error_description || text, 120)};
}
// 一定要成功的那幾步
async function must(url, options) { const r = await call(url, options); if (!r.ok) throw rejected(r, url); return r.data; }
function rejected(r, url) { console.error('line', r.status, url.replace(/richmenu-\w+/, '…'), r.why); return r.status === 401 ? new Refuse(409, 'line_broken') : new Refuse(409, 'line_rejected', {why: r.why}); }
// 刪除：本來就不在的也算刪好了
const drop = async (url, token) => { const r = await call(url, {method: 'DELETE', token}); return r.ok || r.status === 404; };

// 這一則通知要不要回：null 是不回。只回一對一的聊天，群組裡不插話；解除封鎖回來的不再介紹一次
function wants(e) {
  if (!e || e.mode === 'standby' || !e.replyToken || !e.source || e.source.type !== 'user') return null; if (e.type === 'follow') return e.follow && e.follow.isUnblocked ? null : {kind: 'hello'};
  return e.type === 'message' && e.message && e.message.type === 'text' ? understand(e.message.text, e.message.emojis) : null;
}

export class LineDesk {
  constructor({db, env, seal, unseal}) { Object.assign(this, {db, env, seal, unseal}); this.turn = Promise.resolve(); this.key = this.mac = this.list = null; }
  get site() { return `${allowedOrigins(this.env)[0]}/${this.env.GITHUB_REPO.split('/')[1]}/tw/`; }

  // 一次只做一件，兩台裝置同時更新也不會互相踩到
  run(input, by) {
    const act = {check: () => this.check(), link: () => this.link(input, by), show: () => this.show(input, by), off: () => this.off(), reply: () => this.reply(input, by), unlink: () => this.unlink(input.force === true)}[input.action];
    if (input.action === 'status') return this.state(); if (!act) throw new Refuse(400, 'bad_request');
    const job = this.turn.then(act).then(() => this.state()); this.turn = job.catch(() => {}); return job;
  }
  async state() {
    const link = await this.db.get('line'), board = await this.board(), tabs = Object.entries(board.tabs), {on = false, hook = '', at = 0, by = '', sent = 0, lost = 0} = await this.db.get('line-reply') || {};
    // late：內容一樣也要再換一次。half 是上次換到一半斷線，客人一進來看到的還是舊的；chat 是聊天功能開或關了，「詢問訂購」要跟著改
    const late = !board.on ? '' : !tabs.some(([, t]) => t.menu === board.first) ? 'half' : link && tabs.some(([, t]) => t.chat !== link.bot.chat) ? 'chat' : '';
    return {link: link ? {...link.bot, at: link.at, by: link.by, ok: !link.broken} : null, on: board.on, late, tabs: Object.fromEntries(tabs.map(([cat, t]) => [cat, t.fp])), at: board.at, by: board.by, reply: {on, hook, at, by, sent, lost}};
  }
  async check() {
    if (!await this.db.get('line')) return;
    try {
      const {token} = await this.ready(), {on} = await this.db.get('line-reply') || {}; if (!on) return;
      const now = await this.webhook(token), hook = now.url !== this.env.LINE_HOOK ? 'moved' : now.active ? 'ready' : 'idle'; await this.jot({hook});
    } catch (err) { if (!['line_broken', 'line_busy', 'line_unavailable'].includes(err.code)) throw err; }      // 失效的話 ready() 已經記下來了；LINE 沒回應就用上次的
  }
  async board() { return await this.db.get('line-menu') || {on: false, first: '', tabs: {}, old: [], at: 0, by: ''}; }
  keep(board) { return this.db.put('line-menu', board); }

  /* ---------- 連結 ---------- */
  async token(id, secret) {
    const r = await call(API + '/oauth2/v3/token', {body: new URLSearchParams({grant_type: 'client_credentials', client_id: id, client_secret: secret})});
    if (!r.ok || !r.data.access_token) throw new Refuse(409, 'line_refused'); return r.data.access_token;
  }
  // 帳號名稱、ID，以及管理後台的「聊天」有沒有打開
  async about(token) {
    const r = await call(API + '/v2/bot/info', {method: 'GET', token}); if (!r.ok) throw new Refuse(409, r.status === 401 ? 'line_broken' : 'line_not_bot');
    return {name: words(r.data.displayName, 40), id: words(r.data.basicId, 40), premium: words(r.data.premiumId, 40), chat: r.data.chatMode === 'chat'};
  }
  async link(input, by) {
    const clean = v => typeof v === 'string' ? v.normalize('NFKC').replace(/\s+/g, '') : '', id = clean(input.id), secret = clean(input.secret);
    if (!/^\d{8,12}$/.test(id)) throw new Refuse(400, 'line_form', {why: 'id'}); if (!/^[0-9a-f]{32}$/i.test(secret)) throw new Refuse(400, 'line_form', {why: 'secret'});
    const token = await this.token(id, secret), bot = await this.about(token), old = await this.db.get('line');
    if (old && old.id !== id) { await this.clear().catch(() => {}); await this.db.delete(['line-menu', 'line-reply']); }      // 換成別的官方帳號：原本那個帳號上的先拿掉
    await this.db.put('line', {id, bot, at: Date.now(), by, ...await this.seal({secret})}); this.key = null;
  }
  // 這次要用的權杖，順便看帳號現在的名稱和聊天設定。留著的權杖不能用就換一張；還是不行，多半是 Channel secret 在 LINE 後台重新產生過
  async ready() {
    const link = await this.db.get('line'); if (!link) throw new Refuse(409, 'line_off');
    let token = this.key && this.key.box === link.box && this.key.until > Date.now() ? this.key.token : '', bot = token ? await this.about(token).catch(err => { if (err.code !== 'line_broken') throw err; return null; }) : null;
    if (!bot) {
      try { const {secret} = await this.unseal(link).catch(() => { throw new Refuse(409, 'line_refused'); }); token = await this.token(link.id, secret); bot = await this.about(token); }
      catch (err) { if (!['line_refused', 'line_broken', 'line_not_bot'].includes(err.code)) throw err; this.key = null; await this.db.put('line', {...link, broken: true}); throw new Refuse(409, 'line_broken'); }
      this.key = {token, box: link.box, until: Date.now() + FRESH};
    }
    if (link.broken || JSON.stringify(bot) !== JSON.stringify(link.bot)) { const {broken, ...rest} = link; await this.db.put('line', {...rest, bot}); }
    return {token, bot};
  }
  async unlink(force) {
    try { await this.clear(); } catch (err) { if (!force && err.code !== 'line_off') throw err; }
    await this.db.delete(['line', 'line-menu', 'line-reply', 'line-pics']); this.key = this.mac = null;
  }

  /* ---------- 自動回覆 ---------- */
  // 打開：把訊息要送去的網址設成這裡、請 LINE 試送一次，再請它看過每一種要回的內容。
  // LINE 不讓 API 打開 Webhook 本身的開關，要到管理後台的「回應設定」按一次，所以剛打開時多半是 idle
  async reply({on, force}, by) {
    const here = this.env.LINE_HOOK, now = Date.now(); if (on !== true) { await this.jot({on: false, at: now, by}); return; } if (!here) throw new Refuse(500, 'not_configured');
    const {token} = await this.ready(), fine = job => job.catch(err => { throw err.code === 'line_rejected' ? new Refuse(409, 'line_no', err.more) : err; });
    let was = await this.webhook(token); if (was.url && was.url !== here && force !== true) throw new Refuse(409, 'line_taken', {why: words(was.url.replace(/^https:\/\//, '').split('/')[0], 80)});
    if (was.url !== here) { await fine(must(HOOK + '/endpoint', {method: 'PUT', token, json: {endpoint: here}})); was = await this.webhook(token); }
    const test = await fine(must(HOOK + '/test', {token, json: {endpoint: here}})); if (test.success !== true) throw new Refuse(409, 'line_unheard', {why: words(test.reason, 40)});
    for (const asked of [{kind: 'hello'}, {kind: 'which'}, ...Object.keys(LISTS).map(cat => ({kind: 'list', cats: [cat]}))]) await fine(must(SAY + '/validate/reply', {token, json: {messages: await this.compose(asked)}}));
    await this.jot({on: true, hook: was.active ? 'ready' : 'idle', at: now, by, lost: 0});
  }
  async jot(more) { const old = await this.db.get('line-reply') || {}; if (Object.keys(more).some(k => old[k] !== more[k])) await this.db.put('line-reply', {...old, ...more}); }
  async webhook(token) { const r = await call(HOOK + '/endpoint', {method: 'GET', token}); return {url: r.ok ? String(r.data.endpoint || '') : '', active: r.ok && r.data.active === true}; }      // 還沒設過網址時，LINE 回 404
  // LINE 送來的通知：body 是原封不動的內容，sign 是 LINE 用 Channel secret 算的簽章。先回應 LINE，客人的回覆接著在背景送
  async hook(body, sign) {
    const link = await this.db.get('line'); if (!link) throw new Refuse(404, 'line_off'); if (!await this.signed(link, body, sign)) throw new Refuse(401, 'line_sign');
    const {on} = await this.db.get('line-reply') || {}, {events} = JSON.parse(new TextDecoder().decode(body)); if (!on || !Array.isArray(events)) return;
    for (const e of events) { const asked = wants(e); if (asked) this.answer(e.replyToken, asked).catch(err => console.error('line reply', err)); }
  }
  async signed(link, body, sign) {
    if (!this.mac || this.mac.box !== link.box) { const {secret} = await this.unseal(link); this.mac = {box: link.box, key: await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['verify'])}; }
    let mac; try { mac = unb64(sign); } catch { return false; } return crypto.subtle.verify('HMAC', this.mac.key, mac, body);
  }
  async answer(replyToken, asked) {
    const [messages] = await Promise.all([this.compose(asked), this.pass(false).catch(() => '')]); if (!messages.length) return; let why = '';      // 內容和權杖一起準備，客人少等一點
    const send = async fresh => call(SAY + '/reply', {token: await this.pass(fresh), json: {replyToken, messages}});
    try { let r = await send(false); if (r.status === 401) r = await send(true); if (!r.ok) why = r.why || String(r.status); } catch (err) { why = err.code || 'error'; }
    if (why) console.error('line reply', why); await this.jot(why ? {lost: Date.now()} : asked.kind === 'hello' ? {lost: 0} : {sent: Date.now(), lost: 0});
  }
  // 還沒到期的權杖直接用，不像 ready() 先問帳號資料
  async pass(fresh) {
    const link = await this.db.get('line'); if (!link) throw new Refuse(409, 'line_off'); if (!fresh && this.key && this.key.box === link.box && this.key.until > Date.now()) return this.key.token;
    const {secret} = await this.unseal(link), token = await this.token(link.id, secret); this.key = {token, box: link.box, until: Date.now() + FRESH}; return token;
  }
  // 要回的內容（LINE 一次最多五則）。asked 是 wants() 的結果
  async compose({kind, cats = [], exact}) {
    const {pics, facts} = await this.look(), site = this.site; if (kind === 'hello' || kind === 'intro') return [welcome(site.replace(/tw\/$/, ''), facts)];
    if (kind === 'which') return exact ? [] : [{type: 'text', text: `${WHICH}\n回覆「熟豆」、「生豆」或「生豆代烘」，就會傳目前的豆單給您。`, quickReply: {items: Object.values(LISTS).map(({say}) => ({type: 'action', action: {type: 'message', label: say, text: say}}))}}];
    const shots = cats.flatMap(cat => pics[cat] || []).map(file => ({type: 'image', originalContentUrl: `${site}assets/${file}`, previewImageUrl: `${site}assets/${file}`}));
    return exact ? shots.slice(0, 5) : [{type: 'text', text: cats.map(cat => `這是我們目前的${LISTS[cat].name}和價格，點開就能看：\n${site}${LISTS[cat].page}`).join('\n\n')}, ...shots.slice(0, 4)];
  }
  // 官網目前的豆單圖片、款數和最低價。一分鐘內看過就不再看；官網一時連不上，用上次看到的
  async look() {
    const now = Date.now(); if (this.list && now - this.list.at <= MINUTE) return this.list;
    const kept = await this.db.get('line-pics'), was = kept && kept.pics ? kept : {pics: {}, facts: {}}; let next = was;
    try { const res = await fetch(`${this.site}catalog.js?line=${Math.floor(now / MINUTE)}`, {signal: AbortSignal.timeout(6000)}); if (res.ok) { const site = loose(await res.text()); next = {pics: Object.fromEntries(SHEETS.map(k => [k, sheetPics(site, k)])), facts: factsOf(site)}; } } catch { /* 用上次的 */ }
    if (JSON.stringify(next) !== JSON.stringify(was)) await this.db.put('line-pics', next); return this.list = {at: now, ...next};
  }

  /* ---------- 掛上去 ---------- */
  // 後台送來的一個分頁 → LINE 的圖文選單。不認得的一律退回
  menu({cat, size, areas, type, data}, tabs, chat, text) {
    const bad = why => { throw new Refuse(400, 'line_bad', {why}); }, whole = v => Number.isInteger(v) && v >= 0, {w, h} = size || {}; let bytes;
    if (!whole(w) || !whole(h) || w < 800 || w > 2500 || h < 250 || w / h < 1.45) bad('size'); if (!Array.isArray(areas) || !areas.length || areas.length > 20) bad('areas');
    try { bytes = unb64(data); } catch { bad('image'); } if (bytes.length > IMAGE_MAX) throw new Refuse(413, 'too_big'); if (!isPhoto(bytes) || !['image/png', 'image/jpeg'].includes(type)) bad('image');
    const page = p => ({type: 'uri', uri: this.site + p});
    const action = a => a.do === 'tab' && tabs.includes(a.to) && a.to !== cat ? {type: 'richmenuswitch', richMenuAliasId: nameOf(a.to), data: 'tab=' + a.to}
      : a.do === 'page' && typeof a.page === 'string' && PAGE.test(a.page) ? page(a.page)
      : a.do === 'ask' ? chat ? {type: 'postback', data: 'ask', inputOption: 'openKeyboard', fillInText: HELLO} : page('contact.html')      // 聊天沒開，傳訊息沒有人看得到，改開聯絡頁
      : bad('action');
    return {cat, type, bytes, json: {
      size: {width: w, height: h}, selected: true, name: `DURAS 豆單 ${cat}`, chatBarText: words(text, 14) || BAR,
      areas: areas.map(a => { if (!a || ![a.x, a.y, a.w, a.h].every(whole) || !a.w || !a.h || a.x + a.w > w || a.y + a.h > h) bad('areas'); const label = words(a.label, 20); return {bounds: {x: a.x, y: a.y, width: a.w, height: a.h}, action: {...action(a), ...(label ? {label} : {})}}; })
    }};
  }
  async show({tabs, menus, text}, by) {
    const want = Array.isArray(tabs) ? tabs : [], cats = want.map(t => t && t.cat), sent = Array.isArray(menus) ? menus : [];
    if (!cats.length || new Set(cats).size !== cats.length || !want.every(t => t && SHEETS.includes(t.cat) && /^[0-9a-z]{1,20}$/.test(t.fp)) || !sent.every((m, i) => m && cats.includes(m.cat) && sent.findIndex(x => x.cat === m.cat) === i)) throw new Refuse(400, 'bad_request');
    const {token, bot} = await this.ready(), board = await this.board();
    // 沒送圖的分頁，要跟現在掛著的一樣。不一樣（別台裝置剛換過、聊天剛打開）就請後台把那幾個也送來
    const need = want.filter(t => { const now = board.tabs[t.cat]; return !sent.some(m => m.cat === t.cat) && !(now && now.fp === t.fp && now.chat === bot.chat); }).map(t => t.cat); if (need.length) throw new Refuse(409, 'line_need', {need});
    const drafts = sent.map(m => this.menu(m, cats, bot.chat, text)), made = [];
    // 新的先全部做好。做出來就記著，之後不管成不成功都找得到、刪得掉
    const done = await Promise.allSettled(drafts.map(async m => {
      const {richMenuId: id} = await must(MENU, {token, json: m.json}); if (!/^richmenu-\w{1,64}$/.test(id)) throw new Refuse(502, 'line_unavailable');
      board.old.push(id); await this.keep(board); await must(`${CONTENT}/${id}/content`, {token, body: m.bytes, type: m.type}); made.push([m.cat, {menu: id, fp: want.find(t => t.cat === m.cat).fp, chat: bot.chat}]);
    }));
    const lost = done.find(d => d.status === 'rejected'); if (lost) { await this.sweep(token, board).catch(() => {}); throw lost.reason; }
    for (const [cat, tab] of made) {
      const was = board.tabs[cat]; await this.point(token, cat, tab.menu, !!was); board.tabs[cat] = tab; board.old = board.old.filter(id => id !== tab.menu); if (was) board.old.push(was.menu); await this.keep(board);
    }
    const first = board.tabs[cats[0]].menu; if (board.first !== first || !board.on) { await must(`${ALL}/${first}`, {token}); board.first = first; }
    for (const cat of Object.keys(board.tabs)) if (!cats.includes(cat)) { await drop(`${ALIAS}/${nameOf(cat)}`, token); board.old.push(board.tabs[cat].menu); delete board.tabs[cat]; }      // 沒有品項的豆單，分頁也拿掉
    Object.assign(board, {on: true, at: Date.now(), by}); await this.keep(board); await this.sweep(token, board).catch(() => {});
  }
  // 別名改指到新的選單，第一次用就新增。跟紀錄對不上時（別名被別的工具刪掉、上次新增完就斷線）換另一種再試
  async point(token, cat, menu, had) {
    const move = () => call(`${ALIAS}/${nameOf(cat)}`, {token, json: {richMenuId: menu}}), add = () => call(ALIAS, {token, json: {richMenuAliasId: nameOf(cat), richMenuId: menu}});
    const first = await (had ? move() : add()); if (first.ok || (first.status !== 401 && (await (had ? add() : move())).ok)) return; throw rejected(first, ALIAS);
  }
  // 刪掉沒在用的舊選單。這次沒刪成的留著，下次再刪
  async sweep(token, board) {
    const used = new Set([board.first, ...Object.values(board.tabs).map(t => t.menu)]), dead = [...new Set(board.old)].filter(id => !used.has(id)).slice(0, 30); if (!dead.length) return;
    const gone = await Promise.all(dead.map(async id => await drop(`${MENU}/${id}`, token) || !(await call(`${MENU}/${id}`, {method: 'GET', token})).ok).map(p => p.catch(() => false))); board.old = board.old.filter(id => !used.has(id) && !(dead.includes(id) && gone[dead.indexOf(id)])); await this.keep(board);
  }

  /* ---------- 拿掉 ---------- */
  off() { return this.clear(); }
  // 預設 → 別名 → 選單，照這個順序，客人不會點到不存在的分頁。預設被別的工具換掉的話就不動它
  async clear() {
    const board = await this.board(); if (!board.on && !board.old.length && !Object.keys(board.tabs).length) return; const {token} = await this.ready();
    if (board.first) { const now = await call(ALL, {method: 'GET', token}); if (now.ok && now.data.richMenuId === board.first && !await drop(ALL, token)) throw new Refuse(502, 'line_unavailable'); }
    Object.assign(board, {on: false, first: ''}); await this.keep(board);                            // 預設拿掉的那一刻就算停用了，後面沒清完的下次再清
    for (const [cat, t] of Object.entries(board.tabs)) { await drop(`${ALIAS}/${nameOf(cat)}`, token); board.old.push(t.menu); delete board.tabs[cat]; await this.keep(board); }
    await this.sweep(token, board);
  }
  // 每週整理：上次沒刪成的舊選單；順便看 LINE 還有沒有把訊息送過來
  async tidy() { await this.check().catch(() => {}); const board = await this.board(); if (board.old.length && await this.db.get('line')) await this.sweep((await this.ready()).token, board); }
}
