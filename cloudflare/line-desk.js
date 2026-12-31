// LINE 圖文選單：後台把豆單畫成圖送過來，由這裡掛到 LINE 官方帳號（Messaging API）。
// LINE 不讓瀏覽器直接連它的 API，Channel secret 也不該留在瀏覽器裡，所以放在登入服務做。
//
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
//
// /owner/line 的動作（登入中的業主，或用 GitHub 登入、可以寫入官網的人）：
//   status                         目前的情況。check：先跟 LINE 確認連結還能不能用、聊天有沒有開
//   link    {id, secret}           連結官方帳號。先跟 LINE 換一次權杖，確定能用才存
//   show    {tabs: [{cat, fp}], menus: [{cat, size, areas, type, data}], text}  掛上去或換新。內容沒變的分頁不用送圖
//   off                            拿掉這裡的選單，換回管理後台原本的
//   unlink  {force}                拿掉選單並忘記 Channel secret。force：連不上 LINE 也照樣取消連結
import {Refuse} from './refuse.js';
import {SHEETS, isPhoto} from './owner-check.js';
import {allowedOrigins} from './github-token.js';

const API = 'https://api.line.me', MENU = API + '/v2/bot/richmenu', ALIAS = MENU + '/alias', ALL = API + '/v2/bot/user/all/richmenu', CONTENT = 'https://api-data.line.me/v2/bot/richmenu';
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

export class LineDesk {
  constructor({db, env, seal, unseal}) { Object.assign(this, {db, env, seal, unseal}); this.turn = Promise.resolve(); this.key = null; }

  // 一次只做一件，兩台裝置同時更新也不會互相踩到
  run(input, by) {
    const act = {check: () => this.check(), link: () => this.link(input, by), show: () => this.show(input, by), off: () => this.off(), unlink: () => this.unlink(input.force === true)}[input.action];
    if (input.action === 'status') return this.state(); if (!act) throw new Refuse(400, 'bad_request');
    const job = this.turn.then(act).then(() => this.state()); this.turn = job.catch(() => {}); return job;
  }
  async state() {
    const link = await this.db.get('line'), board = await this.board(), tabs = Object.entries(board.tabs);
    // late：內容一樣也要再換一次。half 是上次換到一半斷線，客人一進來看到的還是舊的；chat 是聊天功能開或關了，「詢問訂購」要跟著改
    const late = !board.on ? '' : !tabs.some(([, t]) => t.menu === board.first) ? 'half' : link && tabs.some(([, t]) => t.chat !== link.bot.chat) ? 'chat' : '';
    return {link: link ? {...link.bot, at: link.at, by: link.by, ok: !link.broken} : null, on: board.on, late, tabs: Object.fromEntries(tabs.map(([cat, t]) => [cat, t.fp])), at: board.at, by: board.by};
  }
  async check() { if (await this.db.get('line')) await this.ready().catch(err => { if (!['line_broken', 'line_busy', 'line_unavailable'].includes(err.code)) throw err; }); }      // 失效的話 ready() 已經記下來了；LINE 沒回應就用上次的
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
    if (old && old.id !== id) { await this.clear().catch(() => {}); await this.db.delete('line-menu'); }      // 換成別的官方帳號：原本那個帳號上的先拿掉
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
    await this.db.delete(['line', 'line-menu']); this.key = null;
  }

  /* ---------- 掛上去 ---------- */
  // 後台送來的一個分頁 → LINE 的圖文選單。不認得的一律退回
  menu({cat, size, areas, type, data}, tabs, chat, text) {
    const bad = why => { throw new Refuse(400, 'line_bad', {why}); }, whole = v => Number.isInteger(v) && v >= 0, {w, h} = size || {}; let bytes;
    if (!whole(w) || !whole(h) || w < 800 || w > 2500 || h < 250 || w / h < 1.45) bad('size'); if (!Array.isArray(areas) || !areas.length || areas.length > 20) bad('areas');
    try { bytes = unb64(data); } catch { bad('image'); } if (bytes.length > IMAGE_MAX) throw new Refuse(413, 'too_big'); if (!isPhoto(bytes) || !['image/png', 'image/jpeg'].includes(type)) bad('image');
    const site = `${allowedOrigins(this.env)[0]}/${this.env.GITHUB_REPO.split('/')[1]}/tw/`, page = p => ({type: 'uri', uri: site + p});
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
  // 每週整理：上次沒刪成的舊選單
  async tidy() { const board = await this.board(); if (board.old.length && await this.db.get('line')) await this.sweep((await this.ready()).token, board); }
}
