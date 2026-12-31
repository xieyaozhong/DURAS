// 更新官網：把手上這份豆單換成官網的商品資料。先判斷是台灣還是大陸、列出會改的地方，使用者確認後才寫入。
// 換算和判斷在 sync.js。一次更新是一個 commit：商品資料、可下載的豆單 PDF、給 LINE 自動回覆用的豆單圖片（台灣站）、商品照片、預先渲染的頁面，GitHub Pages 約一分鐘後就會更新。
// 官網的頁面範本和 scripts/prerender.mjs 共用 scripts/prerender-core.js，兩邊寫出來的內容相同。
import {$, ICON, esc, sleep, toast} from './common.js?v=20270101d';
import {me, gh, readFile, desk, branch, whenSignedIn, AT_ENTRANCE} from './account.js?v=20270101d';
import {DOCS, LOGOS, beansFrom, stampOf, setSite} from './data.js?v=20270101d';
import {SITES, CATS, SELLS, detect, plan, artist} from './sync.js?v=20270101d';
import {lineFollows, followSite, openLine, answering} from './line.js?v=20270101d';

const PR = window.DURAS_PRERENDER, box = $('#publish-body'), foot = $('#publish-foot'), dialog = $('#publish-dialog');
export const parse = text => JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)), write = catalog => 'window.DURAS_CATALOG = ' + JSON.stringify(catalog, null, 2) + ';\n';
const PHOTO = /^assets\/products\/[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp)$/i, photosOf = c => new Set(['roasted', 'roasting', 'green', 'dripBags'].flatMap(k => (c[k] || []).map(p => p.image)).filter(s => typeof s === 'string' && PHOTO.test(s)));
const KINDS = {add: '新增', on: '上架', price: '改價', stock: '供應', edit: '修改', off: '下架', order: '順序', info: '其他'};

// 官網上的豆單檔案（PDF；台灣站還有圖片）是不是這一份。檔名後面的 ?v= 是豆單內容的指紋
export const hasSheet = (catalog, cat, fp) => { const mine = file => String(file || '').endsWith('?v=' + fp); return mine((catalog.sheets || {})[cat]) && (!catalog.sheetPics || (catalog.sheetPics[cat] || []).some(mine)); };
const picsOf = c => Object.values(c.sheetPics || {}).flat().map(file => 'assets/' + file.split('?')[0]);
// 這份豆單會更新到哪裡：{region, cat, sure, why, against}
export function target({doc, st}) {
  const home = DOCS.find(d => d.id === doc.id), logo = LOGOS.find(l => l.id === st.logo);
  return detect(doc, {home: home && home.cat ? home : null, logo: logo ? logo.for : ''});
}
export const placeName = ({region, cat}) => `${SITES[region]} ${CATS[cat].name}`;
// 跟目前的官網差在哪裡（畫面上的「有幾處不同」）
export function compare({doc}, catalog, to) {
  const p = plan(doc, catalog, {region: to.region, cat: to.cat}), left = doc.left || []; p.changes = p.changes.filter(c => c.kind !== 'off' || !left.includes(c.id)); return p;      // left：上次選了留在官網的，不算不同
}

/* ---------- 確認畫面 ---------- */
// job：{ctx, to: 判斷結果, region, cat, keep: 豆單上沒有的要不要留著（null 是還沒選）, choose, now: 官網目前的商品資料, made: 換算結果}
let job = null;
// ctx：{entry, fp: 內容的指紋, sheet(要不要圖片): 做出 {pdf, pics}, pictures: 照片, onDone(結果)}
export function openPublish(ctx) {
  const to = target(ctx.entry); job = {ctx, to, region: to.region, cat: to.cat, keep: null, choose: !to.sure, sites: {}};
  if (!dialog.open) dialog.showModal(); review();
}
export const startPublish = (ctx, key = 'publish') => whenSignedIn(key, () => openPublish(ctx), '');
const chip = (act, text, on) => `<button type="button" class="chip" data-pub="${act}" aria-pressed="${on}">${text}</button>`;
async function review() {
  const my = job, {region} = my; foot.hidden = true; delete dialog.dataset.busy; $('#publish-title').textContent = '更新官網';
  if (!my.sites[region]) {
    box.innerHTML = `${goal()}<p class="loading"><span class="spin" aria-hidden="true"></span>對照${SITES[region]}目前的內容</p>`;
    try { my.sites[region] = parse(await readFile(`${region}/catalog.js`)); }
    catch (err) { if (my !== job || region !== job.region) return; box.innerHTML = `${goal()}<div class="notice bad"><p>${esc(err.message)}</p><div class="btns"><button type="button" class="btn" data-pub="again">再試一次</button></div></div>`; return; }
    if (my !== job || region !== job.region) return;
  }
  draw();
}
// 上面那一塊：更新到哪裡、怎麼判斷的，也可以改
function goal() {
  const {to, region, cat, choose} = job, same = region === to.region, why = same ? to.why.slice(0, 3) : [];
  const ask = !to.sure && !job.picked ? `<div class="notice"><p>看不出來是哪一站的豆單，請選一個。${to.against.length ? `像${SITES[to.region]}的有${to.why.slice(0, 3).join('、') || '用字'}，像${SITES[to.region === 'cn' ? 'tw' : 'cn']}的有${to.against.slice(0, 3).join('、')}。` : ''}</p></div>` : '';
  return `<section class="goal"><p>更新到</p><h3>${ask ? '台灣站還是大陸站？' : esc(placeName({region, cat}))}</h3>${choose ? '' : `<p class="fine">${same && why.length ? `依${why.join('、')}判斷` : '你選的'}<button type="button" class="link" data-pub="change">換一個</button></p>`}</section>${ask}
    ${choose ? `<div class="chips pick-site" role="group" aria-label="要更新哪一站">${Object.keys(SITES).map(r => chip('region:' + r, SITES[r], r === region && (to.sure || job.picked))).join('')}</div>${SELLS[region].length > 1 && !ask ? `<div class="chips pick-site" role="group" aria-label="哪一種豆單">${SELLS[region].map(c => chip('cat:' + c, CATS[c].name, c === cat)).join('')}</div>` : ''}` : ''}`;
}
function draw() {
  const {ctx, region, cat, sites, to} = job, {doc} = ctx.entry, now = sites[region], home = DOCS.find(d => d.id === doc.id), own = home && home.cat === cat && home.region === region;
  const count = keep => plan(doc, now, {region, cat, keep, icon: artist(window.DURAS_ICONS || {}, now, window.DURAS_HOUSE_ART || {})}); let keep = !!job.keep, made = count(keep);
  // 上次就選了留在官網；或不是從官網這一類豆單開始做的，又會讓一半以上的品項下架：先留著，要下架再自己選
  if (job.keep === null && made.gone.length && (made.gone.every(g => (doc.left || []).includes(g.id)) || (!own && made.gone.length * 2 > (now[CATS[cat].key] || []).filter(p => !p.hidden).length))) { keep = true; made = count(true); }
  job.left = keep ? made.gone.map(g => g.id) : [];
  job.made = made; addPhotos(made, ctx);
  const n = made.changes.length, freshSheet = !hasSheet(now, cat, ctx.fp), ready = to.sure || job.picked;
  const late = own && doc.stamp && doc.stamp !== stampOf(beansFrom(now, cat), now) && n;
  const cash = {tw: 'NT$', cn: '¥'}[region], odd = doc.currency && doc.currency !== 'US$' && doc.currency !== cash;
  if (!ready) { box.innerHTML = goal(); foot.hidden = true; return; }      // 還沒選哪一站，先不列要改的地方
  if (made.stop) { box.innerHTML = `${goal()}<div class="notice"><p>${esc(made.stop)}</p></div>`; foot.hidden = true; return; }
  const row = c => `<li class="k-${c.kind}"><i>${KINDS[c.kind]}</i><p><b>${esc(c.name)}</b>${c.text ? `<small>${esc(c.text)}</small>` : ''}</p></li>`;
  box.innerHTML = `${goal()}${odd ? `<div class="notice"><p>這份豆單的幣別是「${esc(doc.currency)}」，放到${SITES[region]}會直接當成 ${cash} 的價格。</p></div>` : ''}${late ? '<div class="notice"><p>官網在這份豆單之後更新過。下面列的是跟現在官網的差別，請看仔細一點。</p></div>' : ''}
    ${made.gone.length ? `<section class="gone"><p>官網上有 ${made.gone.length} 款不在這份豆單上：${esc(made.gone.slice(0, 6).map(g => g.name).join('、'))}${made.gone.length > 6 ? '⋯' : ''}</p><div class="seg" role="group" aria-label="不在豆單上的品項"><button type="button" data-pub="keep:" aria-pressed="${!keep}">從官網下架</button><button type="button" data-pub="keep:1" aria-pressed="${keep}">留在官網</button></div>${keep ? '' : '<p class="fine">下架後資料會保留，之後加回豆單就會重新上架。</p>'}</section>` : ''}
    <section class="diff"><h3>${n ? `會改變 ${n} 個地方` : freshSheet ? '品項和價格都跟官網一樣' : '官網已經跟這份豆單一樣'}</h3>${n ? `<ul>${made.changes.map(row).join('')}</ul>` : ''}
    ${freshSheet ? `<p class="fine pdf">${ICON.check}官網上可以下載的豆單 PDF${now.sheetPics && answering() ? '、LINE 自動回覆的圖片' : ' '}也會換成這一份</p>` : ''}</section>${made.asks.length ? `<section class="asks"><h3>請留意</h3><ul>${made.asks.map(a => `<li>${esc(a)}</li>`).join('')}</ul></section>` : ''}<p class="form-error" id="publish-error" role="alert" ${job.error ? '' : 'hidden'}>${esc(job.error || '')}</p>`;
  foot.innerHTML = `${n ? '<button type="button" class="btn quiet" data-pub="look">先看看官網的樣子</button>' : ''}${me() ? `<button type="button" class="btn" data-pub="go"${n || freshSheet ? '' : ' disabled'}>${n || !freshSheet ? `更新${SITES[region]}` : '更新豆單 PDF'}</button>` : '<button type="button" class="btn" data-pub="login">登入後繼續</button>'}`; foot.hidden = !n && !freshSheet;
}
// 官網圖片有換的，也列進會改變的地方
function addPhotos(made, ctx) {
  const list = made.catalog[CATS[job.cat].key] || []; made.photos = [];
  for (const i of ctx.entry.doc.items) {
    const pic = i.pic && ctx.pictures && ctx.pictures(i.pic), p = pic && list.find(x => x.id === (made.ids.get(i.id) || '')); if (!p) continue;
    const before = JSON.stringify([p.image || '', p.icon || '']); if (pic.icon !== undefined) { delete p.image; if (pic.icon) p.icon = pic.icon; else delete p.icon; } else { p.image = `assets/products/${p.id}-${pic.stamp}.jpg`; delete p.icon; made.photos.push({path: p.image, blob: pic.blob}); }
    if (JSON.stringify([p.image || '', p.icon || '']) !== before && !made.changes.some(c => c.kind === 'add' && c.id === p.id)) { const c = made.changes.find(c => c.id === p.id); if (c) c.text += '，換了圖片'; else made.changes.push({kind: 'edit', name: p.name, id: p.id, text: '換了圖片'}); }
  }
}

/* ---------- 先看看官網的樣子 ---------- */
const runScripts = (scripts, globals) => { const names = Object.keys(globals); new Function(...names, scripts.join('\n;\n'))(...names.map(name => globals[name])); };
async function look() {
  const {region, cat, made} = job, frame = $('#look'), get = path => fetch(`../${path}`, {cache: 'no-cache'}).then(r => { if (!r.ok) throw new Error(path); return r.text(); }); frame.onload = null; frame.srcdoc = ''; $('#look-dialog').showModal();
  try {
    const [app, siteConfig, icons] = await Promise.all([get(`${region}/app.js`), get(`${region}/site-config.js`), get('shared/product-icons.js')]), page = cat === 'roasting' ? 'roasting' : 'coffee', mark = (html, name, now) => html.replace(new RegExp(`data-${name}="(\\w+)" aria-pressed="(?:true|false)"`, 'g'), (m, v) => `data-${name}="${v}" aria-pressed="${v === now}"`);
    const draw = view => { let {html} = PR.renderApp({app, siteConfig, icons, catalog: write(made.catalog)}, page, runScripts, {category: cat, view}); html = mark(mark(html, 'category', cat), 'view', view); for (const p of made.photos) html = html.split(`src="${p.path}"`).join(`src="${URL.createObjectURL(p.blob)}"`); return html; };
    // 先看豆單，這次換了圖片就先看圖卡。「豆單／圖卡」可以切換，其他按鈕只是樣子
    const base = new URL(`../${region}/`, location.href).href, first = made.photos.length || made.changes.some(c => /換了圖片/.test(c.text)) ? 'cards' : 'list';
    frame.onload = () => {
      const d = frame.contentDocument, to = () => { const at = d.querySelector(page === 'roasting' ? '.bean-sheet' : '#catalog-toolbar'), top = d.querySelector('.header'); if (at) d.defaultView.scrollTo(0, at.getBoundingClientRect().top + d.defaultView.scrollY - (top ? top.offsetHeight : 0) - 16); }; to();
      d.addEventListener('click', event => { const b = event.target.closest('[data-view]'); if (b) { d.body.innerHTML = draw(b.dataset.view); to(); } });
    };
    frame.srcdoc = `<!doctype html><html lang="${region === 'cn' ? 'zh-Hans' : 'zh-Hant'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${esc(base)}" target="_blank"><link rel="stylesheet" href="site.css"><link rel="stylesheet" href="premium.css"><link rel="stylesheet" href="../shared/roastery.css"><link rel="stylesheet" href="../shared/experience.css"><style>html{scroll-behavior:auto}body{margin:0}a,button{pointer-events:none}.view-switch button{pointer-events:auto}</style></head><body data-region="${region}" data-page="${page}">${draw(first)}</body></html>`;
  } catch { frame.srcdoc = '<p style="padding:24px;font:15px sans-serif">暫時沒辦法顯示，請確認網路後再試一次。</p>'; }
}

/* ---------- 寫入官網 ---------- */
const STEPS = ['對照官網最新的內容', '製作豆單 PDF 和圖片', '產生網頁', '寫入官網', '更新 LINE 圖文選單', '等官網更新'], LINE = 4, LIVE = 5;      // LINE 那一步只有更新台灣站、而且選單已經放上 LINE 時才會出現（line.js）
const base64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => no(new Error('檔案讀取失敗，請再試一次。')); r.readAsDataURL(blob); });
function summary({region, cat, made}) {
  const named = made.changes.filter(c => c.kind !== 'order').map(c => c.kind === 'info' ? `${c.name}${c.text}` : `${KINDS[c.kind]}「${c.name}」`), list = named.slice(0, 4).join('、') + (named.length > 4 ? `等 ${named.length} 項` : '');
  return `豆單產生器：更新${SITES[region]}${CATS[cat].name}（${list || (made.changes.length ? '調整順序' : '換豆單 PDF')}）`;
}
const SHEET_MAX = 4 * 1024 * 1024;
async function send(my, step) {
  const {region, cat, ctx} = my, owner = me().by === 'owner'; step(0);
  const main = await branch(), head = (await gh(`/git/ref/heads/${main}`)).object.sha, root = await gh(`/git/commits/${head}`), read = path => readFile(path, head), names = PR.pagesFor(region);
  const [nowText, app, siteConfig, icons, ...pages] = await Promise.all([`${region}/catalog.js`, `${region}/app.js`, `${region}/site-config.js`, 'shared/product-icons.js', ...names.map(n => `${region}/${n}.html`)].map(read));
  const now = parse(nowText), seen = JSON.stringify(my.made.changes.map(c => [c.kind, c.name, c.text]));
  // 新豆子的編號和圖片沿用確認畫面上算好的；官網這段時間有變的話，請使用者再看一次
  if (JSON.stringify(now) !== JSON.stringify(my.sites[region])) { my.sites[region] = now; draw(); if (JSON.stringify(my.made.changes.map(c => [c.kind, c.name, c.text])) !== seen) throw Object.assign(new Error('官網剛剛被其他人更新，要改的地方不太一樣了，請再看一次。'), {again: true}); }
  const next = my.made.catalog, files = [], up = async (blob, kind, more) => { const data = await base64(blob); return (owner ? await desk(kind, {data, ...more}) : await gh('/git/blobs', {method: 'POST', body: {content: data, encoding: 'base64'}})).sha; };
  const put = (path, more) => files.push({path: `${region}/${path}`, mode: '100644', type: 'blob', ...more});
  step(1); const file = `menu-${cat}.pdf?v=${ctx.fp}`; my.noSheet = my.noPics = false;
  if (!hasSheet(now, cat, ctx.fp)) {
    const {pdf, pics} = await ctx.sheet(!!now.sheetPics); my.noSheet = pdf.size > SHEET_MAX;                 // 太大就不放，也不留著舊的那一份
    next.sheets = {...now.sheets, [cat]: my.noSheet ? '' : file}; if (!my.noSheet) put(`assets/menu-${cat}.pdf`, {sha: await up(pdf, 'pdf'), cat});
    // 圖片一頁一張，客人在 LINE 問豆單時回這幾張（cloudflare/line-desk.js）。沒做出來也一樣不留舊的
    if (now.sheetPics) {
      const names = pics.map((_, i) => `menu-${cat}-${i + 1}.jpg`); my.noPics = !names.length; next.sheetPics = {...now.sheetPics, [cat]: names.map(name => `${name}?v=${ctx.fp}`)};
      for (const [i, name] of names.entries()) put('assets/' + name, {sha: await up(pics[i], 'photo', {pic: true}), pic: name});
    }
  }
  const used = photosOf(next); for (const p of my.made.photos) if (used.has(p.path)) put(p.path, {sha: await up(p.blob, 'photo')});
  const old = [...[...photosOf(now)].filter(p => !used.has(p)), ...picsOf(now).filter(p => !picsOf(next).includes(p))]; if (old.length) { const have = new Set((await gh(`/git/trees/${root.tree.sha}?recursive=1`)).tree.map(x => x.path)); for (const p of old) if (have.has(`${region}/${p}`)) put(p, {sha: null}); }      // 換掉的照片、多出來的豆單圖片一併移除
  step(2); const catalog = write(next); put('catalog.js', {content: catalog});
  names.forEach((name, i) => { const out = PR.inject(pages[i], PR.renderApp({app, siteConfig, icons, catalog}, name, runScripts).html, `${region}/${name}.html`); if (out !== pages[i]) put(`${name}.html`, {content: out}); });
  step(3); const title = summary(my), inside = f => f.path.slice(region.length + 1);
  if (owner) {
    const of = fn => files.filter(fn);
    try {
      await desk('publish', {region, base: head, summary: title, catalog, pages: Object.fromEntries(of(f => f.path.endsWith('.html')).map(f => [inside(f).replace(/\.html$/, ''), f.content])), photos: of(f => f.sha && !f.cat && !f.pic).map(f => ({path: inside(f), sha: f.sha})), pics: of(f => f.pic).map(f => ({file: f.pic, sha: f.sha})), remove: of(f => f.sha === null).map(inside), sheets: of(f => f.cat).map(f => ({cat: f.cat, sha: f.sha}))});
    } catch (err) {
      // 送出後斷線：看一下官網是不是其實已經寫進去了
      if (!err.status || err.status >= 500) { if (await readFile(`${region}/catalog.js`).catch(() => '') === catalog) return {catalog, next}; }
      throw err.code === 'outdated' ? Object.assign(err, {retry: true}) : err;
    }
  } else {
    const tree = await gh('/git/trees', {method: 'POST', body: {base_tree: root.tree.sha, tree: files.map(({cat: _, pic: __, ...f}) => f)}}), done = await gh('/git/commits', {method: 'POST', body: {message: `${title}\n\n由後台的豆單產生器更新：同步 ${region}/catalog.js、豆單 PDF 與圖片、商品照片與預先渲染頁面。`, tree: tree.sha, parents: [head]}});
    try { await gh(`/git/refs/heads/${main}`, {method: 'PATCH', body: {sha: done.sha, force: false}}); } catch (err) { throw err.status === 422 ? Object.assign(err, {retry: true}) : err; }
  }
  return {catalog, next};
}
async function go() {
  const my = job, {region, cat, ctx} = my; my.error = ''; dialog.dataset.busy = ''; foot.hidden = true;
  $('#publish-title').textContent = `更新${SITES[region]}`; box.innerHTML = `<ol class="steps">${STEPS.map((s, i) => `<li${i === LINE ? ' hidden' : ''}>${s}</li>`).join('')}</ol><div id="publish-result"></div>`; dialog.scrollTop = 0;
  const follow = region === 'tw' ? lineFollows() : Promise.resolve(false); follow.then(on => { rows[LINE].hidden = !on; });
  const rows = [...box.querySelectorAll('.steps li')], step = n => rows.forEach((li, i) => { li.className = i < n ? 'done' : i === n ? 'active' : ''; }); let got;
  for (let turn = 0; ; turn++) try { got = await send(my, step); break; }
  catch (err) {
    if (err.retry && !turn) continue; console.error(err); delete dialog.dataset.busy; if (my !== job) return; my.error = err.again ? err.message : `沒有更新成功，官網維持原樣。${err.message || ''}`; $('#publish-title').textContent = '更新官網'; draw(); const e = $('#publish-error'); if (e) e.scrollIntoView({block: 'center'}); return;
  }
  delete dialog.dataset.busy; step(LINE); rows[LIVE].className = 'active'; setSite(region, got.next, my.sites[region]); my.sites = {};
  ctx.onDone({region, cat, catalog: got.next, ids: my.made.ids, left: my.left}); const page = new URL(`../${region}/${CATS[cat].page}`, location.href).href, out = $('#publish-result');
  if (out) out.innerHTML = `<div class="result"><h3>已經送出</h3><p class="fine" id="live">官網正在更新，大約一分鐘。可以先關掉這個視窗。${my.noSheet ? '豆單 PDF 太大，這次沒有放上官網。' : ''}${my.noPics && answering() ? '豆單圖片這次沒有做成，客人在 LINE 會先收到官網連結；再更新一次就會補上。' : ''}</p><p class="fine" id="live-line" hidden>LINE 圖文選單還在換，先不要關掉這個網頁。</p><div class="btns"><a class="btn quiet" href="${esc(page)}" target="_blank" rel="noopener">${ICON.out}打開${SITES[region]}</a></div></div>`;
  // 台灣站寫好了，LINE 上的選單跟著換。沒換成功不影響官網，可以在這裡再試一次
  my.toLine = async () => {
    if (!await follow) { rows[LINE].className = 'done'; return; } const wait = $('#live-line'), bad = $('#line-bad'), here = () => job === my && dialog.open; if (bad) bad.remove(); rows[LINE].className = 'active'; if (wait && job === my) wait.hidden = false;
    try { await followSite(got.next); rows[LINE].className = 'done'; if (!here()) toast('LINE 圖文選單也更新好了'); }
    catch (err) {
      console.error(err); rows[LINE].className = 'failed'; const html = `<div class="notice bad" id="line-bad"><p>官網已經更新，但 LINE 圖文選單沒有換成功。${esc(err.message)}</p><div class="btns"><button type="button" class="btn" data-pub="${err.code === 'line_broken' ? 'relink">重新連結' : 'line">再試一次'}</button></div></div>`;
      if (job === my && $('#publish-result')) $('#publish-result').insertAdjacentHTML('beforeend', html); if (!here()) toast('官網更新了，但 LINE 圖文選單沒有換成功', '看原因', openLine, 12000);
    }
    if (job === my && $('#live-line')) $('#live-line').hidden = true;
  };
  my.toLine(); if (!AT_ENTRANCE && !/\.github\.io$/i.test(location.hostname)) return;
  const until = Date.now() + 5 * 60 * 1000;
  while (Date.now() < until) {
    await sleep(5000);
    try { const r = await fetch(`../${region}/catalog.js?v=${Date.now()}`, {cache: 'no-store'}); if (!r.ok || await r.text() !== got.catalog) continue; } catch { continue; }
    if (job === my && $('#live')) { rows[LIVE].className = 'done'; $('#publish-result h3').textContent = `${SITES[region]}更新好了`; $('#live').textContent = `重新整理官網就看得到。${region === 'tw' && answering() && !my.noPics ? '客人在 LINE 問豆單，收到的也是新的這一份。' : ''}`; } if (!dialog.open) toast(`${SITES[region]}更新好了`); return;
  }
  if (job === my && $('#live')) $('#live').textContent = '官網還在更新，請過幾分鐘再重新整理官網。';
}

dialog.addEventListener('click', event => {
  const b = event.target.closest('[data-pub]'); if (!b || b.disabled) return; const [act, value] = b.dataset.pub.split(':');
  if (act === 'again') { review(); return; } if (act === 'go') { go(); return; } if (act === 'login') { startPublish(job.ctx); return; } if (act === 'look') { look(); return; } if (act === 'line') { job.toLine(); return; } if (act === 'relink') { openLine(); return; }
  if (act === 'change') job.choose = true;
  if (act === 'region') { Object.assign(job, {region: value, cat: SELLS[value].includes(job.cat) ? job.cat : 'roasted', keep: null, picked: true, error: ''}); review(); return; }
  if (act === 'cat') Object.assign(job, {cat: value, keep: null, picked: true, error: ''}); if (act === 'keep') job.keep = !!value;
  const at = box.scrollTop; draw(); box.scrollTop = at; const same = box.querySelector(`[data-pub="${CSS.escape(b.dataset.pub)}"]`); if (same) same.focus({preventScroll: true});
});
