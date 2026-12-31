// 以前的「商品後台」會把還沒發布的修改存在裝置上。後台改成只有豆單產生器之後，把那些修改換算成豆單、放進豆單紀錄，不讓它們不見。
// 每台裝置只做一次，做完就清掉舊資料。
import {DOCS, docFrom, traceOf, siteData} from './data.js?v=20270101c';
import {addPhoto} from './pictures.js?v=20270101c';

const MARK = 'duras-admin-drafts-v1', OLD = [MARK, 'duras-admin-view-v1', 'duras-admin-settings-v1'], parse = text => JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
const read = () => new Promise((ok, no) => {
  const r = indexedDB.open('duras-admin', 1); r.onupgradeneeded = () => r.transaction.abort(); r.onerror = () => no(r.error);      // 本來就沒有這個資料庫
  r.onsuccess = () => { const t = r.result.transaction(['drafts', 'photos'], 'readonly'), d = t.objectStore('drafts'), p = t.objectStore('photos'), tw = d.get('tw'), cn = d.get('cn'), keys = p.getAllKeys(), blobs = p.getAll(); t.oncomplete = () => { r.result.close(); ok({tw: tw.result, cn: cn.result, photos: new Map(keys.result.map((k, i) => [k, blobs.result[i]]))}); }; t.onerror = () => { r.result.close(); no(t.error); }; };
});
// save(doc)：放進豆單紀錄。回傳放了幾份
export async function inherit(save) {
  try { if (!localStorage.getItem(MARK)) return 0; } catch { return 0; }
  let old = null, n = 0; try { old = await read(); } catch { /* 沒有留下修改 */ }
  if (old) for (const {id, region, cat} of DOCS) {
    if (!cat || !old[region]) continue; const {site} = await siteData(region), before = parse(old[region].sourceText), mine = old[region].draft, was = docFrom(id, {catalog: before, site}), doc = docFrom(id, {catalog: mine, site});
    const first = new Map((before[cat] || []).map(p => [p.id, p])), now = new Map((mine[cat] || []).map(p => [p.id, p])); let pics = 0;
    for (const i of doc.items) {
      const p = now.get(i.ref) || {}, b = first.get(i.ref) || {}, blob = p.image && old.photos.get(`${region}/${p.image}`);
      if (blob) i.pic = await addPhoto(blob); else if ((p.icon || '') !== (b.icon || '') || (b.image && !p.image)) i.pic = p.icon ? 'icon:' + p.icon : 'auto'; if (i.pic) pics++;
    }
    if (!pics && traceOf(doc) === traceOf(was)) continue; doc.stamp = was.stamp; doc.was = ''; await save(doc); n++;      // stamp 用修改前的：官網之後沒有再更新的話，不會被當成舊豆單
  }
  for (const k of OLD) try { localStorage.removeItem(k); } catch { /* ignore */ }
  indexedDB.deleteDatabase('duras-admin'); return n;
}
