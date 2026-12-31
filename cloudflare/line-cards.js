// 新客人第一次加入 LINE 時收到的介紹卡片：四張，可以左右滑，按鈕打開官網。之後傳「介紹」也會收到。
// 登入中繼（line-desk.js）組成 LINE 的 Flex 訊息，後台（admin/line.js）用同一份資料畫預覽。款數和最低價從官網的商品資料算，業主更新官網就跟著換。
// 照片是 1000 × 650 的 JPG（LINE 不收 WebP）。要換照片請用新的檔名，LINE 會記住舊網址的圖。
export const CARDS = [
  {id: 'roasted', title: '精品熟豆', text: '單品咖啡豆和耳掛包，每一款都寫了產地、處理法和風味。', button: '看熟豆單', photo: 'tw/assets/line-roasted.jpg', page: 'tw/coffee.html#coffee-results'},
  {id: 'green', title: '到港生豆', text: '給自己烘豆的人。豆單上有產地、處理法和各級距的價格。', button: '看生豆單', photo: 'tw/assets/line-green.jpg', page: 'tw/coffee.html?category=green#coffee-results'},
  {id: 'roasting', title: '生豆代烘', text: '挑一支生豆，我們替你烘好、包裝好。', button: '看代烘豆單', photo: 'tw/assets/line-roasting.jpg', page: 'tw/roasting.html#roast-list'},
  {id: 'story', title: '品牌故事', text: '好咖啡，想分給你。從宏都拉斯的莊園說起。', button: '看品牌故事', photo: 'tw/assets/line-story.jpg', page: 'our-story/'}
];

// 「15 款，半磅 NT$500 起」。生豆算一公斤的價格；代烘費另外算。沒有價格就只寫款數，沒有品項就不寫
export function factsOf(catalog) {
  const say = (key, unit, more = '') => {
    const list = (Array.isArray(catalog[key]) ? catalog[key] : []).filter(p => p && !p.hidden && !p.soldOut), prices = list.map(p => p.price).filter(n => typeof n === 'number' && Number.isFinite(n) && n > 0), packs = [...new Set(list.map(p => p.weight))];
    return list.length ? `${list.length} 款${prices.length ? `，${unit || (packs.length === 1 && packs[0] ? packs[0] + ' ' : '')}NT$${Math.min(...prices).toLocaleString('en-US')} 起${more}` : ''}` : '';
  };
  return {roasted: say('roasted'), green: say('green', '每公斤 '), roasting: say('roasting', '每公斤 ', '，另加代烘費')};
}

const WINE = '#702b30', INK = '#2d2520', MUTED = '#6f645a', PAPER = '#fffdf8';
// site 是官網的網址，結尾有斜線
export function welcome(site, facts = {}) {
  const line = (text, more) => ({type: 'text', text, wrap: true, ...more});
  return {type: 'flex', altText: `獨樂思咖啡：${CARDS.map(c => c.title).join('、')}`, contents: {type: 'carousel', contents: CARDS.map(c => {
    const open = {type: 'uri', label: c.button, uri: site + c.page};
    return {type: 'bubble', size: 'kilo',
      hero: {type: 'image', url: site + c.photo, size: 'full', aspectRatio: '20:13', aspectMode: 'cover', action: open},
      body: {type: 'box', layout: 'vertical', spacing: 'sm', paddingAll: '18px', paddingBottom: '10px', backgroundColor: PAPER, contents: [line(c.title, {size: 'lg', weight: 'bold', color: INK}), line(c.text, {size: 'sm', color: MUTED}), ...(facts[c.id] ? [line(facts[c.id], {size: 'sm', weight: 'bold', color: WINE, margin: 'md'})] : [])]},
      footer: {type: 'box', layout: 'vertical', paddingAll: '18px', paddingTop: '6px', backgroundColor: PAPER, contents: [{type: 'button', style: 'primary', color: WINE, height: 'sm', action: open}]}};
  })}};
}
