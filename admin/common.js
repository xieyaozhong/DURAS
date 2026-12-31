// 後台共用的小工具：找元素、跳脫文字、圖示、提示訊息、按鈕忙碌狀態。
export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const sleep = ms => new Promise(ok => setTimeout(ok, ms));
const icon = d => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const ICON = {
  grip: icon('<path d="M8 9h8M8 12h8M8 15h8"/>'),
  eye: icon('<path d="M3.5 12S6.6 6.5 12 6.5 20.5 12 20.5 12 17.4 17.5 12 17.5 3.5 12 3.5 12z"/><circle cx="12" cy="12" r="2.6"/><path class="slash" d="m5 19 14-14"/>'),
  plus: icon('<path d="M12 6v12M6 12h12"/>'), x: icon('<path d="m7 7 10 10M17 7 7 17"/>'), back: icon('<path d="M14.5 5.5 8 12l6.5 6.5"/>'), go: icon('<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>'), prev: icon('<path d="m7 14 5-5 5 5"/>'), next: icon('<path d="m7 10 5 5 5-5"/>'),
  check: icon('<path d="m6 12.5 4 4 8-9"/>'), up: icon('<path d="M12 18.5V6M7 10.5 12 5.5l5 5"/>'), none: icon('<circle cx="12" cy="12" r="7.5"/><path d="m6.8 17.2 10.4-10.4"/>'), down: icon('<path d="M12 4.5v10.5M7.75 11 12 15.25 16.25 11M5 19.5h14"/>'), share: icon('<path d="M12 14.5V4M8 7.5 12 3.5l4 4M7 11H5.5v9h13v-9H17"/>'),
  chat: icon('<path d="M4 5.25h16v11.5h-8.75L7.25 20.25v-3.5H4zM8 9.25h8M8 12.75h5"/>'), site: icon('<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.6 2.3 3.8 5 3.8 8s-1.2 5.7-3.8 8c-2.6-2.3-3.8-5-3.8-8S9.4 6.3 12 4z"/>'), bin: icon('<path d="M6 7.5h12M9.5 7.5V5.25h5V7.5M7.5 7.5l.75 11.25h7.5L16.5 7.5M10.5 10.75v5M13.5 10.75v5"/>'), out: icon('<path d="M7 17 17 7M9 7h8v8"/>'), sheet: icon('<path d="M6.5 3.75h11v16.5h-11zM9.25 7.75h5.5M9.25 11h5.5M9.25 14.25h3.5"/>')
};

let toastTimer;
export function toast(text, action, fn, ms = 5200) {
  const t = $('#toast'); t.textContent = text; if (action) { const b = document.createElement('button'); b.type = 'button'; b.textContent = action; b.onclick = () => { t.hidden = true; fn(); }; t.append(b); }
  // 視窗打開時，視窗以外的東西都蓋在底下：提示跟著移進最上面那個視窗
  const top = $$('dialog[open]').at(-1) || document.body; if (t.parentNode !== top) top.append(t);
  t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, action ? ms : Math.max(2600, text.length * 130));
}
// 複製文字，回傳有沒有成功。微信等 App 裡的網頁常常不給用剪貼簿，所以先用舊的方式
export async function copyText(text) {
  const el = document.createElement('textarea'), back = document.activeElement; el.value = text; el.readOnly = true; el.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px';
  ($$('dialog[open]').at(-1) || document.body).append(el); el.focus({preventScroll: true}); el.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* 試下一種 */ } el.remove(); if (back && back !== document.body) back.focus({preventScroll: true});
  if (!ok) try { await navigator.clipboard.writeText(text); ok = true; } catch { /* 讓使用者自己複製 */ } return ok;
}
export const busy = async (button, text, fn) => { const label = button.innerHTML; button.disabled = true; button.textContent = text; try { return await fn(); } finally { button.disabled = false; button.innerHTML = label; } };
export const complain = (el, message) => { el.textContent = message; el.hidden = !message; if (message) el.scrollIntoView({block: 'nearest'}); };
export const day = t => new Date(t).toLocaleDateString('zh-TW', {...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : {year: 'numeric'}), month: 'numeric', day: 'numeric'});
export const clock = t => `${day(t)} ${new Date(t).toLocaleTimeString('zh-TW', {hour: '2-digit', minute: '2-digit', hour12: false})}`;
// 比較內容：欄位先後不同也算一樣，沒填的欄位不算
export const tidy = v => Array.isArray(v) ? v.map(tidy) : v && typeof v === 'object' ? Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => [k, tidy(v[k])]) : v;
export const same = (a, b) => JSON.stringify(tidy(a)) === JSON.stringify(tidy(b));
// 本機的小資料庫。無痕視窗可能不能用，用到的地方都要能接受失敗
export const database = (name, stores) => (store, mode, fn) => new Promise((ok, no) => {
  const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { for (const [s, o] of Object.entries(stores)) r.result.createObjectStore(s, o); }; r.onerror = () => no(r.error);
  r.onsuccess = () => { const t = r.result.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => { ok(q && q.result); r.result.close(); }; t.onerror = t.onabort = () => { no(t.error); r.result.close(); }; };
});
