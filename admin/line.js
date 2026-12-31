// LINE 官方帳號：連結之後可以做兩件事，都是跟著台灣站的豆單走。跟 LINE 連線由登入服務做（cloudflare/line-desk.js），Channel secret 只存在那裡。
// - 自動回覆：客人問豆單，就回官網目前的圖片；新客人加入，送上介紹卡片。在「完成」那一頁打開或關掉；圖片在更新官網時一起做好（publish.js），這裡不用再送。
//   怎麼問才算、卡片的內容，跟登入中繼用同一份（cloudflare/line-asks.js、line-cards.js），所以「試試看」和預覽就是客人會收到的樣子。
// - 圖文選單：聊天室下方那塊選單。畫面和點選範圍在 line-menu.js；第一次由使用者看過樣子、按「放上 LINE」，之後更新台灣站時就一起換（publish.js 寫入官網後會叫 followSite）。
import {$, ICON, esc, busy, clock, complain, toast} from './common.js?v=20270101c';
import {IN_APP, me, staff, readFile, onChange, openAccount} from './account.js?v=20270101c';
import {siteData} from './data.js?v=20270101c';
import {toCanvas} from './engine.js?v=20270101c';
import {boardsFrom, layout, SIZE, HELLO} from './line-menu.js?v=20270101c';
import {CATS} from './sync.js?v=20270101c';
import {KEYWORDS, WHICH, understand} from '../cloudflare/line-asks.js?v=20270101c';
import {CARDS, factsOf} from '../cloudflare/line-cards.js?v=20270101c';

const dialog = $('#line-dialog'), view = $('#line-view'), box = $('#line-state'), foot = $('#line-foot'), LIMIT = 980000;      // LINE 的圖片上限是 1 MB
// state：登入服務說的情況（見 line-desk.js 的 state()）；want：照官網最新的資料，圖文選單應該長什麼樣子 [{cat, fp}]；pics：畫好的三張圖文選單；
// shots：客人問豆單時會收到的圖片 {哪一份: [檔名]}；facts：介紹卡片上的款數和最低價；trial：「試試看」打的那句話；turning：正在打開或關掉自動回覆；then：連結好了接著做什麼
const now = {state: null, trouble: '', want: null, handle: '', pics: null, cat: '', shots: {}, facts: {}, trial: '', turning: '', error: '', wrong: '', then: ''}, watchers = [];
export const onLine = fn => watchers.push(fn);
const tell = () => { for (const fn of watchers) fn(); if (dialog.open) paint(); };

/* ---------- 官網最新的資料、LINE 上的情況 ---------- */
// 登入後讀儲存庫裡的：剛更新過時，官網的網址要一兩分鐘才會換成新的
async function latest() {
  const data = await siteData('tw'); if (!me()) return data;
  const text = await readFile('tw/catalog.js'); return {...data, catalog: JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))};
}
const seen = () => latest().catch(() => siteData('tw'));                                // 只是要看的話，儲存庫讀不到就用官網上的
// 圖片和 PDF 要是同一次更新做的才算，跟 cloudflare/owner-check.js 的 sheetPics 一樣
const shotsOf = (c, cat) => { const list = (c.sheetPics || {})[cat] || [], pdf = (c.sheets || {})[cat], version = file => String(file).split('?v=')[1]; return !pdf || list.every(file => version(file) === version(pdf)) ? list : []; };
const note = data => { now.want = boardsFrom(data); now.shots = Object.fromEntries(now.want.map(b => [b.cat, shotsOf(data.catalog, b.cat)])); now.facts = factsOf(data.catalog); now.handle = ((data.site.platforms || []).find(p => p.id === 'line') || {}).handle || ''; };
const asking = {}, ask = (action = 'status') => asking[action] ||= staff('line', {action}).then(s => { now.state = s; return s; }).finally(() => { delete asking[action]; });
// 完成那一頁和這個視窗打開時都重新看一次。視窗打開時、自動回覆開著的時候，順便請登入服務跟 LINE 確認（check）
let sure = false; const unheard = () => replying() && now.state.reply.hook !== 'ready';
export async function checkLine() {
  if (!me() || !me().keeps) { now.state = null; now.trouble = now.wrong = ''; sure = false; tell(); try { note(await siteData('tw')); tell(); } catch { /* 沒有預覽也沒關係 */ } return; }
  try { const [data] = await Promise.all([seen(), ask(dialog.open ? 'check' : 'status')]); note(data); now.trouble = ''; if (!dialog.open && replying() && (unheard() || !sure)) { tell(); await ask('check'); } sure = true; } catch (err) { now.trouble = err.message; }
  tell(); if (dialog.open && now.pics && now.want && String(now.pics.map(p => p.fp)) !== String(now.want.map(b => b.fp))) show();      // 官網剛更新過：預覽跟著換
}
onChange(() => { now.state = null; now.trouble = now.wrong = ''; sure = false; if (dialog.open || $('[data-live=linemenu]')) checkLine(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && now.state && !foot.dataset.busy && !now.turning && (dialog.open || (unheard() && $('[data-live=linemenu]')))) checkLine(); });      // 去 LINE 後台改完設定再回來
const differs = (s, want) => want.some(b => s.tabs[b.cat] !== b.fp) || Object.keys(s.tabs).some(cat => !want.some(b => b.cat === cat)), behind = (s, want) => !!s.late || differs(s, want);
const whyOld = () => differs(now.state, now.want) ? '官網更新過，LINE 上還是舊的。' : now.state.late === 'chat' ? `聊天功能${now.state.link.chat ? '打開' : '關掉'}了，再更新一次，「詢問訂購」才會跟著改。` : '上次沒有換完，再更新一次就好。';
// none 還沒連結、off 連結了還沒放、same 一樣、old 官網更新過、broken 連結失效、wait 查看中
const stage = () => { const s = now.state; return !s || !now.want ? 'wait' : !s.link ? 'none' : !s.link.ok ? 'broken' : !s.on ? 'off' : behind(s, now.want) ? 'old' : 'same'; };

/* ---------- 做圖 ---------- */
async function picture(page) {
  const c = await toCanvas(page, 1), blob = (type, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('圖片做不出來，請關掉其他分頁再試一次。')), type, q));
  try { let b = await blob('image/png'); for (const q of [.92, .85, .75, .6]) { if (b.size <= LIMIT) break; b = await blob('image/jpeg', q); } return b; } finally { c.width = c.height = 0; }
}
// 內容沒變的不重畫。一次畫一份，視窗打開和更新剛好同時要畫也不會做兩次
let brush = Promise.resolve();
const draw = data => brush = brush.catch(() => {}).then(() => sketch(data));
async function sketch(data) {
  const old = now.pics || [], pics = []; for (const b of await layout(data)) { const kept = old.find(p => p.fp === b.fp); if (kept) { pics.push(kept); continue; } const blob = await picture(b.page); pics.push({cat: b.cat, name: b.name, fp: b.fp, areas: b.areas, count: b.count, blob, url: URL.createObjectURL(blob)}); }
  for (const p of old) if (!pics.includes(p)) setTimeout(() => URL.revokeObjectURL(p.url), 5000); now.pics = pics; if (!pics.some(p => p.cat === now.cat)) now.cat = pics.length ? pics[0].cat : ''; return pics;
}
const base64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => no(new Error('圖片讀取失敗，請再試一次。')); r.readAsDataURL(blob); });

/* ---------- 換到 LINE 上 ---------- */
// 只送有變的分頁；都一樣就不用做圖。別台裝置剛好也在換的話，登入服務會要求補送
async function push(data, following = false) {
  note(data); if (!now.want.length) throw new Error('台灣站目前沒有上架的豆子，沒有東西可以放。'); const s = await ask(); if (s.on ? !behind(s, now.want) : following) { tell(); return; }      // following：剛剛在別台裝置停用了，就不要又放上去
  const pics = await draw(data); if (dialog.open) preview();
  const tabs = pics.map(({cat, fp}) => ({cat, fp})), send = async list => staff('line', {action: 'show', tabs, menus: await Promise.all(list.map(async p => ({cat: p.cat, size: SIZE, areas: p.areas, type: p.blob.type, data: await base64(p.blob)})))}, {ms: 120000, again: false});
  try { now.state = await send(pics.filter(p => !s.on || s.tabs[p.cat] !== p.fp)); }
  catch (err) {
    if (err.code === 'line_need') now.state = await send(pics);
    else { const real = !err.status || err.status >= 500 ? await ask().catch(() => null) : null; if (!real || !real.on || behind(real, tabs)) { if (err.code === 'line_broken') await ask().catch(() => {}); tell(); throw err; } }      // 斷線的話，看一下是不是其實已經換好了
  }
  now.trouble = ''; tell();
}
// 開始更新官網時先問：LINE 上有沒有放（可能是別台裝置放的）。問不到就照上次知道的
export async function lineFollows() { if (!me() || !me().keeps) return false; try { return (await ask()).on; } catch { return !!now.state && now.state.on; } }
// 官網寫入之後：用剛送出去的內容，把 LINE 上的選單一起換掉。自動回覆的圖片是客人問的時候才去官網拿，不用在這裡換
export const followSite = async catalog => push({...await siteData('tw'), catalog}, true);

/* ---------- 自動回覆 ---------- */
const replying = () => !!(now.state && now.state.link && now.state.link.ok && now.state.reply && now.state.reply.on); export const answering = replying;
// force：LINE 的訊息目前送到別的地方，也改成送來這裡
export async function turnReply(force = false) {
  if (!me() || !me().keeps) { openAccount(); return; } const s = now.state; if (now.turning || (!s && !now.trouble)) return;
  if (!s) { checkLine(); return; } if (!s.link || !s.link.ok) { openLine('reply'); return; } if (!s.reply) { now.wrong = '登入服務正在更新，請一分鐘後再試。'; tell(); return; }
  const on = force || !s.reply.on, send = more => staff('line', {action: 'reply', on, ...more}, {ms: 60000, again: false}); now.turning = on ? '打開中' : '關掉中'; now.wrong = ''; tell();
  try {
    try { now.state = await send(force ? {force: true} : {}); }
    catch (err) {
      if (err.code === 'line_taken') { if (!confirm(`客人的訊息目前送到 ${err.why}。改成送來這裡，那邊就收不到了。要改嗎？`)) return; now.state = await send({force: true}); }
      else { const real = !err.status || err.status >= 500 || err.code === 'line_broken' ? await ask().catch(() => null) : null; if (!real || !real.reply || real.reply.on !== on) throw err; }      // 斷線的話，看一下是不是其實已經改好了
    }
    if (!on) toast('關掉了，客人不會再收到圖片和介紹卡片'); else if (!unheard()) toast('自動回覆打開了');
  } catch (err) { console.error(err); now.wrong = err.message; } finally { now.turning = ''; tell(); }
}
// 「試試看」：打一句客人會說的話，看會怎麼回
const nameOf = cat => cat === 'roasted' ? '熟豆單' : cat === 'green' ? '到港生豆的豆單' : '生豆代烘的豆單';
function guess(text) {
  if (!text.trim()) return ''; const r = understand(text); if (!r) return `${ICON.none}不會自動回，留給你們自己回`;
  return `${ICON.chat}${r.kind === 'which' ? `先問他「${esc(WHICH)}」` : r.kind === 'intro' ? '送上下面的介紹卡片' : `回${r.cats.map(nameOf).join('和')}，圖片加官網連結`}`;
}
document.addEventListener('input', event => { if (event.target.id !== 'line-try') return; now.trial = event.target.value; $('#line-guess').innerHTML = guess(now.trial); });
function replyRow(at) {
  const r = (now.state && now.state.reply) || {}, on = replying(), open = document.querySelector('.line-pics[open]') ? ' open' : '', go = (act, text) => `<button type="button" class="btn" data-act="${act}">${text}</button>`;
  const news = now.wrong && at !== 'broken' ? `<p class="form-error" role="alert">${esc(now.wrong)}</p>` : !on || now.turning ? '' : r.hook === 'moved' ? `<div class="notice"><p>LINE 的訊息被改成送到別的地方，現在客人只會收到 LINE 後台設定的文字。</p><div class="btns">${go('reply-back', '改回來')}</div></div>`
    : r.hook !== 'ready' ? `<div class="notice"><p>還差一步：到 LINE 後台的「回應設定」打開「Webhook」，LINE 才會把客人的訊息送過來。打開後回到這裡，提醒就會消失。</p><div class="btns"><a class="btn" href="${setting('response')}" target="_blank" rel="noopener">打開回應設定</a></div></div>`
    : `<p class="line-on">${ICON.check}開著，${r.sent ? `上次回覆是 ${clock(r.sent)}` : '還沒有客人問過'}</p>${r.lost ? `<div class="notice"><p>${clock(r.lost)} 有一次沒有回成功，客人只收到 LINE 後台設定的文字。下一次回成功，這個提醒就會消失。</p></div>` : ''}`;
  const shots = ['roasted', 'green', 'roasting'].map(cat => { const list = now.shots[cat] || [], name = CATS[cat].name; return `<figure><figcaption>${esc(name)}</figcaption>${list.length ? `<div>${list.map((file, i) => `<a href="../tw/assets/${esc(file)}" target="_blank" rel="noopener"><img src="../tw/assets/${esc(file)}" alt="${esc(name)}豆單，第 ${i + 1} 頁" width="150" height="212" loading="lazy"></a>`).join('')}</div>` : '<p class="fine">還沒有圖片，更新一次官網就會有。</p>'}</figure>`; }).join('');
  const cards = CARDS.map(c => `<li><a href="../${esc(c.page)}" target="_blank" rel="noopener"><img src="../${esc(c.photo)}" alt="" width="1000" height="650" loading="lazy"><b>${esc(c.title)}</b><small>${esc(c.text)}</small>${now.facts[c.id] ? `<em>${esc(now.facts[c.id])}</em>` : ''}<i>${esc(c.button)}</i></a></li>`).join('');
  return `<div class="line-row"><div><b id="reply-name">自動回覆</b><ul class="line-does"><li>客人問豆單，回官網目前的圖片和連結</li><li>沒說哪一種，先問是生豆還是熟豆</li><li>新客人加入，送上介紹卡片</li></ul></div>
      <button type="button" class="switch" role="switch" data-act="reply" aria-checked="${now.turning ? now.turning === '打開中' : on}" aria-labelledby="reply-name"${now.turning ? ' aria-busy="true"' : at === 'wait' ? ' disabled' : ''}><i></i></button>
      ${now.turning ? `<p class="line-on"><span class="spin" aria-hidden="true"></span>${now.turning}</p>` : news}
      <details class="more line-pics"${open}><summary>看客人會收到什麼</summary>
        <label class="field"><span>試試看，客人會怎麼問</span><input type="text" id="line-try" value="${esc(now.trial)}" placeholder="請問有豆單嗎" maxlength="60" autocomplete="off" enterkeyhint="done"></label><p class="line-guess" id="line-guess" aria-live="polite">${guess(now.trial)}</p>
        <h3>豆單圖片</h3><div class="line-shots">${shots}</div><h3>新客人加入時的介紹卡片</h3><ul class="line-cards">${cards}</ul>
        <p class="fine">更新台灣站，圖片、款數和價格都會跟著換。剛好傳${[...KEYWORDS.roasted.slice(0, 1), ...KEYWORDS.green, ...KEYWORDS.roasting.slice(0, 1)].map(w => `「${esc(w)}」`).join('')}時，文字和連結是 LINE 後台的「自動回應訊息」回的，請不要刪掉。</p></details></div>`;
}

/* ---------- 「完成」那一頁的區塊 ---------- */
export function lineCard() {
  const s = now.state, at = !me() || !me().keeps ? 'out' : now.trouble ? 'trouble' : stage(), link = s && s.link, go = (text, quiet) => `<button type="button" class="${quiet ? 'link' : 'btn'}" data-act="line">${text}</button>`, says = text => `<p class="fine">${text}</p>`;
  const trial = '聊天室下方的選單，直接看得到台灣站的豆單和價格。', [text, button] = {
    out: [says(trial), go('看看樣子', true)], none: [says(trial), go('看看樣子', true)], wait: [says('查看 LINE 目前的情況'), ''], trouble: [says(trial), go('看看樣子', true)], broken: [says('重新連結之後才能更新。'), go('看選單', true)],
    off: [says('目前是你在 LINE 後台做的那一份，也可以換成直接看得到豆單和價格的。'), go('看看樣子', true)], same: [says('和官網一樣。更新台灣站時會一起換。'), go('看選單', true)], old: [at === 'old' ? `<div class="notice"><p>${whyOld()}</p><div class="btns">${go('更新到 LINE')}</div></div>` : '', '']
  }[at];
  return `${at === 'trouble' ? `<div class="notice bad"><p>${esc(now.trouble)}</p></div>` : at === 'broken' ? `<div class="notice bad"><p>LINE 的連結失效了，要重新連結一次。</p><div class="btns">${go('重新連結')}</div></div>` : ''}
    <div class="line-card">${replyRow(at)}<div class="line-row"><div><b>圖文選單</b>${at === 'old' ? '' : text}</div>${button}${at === 'old' ? text : ''}</div></div>
    <p class="fine line-foot">${link ? `已連結 ${esc(link.name)}　${esc(link.premium || link.id)}` : at === 'none' ? '還沒連結 LINE 官方帳號，打開時會帶你設定，只要做一次。' : ''}</p>`;
}

/* ---------- 視窗 ---------- */
// then = 'reply'：從自動回覆的開關過來的，只顯示連結的步驟；連結好了就關掉視窗，接著打開
export function openLine(then = '') {
  now.then = then; now.error = ''; box.dataset.at = ''; view.hidden = !!then; $('#line-title').textContent = then ? '連結 LINE 官方帳號' : 'LINE 圖文選單';
  if (!dialog.open) dialog.showModal(); paint(); if (!then) show(); checkLine().then(goOn);
}
// 連結好了（剛剛在這裡連的，或是在別台裝置已經連過）：回到開關那裡，接著打開
function goOn() { if (now.then !== 'reply' || !dialog.open || !now.state || !now.state.link || !now.state.link.ok) return; dialog.close(); if (!replying()) turnReply(); }
let drawing = 0;
async function show() {
  const my = ++drawing; if (!now.pics) view.innerHTML = '<p class="loading"><span class="spin" aria-hidden="true"></span>照官網目前的豆單畫選單</p>';
  try { const data = await seen(); await draw(data); if (my === drawing) { note(data); preview(); paint(); } }
  catch (err) { console.error(err); if (my === drawing && !now.pics) view.innerHTML = `<div class="notice bad"><p>選單畫不出來。${esc(err.message)}</p><div class="btns"><button type="button" class="btn" data-line="redraw">再試一次</button></div></div>`; }
}
// 跟在 LINE 裡一樣，點分頁會切換
const pct = (v, all) => (v / all * 100).toFixed(3) + '%';
function preview() {
  const p = (now.pics || []).find(x => x.cat === now.cat); if (!p) { view.innerHTML = '<div class="notice"><p>台灣站目前沒有上架的豆子。</p></div>'; return; }
  const spot = a => `style="left:${pct(a.x, SIZE.w)};top:${pct(a.y, SIZE.h)};width:${pct(a.w, SIZE.w)};height:${pct(a.h, SIZE.h)}" aria-label="${esc(a.label)}"`;
  view.innerHTML = `<div class="line-menu"><img src="${p.url}" width="${SIZE.w}" height="${SIZE.h}" alt="${esc(p.name)}，${p.count} 款">${p.areas.map(a => a.do === 'tab' ? `<button type="button" data-line="tab:${a.to}" ${spot(a)}></button>` : a.do === 'ask' ? `<button type="button" data-line="hello" ${spot(a)}></button>` : `<a href="../tw/${esc(a.page)}" target="_blank" rel="noopener" ${spot(a)}></a>`).join('')}</div>
    <div class="line-under"><p class="fine">客人看到的就是這樣，分頁和按鈕都可以點點看。</p><button type="button" class="link" data-line="save">存成圖片</button></div>`;
}
// 官網上寫的是基本 ID（@ 加三個數字、五個字母）時，直接打開那個帳號的設定頁；付費換過的 ID 網址不一樣，就從首頁進去
const direct = () => /^@\d{3}[a-z]{5}$/.test(now.handle), setting = page => `https://manager.line.biz/${direct() ? `account/${now.handle}/setting/${page}` : ''}`, manager = text => `<a href="${setting('messaging-api')}" target="_blank" rel="noopener">${text}</a>`;
const connect = (s, again) => `<form id="line-form" novalidate>${again ? `<h3>重新連結</h3><p class="fine">到 ${manager(direct() ? `${now.handle} 的 Messaging API 設定` : 'LINE 官方帳號管理後台')}${direct() ? '' : '的「設定」→「Messaging API」'}，複製現在的 Channel ID 和 Channel secret。</p>` : `${now.then ? '' : '<h3>連結 LINE 官方帳號，只要做一次</h3>'}
    <ol class="line-steps">${direct() ? `<li>打開 ${manager(`${now.handle} 的 Messaging API 設定`)}，用管理這個帳號的 LINE 登入。手機 App 裡沒有這個設定，要用瀏覽器打開，最好用電腦。要有「管理員」權限才能設定。</li><li>` : `<li>用瀏覽器打開 ${manager('LINE 官方帳號管理後台')}（最好用電腦，手機 App 裡沒有這個設定），選你的帳號，按右上角的「設定」。要有「管理員」權限才能設定。</li><li>左邊選「Messaging API」，`}按「啟用 Messaging API」，照畫面選擇或新增服務提供者（Provider），再按「同意」。服務提供者<b>選好之後就不能換</b>，請用公司自己的；隱私權政策和服務條款可以留空。</li><li>同一頁會出現 Channel ID 和 Channel secret，複製貼到下面。</li></ol>`}
    <label class="field"><span>Channel ID</span><input type="text" id="line-id" inputmode="numeric" maxlength="20" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next"></label>
    <label class="field"><span>Channel secret</span><input type="text" id="line-secret" maxlength="60" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go"></label>
    <p class="form-error" id="line-form-error" role="alert" hidden></p><button type="submit" class="btn wide" id="line-link">連結</button><p class="fine">Channel secret 會加密存在後台的登入服務，之後不會再顯示，也不會出現在網站上。連結時不會動到現在的選單。</p></form>`;
function paint() {
  const s = now.state, who = me(), at = !who ? 'out' : !who.keeps ? 'token' : now.trouble && !s ? 'trouble' : stage(), link = s && s.link, error = now.error ? `<p class="form-error" role="alert">${esc(now.error)}</p>` : '';
  const other = link && now.handle && ![link.id, link.premium].includes(now.handle) ? `<div class="notice"><p>官網上寫的 LINE 是 ${esc(now.handle)}，這裡連到的是 ${esc(link.premium || link.id)}。不對的話，請取消連結再連一次。</p></div>` : '';
  const quiet = link && !link.chat ? '<div class="notice"><p>這個帳號的「聊天」目前是關的，客人傳訊息你會看不到，所以「詢問訂購」先改成打開官網的聯絡頁。到 LINE 後台的「回應設定」打開聊天，再回到這裡更新一次就好。</p></div>' : '';
  const head = link ? `<p class="line-who">已連結 <b>${esc(link.name)}</b> ${esc(link.premium || link.id)}</p>` : '', more = link ? `<details class="more"><summary>停用或取消連結</summary><div class="btns">${s.on ? '<button type="button" class="btn quiet" data-line="off">停用，換回原本的選單</button>' : ''}<button type="button" class="btn warn" data-line="unlink">取消連結</button></div></details>` : '';
  const html = {
    out: () => '<p>登入後就能放上 LINE。</p><button type="button" class="btn wide" data-line="login">登入</button>',
    token: () => '<div class="notice"><p>現在是用 Token 連結的。請改用「用 GitHub 登入」或業主帳號登入，才能放上 LINE。</p></div>',
    trouble: () => `<div class="notice bad"><p>${esc(now.trouble)}</p><div class="btns"><button type="button" class="btn" data-line="again">再試一次</button></div></div>`,
    wait: () => '<p class="loading"><span class="spin" aria-hidden="true"></span>查看 LINE 目前的情況</p>',
    none: () => connect(s), broken: () => `<div class="notice bad"><p>LINE 的連結失效了，多半是 Channel secret 在 LINE 後台重新產生過。${s.on ? '客人還是看得到原本那一份選單，只是不會再更新。' : ''}</p></div>${connect(s, true)}${more}`,
    off: () => `${head}${other}${quiet}<p class="fine">放上去之後，你在 LINE 後台做的圖文選單會先收起來，不會被刪掉；停用這裡的選單，它就會回來。</p>${more}`,
    old: () => `${head}${other}${quiet}<div class="notice"><p>${whyOld()}</p></div>${more}`,
    same: () => `${head}${other}${quiet}<p class="line-ok">${ICON.check}LINE 上的選單和官網一樣</p><p class="fine">${clock(s.at)} ${esc(s.by)}更新。之後更新台灣站，LINE 會一起換；客人重新進入聊天室就會看到新的。電腦版 LINE 不會顯示圖文選單。</p>${more}`
  }[at]();
  // 正在貼 Channel ID 的時候不要重畫，免得貼到一半不見
  if (!((at === 'none' || at === 'broken') && box.dataset.at === at && $('#line-form'))) box.innerHTML = error + html; else if (now.error) complain($('#line-form-error'), now.error);
  box.dataset.at = at; if (!foot.dataset.busy) { foot.hidden = at !== 'off' && at !== 'old'; foot.innerHTML = foot.hidden ? '' : `<button type="button" class="btn" data-line="push">${at === 'off' ? '放上 LINE' : '更新到 LINE'}</button>`; }
}
// 選單列上的動作：做的時候按鈕顯示進度，失敗就把原因寫在上面
async function act(button, text, fn, done) {
  now.error = ''; foot.dataset.busy = 1; let ok = false;
  try { await busy(button, text, fn); ok = true; } catch (err) { console.error(err); now.error = err.message; } delete foot.dataset.busy; tell(); if (ok) toast(done); else box.scrollIntoView({block: 'nearest'});
}
const LINE = {
  tab(cat) { now.cat = cat; preview(); const b = $('.line-menu button', view); if (b) b.focus({preventScroll: true}); }, hello() { toast(now.state && now.state.link && !now.state.link.chat ? '客人按這裡會打開官網的聯絡頁' : `客人按這裡會打開鍵盤，開頭先打好「${HELLO}」`); },
  login: () => openAccount(), redraw: () => show(), again() { now.trouble = ''; paint(); checkLine(); },
  push: (_, b) => act(b, '更新中⋯', async () => push(await latest()), 'LINE 圖文選單更新好了'),
  off(_, b) { if (confirm('停用後，客人會看到你在 LINE 後台做的圖文選單。之後按「放上 LINE」就能再打開。確定停用？')) act(b, '停用中⋯', async () => { now.state = await staff('line', {action: 'off'}, {ms: 60000}); }, '已停用，換回原本的選單'); },
  async unlink(_, b) {
    if (!confirm(`取消後，${now.state.reply && now.state.reply.on ? '客人不會再收到豆單圖片，' : ''}這裡的選單會從 LINE 拿掉，換回你在 LINE 後台做的。要再使用時，得重新貼一次 Channel ID 和 Channel secret。確定取消連結？`)) return;
    await act(b, '取消中⋯', async () => {
      try { now.state = await staff('line', {action: 'unlink'}, {ms: 60000}); }
      catch (err) { if (!['line_broken', 'line_unavailable', 'line_rejected', 'line_busy'].includes(err.code) || !confirm(`${err.message}\n\n現在拿不掉 LINE 上的選單。還是要取消連結嗎？取消後，選單會一直停在現在的樣子。`)) throw err; now.state = await staff('line', {action: 'unlink', force: true}, {ms: 60000}); }
    }, '已取消連結');
  },
  // 手機用分享選單存到相簿，電腦直接下載。微信等 App 裡兩種都不行，只能長按圖片
  async save() {
    if (IN_APP) { $('.line-menu', view).classList.add('hold'); $('.line-under .fine', view).textContent = '長按上面的圖片，選「儲存圖片」。'; return; }
    const p = now.pics.find(x => x.cat === now.cat), file = new File([p.blob], `LINE 圖文選單 ${p.name}.${p.blob.type === 'image/png' ? 'png' : 'jpg'}`, {type: p.blob.type});
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({files: [file]})) { try { await navigator.share({files: [file]}); return; } catch (err) { if (err.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = p.url; a.download = file.name; dialog.append(a); a.click(); a.remove();
  }
};
dialog.addEventListener('click', event => { const b = event.target.closest('[data-line]'); if (!b || b.disabled) return; const [name, value] = b.dataset.line.split(':'); LINE[name](value, b); });
box.addEventListener('submit', async event => {
  event.preventDefault(); const id = $('#line-id').value.trim(), secret = $('#line-secret').value.trim(), error = $('#line-form-error'), field = f => { $(f).focus(); }; complain(error, '');
  if (!id || !secret) { complain(error, id ? '請貼上 Channel secret。' : '請貼上 Channel ID。'); field(id ? '#line-secret' : '#line-id'); return; }
  try { now.state = await busy($('#line-link'), '連結中⋯', () => staff('line', {action: 'link', id, secret}, {ms: 60000, again: false})); now.error = now.trouble = ''; box.dataset.at = ''; tell(); toast(`已連結 ${now.state.link.name}`); goOn(); }
  catch (err) { complain(error, err.message); if (err.why) field(err.why === 'id' ? '#line-id' : '#line-secret'); }
});
box.addEventListener('keydown', event => { if (event.key === 'Enter' && event.target.id === 'line-id' && !event.isComposing) { event.preventDefault(); $('#line-secret').focus(); } });
