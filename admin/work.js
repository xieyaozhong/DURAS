// 做到一半的豆單：登入後，修改會自動存到後台（cloudflare/owner-desk.js 的 /owner/work），在微信、LINE、瀏覽器或別台裝置打開都能接著改。
// 每次修改先存在這台裝置（menu.js），停一下再送出去；沒登入或沒網路時只存在裝置上，之後補送。
// 兩台裝置都改過時逐格合併，各改各的都留著；同一格都改過就用比較晚的，另一份放進豆單紀錄。
import {same} from './common.js?v=20270101a';
import {me, staff, onChange} from './account.js?v=20270101a';

/* ---------- 合併（只做計算，不碰畫面和網路） ---------- */
const plain = v => !!v && typeof v === 'object' && !Array.isArray(v), QUIET = new Set(['ref', 'v', 'stamp', 'was', 'left']);      // QUIET：不是使用者打的，不一樣也不用提
// base：兩邊上次一樣時的內容。late：mine 是不是比較晚改的。回傳 {sheet, clash}，clash 是兩邊都改過的同一格。增減過價格欄就對不上格子，回傳 null
export function merge(base, mine, theirs, late) {
  const clash = [], cols = s => s.doc.columns.length, shifted = (a, b) => cols(a) !== cols(base) && !same(b.doc.items, base.doc.items); if (shifted(mine, theirs) || shifted(theirs, mine)) return null;
  const cell = (b, m, t, path) => {
    const name = path.at(-1), both = test => test(m) && test(t); if (name === 'id') return m ?? t;      // 流水號用自己的，正在打字的那一格才不會跑掉
    if (same(m, t) || same(t, b)) return m; if (same(m, b)) return t;
    if (both(plain)) { const out = {}; for (const k of new Set([...Object.keys(t), ...Object.keys(m)])) { const v = cell(plain(b) ? b[k] : undefined, m[k], t[k], [...path, k]); if (v !== undefined) out[k] = v; } return out; }
    if (both(Array.isArray)) { if (name === 'items' || name === 'extras') return list(b || [], m, t, path); if (name === 'prices' && b && both(l => l.length === b.length)) return m.map((v, i) => cell(b[i], v, t[i], [...path, i])); }
    if (!QUIET.has(name)) clash.push(path.join('.')); return late ? m : t;
  };
  // 同一款豆子：流水號或官網編號有一個一樣就是。更新官網後才有官網編號，重新帶入官網資料會換流水號
  function list(b, m, t, path) {
    const names = new Map(); let n = 0; const key = x => { const ways = ['i ' + x.id, ...(x.ref ? ['r ' + x.ref] : [])], k = ways.map(w => names.get(w)).find(Boolean) || ++n; for (const w of ways) names.set(w, k); return k; };
    const once = l => { const found = new Map(); for (const x of l) { const k = key(x); found.set(found.has(k) ? 'i ' + x.id : k, x); } return found; }, [B, M, T] = [b, m, t].map(once), out = new Map();      // 同一份裡有兩款官網編號一樣的，各算各的
    for (const k of new Set([...T.keys(), ...M.keys()])) {
      const old = B.get(k), a = M.get(k), z = T.get(k);
      if (a && z) out.set(k, cell(old, a, z, [...path, k])); else if (!old || !same(old, a || z)) out.set(k, a || z);      // 只有一邊有：新增的留著；另一邊刪掉的，這邊沒改過才跟著刪
    }
    // 順序照調整過的那一邊；另一邊新增的，接在它原本前一款的後面
    const order = X => [...X.keys()].filter(k => B.has(k) && M.has(k) && T.has(k)).join(), lead = order(M) !== order(B) && (late || order(T) === order(B)) ? M : T, rest = lead === M ? T : M, row = [...lead.keys()].filter(k => out.has(k)); let last = null;
    for (const k of rest.keys()) { if (!out.has(k)) continue; if (!row.includes(k)) row.splice(last === null ? 0 : row.indexOf(last) + 1, 0, k); last = k; }
    return row.map(k => out.get(k));
  }
  return {sheet: cell(base, mine, theirs, []), clash};
}
// here：這台裝置的 {sheet, at: 最後修改的時間（0 是從官網帶入後沒動過）, mark: 上次跟後台一致時的 {who, rev, base}，next 是送出去還沒等到回覆的}
export const dirty = here => !!here && here.at > 0 && (!here.mark || !same(here.sheet, here.mark.base));
// there：後台的 {rev, at, sheet}，沒有就是空的。site：官網目前的內容；兩邊都是從它開始改的時候，拿來當合併的基準
// 回傳 do：'none'、'take' 換成後台的、'push' 送出去（base 是要附的 rev）、'join' 換成合併好的 sheet；lost 是被蓋掉、要放進豆單紀錄的內容
export function settle(here, there, who, site) {
  const mark = here && here.mark && here.mark.who === who ? here.mark : null, changed = dirty(here), rev = there ? there.rev : '';
  if (!rev) return changed || mark ? {do: 'push', base: ''} : {do: 'none'};
  if (mark && mark.rev === rev) return changed ? {do: 'push', base: rev} : {do: 'none'};
  if (!changed || same(here.sheet, there.sheet)) return {do: 'take'};
  const late = here.at > there.at, stamp = s => s ? s.doc.stamp : '', base = mark && mark.base || (stamp(site) && stamp(site) === stamp(here.sheet) && stamp(site) === stamp(there.sheet) ? site : null);
  const both = base && merge(base, here.sheet, there.sheet, late); if (both) return {do: 'join', sheet: both.sheet, ...(both.clash.length ? {lost: late ? there.sheet : here.sheet} : {})};
  return late ? {do: 'push', base: rev, lost: there.sheet} : {do: 'take', lost: here.sheet};
}

/* ---------- 送出與取回 ---------- */
// desk 是 menu.js 提供的：
//   ready() 等豆單讀進來   busy() 正在拖曳，先別換   flush() 馬上存到這台裝置   all() → Map(哪一份 → here)   mark(id, mark) 記下跟後台對過的樣子
//   put(id, sheet, at, mark) 換成這個內容   clean(sheet) → 只留認得的欄位，不能用就丟出錯誤   site(id) → 官網目前的內容，沒有就 null   lost(id, sheet) 放進豆單紀錄
//   needs(sheet) → 用到的圖   has(圖)   pack(圖) → 要上傳的   hold(圖, 內容) 收下   show(狀態, 換了哪些) 更新畫面。狀態：here 只在這台裝置、saving、saved、later 暫時送不出去
let desk = null, who = '', skew = 0, known = new Set(), pulled = false, running = null, again = false, timer = 0, tries = 0, seen = 0, account = 0, turn = 0, first, firstDone;
const skip = new Set(), news = [], SWITCHED = new Error('換了帳號'), pause = ms => new Promise(ok => setTimeout(ok, ms));
const on = () => !!(me() && me().keeps), copy = v => JSON.parse(JSON.stringify(v)), all = () => desk.all(), show = state => desk.show(state, news.splice(0));
const here = id => { const e = all().get(id); return e && {...e, sheet: copy(e.sheet), at: e.at > 1 ? e.at + skew : e.at}; };              // 時間都換成登入服務的時鐘來比
const renew = () => { first = new Promise(ok => { firstDone = ok; }); }; renew();
// 等第一次跟後台對過（或連不上），最多等 5 秒；沒登入就不用等
export const caught = () => on() ? Promise.race([first, pause(5000)]) : Promise.resolve();
// account 每換一次帳號就加一：上一個帳號還在路上的，不能送到這個帳號、也不能收進來
async function ask(body, options) {
  if (turn !== account) throw SWITCHED; const got = await staff('work', body, options); if (turn !== account) throw SWITCHED;
  if (got.who) who = got.who; if (got.now) skew = got.now - Date.now(); return got;
}

// 內容裡用到的圖：這裡沒有的先拿回來，後台沒有的先送過去
async function fetchPics(sheet) {
  for (const file of desk.needs(sheet)) if (!desk.has(file) && known.has(file)) { let got; try { got = await ask({action: 'file', file}, {ms: 90000}); } catch (err) { if (err.code !== 'no_file') throw err; known.delete(file); continue; } await desk.hold(file, got).catch(() => { known.delete(file); }); }
}
async function sendPics(sheet) {
  for (const file of desk.needs(sheet)) if (!known.has(file) && !skip.has(file) && desk.has(file)) try { await ask({action: 'pack', file, ...await desk.pack(file)}, {ms: 90000}); known.add(file); } catch (err) { if (err === SWITCHED || !err.status || err.status >= 500 || err.status === 401) throw err; skip.add(file); }      // 這張圖存不進去：先存內容
}
// 後台有的一份和這裡的對一次
async function meet(id, there) {
  const old = here(id); let theirs = null;
  if (there && there.rev && !there.sheet && !(old && old.mark && old.mark.rev === there.rev)) { pulled = false; again = true; return; }      // 內容沒有一起來：再拿一次
  // 上次送出去沒等到回覆，其實有存到：那一份就是這裡自己的
  if (old && old.mark && old.mark.who === who && old.mark.next && there && there.sheet && same(there.sheet, old.mark.next)) { old.mark = {who, rev: there.rev, base: there.sheet}; desk.mark(id, old.mark); }
  if (there && there.sheet) try { theirs = desk.clean(there.sheet); } catch { if (dirty(old)) await send(id, there.rev); return; }          // 後台那份壞了：用這裡的蓋過去
  const site = theirs && dirty(old) && !(old.mark && old.mark.who === who && old.mark.base) ? await desk.site(id).catch(() => null) : null, plan = settle(old, there && {...there, sheet: theirs}, who, site);
  if (plan.do === 'none') return; if (theirs) await fetchPics(theirs); for (let n = 0; desk.busy() && n < 200; n++) await pause(150); if (turn !== account) throw SWITCHED;
  if (theirs && !same((here(id) || {}).sheet, (old || {}).sheet)) return meet(id, there);                                                 // 等待的時候又改了，重新對
  if (plan.lost) desk.lost(id, plan.lost); if (plan.lost || (plan.do !== 'push' && !(old && same(old.sheet, theirs)))) news.push({id, how: plan.do, at: there.at - skew, lost: !!plan.lost});
  if (plan.do === 'push') return send(id, plan.base);
  desk.put(id, plan.do === 'join' ? desk.clean(plan.sheet) : theirs, (plan.do === 'join' ? Math.max(old.at, there.at) : there.at) - skew, {who, rev: there.rev, base: copy(theirs)});
}
async function send(id, base, options) {
  const {sheet, at, mark} = here(id); if (!options) await sendPics(sheet); if (turn !== account) throw SWITCHED;
  desk.mark(id, {who, rev: base, base: mark && mark.who === who && mark.rev === base ? mark.base : null, next: sheet});
  const got = await ask({action: 'put', id, base, at, sheet, files: desk.needs(sheet)}, options); if (got.stale) return meet(id, got.stale);
  desk.mark(id, {who, rev: got.rev, base: sheet});
}
const revOf = e => e.mark && e.mark.who === who ? e.mark.rev : '';
async function round() {
  turn = account; if (!on()) return;
  if (!pulled) {
    await desk.ready(); const have = {}; for (const [id, e] of all()) if (e.mark) have[id] = e.mark.rev;
    const got = await ask({action: 'list', have}), there = new Map(got.work.map(w => [w.id, w])); known = new Set(got.files); seen = Date.now(); pulled = true;
    for (const id of new Set([...there.keys(), ...all().keys()])) await meet(id, there.get(id));
    for (const [, e] of all()) { await fetchPics(e.sheet); if (e.mark && e.mark.who === who && !dirty(e)) await sendPics(e.sheet); }      // 內容對得上、圖卻少了的，補齊
  }
  for (const [id, e] of all()) if (dirty(e)) await send(id, revOf(e));
  const more = [...all().values()].some(dirty); if (more) again = true; show(more ? 'saving' : 'saved');
}
export function sync(pull) {
  clearTimeout(timer); timer = 0; if (!desk) return Promise.resolve(); if (pull) pulled = false; if (running) { again = true; return running; }
  running = (async () => { do { again = false; try { await round(); } catch (err) { if (err !== SWITCHED) throw err; pulled = false; again = true; } } while (again); tries = 0; if (!on()) show('here'); })().catch(err => {
    if (!on()) { show('here'); return; } if (err.status === undefined) console.error(err); pulled = false; show('later');
    if (err.code !== 'too_big') timer = setTimeout(sync, Math.min(120, 8 * 2 ** tries++) * 1000);                                     // 沒網路，或登入服務在更新：晚一點再送
  }).finally(() => { running = null; firstDone(); });
  return running;
}
// 改了東西：停一秒多再送，連續打字只送最後的樣子
export function soon() { if (!desk) return; if (!on()) { show('here'); return; } desk.show('saving', []); clearTimeout(timer); timer = setTimeout(sync, 1200); }
// 切到別的 App 或關掉網頁：馬上送，瀏覽器會在背景送完。圖還沒上傳或內容太多的，下次打開再補送
function leave() {
  if (!desk || !on() || !pulled || running || !timer) return; clearTimeout(timer); timer = 0;
  for (const [id, e] of all()) if (dirty(e) && desk.needs(e.sheet).every(f => known.has(f)) && JSON.stringify(e.sheet).length < 18000) send(id, revOf(e), {keepalive: true}).then(() => show('saved'), () => { pulled = false; });
  desk.flush();
}
export function startWork(hooks) {
  desk = hooks; let was = null; const change = () => { const now = on() ? me().by + me().name : ''; if (now === was) return; was = now; account++; who = ''; known = new Set(); skip.clear(); tries = 0; renew(); sync(true); };
  onChange(change); change();
  const look = wait => { if (on() && (!pulled || timer || Date.now() - seen > wait)) { tries = 0; sync(true); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else look(8000); }); addEventListener('focus', () => look(30000)); addEventListener('online', () => look(0));
  addEventListener('pagehide', leave); addEventListener('pageshow', event => { if (event.persisted) look(0); });
}
