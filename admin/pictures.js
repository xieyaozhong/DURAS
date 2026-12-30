// 官網上的商品圖片：預設依風味自動配一張水彩插畫，也可以換成別的內建圖，或上傳實拍照片。
// 只影響官網，不影響豆單本身。選好的圖記在品項的 pic：'auto'、'icon:<圖庫的鍵名>' 或 'photo:<編號>'；照片在更新官網時才上傳。
import {$, esc, toast, database} from './common.js?v=20261230c';

const LIBRARY = window.DURAS_ICONS || {}, HOUSE = window.DURAS_HOUSE_ART || {}, SIDE = 1400, QUALITY = .85, FILE_MAX = 30 * 1024 * 1024;
const db = database('duras-photos', {photos: {keyPath: 'id'}}), photos = new Map(), box = $('#picture-body'), dialog = $('#picture-dialog');
export const loadPhotos = () => db('photos', 'readonly', s => s.getAll()).then(list => { for (const p of list || []) if (!photos.has(p.id)) photos.set(p.id, {...p, url: URL.createObjectURL(p.blob)}); }).catch(() => { /* 無痕視窗 */ });
// 更新官網時要用的：{icon} 或 {blob, stamp}；認不得的回傳 null，官網維持原本的圖
export function pictureOf(pic) {
  const [kind, id] = String(pic || '').split(':'), p = kind === 'photo' && photos.get(id);
  return kind === 'auto' ? {icon: ''} : kind === 'icon' && LIBRARY[id] ? {icon: id} : p ? {blob: p.blob, stamp: id} : null;
}
const art = key => { const i = LIBRARY[key]; return !i ? '' : i.art ? `<img src="../shared/collection/${i.art}.webp" alt="" loading="lazy">` : `<svg viewBox="0 0 64 64" aria-hidden="true">${i.svg || ''}</svg>`; };
const drawn = p => { const key = String(p.id || '').replace(/^(?:tw|cn)-/, ''); return Object.hasOwn(HOUSE, key) ? 'art-' + HOUSE[key] : ''; };
// 目前官網上的樣子：{html, text}。product 是官網上同一款的資料，新豆子沒有
export function pictureNow(item, product, region) {
  const [kind, id] = String(item.pic || '').split(':'), safe = product && /^assets\/products\/[\w.-]+$/.test(product.image || '') ? product.image : '';
  if (kind === 'photo' && photos.has(id)) return {html: `<img class="full" src="${photos.get(id).url}" alt="">`, text: '實拍照片，更新官網時一起上傳'};
  if (kind === 'icon' && LIBRARY[id]) return {html: art(id), text: `內建圖：${LIBRARY[id].tw}`};
  if (kind !== 'auto' && safe) return {html: `<img class="full" src="../${region}/${esc(safe)}" alt="">`, text: '實拍照片'};
  if (kind !== 'auto' && product && LIBRARY[product.icon]) return {html: art(product.icon), text: `內建圖：${LIBRARY[product.icon].tw}`};
  const own = product && drawn(product); return {html: art(own || 'art-arabica'), text: own ? '品牌插畫' : '依風味自動配圖'};
}
let pick = null;
export function openPictures(item, now, done) {
  pick = {done, on: item.pic || ''}; const group = (name, test) => `<h3>${name}</h3><div class="library" role="group" aria-label="${name}">${Object.entries(LIBRARY).filter(([, i]) => test(i)).map(([k, i]) => `<button type="button" class="opt" data-art="icon:${k}" aria-pressed="${pick.on === 'icon:' + k}">${art(k)}<span>${esc(i.tw)}</span></button>`).join('')}</div>`;
  box.innerHTML = `<div class="picture-top"><span class="shot-now">${now.html}</span><div><p>${esc(item.name || '未命名')}</p><p class="fine">${esc(now.text)}</p></div></div>
    <div class="btns"><label class="btn file"><input type="file" accept="image/*" id="photo-file">拍照或從相簿選</label><button type="button" class="btn quiet" data-art="auto">依風味自動配圖</button></div><p class="fine">照片會先縮小並移除拍攝地點，更新官網時才上傳。</p>${group('水彩插畫', i => i.art)}${group('線條圖示', i => !i.art)}`;
  dialog.showModal(); box.scrollTop = 0;
}
async function shrink(file) {
  if (file.type && !file.type.startsWith('image/')) throw new Error('請選擇圖片檔'); if (file.size > FILE_MAX) throw new Error('照片超過 30 MB，請換一張小一點的');
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; try { await im.decode(); } catch { throw new Error('這張照片打不開，請換成 JPG 或 PNG'); }
    const z = Math.min(1, SIDE / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = Math.max(1, Math.round(im.naturalWidth * z)); c.height = Math.max(1, Math.round(im.naturalHeight * z));
    x.fillStyle = '#f7f4ee'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('照片處理失敗，請再試一次')), 'image/jpeg', QUALITY));
  } finally { URL.revokeObjectURL(url); }
}
export async function addPhoto(blob) { const id = Date.now().toString(36) + photos.size.toString(36); photos.set(id, {id, blob, url: URL.createObjectURL(blob)}); try { await db('photos', 'readwrite', s => s.put({id, blob})); } catch { /* 只在這次有效 */ } return 'photo:' + id; }
const choose = value => { const {done} = pick; dialog.close(); done(value); };
dialog.addEventListener('click', event => { const b = event.target.closest('[data-art]'); if (b) choose(b.dataset.art); });
dialog.addEventListener('change', async event => {
  const file = event.target.id === 'photo-file' && event.target.files[0]; if (!file) return;
  try { choose(await addPhoto(await shrink(file))); }
  catch (err) { toast(err.message); event.target.value = ''; }
});
