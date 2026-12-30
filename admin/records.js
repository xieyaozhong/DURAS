// 豆單紀錄：做過的豆單都留一份。存成圖片、PDF、列印或更新官網時自動存，不必另外按。
// 先存在這台裝置（IndexedDB），登入後再送到後台（cloudflare/owner-desk.js 的 /owner/menu），換手機、換電腦都看得到；沒網路時下次再補送。
// 內容和版型完全一樣的豆單算同一份，只補記「又做成了什麼」；改過再做就是新的一份。
import {$, ICON, esc, toast, clock, database} from './common.js?v=20261230c';
import {me, staff, onChange, openAccount} from './account.js?v=20261230c';
import {SITES, CATS} from './sync.js?v=20261230c';

const db = database('duras-records', {records: {keyPath: 'id'}}), box = $('#records-body'), dialog = $('#records-dialog'), HERE_MAX = 60;
const MADE = {png: '圖片', pdf: 'PDF', print: '列印', draft: '先存著'};
const memory = new Map();                                        // 不能用 IndexedDB 時（無痕視窗），至少這次看得到
const here = {
  async all() { try { for (const r of await db('records', 'readonly', s => s.getAll())) if (!memory.has(r.id)) memory.set(r.id, r); } catch { /* 用記憶體裡的 */ } return [...memory.values()].sort((a, b) => a.id < b.id ? 1 : -1); },
  async put(r) { memory.set(r.id, r); try { await db('records', 'readwrite', s => s.put(r)); } catch { /* 只在這次有效 */ } },
  async drop(id) { memory.delete(id); try { await db('records', 'readwrite', s => s.delete(id)); } catch { /* ignore */ } }
};
const newId = () => `${Date.now().toString(36)}-${[...crypto.getRandomValues(new Uint8Array(6))].map(b => (b % 36).toString(36)).join('')}`;

/* ---------- 存一份 ---------- */
// 內容指紋：品項、價格、文字和版型都一樣才會相同；品項的流水號、官網編號、官網圖片不會印在豆單上，不算
const tidy = v => Array.isArray(v) ? v.map(tidy) : v && typeof v === 'object' ? Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => [k, tidy(v[k])]) : v;      // 欄位先後不同也算一樣
export function fingerprint({doc, st}) {
  const {stamp, was, left, ...d} = doc, s = JSON.stringify(tidy([{...d, items: d.items.map(({id, ref, pic, ...i}) => i), extras: d.extras.map(({id, ref, ...x}) => x)}, st.template, st.format, st.logo, st.logoSize, st.logoColor, st.logoForm, st.show, st.by[st.template] || {}]));
  let a = 0x9e3779b9, b = 0x85ebca6b; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ c, 0x5bd1e995) >>> 0; b ^= b >>> 15; }
  return a.toString(36) + (b >>> 0).toString(36);
}
let cloud = [], more = false;
// kind：png、pdf、print、draft，或 site（更新了官網，site 是 {region, cat}）。make()：縮圖與豆單本身，要存新的一份時才做
export async function keep(kind, {fp, meta, site, make}) {
  const old = (await here.all()).find(r => r.fp === fp) || cloud.find(r => r.fp === fp), stamp = site ? {...site, at: Date.now(), by: (me() || {}).name || ''} : null;
  if (old && kind === 'draft') return old;
  if (old) {
    const r = {...old, made: [...new Set([...old.made, ...(MADE[kind] ? [kind] : [])])], site: stamp || old.site}; if (JSON.stringify([r.made, r.site]) === JSON.stringify([old.made, old.site])) return r;
    if (!r.sheet) Object.assign(r, await make());                                                                                      // 別台裝置做的：這裡也留一份，後台那份要是被刪了還能補
    cloud = cloud.map(x => x.id === r.id ? {...x, made: r.made, site: r.site} : x); await here.put({...r, todo: old.todo || 'mark', mark: {made: r.made, ...(site ? {site} : old.mark && old.mark.site ? {site: old.mark.site} : {})}}); flush(); return r;
  }
  const r = {id: newId(), at: Date.now(), by: '', fp, ...meta, made: MADE[kind] ? [kind] : [], site: stamp, ...await make(), todo: 'put'};
  await here.put(r); flush(); return r;
}

/* ---------- 送到後台 ---------- */
let sending = null;
export function flush() {
  if (!sending) sending = (async () => {
    if (!me() || !me().keeps) return;
    for (const r of (await here.all()).filter(x => x.todo).reverse()) {
      const {todo, mark, sheet, by, ...menu} = r;
      try {
        let got; if (todo === 'mark') try { got = await staff('menu', {action: 'mark', id: r.id, ...mark}); } catch (err) { if (err.code !== 'no_menu' || !sheet) throw err; }
        if (!got) got = await staff('menu', {action: 'put', id: r.id, menu, sheet});
        const now = memory.get(r.id); if (now && now.todo === todo && JSON.stringify([now.made, now.site]) === JSON.stringify([r.made, r.site])) { const {todo: _, mark: __, ...rest} = now; await here.put({...rest, by: got.menu.by}); }
        const seen = {...got.menu, thumb: r.thumb || ''}; cloud = cloud.some(x => x.id === r.id) ? cloud.map(x => x.id === r.id ? {...x, ...seen} : x) : [seen, ...cloud].sort((a, b) => a.id < b.id ? 1 : -1);
      } catch (err) {
        if (err.code === 'too_big' && sheet && sheet.logo) { await here.put({...r, sheet: {...sheet, logo: null}}); continue; }      // 自己上傳的 Logo 太大：先存內容和版型
        if (!err.status || err.status >= 500 || err.status === 401 || err.status === 403) return;                                   // 沒網路或沒權限：下次再送
        await here.put({...r, todo: '', failed: err.code});
      }
    }
    const extra = (await here.all()).filter(r => !r.todo).slice(HERE_MAX); for (const r of extra) await here.drop(r.id);             // 後台有了，這台裝置只留最近的
  })().finally(() => { sending = null; if (dialog.open) draw(); });
  return sending;
}
onChange(() => { cloud = []; more = false; if (dialog.open) load(); else flush(); }); addEventListener('online', () => flush());

/* ---------- 看紀錄 ---------- */
let ctx = null, status = '', only = '', opened = new Set();
export function openRecords(options) { ctx = options; status = ''; opened = new Set(); if (!dialog.open) dialog.showModal(); draw(); load(); }
async function load(before = '') {
  if (!me() || !me().keeps) { status = ''; draw(); return; }
  status = 'loading'; draw(); await flush();
  try { const got = await staff('menu', {action: 'list', limit: 24, before}); cloud = before ? [...cloud, ...got.menus.filter(m => !cloud.some(x => x.id === m.id))] : got.menus; more = got.more; status = ''; }
  catch (err) { status = err.message; }
  draw();
}
const placeOf = r => r.cat ? `${SITES[r.region]} ${CATS[r.cat].name}` : SITES[r.region], monthOf = r => { const d = new Date(r.at); return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月`; };
async function draw() {
  const mine = await here.all(), user = me(), ids = new Set(cloud.map(r => r.id)), last = cloud.length ? cloud[cloud.length - 1].id : '';
  // 後台的清單，加上還沒送出去的；沒登入或連不上時就看這台裝置的
  const all = [...cloud, ...mine.filter(r => !ids.has(r.id) && (r.todo || r.failed || !user || !user.keeps || (status === 'loading' && !cloud.length) || (status && status !== 'loading' && r.id > last)))].filter(r => !r.gone).sort((a, b) => a.id < b.id ? 1 : -1), list = only ? all.filter(r => r.region === only) : all;
  // 同一天、同一份的幾個版本收在一起，只顯示最新的
  const groups = []; for (const r of list) { const key = [new Date(r.at).toDateString(), r.region, r.cat, r.title, r.headline].join('|'), g = groups.find(x => x.key === key); if (g) g.rows.push(r); else groups.push({key, rows: [r]}); }
  const tags = r => [r.site ? `<i class="on">更新過${SITES[r.site.region]}</i>` : '', ...r.made.map(k => MADE[k] ? `<i>${MADE[k]}</i>` : ''), r.todo && user && user.keeps ? '<i>等待上傳</i>' : ''].join('');
  const row = r => `<li class="rec"><button type="button" class="rec-open" data-rec="open:${r.id}">${r.thumb ? `<img src="${esc(r.thumb)}" alt="" loading="lazy">` : `<span class="no-pic">${ICON.sheet}</span>`}<span class="rec-text"><b>${esc([r.title, r.headline].filter(Boolean).join(' ') || '沒有標題的豆單')}</b><small>${esc(placeOf(r))}，<span>${r.count} 款</span></small><small>${clock(r.at)}${r.by ? '　' + esc(r.by) : ''}</small><span class="rec-tags">${tags(r)}</span></span></button><button type="button" class="rec-del" data-rec="remove:${r.id}" aria-label="刪除這份紀錄">${ICON.bin}</button></li>`;
  let month = ''; const rows = groups.map(g => { const m = monthOf(g.rows[0]), head = m === month ? '' : `<li class="rec-month"><h3>${m}</h3></li>`, rest = g.rows.slice(1), open = opened.has(g.key); month = m; return `${head}${row(g.rows[0])}${rest.length ? open ? rest.map(row).join('') : `<li class="rec-more"><button type="button" class="link" data-rec="versions:${esc(g.key)}">同一天還有 ${rest.length} 個版本</button></li>` : ''}`; }).join('');
  const both = all.some(r => r.region === 'tw') && all.some(r => r.region === 'cn'), wait = status === 'loading';
  box.innerHTML = `${!user ? '<div class="notice"><p>現在只看得到這台裝置做的豆單。登入後會存到後台，換手機、換電腦都看得到。</p><div class="btns"><button type="button" class="btn" data-rec="login">登入</button></div></div>' : !user.keeps ? '<div class="notice"><p>用 Token 登入時，豆單紀錄只存在這台裝置。</p></div>' : status && !wait ? `<div class="notice bad"><p>${esc(status)}先顯示這台裝置有的。</p><div class="btns"><button type="button" class="btn" data-rec="reload">再試一次</button></div></div>` : ''}
    ${both || only ? `<div class="chips rec-filter" role="group" aria-label="篩選">${[['', '全部'], ['tw', '台灣'], ['cn', '大陸']].map(([k, n]) => `<button type="button" class="chip" data-rec="only:${k}" aria-pressed="${only === k}">${n}</button>`).join('')}</div>` : ''}
    ${groups.length ? `<ul class="recs">${rows}</ul>` : wait ? '' : `<p class="rec-empty">還沒有紀錄。存成圖片、PDF、列印，或更新官網時，會自動留一份在這裡。</p>`}
    ${wait ? '<p class="loading"><span class="spin" aria-hidden="true"></span>讀取後台的紀錄</p>' : more ? '<div class="btns"><button type="button" class="btn quiet wide" data-rec="older">看更早的豆單</button></div>' : ''}`;
}
async function open(id, button) {
  const mine = (await here.all()).find(r => r.id === id); let sheet = mine && mine.sheet;
  if (!sheet) { button.classList.add('is-busy'); try { sheet = (await staff('menu', {action: 'get', id})).sheet; } catch (err) { toast(err.message); return; } finally { button.classList.remove('is-busy'); } }
  const at = (mine || cloud.find(r => r.id === id) || {}).at; if (await ctx.open(sheet)) { dialog.close(); toast(`已打開 ${clock(at || Date.now())} 的豆單`, '復原', ctx.undo, 9000); } else toast('這份紀錄打不開');
}
async function remove(id) {
  const mine = (await here.all()).find(r => r.id === id), was = cloud.find(r => r.id === id), kept = !!was || !!(mine && !mine.todo && me() && me().keeps);
  const back = async () => { try { if (kept) await staff('menu', {action: 'restore', id}); if (mine) await here.put(mine); if (was) cloud = [...cloud, was].sort((a, b) => a.id < b.id ? 1 : -1); } catch (err) { toast(err.message); } draw(); };
  try { if (kept) await staff('menu', {action: 'remove', id}); } catch (err) { if (err.code !== 'no_menu') { toast(err.message); return; } }
  await here.drop(id); cloud = cloud.filter(r => r.id !== id); draw(); toast('已刪除這份紀錄', '復原', back, 9000);
}
dialog.addEventListener('click', event => {
  const b = event.target.closest('[data-rec]'); if (!b) return; const n = b.dataset.rec.indexOf(':'), act = n < 0 ? b.dataset.rec : b.dataset.rec.slice(0, n), value = n < 0 ? '' : b.dataset.rec.slice(n + 1);
  if (act === 'open') open(value, b); else if (act === 'remove') remove(value); else if (act === 'only') { only = value; draw(); } else if (act === 'versions') { opened.add(value); draw(); } else if (act === 'older') load(cloud[cloud.length - 1].id); else if (act === 'reload') load(); else if (act === 'login') openAccount();
});
