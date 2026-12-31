(() => {
  'use strict';
  const base = new URL('../', document.currentScript.src);
  const regional = !!window.DURAS_SITE;
  const language = () => document.documentElement.lang === 'zh-Hans';
  const t = (tw, cn) => language() ? cn : tw;
  const region = () => regional ? window.DURAS_SITE.region : t('tw','cn');
  const glyph = key => `<svg class="ink-icon" viewBox="0 0 64 64" aria-hidden="true">${window.DURAS_ICONS?.[key]?.svg || ''}</svg>`;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const url = path => new URL(path, base).href;
  const art = name => `<img src="${url('shared/collection/' + name + '.webp')}" width="360" height="360" alt="">`;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function productArt(p) {
    const photo = p.image;
    if (typeof photo === 'string' && /^assets\/products\/[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp)$/i.test(photo) && !photo.includes('..')) {
      return `<img class="match-photo" src="${url(region()+'/'+photo)}" alt="">`;
    }
    const item = window.DURAS_ICONS?.[p.icon];
    if (item?.svg) return glyph(p.icon);
    const key = p.id.replace(/^(tw|cn)-/,'');
    const map = window.DURAS_HOUSE_ART || {};
    return art(item?.art || (Object.prototype.hasOwnProperty.call(map,key) && map[key]) || 'arabica');
  }
  const select = s => document.querySelector(s);
  const each = (s, fn) => document.querySelectorAll(s).forEach(fn);
  each('[data-glyph]', el => { el.innerHTML = glyph(el.dataset.glyph); });

  // Share one native dialog between the tasting guide and the local collection.
  const panel = document.createElement('dialog');
  panel.className = 'tasting-panel';
  panel.setAttribute('aria-labelledby','panel-title');
  document.body.append(panel);
  const notify = () => document.dispatchEvent(new Event('duras:panel'));
  const close = () => panel.close();
  panel.addEventListener('click', e => {
    if (e.target !== panel) return;
    const r = panel.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
  });
  panel.addEventListener('close', () => {
    if (!panel.open) panel.replaceChildren();
    notify();
  });
  /* 手機的「返回」：開著視窗（品項介紹、詢價清單、兩步找咖啡、收藏）時，是關掉視窗、回到原來的位置，不會離開這一頁。
     打開視窗時在瀏覽紀錄多放一格，關掉時退回去。退回需要一點時間，還沒退完就打開下一個的話，等退完再補一格。
     從連結直接打開的介紹（?bean=）在這之前就開好了，不多放，按返回會回到原來的地方 */
  const windows = () => [...document.querySelectorAll('dialog')].filter(d => d.open);
  let leaving = false;
  const goBack = () => { leaving = true; history.back(); };
  const keepBack = () => {
    const extra = !!history.state?.window;
    if (!windows().length) { if (extra && !leaving) goBack(); }
    else if (!extra) { leaving = false; try { history.pushState({window: true}, ''); } catch { /* 沒有這一格也能用，只是返回會離開 */ } }
  };
  if (history.state?.window) goBack();      // 開著視窗時重新整理
  addEventListener('popstate', () => { if (leaving) { leaving = false; keepBack(); } else windows().forEach(d => d.close()); });
  new MutationObserver(keepBack).observe(document.documentElement, {subtree: true, attributes: true, attributeFilter: ['open']});
  function draw(kicker, title, body, back) {
    panel.innerHTML = `<div class="panel-sheet">
      <div class="panel-top">
        ${back ? `<button class="panel-back" aria-label="${t('上一步','上一步')}">←</button>` : glyph('sprout')}
        <small>${kicker}</small>
        <button class="panel-close" aria-label="${t('關閉','关闭')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg></button>
      </div>
      <h2 id="panel-title" tabindex="-1">${esc(title)}</h2>
      ${body}
    </div>`;
    panel.querySelector('.panel-close').onclick = close;
    if (back) panel.querySelector('.panel-back').onclick = back;
    if (!panel.open) { panel.showModal(); notify(); }
    panel.scrollTop = 0;
    panel.querySelector('h2').focus({preventScroll:true});
  }
  function detailButton(p, text) {
    return `<a class="panel-detail" href="${url(region()+'/coffee.html?bean='+encodeURIComponent(p.id))}"${regional ? ` data-product="${esc(p.id)}"` : ''}>${text} <span aria-hidden="true">→</span></a>`;
  }
  panel.addEventListener('click', e => {
    const link = e.target.closest('[data-product]');
    if (link && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();
      close(); // The storefront opens its own product dialog on this click.
    }
  });

  // On the public entrance only, request the active language's catalog on demand.
  const catalogs = new Map();
  function catalogFor(r) {
    if (regional) return Promise.resolve(window.DURAS_CATALOG);
    if (!catalogs.has(r)) {
      catalogs.set(r, new Promise((resolve,reject) => {
        const script = document.createElement('script');
        script.src = url(r + '/catalog.js');
        script.onload = () => resolve(window.DURAS_CATALOG);
        script.onerror = () => { catalogs.delete(r); reject(new Error('catalog')); };
        document.head.append(script);
      }));
    }
    return catalogs.get(r);
  }
  // Only offer notes found in the active bean list. A theme can match several beans.
  const families = [
    ['花香茶感','花香茶感','blossom',/花|茶/,['莓果','杏桃','山竹','楊桃']],
    ['明亮果韻','明亮果韵','grapes',/莓|柑|橘|橙|桃|檸|柠|葡萄|李|梨|果汁|山竹/,['葡萄','蜜桃','檸檬','山竹']],
    ['堅果可可','坚果可可','hazelnut',/堅|坚|榛|杏仁|可可|巧克力/,['榛果','可可','杏仁','濃郁絲滑']],
    ['蜜糖甜香','蜜糖甜香','starfruit',/蜜|糖|甜/,['楊桃','杏仁','甜瓜','柑橘']]
  ];
  const accents = [
    ['莓果','莓果','rose',/莓/], ['檸檬','柠檬','lemon',/檸檬|柠檬/],
    ['山竹','山竹','mangosteen',/山竹/], ['杏仁','杏仁','lemon',/杏仁/],
    ['蜜桃','蜜桃','peach',/桃子|蜜桃/], ['葡萄','葡萄','grapes',/葡萄/],
    ['紅糖','红糖','starfruit',/紅糖|红糖/], ['榛果','榛果','hazelnut',/榛果/],
    ['杏桃','杏桃','apricot',/杏桃/], ['可可','可可','cacao',/可可|巧克力/],
    ['柑橘','柑橘','blossom',/柑|橘|橙/], ['楊桃','杨桃','starfruit',/楊桃|杨桃/],
    ['甜瓜','甜瓜','melon',/瓜/], ['花香','花香','elderflower',/花/],
    ['濃郁絲滑','浓郁丝滑','coffee',/絲滑|丝滑|濃郁|浓郁/]
  ];
  const matches = (p, choice) => choice[3].test(p.notes.join(' '));
  const choices = items => `<div class="panel-choices">${items.map(([tw,cn,img], n) =>
    `<button data-choice="${n}">${art(img)}<span>${t(tw,cn)}</span></button>`).join('')}</div>`;
  let request = 0;
  panel.addEventListener('close', () => { if (!panel.open) request++; });
  async function start() {
    const seq = ++request;
    if (!regional) draw('DURAS · COFFEE',t('正在讀取豆單…','正在读取豆单…'),'');
    let available = [];
    try {
      const catalog = await catalogFor(region());
      available = catalog.roasted.filter(p => !p.hidden && !p.soldOut && p.notes?.length);
    } catch { /* The full regional list remains available even on a failed request. */ }
    if (seq !== request) return;
    const groups = families.filter(f => available.some(p => matches(p,f)));
    if (!groups.length) {
      draw('DURAS · COFFEE',t('暫時無法配對','暂时无法配对'),`<a class="panel-detail" href="${url(region()+'/coffee.html')}">${t('瀏覽豆單','浏览豆单')} →</a>`);
      return;
    }
    function first() {
      draw('01 / 02　·　FLAVOR',t('第一口，想喝到什麼？','第一口，想喝到什么？'),choices(groups));
      panel.querySelectorAll('[data-choice]').forEach((b,i) => {
        b.onclick = () => next(available.filter(p => matches(p,groups[i])),groups[i]);
      });
    }
    function next(pool, family) {
      // Prefer distinct shortlists so that the second choice changes the recommendation.
      const seen = new Set();
      const preferred = family[4].map(name => accents.find(a => a[0] === name)).filter(Boolean);
      const options = [...preferred,...accents].filter(a => {
        const ids = pool.filter(p => matches(p,a)).map(p => p.id);
        const key = JSON.stringify(ids);
        if (!ids.length || seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0,4);
      if (options.length < 2) { result(pool,family,null,first); return; }
      draw('02 / 02　·　NOTES',t('再挑一種喜歡的香氣','再挑一种喜欢的香气'),choices(options),first);
      panel.querySelectorAll('[data-choice]').forEach((b,i) => {
        b.onclick = () => result(pool.filter(p => matches(p,options[i])), family, options[i], () => next(pool,family));
      });
    }
    function result(rows, family, choice, back, pos=0) {
      const p = rows[pos];
      const source = [p.origin,p.process].filter(Boolean).map(esc).join('　·　');
      draw('DURAS　/　YOUR MATCH',t('為你選的咖啡','为你选的咖啡'),`
        <div class="match-result">
          ${productArt(p)}
          <div><small>${source}</small><h3>${esc(p.name)}</h3>
          <p>${p.notes.map(note => family[3].test(note) || choice?.[3].test(note) ? `<mark>${esc(note)}</mark>` : esc(note)).join(' · ')}</p></div>
        </div>
        ${detailButton(p,t('看風味與規格','看风味与规格'))}
        <div class="panel-actions"><button data-retry>${t('重新配對','重新配对')}</button>
        ${rows.length>1 ? `<button data-more>${t('換一款','换一款')} →</button>` : ''}</div>`,back);
      panel.querySelector('[data-retry]').onclick = first;
      const more = panel.querySelector('[data-more]');
      if (more) more.onclick = () => result(rows,family,choice,back,(pos+1)%rows.length);
    }
    first();
  }
  each('[data-match]', b => { b.hidden = false; b.setAttribute('aria-haspopup','dialog'); b.onclick = e => { e.preventDefault(); start(); }; });

  if (regional) setupFavorites();
  function setupFavorites() {
    const catalog = window.DURAS_CATALOG;
    const products = new Map([catalog.roasted,catalog.green,catalog.dripBags].flat()
      .filter(p => p && !p.hidden).map(p => [p.id,p]));
    const key = 'duras-'+region()+'-favorites-v1';
    const load = () => {
      try {
        const ids = JSON.parse(localStorage.getItem(key));
        if (Array.isArray(ids)) return new Set(ids.filter(id=>products.has(id)));
      } catch { /* Session-only when storage is disabled. */ }
      return new Set();
    };
    let saved = load();
    const open = document.createElement('button');
    open.className = 'saved-open';
    open.setAttribute('aria-haspopup','dialog');
    open.innerHTML = glyph('favorite')+'<b></b>';
    select('.header-actions').prepend(open);
    const status = document.createElement('div');
    status.className = 'saved-status';
    status.setAttribute('role','status');
    document.body.append(status);
    let tid;
    const name = t('我的收藏','我的收藏');
    function refresh() {
      open.querySelector('b').textContent = saved.size || '';
      open.setAttribute('aria-label',name+' '+saved.size);
      open.title = name;
      each('[data-keep]',button => {
        const id = button.dataset.keep;
        const on = saved.has(id);
        const action = on ? t('取消收藏','取消收藏') : t('收藏','收藏');
        button.setAttribute('aria-pressed',String(on));
        button.setAttribute('aria-label',action+' '+products.get(id).name);
        button.title = action;
      });
    }
    function toggle(id) {
      if (saved.has(id)) saved.delete(id); else saved.add(id);
      let message = (saved.has(id) ? t('已收藏','已收藏') : t('已移除','已移除'))+' · '+products.get(id).name;
      try { localStorage.setItem(key, JSON.stringify([...saved])); }
      catch { message += t('（僅本頁）','（仅本页）'); }
      refresh();
      status.textContent = message;
      status.classList.toggle('show',!select('dialog[open]'));
      clearTimeout(tid);
      tid = setTimeout(() => status.classList.remove('show'),2000);
    }
    function list() {
      const items = [...saved].reverse().map(id => {
        const p = products.get(id);
        return `<li>${detailButton(p,`${productArt(p)}<span><strong>${esc(p.name)}</strong><small>${[p.origin,...p.notes.slice(0,3)].filter(Boolean).map(esc).join(' · ')}</small></span>`)}
          <button class="keep" data-keep="${esc(id)}">${glyph('favorite')}</button></li>`;
      }).join('');
      const empty = `<div class="no-saves">${art('arabica')}<p>${t('打開一款咖啡的介紹，點名稱旁邊的愛心，就會收在這裡。','打开一款咖啡的介绍，点名称旁边的爱心，就会收在这里。')}</p></div>`;
      draw('DURAS　/　FAVORITES',name,`${items ? `<ul class="saved-list">${items}</ul>` : empty}
        <a class="panel-detail" href="coffee.html">${t('瀏覽完整豆單','浏览完整豆单')} →</a>`);
      refresh();
    }
    open.onclick = list;
    document.addEventListener('click', e => {
      const button = e.target.closest('[data-keep]');
      if (!button) return;
      toggle(button.dataset.keep);
      if (panel.contains(button)) list();
    });
    function decorate() {
      each('.coffee-card:not([data-decorated])', card => {
        const id = card.querySelector('[data-product]').dataset.product;
        if (!products.has(id)) return;
        card.dataset.decorated = '';
        const button = document.createElement('button');
        button.className = 'keep';
        button.dataset.keep = id;
        button.innerHTML = glyph('favorite');
        card.querySelector('.coffee-visual').after(button);
      });
      refresh();
    }
    decorate();
    function decorateDetail() {
      const id = select('#dialog-body [data-add]')?.dataset.add;
      const title = select('#dialog-title');
      if (!title || !products.has(id) || title.querySelector('.keep')) return;
      const keep = document.createElement('button');
      keep.className = 'keep';
      keep.dataset.keep = id;
      keep.innerHTML = glyph('favorite');
      title.append(keep);
      refresh();
    }
    decorateDetail();
    new MutationObserver(decorateDetail).observe(select('#dialog-body'), {childList:true});
    const grid = select('#coffee-results');
    if (grid) new MutationObserver(decorate).observe(grid,{childList:true});
    function sync() { saved = load(); refresh(); if (panel.querySelector('.saved-list,.no-saves')) list(); }
    window.addEventListener('storage', e => { if (e.key === key || !e.key) sync(); });
    window.addEventListener('pageshow', e => { if (e.persisted) sync(); });
  }

  // Reveal elements only as they enter view. No hidden content if scripting fails.
  if ('IntersectionObserver' in window && !reduced.matches) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(({target,isIntersecting}) => {
        if (!isIntersecting) return;
        observer.unobserve(target);
        if (reduced.matches || target.matches(':focus-within')) return;
        const n = Array.from(target.parentNode.children).indexOf(target);
        target.animate([{opacity:.45,transform:'translateY(16px)'},{opacity:1,transform:'translateY(0)'}],
          {duration:550,delay:Math.min(n,3)*65,fill:'backwards',easing:'cubic-bezier(.22,.64,.2,1)'});
      });
    });
    each('.plates a,.reading-links a,.story-image,.story-copy,.step,.article,.roast-intro,.hub-lanes a,.home-featured .coffee-card,.taste-option', el => observer.observe(el));
  }
})();
