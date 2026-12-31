// 預先渲染核心：scripts/prerender.mjs（Node）與 admin/（瀏覽器）共用，
// 確保後台發布時寫入的靜態 HTML 與在本機執行 node scripts/prerender.mjs 的結果相同。
// 只執行網站自己的頁面範本，不碰網路、瀏覽器儲存或訪客資料。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DURAS_PRERENDER = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PAGES = ['index', 'coffee', 'roasting', 'story', 'journal', 'connect', 'contact', 'privacy'];
  // 只有某一站有的頁面
  const ONLY = {roasting: ['tw']};
  const pagesFor = region => PAGES.filter(name => !ONLY[name] || ONLY[name].includes(region));

  function templateParts(app) {
    const start = app.indexOf("document.querySelector('#app').innerHTML=");
    const end = app.indexOf('\nconst dialog=', start);
    const renderStart = app.indexOf('function renderCatalog(){');
    const renderEnd = app.indexOf('\n', renderStart);
    if (start < 0 || end < 0 || renderStart < 0 || renderEnd < 0) {
      throw new Error('app.js 的預先渲染標記已變動，請同步更新 scripts/prerender-core.js');
    }
    return {
      prefix: app.slice(0, start),
      root: app.slice(start, end),
      renderCatalog: app.slice(renderStart, renderEnd)
    };
  }

  // sources: {siteConfig, catalog, icons, app}（皆為原始碼字串）
  // run(scripts, globals): 在同一個沙盒依序執行 scripts，globals 為沙盒內的全域名稱。
  // options.category: 精品咖啡頁預設顯示的分類（roasted／green／drip）；options.view: 'cards' 時改用圖卡，預設是豆單。
  function renderApp(sources, name, run, options) {
    const parts = templateParts(sources.app);
    const elements = new Map();
    const querySelector = selector => {
      if (!elements.has(selector)) elements.set(selector, {innerHTML: '', textContent: '', value: '', addEventListener() {}});
      return elements.get(selector);
    };
    const category = JSON.stringify((options && options.category) || 'roasted');
    const extra = name === 'coffee'
      ? `let category=${category};${options && options.view === 'cards' ? "view='cards';" : ''}${parts.renderCatalog};renderCatalog();`
      : name === 'connect' ? 'renderPlatforms();feed();' : '';
    const globals = {
      window: {},
      document: {body: {dataset: {page: name === 'index' ? 'home' : name}}, querySelector},
      localStorage: {getItem: () => null},
      location: {href: 'https://example.invalid/', search: ''}
    };
    const scripts = [sources.siteConfig, sources.catalog];
    if (sources.icons) scripts.push(sources.icons);
    scripts.push(parts.prefix + parts.root + '\n' + extra + '\n})();');
    run(scripts, globals);

    let html = querySelector('#app').innerHTML;
    if (name === 'coffee') {
      html = html.replace('<div id="coffee-results" class="coffee-grid"></div>', () => `<div id="coffee-results" class="coffee-grid">${querySelector('#coffee-results').innerHTML}</div>`);
      html = html.replace('<p id="result-count" aria-live="polite"></p>', () => `<p id="result-count" aria-live="polite">${querySelector('#result-count').textContent}</p>`);
    }
    if (name === 'connect') {
      html = html.replace('<div class="platform-grid" id="platform-grid"></div>', () => `<div class="platform-grid" id="platform-grid">${querySelector('#platform-grid').innerHTML}</div>`);
      html = html.replace('<div id="social-feed"></div>', () => `<div id="social-feed">${querySelector('#social-feed').innerHTML}</div>`);
    }
    return {html, results: querySelector('#coffee-results').innerHTML};
  }

  // 把渲染結果放回頁面的 <div id="app">，其餘 head、noscript 保持原樣。
  function inject(source, html, filename) {
    const fresh = source.replace(/<div id="app">[\s\S]*<\/div><noscript>/, '<div id="app"></div><noscript>');
    if (!fresh.includes('<div id="app"></div>')) throw new Error('Prerender expects a fresh build: ' + filename);
    return fresh.replace('<div id="app"></div>', () => `<div id="app">${html}</div>`);
  }

  return {PAGES, pagesFor, renderApp, inject};
});
