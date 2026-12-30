/* 「本期到港」跟著台灣站的生豆豆單：月份、款數、價格、免運條件都讀 ../tw/catalog.js，後台用豆單更新官網後，這裡會一起改。
   翻牌遊戲的祝福卡也只抽目前有賣的豆子（DURAS_LISTED）。沒有 JavaScript 或讀不到資料時，維持頁面原本的內容。 */
(() => {
  'use strict';
  const cn = /^zh-(hans|cn)(-|$)/i.test(document.documentElement.lang), t = (tw, simplified) => cn ? simplified : tw;
  const box = document.getElementById('november-menu'), $ = s => box.querySelector(s);
  const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  const money = n => 'NT$' + n.toLocaleString('en-US'), listed = items => (items || []).filter(p => p && !p.hidden);
  const read = region => new Promise((ok, no) => { const s = document.createElement('script'); s.src = `../${region}/catalog.js`; s.onload = () => window.DURAS_CATALOG ? ok(window.DURAS_CATALOG) : no(new Error(region)); s.onerror = no; document.head.append(s); });
  // 只換文字，連結後面的箭頭圖示留著
  const words = (el, text) => { if (el && el.firstChild) { if (el.firstChild.nodeType === 3) el.firstChild.data = text; else el.prepend(text); } };

  function card(el, p, say) {
    const price = v => { const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = v.minimumKg + t(' 公斤級', ' 公斤级'); dd.textContent = money(v.unitPrice); d.append(dt, dd); return d; };
    words(el.querySelector('.arrival-no'), p.sourceNumber ? `LOT ${p.sourceNumber} ` : 'DURAS '); el.querySelector('.arrival-no span').textContent = say([p.variety, p.process].filter(Boolean).join(' · '));
    el.querySelector('h3').textContent = say(p.name); el.querySelector('.arrival-notes').textContent = say((p.notes || []).join('、')); el.querySelector('.arrival-prices').replaceChildren(...p.tiers.map(price));
    el.querySelector('a').href = `../tw/coffee.html?category=green&bean=${encodeURIComponent(p.id)}`;
  }
  async function arrivals(c) {
    const green = listed(c.green).filter(p => Array.isArray(p.tiers) && p.tiers.length), cards = [...box.querySelectorAll('.arrival-card')]; if (!green.length) return;
    const say = cn ? (await import('../shared/han.js')).toSimple : s => s, [y, m] = String(c.greenArrivalMonth || '').split('-'), month = m ? `${Number(m)} 月` : '本期', was = cards.map(el => new URL(el.querySelector('a').href).searchParams.get('bean'));
    // 原本推薦的豆子下架了，就換成目前有的
    const spare = green.filter(p => !was.includes(p.id)); cards.forEach((el, i) => { const p = green.find(x => x.id === was[i]) || spare.shift(); if (p) card(el, p, say); else el.hidden = true; });
    $('.arrival-kicker').textContent = (m ? `${MONTHS[m - 1]} ${y}` : 'NEW ARRIVALS') + ' / GREEN COFFEE'; $('#arrival-title').textContent = month + t('到港，豆單的新一頁。', '到港，豆单的新一页。');
    if (c.greenArrivalMonth !== '2026-11' || green.length !== 10) $('.arrival-heading p').textContent = t(`本期到港 ${green.length} 款生豆，從花香到堅果調，邀你選擇下一次烘焙的起點。`, `本期到港 ${green.length} 款生豆，从花香到坚果调，邀你选择下一次烘焙的起点。`);
    if (m) $('.arrival-stamp strong').textContent = Number(m); else $('.arrival-stamp').hidden = true;
    const least = Number.isFinite(c.greenShippingThreshold); $('.arrival-bottom p').textContent = (least ? t(`本期生豆 ${money(c.greenShippingThreshold)} 以上免運。`, `本期生豆 ${money(c.greenShippingThreshold)} 以上免运。`) : '') + t('代烘、包裝、稅額及配送細節另洽。', '代烘、包装、税额及配送细节另询。');
    const file = c.sheets && c.sheets.green, source = $('.arrival-bottom div a'); if (file === '') source.hidden = true; else if (file) { source.href = '../tw/assets/' + file; words(source, t('下載本期豆單（PDF） ', '下载本期豆单（PDF） ')); }
    words($('.read'), t(`瀏覽本期 ${green.length} 款生豆 `, `浏览本期 ${green.length} 款生豆 `));
  }
  (async () => {
    const tw = await read('tw'); if (box) await arrivals(tw);
    window.DURAS_LISTED = new Set(listed((cn ? await read('cn') : tw).roasted).map(p => p.id));
  })().catch(() => { /* 維持原本的內容 */ });
})();
