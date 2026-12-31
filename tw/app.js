(() => {
'use strict';
const C=window.DURAS_SITE,cn=C.region==='cn';
// 後台「下架」的品項保留在 catalog.js（hidden: true），但不在網站顯示或計數。
const listed=items=>(items||[]).filter(p=>p&&!p.hidden);
const D={...window.DURAS_CATALOG,roasted:listed(window.DURAS_CATALOG.roasted),green:listed(window.DURAS_CATALOG.green),dripBags:listed(window.DURAS_CATALOG.dripBags),roasting:listed(window.DURAS_CATALOG.roasting)};
const ICONS=window.DURAS_ICONS||{};
const t=(a,b)=>cn?b:a;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl=s=>{if(typeof s!=='string'||!/^https:\/\//i.test(s.trim()))return '';try{const u=new URL(s.trim());return u.protocol==='https:'?u.href:''}catch{return ''}};
const safeQr=s=>{if(typeof s!=='string'||!s.trim())return '';if(/^assets\/[a-zA-Z0-9_.\/-]+$/.test(s)&&!s.includes('..'))return s;return safeUrl(s)};
// LINE 官方帳號：site-config.js 的 line 平台填了 url 才會在聯絡頁、頁尾、手機快捷列等處出現；有 handle（@ 開頭的 ID）時，可開啟對話並帶入詢價內容。
const LINE=(()=>{const p=(C.platforms||[]).find(x=>x&&x.id==='line'),url=p&&safeUrl(p.url);if(!url)return null;return {url,handle:typeof p.handle==='string'&&/^@[A-Za-z0-9._-]{2,30}$/.test(p.handle)?p.handle:'',qr:safeQr(p.qr)}})();
const lineChat=(text='')=>{if(!LINE)return '';if(!LINE.handle)return LINE.url;const base='https://line.me/R/oaMessage/'+encodeURIComponent(LINE.handle)+'/',q=text?encodeURIComponent(text):'';return q&&q.length<=7000?base+'?'+q:base};
const lineMark=()=>'<span class="line-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 4C7 4 3 7.1 3 11c0 3.4 3 6.2 7.1 6.9l-.4 2.4c-.1.5.4.8.8.5L15 18c3.5-1 6-3.8 6-7 0-3.9-4-7-9-7Z"/></svg></span>';
const lineAttrs='target="_blank" rel="noopener noreferrer"';
// 商品實拍照只接受後台上傳到 assets/products/ 的檔案；內建圖示來自 shared/product-icons.js。
const safeImage=s=>typeof s==='string'&&/^assets\/products\/[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp)$/i.test(s)&&!s.includes('..')?s:'';
const productIcon=p=>{const i=ICONS[p.icon];return i&&typeof i.svg==='string'?`<svg class="product-icon" viewBox="0 0 64 64" aria-hidden="true">${i.svg}</svg>`:''};
const icon=(type='arrow')=>`<svg viewBox="0 0 24 24" aria-hidden="true">${type==='bag'?'<path d="M5 7h14l1 14H4L5 7Z"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/>':type==='search'?'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>':type==='menu'?'<path d="M3 7h18M3 12h18M3 17h18"/>':'<path d="M4 12h16m-6-6 6 6-6 6"/>'}</svg>`;
// 線條圖示：取代 ↗ ✳ ▶ ♪ 等會被手機顯示成 emoji 的符號。
const NE="<svg class=\"ico-ne\" viewBox=\"0 0 16 16\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.35\"><path d=\"M4.5 11.5l7-7M6 4.5h5.5V10\"/></svg>";
const MARK_ICONS={'▶':"<svg class=\"mark-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M9.2 7.3v9.4L17 12 9.2 7.3Z\"/></svg>",'♪':"<svg class=\"mark-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M13.6 16.3V5.2c.9 1.6 2.6 2.6 4.6 2.7\"/><circle cx=\"10.9\" cy=\"16.3\" r=\"2.7\"/></svg>"};
const platformMark=p=>MARK_ICONS[p.mark]||esc(p.mark);
const paths={home:'index.html',coffee:'coffee.html',roasting:'roasting.html',story:'story.html',journal:'journal.html',connect:'connect.html',contact:'contact.html',privacy:'privacy.html'};
const titles={home:t('首頁','首页'),coffee:t('精品咖啡','精品咖啡'),roasting:'生豆代烘',story:t('品牌與服務','品牌与服务'),journal:t('咖啡日常','咖啡日常'),connect:t('社群匯聚','社群汇聚'),contact:t('聯絡我們','联系我们'),privacy:t('隱私與網站說明','隐私与网站说明')};
let page=document.body.dataset.page||'home';
const allProducts=[...D.roasted.map(p=>({...p,category:'roasted'})),...(D.green||[]).map(p=>({...p,category:'green'})),...(D.dripBags||[]).map(p=>({...p,category:'drip'})),...D.roasting.map(p=>({...p,category:'roasting'}))];
const money = amount => Number.isFinite(amount)
  ? (cn ? '¥' : 'NT$') + amount.toLocaleString(cn ? 'zh-CN' : 'zh-TW')
  : t('台幣價格洽詢', '价格咨询');

/* 跟著豆單走的字：月份、價格名稱、免運條件和可下載的豆單都讀 catalog.js。後台用豆單更新官網時會一起改，不要寫死在頁面裡 */
const monthIn=s=>(/(\d{4})\s*年\s*(\d{1,2})\s*月/.exec(s||'')||[])[2]||'';
const roastMonth=monthIn(D.roastedHeading),greenMonth=monthIn(D.greenHeading);
const issue=roastMonth?` ${roastMonth} 月`:'本期',greenIssue=greenMonth?` ${greenMonth} 月`:'本期',bothIssue=cn||roastMonth===greenMonth?issue:'本期';
const priceWord=cn?(/熟豆(.+价)$/.exec(D.roastedHeading||'')||[])[1]||'':'';      // 大陸站的價格名稱，例如「展场价」
const freeFrom=Number.isFinite(D.shipping?.threshold)?D.shipping.threshold:null;
const sheetFile=k=>{const f=D.sheets?.[k];return typeof f==='string'&&/^menu-[a-z]+\.pdf(?:\?v=\w+)?$/.test(f)?f:''};
const greenDate=(()=>{const [y,m]=String(D.greenArrivalMonth||'').split('-');return m?{en:['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'][m-1],y,text:`${y}年${Number(m)}月`}:{en:'NEW ARRIVALS',y:'',text:'本期'}})();
const greenKgs=[...new Set((D.green||[]).flatMap(p=>(p.tiers||[]).map(v=>v.minimumKg)))].sort((a,b)=>a-b),greenSteps=greenKgs.join('／')+' 公斤級距';

const priced = [...D.roasted, ...(D.dripBags || [])].some(p => Number.isFinite(p.price));
const roastedTerms = t(
  !priced ? '本期熟豆與耳掛的台幣價格及運費請洽詢。' : freeFrom === null ? '本期熟豆與耳掛以台幣計價，運費請洽詢。' : `本期熟豆與耳掛以台幣計價，滿 ${money(freeFrom)} 免運。`,
  `本期熟豆和挂耳包按标示规格以人民币计价，${freeFrom === null ? '运费请咨询' : `满 ${money(freeFrom)} 免运`}。`
);

function packPriceHtml(offer) {
  // 大陸站標示是哪一種價格（例如展场价），跟著豆單的標題；台灣站不另加標示。
  const label = priceWord && Number.isFinite(offer.price) ? ' · ' + esc(priceWord) : '';
  return money(offer.price) + '<small>' + esc(offer.weight) + label + '</small>';
}

function packQuote(product, weight) {
  const offer = product.variants?.find(variant => variant.weight === weight) || product;
  if (!Number.isFinite(offer.price)) return t('台幣價格及運費洽詢', '价格咨询');
  return cn ? (priceWord ? priceWord + ' ' : '') + money(offer.price) : money(offer.price) + (freeFrom === null ? '，運費洽詢' : '');
}
const country=p=>{const s=String(p.origin||'').trim();return Object.keys(ORIGIN_EN).find(name=>s.startsWith(name))||s.split(/[\s・]/)[0]};      // 產地可以寫到產區或莊園，例如「哥斯达黎加 塔拉珠」「牙買加克萊斯黛爾莊園」；篩選時只看國家
const ORIGIN_EN={'巴拿馬':'PANAMA','巴拿马':'PANAMA','宏都拉斯':'HONDURAS','洪都拉斯':'HONDURAS','哥斯大黎加':'COSTA RICA','哥斯达黎加':'COSTA RICA','印尼':'INDONESIA','印度尼西亚':'INDONESIA','衣索比亞':'ETHIOPIA','衣索比亚':'ETHIOPIA','埃塞俄比亚':'ETHIOPIA','瓜地馬拉':'GUATEMALA','危地马拉':'GUATEMALA','哥倫比亞':'COLOMBIA','哥伦比亚':'COLOMBIA','肯亞':'KENYA','肯尼亚':'KENYA','巴西':'BRAZIL','秘魯':'PERU','秘鲁':'PERU','盧安達':'RWANDA','卢旺达':'RWANDA','薩爾瓦多':'EL SALVADOR','萨尔瓦多':'EL SALVADOR','尼加拉瓜':'NICARAGUA','墨西哥':'MEXICO','葉門':'YEMEN','也门':'YEMEN','坦尚尼亞':'TANZANIA','坦桑尼亚':'TANZANIA','台灣':'TAIWAN','台湾':'TAIWAN','雲南':'YUNNAN','云南':'YUNNAN','牙買加':'JAMAICA','牙买加':'JAMAICA','夏威夷':'HAWAII'};
const originEN=p=>typeof p.originEn==='string'&&p.originEn.trim()?esc(p.originEn.trim().toUpperCase()):ORIGIN_EN[country(p)]||'DURAS SELECTION';

const tieredGreen=p=>p.category==='green'&&Array.isArray(p.tiers)&&p.tiers.length>0;
const tierRange=(p,minimumKg)=>{const i=p.tiers.findIndex(v=>v.minimumKg===Number(minimumKg)),next=p.tiers[i+1];return next?minimumKg+' 至未滿 '+next.minimumKg+' 公斤':minimumKg+' 公斤以上'};
const unitPriceHtml=(v,detail=false)=>money(v.unitPrice)+'<span class="per-unit">／公斤</span><small>'+v.minimumKg+' 公斤級距 · 未稅'+(detail?' · 非訂單總價':'')+'</small>';
const greenTerms=()=>(D.greenHeading||'本期到港生豆')+'；'+greenSteps+'皆為每公斤未稅單價，本期生豆 '+money(D.greenShippingThreshold||3000)+' 以上免運。代烘、包裝費與配送安排另洽。';
function greenArrival(){return cn?'':`<aside class="green-arrival" aria-label="${greenIssue.trim()}到港生豆"><img class="green-beans" src="../shared/origin/seeds.webp" width="502" height="331" loading="lazy" decoding="async" alt=""><div><span class="eyebrow">${[greenDate.en,greenDate.y].filter(Boolean).join(' ')} / GREEN COFFEE</span><h2>${greenIssue.trim()}到港生豆</h2><p>${D.green.length} 款生豆 · 每公斤未稅單價 · 本期 ${money(D.greenShippingThreshold||3000)} 以上免運</p></div><a class="button outline" href="coffee.html?category=green">看生豆單 ${icon()}</a></aside>`}
/* 生豆代烘：catalog.js 的 roasting（每公斤價格）與 roastingFee（代烘費用＋包裝費），後台可以改 */
const isRoasting=p=>p.category==='roasting';
const roastFee=()=>Number.isFinite(D.roastingFee?.amount)?D.roastingFee.amount:null;
const roastBeans=()=>{const all=allProducts.filter(isRoasting);return [...all.filter(p=>!p.soldOut),...all.filter(p=>p.soldOut)]};      // 缺貨的排到最後
const roastPrice=p=>Number.isFinite(p.price)?`<b>${money(p.price)}</b><small>／公斤</small>`:'<b class="ask">價格洽詢</b>';
const roastQuote=p=>'生豆代烘 · '+(Number.isFinite(p.price)?money(p.price)+'／公斤':'價格洽詢')+(p.soldOut?' · 目前缺貨':'');
/* 豆單：業主在後台更新的那一份，照紙本豆單的樣子排。品項、順序和價格讀商品資料，標題、標語、分類標題和頁尾的字讀 catalog.js 的 menus，
   後台「更新官網」時會一起換。點其中一款，就打開它的品項介紹（showProduct） */
let view='list';      // 精品咖啡頁現在看的是 list 豆單，還是 cards 圖卡
const SHEET_FIELDS={name:t('品項','品项'),variety:t('品種','品种'),process:t('處理法','处理法'),altitude:'海拔',origin:t('產地','产地'),notes:t('風味','风味')};
const figure=n=>Number.isFinite(n)?`<small>${cn?'¥':'NT$'}</small>${n.toLocaleString('en-US')}`:`<span class="ask">${t('洽詢','咨询')}</span>`;
// 業主沒寫標題時，用品牌名稱和本期的標題
function sheetWords(key){
  if(key==='drip')return {title:t('精品耳掛','挂耳包'),note:sheetWords('roasted').note};
  const mine=D.menus?.[key]||{};
  if(mine.title||mine.headline)return {...mine,title:mine.title||mine.headline,headline:mine.title?mine.headline:''};
  return {...mine,title:t('獨樂思','龙津壕'),headline:{roasted:D.roastedHeading,green:D.greenHeading,roasting:'生豆代烘'}[key]};
}
// 豆單下面的說明；業主在豆單頁尾已經寫了運費，就不重複
const catalogNote=key=>key==='green'?greenTerms():view==='list'&&sheetWords(key).note?'':roastedTerms;
// 大多數品項的包裝寫在欄位標題；包裝不一樣的，標在自己那一列
function commonPack(items){
  const count={};let best='';
  for(const {weight} of items)if(weight){count[weight]=(count[weight]||0)+1;if(!best||count[weight]>count[best])best=weight}
  return best;
}
function beanPrice(p,unit){
  if(tieredGreen(p))return `<dl class="bean-tiers">${unit.map(kg=>{const v=p.tiers.find(x=>x.minimumKg===kg);return `<div><dt>${kg} 公斤</dt><dd>${v?figure(v.unitPrice):'—'}</dd></div>`}).join('')}</dl>`;
  const own=p.weight&&p.weight!==unit&&!['drip','green'].includes(p.category),more=(p.variants||[]).filter(v=>v.weight!==p.weight);
  return `<p class="bean-price">${own?`<i>${esc(p.weight)}</i>`:''}<b>${figure(p.price)}</b>${p.weight===unit?`<span class="unseen">／${esc(unit)}</span>`:''}${more.map(v=>`<span>${esc(v.weight)} ${money(v.price)}</span>`).join('')}</p>`;
}
// 品名是連結：網頁還沒載入完就點，也會打開那一款的介紹
function beanRow(p,unit){
  const name=esc(p.name),roast=isRoasting(p),spec=(p.category==='drip'?[p.weight!==unit&&p.weight]:[p.variety,p.process,p.altitude,p.origin]).filter(Boolean);
  return `<li class="bean-row${roast?' has-add':''}${p.soldOut?' is-out':''}${p.variants?.length>1?' has-more':''}"><div class="bean-line">
    <h3><a href="${paths[roast?'roasting':'coffee']}?bean=${p.id}" data-product="${p.id}">${name}</a></h3>
    ${p.series&&p.category!=='green'?`<p class="bean-series">${esc(p.series)}</p>`:''}${spec.length?`<p class="bean-spec">${spec.map(s=>`<span>${esc(s)}</span>`).join('')}</p>`:''}
  </div>${p.notes.length?`<p class="bean-notes">${esc(p.notes.join('、'))}</p>`:''}${beanPrice(p,unit)}${!roast?'':p.soldOut?'<p class="bean-out">目前缺貨</p>':`<button class="roast-add" data-add="${p.id}" aria-label="把${name}加入詢價清單">加入詢價</button>`}</li>`;
}
// 標語和頁尾用全形空格隔開的每一句，換行時不拆開
const phrases=s=>String(s).split('　').filter(Boolean).map(x=>`<span>${esc(x)}</span>`).join('　');
// items：要顯示的品項（可能是搜尋、篩選過的）；extras：排在最後面的耳掛
function beanSheet(key,items,extras=[]){
  const words=sheetWords(key),all=allProducts.filter(p=>p.category===key),unit=key==='green'?greenKgs:commonPack(all),file=sheetFile(key==='drip'?'roasted':key);
  // 分類標題放在它下面第一款的前面；底下沒有要顯示的品項，就不出現
  const starts=new Map((words.parts||[]).map(x=>[x.at,x.name])),part=new Map(),parts=[];let now='';
  for(const p of all){now=starts.get(p.id)??now;part.set(p.id,now)}
  for(const p of items){const name=part.get(p.id);let group=parts.find(x=>x.name===name);if(!group)parts.push(group={name,rows:[]});group.rows.push(p)}
  const list=(rows,cls='')=>rows.length?`<ol class="bean-list${cls}">${rows.map(p=>beanRow(p,unit)).join('')}</ol>`:'';
  return `<section class="bean-sheet for-${key}" aria-labelledby="sheet-name">
    <header class="sheet-head"><img src="../shared/plaque-${cn?'ljh':'duras'}.webp" width="320" height="277" alt=""><div>
      <h2 id="sheet-name"><b>${esc(words.title)}</b>${words.headline?` <span>${esc(words.headline)}</span>`:''}</h2>
      <i class="sheet-line" aria-hidden="true"></i>${words.tagline?`<p>${phrases(words.tagline)}</p>`:''}
    </div></header>
    <div class="sheet-bar" aria-hidden="true"><p>${Object.keys(SHEET_FIELDS).filter(k=>k==='name'||key!=='drip'&&all.some(p=>p[k]?.length)).map(k=>`<span>${SHEET_FIELDS[k]}</span>`).join('')}</p>${key==='green'?`<p class="kgs"><small>NT$</small>${unit.map(kg=>`<b>${kg} 公斤</b>`).join('')}</p><b class="per">NT$／公斤</b>`:`<b>${esc(unit)}</b>`}</div>
    ${parts.map(x=>(x.name?`<h3 class="sheet-part">${esc(x.name)}</h3>`:'')+list(x.rows)).join('')}${list(extras,' is-extra')}${items.length||extras.length?'':`<p class="sheet-empty">${t('豆單更新中，請直接詢問。','豆单更新中，请直接咨询。')}</p>`}
    ${words.note||file?`<footer class="sheet-foot">${words.note?`<p>${phrases(words.note)}</p>`:''}${file?sourceLink(file,t('下載豆單（PDF）','下载豆单（PDF）')):''}</footer>`:''}
  </section>`;
}
function roastBand(){const beans=roastBeans().filter(p=>!p.soldOut).slice(0,4),fee=roastFee();return beans.length?`<section class="section roast-band"><div class="wrap"><div class="roast-intro">${illustration('roaster')}<div class="eyebrow">CUSTOM ROASTING</div><h2>生豆代烘</h2><p>挑一支生豆，我們替你烘好、包裝好。${fee===null?'':`<span class="whole">代烘費用＋包裝費 ${money(fee)}。</span>`}</p>${link('roasting','看生豆代烘豆單'+icon(),'button')}</div><ul class="roast-mini">${beans.map(p=>`<li><a href="${paths.roasting}"><span><strong>${esc(p.name)}</strong><small>${[p.origin,p.process].filter(Boolean).map(esc).join('・')}</small></span><span class="roast-price">${roastPrice(p)}</span></a></li>`).join('')}</ul></div></section>`:''}
// 已經在詢價清單裡的，按鈕換字
function markAdded(){document.querySelectorAll('.roast-add').forEach(b=>{const on=inquiry.some(x=>x.id===b.dataset.add);b.classList.toggle('on',on);b.textContent=on?'已加入':'加入詢價'})}
let inquiry=[];const storageKey=`duras-${C.region}-inquiry-v1`;
function restoreInquiry(rows) {
  const restored = [];
  for (const row of rows) {
    if (!row || typeof row.weight !== 'string') continue;
    const product = allProducts.find(p => p.id === row.id);
    if (!product) continue;
    let weight = row.weight;
    // The original 13 號 menu listed these same two packs in grams.
    if (product.id === 'cn-no13' && weight === '227g') weight = '半磅';
    if (product.id === 'cn-no13' && weight === '454g') weight = '一磅';
    const weights = product.variants?.map(variant => variant.weight) || [product.weight];
    if (!weights.includes(weight)) continue;
    const entry = {id: product.id, weight};
    if (tieredGreen(product)) {
      const tier = product.tiers.find(t => t.minimumKg === row.tierKg);
      if (!tier) continue;
      entry.tierKg = tier.minimumKg;
      entry.unitPrice = tier.unitPrice;
    }
    const alreadyAdded = restored.some(item =>
      item.id === entry.id && item.weight === entry.weight && item.tierKg === entry.tierKg
    );
    if (!alreadyAdded) restored.push(entry);
    if (restored.length === 100) break;
  }
  return restored;
}

try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (Array.isArray(saved)) {
    inquiry = restoreInquiry(saved);
    if (JSON.stringify(saved) !== JSON.stringify(inquiry)) {
      localStorage.setItem(storageKey, JSON.stringify(inquiry));
    }
  }
} catch { /* The catalog can also be browsed without browser storage. */ }
const link=(p,label,cls='')=>`<a class="${cls}" href="${paths[p]}">${label}</a>`;
const sourceLink=(file,label)=>`<a href="${file.startsWith('../')?file:'assets/'+file}" target="_blank" rel="noopener">${label} ${NE}</a>`;
const flavorChoices=[
{id:'floral',label:t('花香・茶感','花香・茶感'),en:'FLORAL & TEA'},
{id:'fruity',label:t('明亮果韻','明亮果韵'),en:'FRUIT & CITRUS'},
{id:'nutty',label:t('堅果・可可','坚果・可可'),en:'NUTS & COCOA'},
{id:'sweet',label:t('蜂蜜・糖香','蜂蜜・糖香'),en:'HONEY & SWEET'}];
function flavorModel(p){const notes=p.notes.join(' ');const key=/堅|坚|巧克力|可可/.test(notes)?'nutty':/花|茶/.test(notes)?'floral':/果|柑|橘|莓|桃/.test(notes)?'fruity':'sweet';return flavorChoices.find(f=>f.id===key)}
// 手機底部的三步：看豆單 › 詢價清單 › 詢問。實心的是下一步：還沒選豆就去看豆單，正在看豆單時可以直接問，選好了就打開清單
const onList=page==='coffee'||page==='roasting';
const nextStep=()=>inquiry.length?'list':onList||LINE&&page==='contact'?'talk':'menu';
function mobileBar(){return `<div class="mobile-dock${page==='home'?' is-quiet':''}" data-next="${nextStep()}" role="group" aria-label="${t('選購步驟','选购步骤')}"><a data-step="menu" href="${page==='coffee'?'#coffee-results':page==='roasting'?'#roast-list':paths.coffee}"${onList?' aria-current="step"':''}>${t('看豆單','看豆单')}</a><button data-step="list" data-list>${icon('bag')}${t('詢價清單','询价清单')}<span class="dock-count">${inquiry.length||''}</span></button>${LINE?`<a data-step="talk" class="dock-line" href="${esc(lineChat())}" ${lineAttrs}>${lineMark()}${t('LINE 詢問','LINE 咨询')}</a>`:`<a data-step="talk" href="${paths.contact}"${page==='contact'?' aria-current="page"':''}>${t('聯絡我們','联系我们')}</a>`}</div>`}
function header(){return `<a class="skip" href="#main">${t('跳至主要內容','跳至主要内容')}</a><header class="header"><div class="wrap header-inner"><a class="brand-lockup" href="index.html" aria-label="${esc(C.brand)} ${titles.home}"><span class="brand"><strong>${cn?'L.J.H DURAS':'DURAS'}</strong><small>${cn?'龙津壕精品咖啡':'獨樂思精緻咖啡'}</small></span></a><nav class="nav" id="main-nav" aria-label="${t('主要導覽','主要导航')}">${['coffee','roasting','story','journal','connect','contact'].map(p=>`<a href="${paths[p]}" ${page===p?'aria-current="page"':''}>${titles[p]}</a>`).join('')}<a class="mobile-region" href="${esc(C.otherSite)}">${cn?'切换至台湾 · 繁體中文':'切換至大陸 · 简体中文'} ${NE}</a></nav><div class="header-actions"><button class="bag" data-list aria-label="${t('開啟詢價清單','打开询价清单')}">${icon('bag')}<b class="bag-label">${t('詢價清單','询价清单')}</b><span id="bag-count">${inquiry.length?`(${inquiry.length})`:''}</span></button><a class="region" href="${esc(C.otherSite)}" aria-label="${t('切換至中國大陸網站','切换至台湾网站')}">${cn?'台湾站':'大陸站'} ${NE}</a><button class="menu-toggle" aria-controls="main-nav" aria-expanded="false" aria-label="${t('開啟選單','打开菜单')}">${icon('menu')}</button></div></div></header>`}
function footer(){return `<footer class="footer"><div class="wrap"><div class="footer-top"><div><a class="brand" href="index.html"><strong>DURAS</strong><small>COFFEE & ALL THINGS</small></a><p>${t('享受咖啡，也享受生活。<br>把每一天，留給值得品味的事。','享受咖啡，也享受生活。<br>把每一天，留给值得品味的事。')}</p></div><div><h3>EXPLORE</h3><ul>${['coffee','roasting','story','journal'].map(p=>`<li>${link(p,titles[p])}</li>`).join('')}</ul></div><div><h3>CONNECT</h3><ul><li>${link('connect',titles.connect)}</li><li>${link('contact',titles.contact)}</li><li><a href="tel:${C.phoneDial}">${esc(C.phone)}</a></li>${LINE?`<li><a href="${esc(LINE.url)}" ${lineAttrs}>LINE ${esc(LINE.handle||t('官方帳號','官方账号'))} ${NE}</a></li>`:''}</ul></div><div><h3>OUR REGIONS</h3><ul><li><a href="${cn?esc(C.otherSite):'index.html'}">台灣 Taiwan ${NE}</a></li><li><a href="${cn?'index.html':esc(C.otherSite)}">中国大陆 Mainland ${NE}</a></li></ul></div></div><div class="footer-bottom"><span>© ${new Date().getFullYear()} ${esc(C.company)} · DURAS</span><span>${link('privacy',titles.privacy)} &nbsp; · &nbsp; ENJOY COFFEE. ENJOY LIFE.</span></div></div></footer>`}
function cta(){return `<section class="contact-banner"><div class="wrap"><div><div class="eyebrow">LET’S TALK COFFEE</div><h2>${t('下一杯好咖啡，從這裡開始。','下一杯好咖啡，从这里开始。')}</h2><p>${t('選豆、代烘，或為品牌尋找一款咖啡。一起聊聊。','选豆、采购，或为品牌寻找一款咖啡。一起聊聊。')}</p></div>${LINE?`<div class="cta-actions">${link('contact',t('與我們聊聊','与我们聊聊')+icon(),'button light')}<a class="button line-light" href="${esc(LINE.url)}" ${lineAttrs}>${lineMark()}${t('加入 LINE 好友','加入 LINE 好友')}</a></div>`:link('contact',t('與我們聊聊','与我们聊聊')+icon(),'button light')}</div></section>`}
function pageHead(k,en,desc){return `<section class="page-head"><div class="wrap"><div class="breadcrumb">${link('home',titles.home)} &nbsp; / &nbsp; ${titles[k]}</div><div class="eyebrow overline">${en}</div><h1>${titles[k]}</h1><p>${desc}</p></div></section>`}
const flavorPlates = {floral:'blossom',fruity:'grapes',nutty:'cacao',sweet:'starfruit'};
const illustration = (name, cls='') => `<img class="${cls}" src="../shared/collection/${name}.webp" width="360" height="360" loading="lazy" decoding="async" alt="">`;
const motif = key => `<svg class="motif" viewBox="0 0 64 64" aria-hidden="true">${ICONS[key]?.svg || ''}</svg>`;
// 僅供預設標籤使用。實拍照與後台指定的圖示優先。
const houseArt = window.DURAS_HOUSE_ART || {};
function labelArt(p) {
  const key = p.id.replace(/^(tw|cn)-/,'');
  const art = ICONS[p.icon]?.art || (Object.prototype.hasOwnProperty.call(houseArt,key) && houseArt[key]);
  const fallback = p.notes.length ? flavorPlates[flavorModel(p).id] : 'arabica';
  return productIcon(p) || illustration(art || fallback, 'label-art');
}
// 商品標籤品牌：商品的 labelBrand 優先，否則用 site-config.js 的 labelBrand（台灣站 duras、大陸站 ljh）。
const LABEL_BRANDS=['duras','ljh'];
const labelBrand=p=>LABEL_BRANDS.includes(p.labelBrand)?p.labelBrand:LABEL_BRANDS.includes(C.labelBrand)?C.labelBrand:'duras';
const brandHead=p=>labelBrand(p)==='ljh'?'<img class="brand-logo" src="../shared/brand-ljh.webp" width="600" height="333" alt="" loading="lazy" decoding="async">':'<b>DURAS</b><span>COFFEE & ALL THINGS</span>';
function coffeeVisual(p) {
  const photo = safeImage(p.image);
  if (photo) return `<img class="coffee-photo" src="${esc(photo)}" alt="" loading="lazy" decoding="async">`;
  return `<div class="coffee-emblem brand-${labelBrand(p)}" aria-hidden="true">
    <div class="plate-brand">${brandHead(p)}</div>
    ${labelArt(p)}
    <em>${originEN(p)}</em>
  </div>`;
}
function dialogPhoto(p) {
  const photo = safeImage(p.image);
  return photo ? `<img class="dialog-photo" src="${esc(photo)}" alt="${esc(p.name)} ${t('商品照片','商品照片')}">` :
    `<div class="dialog-art" aria-hidden="true">${labelArt(p).replace(' loading="lazy"','')}</div>`;
}
function card(p,i){const f=flavorModel(p),green=tieredGreen(p),photo=!!safeImage(p.image);return `<article class="coffee-card ${green?'green-card':''}" data-tone="${f.id}"><button class="coffee-visual${photo?' has-photo':''}" data-product="${p.id}" aria-label="${esc(p.name)} ${t('查看風味與規格','查看风味与规格')}"><span class="process-tag">${esc(p.process||t('精選咖啡','精选咖啡'))}</span>${coffeeVisual(p)}<span class="visual-discover">${t('探索風味','探索风味')} ${NE}</span></button>${p.series?`<p class="coffee-series">${esc(p.series)}</p>`:''}<div class="product-line"><span class="origin-label">${esc(p.origin||(green?'產地待確認':t('日常精選','日常精选')))}</span><span class="flavor-dot">${f.label}</span></div><h3><button data-product="${p.id}">${esc(p.name)}</button></h3><p class="notes">${esc(p.notes.slice(0,3).join(' · ')||t('便於沖泡的精品耳掛選擇','便于冲泡的精品挂耳选择'))}</p><div class="card-foot"><div class="price">${green?unitPriceHtml(p.tiers.find(v=>v.minimumKg===1)||p.tiers[0]):packPriceHtml(p)}</div><button class="round-link" data-product="${p.id}" aria-label="${esc(p.name)} ${t('查看詳情','查看详情')}">${icon()}</button></div></article>`}
/* 按鈕的動線：每一屏只有一顆實心的，就是下一步。首頁是 goMain（看豆單），底下兩顆 goSide 是另外兩條路；手機底部那排見 mobileBar */
const menuName=t(`看${issue}熟豆單`,`查看${issue}熟豆单`),allRoasted=t(`看全部 ${D.roasted.length} 款熟豆`,`查看全部 ${D.roasted.length} 款熟豆`);
const goMain=(href,title,note)=>`<a class="go-main" href="${href}"><span><strong>${title}</strong>${note?`<small>${note}</small>`:''}</span><i>${icon()}</i></a>`;
const goSide=(attrs,title,note)=>`<a class="go-side" ${attrs}><span><strong>${title}</strong><small>${note}</small></span>${icon()}</a>`;
// 「15 款，半磅 NT$500 起」：款數和最低價跟著豆單走；包裝不一樣時只寫價格
function menuFacts(){
  const prices=D.roasted.map(p=>p.price).filter(Number.isFinite),packs=[...new Set(D.roasted.map(p=>p.weight))];
  return [D.roasted.length?`${D.roasted.length} 款`:'',prices.length?`${packs.length===1&&packs[0]?esc(packs[0])+' ':''}${money(Math.min(...prices))} 起`:''].filter(Boolean).join('，');
}
function home(){const featured = [...new Set([...['jade', 'huakui', 'golden-floral', 'huehuetenango', 'no13'].map(id => D.roasted.find(p => p.id === C.region + '-' + id)).filter(Boolean), ...D.roasted])].slice(0, 3);return `<section class="hero pour-over">
  <img class="hero-photo" src="../shared/origin/lot.webp" width="1942" height="809" alt="${t('晨光下木匙舀起淺青色咖啡生豆','晨光下木勺舀起浅绿色咖啡生豆')}" fetchpriority="high">
  <div class="wrap">
    <div class="hero-copy">
      <div class="eyebrow overline">DURAS &nbsp; / &nbsp; SPECIALTY COFFEE</div>
      <h1>${t('從一顆生豆，<br>到一杯好咖啡。','从一颗生豆，<br>到一杯好咖啡。')}</h1>
      <p>${t('喜歡白花的清香，還是熟果的甜？<br>從一張豆單，找到你想喝的那一杯。','喜欢白花的清香，还是熟果的甜？<br>从一张豆单，找到你想喝的那一杯。')}</p>
      <div class="hero-actions">
        ${goMain(paths.coffee, menuName, menuFacts())}
        ${goSide('href="#flavor-finder" data-match', t('兩步找咖啡','两步找咖啡'), t('答兩題，替你挑一款','答两题，帮你挑一款'))}
        ${goSide('href="roasting.html"','生豆代烘','挑生豆，替你烘好')}
      </div>
    </div>
  </div>
</section>
<section class="section flavor-section" id="flavor-finder">
  <div class="wrap flavor-layout">
    <div><div class="eyebrow">FIND YOUR FLAVOR</div><h2>${t('今天，<br>想喝什麼風味？','今天，<br>想喝什么风味？')}</h2><button hidden class="match-start" data-match aria-haspopup="dialog"><span data-glyph="compass"></span>${t('兩步找咖啡','两步找咖啡')}${icon()}</button></div>
    <div class="taste-options">
      ${flavorChoices.map(f => `<a href="coffee.html?flavor=${f.id}" class="taste-option" data-tone="${f.id}">
          ${illustration(flavorPlates[f.id])}
          <div><strong>${f.label}</strong><small>${f.en}</small></div>
          <span class="taste-arrow">${NE}</span>
        </a>`).join('')}
    </div>
  </div>
</section>
<section class="section home-featured"><div class="wrap"><div class="section-heading"><div><div class="eyebrow">THE DURAS SELECTION</div><h2>${issue.trim()}到港熟豆</h2><p>${t('從明亮花果，到醇厚尾韻。先認識這幾款。','从明亮花果，到醇厚尾韵。先认识这几款。')}</p></div>${link('coffee',allRoasted+icon(),'text-link')}</div><div class="coffee-grid">${featured.map(card).join('')}</div>${link('coffee',allRoasted+icon(),'button featured-more')}<p class="fine collection-note">${t('風味依原始豆單呈現。標籤為系列示意，實際規格與供應請洽詢。','风味依原始豆单呈现。标签为系列示意，实际规格与供应请咨询。')}</p>${greenArrival()}</div></section>${roastBand()}<section class="origin-strip"><div class="wrap"><div><span>${t('風味來自世界','风味来自世界')}</span><small>SELECTED ORIGINS</small></div><p>HONDURAS <i aria-hidden="true"></i> ETHIOPIA <i aria-hidden="true"></i> COSTA RICA <i aria-hidden="true"></i> GUATEMALA</p><a href="story.html">${t('認識我們','认识我们')} ${NE}</a></div></section>
<section class="section story story-editorial"><div class="wrap story-grid"><div class="story-image">
  <div class="origin-photos">
    <img src="../shared/origin/patio.webp" width="1942" height="809" alt="${t('山間咖啡園，農人正在翻動日曬棚上的咖啡豆','山间咖啡园，农人正在翻动日晒床上的咖啡豆')}" loading="lazy">
    <img src="../shared/collection/pick.webp" alt="${t('手心裡的紅熟咖啡果','手心里的红熟咖啡果')}" loading="lazy">
    <img src="../shared/origin/grading.webp" width="502" height="331" alt="${t('在木桌上檢視咖啡生豆','在木桌上检查咖啡生豆')}" loading="lazy">
  </div>
  <div class="image-caption">COFFEE ORIGINS &nbsp; / &nbsp; FROM CHERRY TO GREEN</div>
</div><div class="story-copy"><div class="eyebrow overline">COFFEE & ALL THINGS</div><h2>${t('走進咖啡園，<br>看見風味的起點。','走进咖啡园，<br>看见风味的起点。')}</h2><p>${t('從枝頭的紅熟果實，到掌心裡的青綠生豆，每一批咖啡都有自己的故事。我們把產地、品種與處理法寫進豆單，讓你循著喜歡的香氣，認識一片山林。','从枝头的红熟果实，到掌心里的青绿生豆，每一批咖啡都有自己的故事。我们把产地、品种与处理法写进豆单，让你循着喜欢的香气，认识一片山林。')}</p><div class="story-rule"></div><div class="story-facts"><div><strong>${t('選豆有依據','选豆有依据')}</strong><span>${t('產地・品種・處理法','产地・品种・处理法')}</span></div><div><strong>${t('風味有個性','风味有个性')}</strong><span>${t('從豆單找到喜好','从豆单找到喜好')}</span></div></div><p><a class="text-link" href="${cn?'../our-story/zh-cn.html':'../our-story/'}">${t('閱讀 DURAS 品牌故事','阅读 DURAS 品牌故事')} ${icon()}</a></p></div></div></section>
<section class="section reading-room">
  <div class="wrap">
    <div class="eyebrow">BEYOND THE CUP</div>
    <h2>${t('咖啡園裡的日常','咖啡园里的日常')}</h2>
    <div class="reading-links">
      <a href="journal.html">
        <img src="../shared/origin/flowers.webp" width="502" height="331" loading="lazy" decoding="async" alt="">
        <div>${motif('book')}<div><small>JOURNAL</small><h3>${t('讀一篇沖煮筆記','读一篇冲煮笔记')}</h3></div>${NE}</div>
      </a>
      <a href="${cn?'../our-story/zh-cn.html':'../our-story/'}#coffee-game">
        <img src="../shared/origin/harvest.webp" width="502" height="331" loading="lazy" decoding="async" alt="">
        <div>${motif('berries')}<div><small>FLAVOR PAIRS</small><h3>${t('玩一局風味翻牌','玩一局风味翻牌')}</h3></div>${NE}</div>
      </a>
      <a href="connect.html">
        <img src="../shared/origin/lane.webp" width="502" height="331" loading="lazy" decoding="async" alt="">
        <div>${motif('message')}<div><small>CONNECT</small><h3>${t('找到我們的社群','找到我们的社群')}</h3></div>${NE}</div>
      </a>
    </div>
  </div>
</section>${cta()}`}
function coffee(){return `${pageHead('coffee','THE COFFEE COLLECTION',t(`探索${bothIssue}到港熟豆、生豆與耳掛。依產地或風味選豆，加入清單洽詢。`,`${(/\d{4}\s*年\s*\d{1,2}\s*月/.exec(D.roastedHeading||'')||['本期'])[0]}到港熟豆与挂耳包。${priceWord||'价格'}以人民币计，按各款标示规格选购。`))}<section class="section"><div class="wrap catalog-layout"><aside class="catalog-side"><h2>${t('咖啡分類','咖啡分类')}</h2><div class="category-tabs" aria-label="${t('咖啡分類','咖啡分类')}"><button data-category="roasted" aria-pressed="true">${motif('bean')}${t('精品熟豆','精品熟豆')} ${D.roasted.length}</button>${cn?'':`<button data-category="green" aria-pressed="false">${motif('sack')}到港生豆 ${D.green.length}</button>`}<button data-category="drip" aria-pressed="false">${motif('drip')}${t('精品耳掛','挂耳包')} ${D.dripBags.length}</button>${D.roasting.length?`<a href="${paths.roasting}">${motif('roaster')}生豆代烘 ${D.roasting.length}</a>`:''}</div><div class="filter-fields"><div><label for="origin-filter">${t('咖啡產地','咖啡产地')}</label><select id="origin-filter"><option value="">${t('所有產地','所有产地')}</option>${[...new Set(allProducts.filter(p=>!isRoasting(p)).map(country).filter(Boolean))].map(o=>`<option>${esc(o)}</option>`).join('')}</select></div><div><label for="flavor-filter">${t('風味方向','风味方向')}</label><select id="flavor-filter"><option value="">${t('所有風味','所有风味')}</option><option value="floral">${t('花香・茶感','花香・茶感')}</option><option value="fruity">${t('明亮果韻','明亮果韵')}</option><option value="nutty">${t('堅果・可可','坚果・可可')}</option><option value="sweet">${t('蜂蜜・糖香','蜂蜜・糖香')}</option></select></div></div><button hidden class="match-start" data-match aria-haspopup="dialog"><span data-glyph="compass"></span>${t('兩步找咖啡','两步找咖啡')}${icon()}</button><p class="fine">${t('挑選品項後，加入詢價清單，<br>由專人確認供應與報價。','挑选品项后，加入询价清单，<br>由专人确认供应与报价。')}</p></aside><div><div id="catalog-context" class="catalog-context"></div><div class="catalog-toolbar" id="catalog-toolbar"><label class="searchbar">${icon('search')}<input id="coffee-search" type="search" placeholder="${t('搜尋咖啡、產地或風味','搜索咖啡、产地或风味')}" aria-label="${t('搜尋咖啡','搜索咖啡')}"></label><p id="result-count" aria-live="polite"></p><div class="view-switch" role="group" aria-label="${t('顯示方式','显示方式')}"><button data-view="list" aria-pressed="true">${t('豆單','豆单')}</button><button data-view="cards" aria-pressed="false">${t('圖卡','图卡')}</button></div></div><div id="coffee-results" class="coffee-grid"></div><div class="source-strip" id="catalog-source" hidden>${sheetFile('roasted')?sourceLink(sheetFile('roasted'),`下載${issue}熟豆豆單（PDF）`):sourceLink('../cn/assets/menu-roasted.pdf','下載龍津壕大陸展場熟豆原單（PDF）')}${sheetFile('green')?sourceLink(sheetFile('green'),`下載${greenIssue}到港生豆豆單（PDF）`):D.sheets?.green===''?'':sourceLink(D.greenSource,'查看 11 月到港生豆展場豆單')}</div><p class="fine" id="catalog-note">${catalogNote('roasted')}</p></div></div></section>${cta()}`}
function roasting(){const fee=roastFee();return `${pageHead('roasting','CUSTOM ROASTING','挑一支生豆，我們替你烘好、包裝好。')}<section class="section"><div class="wrap roast-layout"><aside class="roast-side"><img class="roast-stock" src="../shared/origin/sack.webp" width="502" height="331" loading="lazy" decoding="async" alt=""><div class="roast-fee"><h2>代烘費用＋包裝費</h2><p>${fee===null?'請洽詢':`${fee.toLocaleString('zh-TW')}<span>元</span>`}</p></div><p class="roast-note">生豆照豆單上的每公斤價格計算。想要的烘焙度、數量與交期，詢價時一起告訴我們。</p>${LINE?`<a class="button line-button" href="${esc(lineChat('你好，我想詢問生豆代烘。'))}" ${lineAttrs}>${lineMark()}用 LINE 詢問</a>`:link('contact','聯絡我們'+icon(),'button')}</aside><div id="roast-list">${beanSheet('roasting',roastBeans())}</div></div></section><section class="section roast-how"><div class="wrap"><div class="section-heading"><div><div class="eyebrow">HOW IT WORKS</div><h2>怎麼代烘</h2></div></div><div class="steps"><article class="step"><img src="../shared/origin/grading.webp" width="502" height="331" loading="lazy" decoding="async" alt=""><span>01</span><h3>挑一支生豆</h3><p>依產地、處理法與風味挑選，加入詢價清單。</p></article><article class="step"><img src="../shared/collection/levels.webp" alt="" loading="lazy"><span>02</span><h3>說說你的喜好</h3><p>告訴我們想要的烘焙度、數量與包裝方式。</p></article><article class="step"><img src="../shared/collection/drum.webp" alt="" loading="lazy"><span>03</span><h3>烘好、包裝好</h3><p>確認供應、費用與交期後，由我們代烘並包裝。</p></article></div></div></section>${D.green.length?`<section class="section roast-more"><div class="wrap">${greenArrival()}</div></section>`:''}${cta()}`}
const cats={all:t('全部平台','全部平台'),community:t('社群交流','社群交流'),video:t('影音內容','影音内容'),service:t('客服聯繫','客服联系'),shop:t('購物通路','购物渠道')};
function connect(){return `${pageHead('connect','THE DURAS CONNECTION',t('品牌日常、咖啡選購與專人服務。所有官方入口，在這裡找到。','品牌日常、咖啡选购与专人服务。所有官方入口，在这里找到。'))}<section class="section"><div class="wrap"><div class="hub-intro"><div><span class="eyebrow">ONE BRAND. EVERY CONNECTION.</span><h2>${t('從這裡，連結 DURAS。','从这里，连接 DURAS。')}</h2><p>${LINE?t('LINE 官方帳號已開放，選豆、詢價與訂購都能直接傳訊息。其他社群帳號陸續籌備中，啟用後會集中在這裡。','LINE 官方账号已开放。其他社群账号陆续筹备中，启用后会集中在这里。'):t('社群帳號正陸續籌備。正式啟用後，將集中提供官方連結與品牌精選內容。','社群账号正陆续筹备。正式启用后，将集中提供官方链接与品牌精选内容。')}</p></div>${LINE?`<a href="${esc(LINE.url)}" class="button" ${lineAttrs}>${lineMark()}${t('加入 LINE 好友','加入 LINE 好友')}</a>`:`<a href="contact.html" class="button">${t('先與我們聯絡','先与我们联系')}${icon()}</a>`}</div><div class="hub-lanes"><a href="journal.html"><div class="editorial-photo"><img src="../shared/origin/unripe.webp" width="502" height="331" loading="lazy" decoding="async" alt=""></div><span>01 / JOURNAL</span><h3>${t('探索咖啡日常','探索咖啡日常')}</h3><p>${t('風味筆記與選豆靈感','风味笔记与选豆灵感')}</p><b>${NE}</b></a><a href="coffee.html"><div class="editorial-photo"><img src="../shared/origin/samples.webp" width="502" height="331" loading="lazy" decoding="async" alt=""></div><span>02 / COLLECTION</span><h3>${t('找到你的咖啡','找到你的咖啡')}</h3><p>${t('豆單、風味與詢價清單','豆单、风味与询价清单')}</p><b>${NE}</b></a><a href="contact.html"><div class="editorial-photo"><img src="../shared/collection/serve.webp" loading="lazy" alt=""></div><span>03 / CONTACT</span><h3>${t('聊聊你的需求','聊聊你的需求')}</h3><p>${t('選購諮詢與品牌合作','选购咨询与品牌合作')}</p><b>${NE}</b></a></div><div class="section-heading hub-heading"><div><div class="eyebrow">OFFICIAL CHANNELS</div><h2>${t('所有平台，一站探索','所有平台，一站探索')}</h2></div></div><div class="topic-tabs" aria-label="${t('平台分類','平台分类')}">${Object.entries(cats).map(([k,v])=>`<button data-social-filter="${k}" aria-pressed="${k==='all'}">${v}</button>`).join('')}</div><div class="platform-grid" id="platform-grid"></div><div class="section-heading feed-head"><div><div class="eyebrow">FROM OUR CHANNELS</div><h2>${t('品牌動態，一站收錄','品牌动态，一站收录')}</h2></div></div><div id="social-feed"></div></div></section>${cta()}`}
function renderPlatforms(category='all'){document.querySelector('#platform-grid').innerHTML=C.platforms.filter(p=>category==='all'||p.category===category).map(p=>{let url=safeUrl(p.url),qr=safeQr(p.qr),available=!!(url||qr);return `<article class="platform-card"><div class="platform-top"><span class="platform-icon" aria-hidden="true">${platformMark(p)}</span><span class="status ${available?'live':''}">${available?t('官方入口','官方入口'):t('即將開放','即将开放')}</span></div><h2>${esc(p.name)}</h2>${available&&typeof p.handle==='string'&&p.handle?`<p class="platform-handle">${esc(p.handle)}</p>`:''}<p>${esc(p.description)}</p>${url?`<a class="text-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${p.id==='line'?t('加入 LINE 好友','加入 LINE 好友'):t('前往官方帳號','前往官方账号')} ${NE}</a>`:''}${qr?`<button class="text-link" data-qr="${esc(p.id)}">${t('查看官方 QR Code','查看官方二维码')} ${NE}</button>`:''}${available?'':`<button class="text-link" disabled>${t('官方帳號籌備中','官方账号筹备中')} ${NE}</button>`}</article>`}).join('')}
function feed(){let posts=(C.socialPosts||[]).filter(p=>safeUrl(p.url));document.querySelector('#social-feed').innerHTML=posts.length?`<div class="journal-grid">${posts.map(p=>`<article class="article"><div class="eyebrow">${esc(p.platform)}</div><h2>${esc(p.title)}</h2><p>${esc(p.summary)}</p><a class="text-link" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener noreferrer">${t('閱讀原文','阅读原文')} ${NE}</a></article>`).join('')}</div>`:`<div class="empty-feed"><div><div class="eyebrow">COMING SOON</div><h3>${t('新的咖啡日常，將在這裡相遇。','新的咖啡日常，将在这里相遇。')}</h3><p>${t('官方社群陸續開放中。最新內容與平台連結，將統一收錄於此。','官方社群陆续开放中。最新内容与平台链接，将统一收录于此。')}</p></div>${link('journal',t('先讀一點咖啡','先读一点咖啡')+icon(),'button outline')}</div>`}
function story(){return `${pageHead('story','COFFEE & ALL THINGS',t('獨樂思精緻咖啡。從一張豆單開始，把品味帶進生活。','龙津壕精品咖啡。连接产地风味，让好咖啡融入生活。'))}<section class="section"><div class="wrap"><div class="story-full"><img class="brand-plaque" src="assets/${cn?'brand-cn.jpg':'brand-tw.jpg'}" alt="${esc(C.brand)} ${t('品牌標誌','品牌标志')}"><div class="prose"><div class="eyebrow overline">ENJOY COFFEE. ENJOY LIFE.</div><h2>${t('為風味而選，<br>為生活而喝。','为风味而选，<br>为生活而喝。')}</h2><p>${t('DURAS 獨樂思，以精品熟豆、耳掛與生豆代烘，陪伴不同的咖啡日常。無論偏愛明亮花果香，或醇厚的巧克力與堅果調性，都能從清楚的產地與風味資訊，開始認識一款咖啡。','L.J.H DURAS 龙津壕，由龙津壕（厦门）国际贸易有限公司提供咖啡选购与采购联系。豆单涵盖洪都拉斯、哥斯达黎加、危地马拉与埃塞俄比亚等产地，呈现各具个性的花果、蜜甜与坚果风味。')}</p><p>${t('從自己享用的一杯，到店家的咖啡選擇，我們讓選豆與溝通回到簡單：先聊喜好，再確認適合的品項與需求。','从自己享用的一杯，到企业与门店的咖啡需求，我们让选豆与沟通回到简单：先聊喜好，再确认适合的品项与需求。')}</p>${link('coffee',t('開始探索風味','开始探索风味')+icon(),'text-link')}<p><a class="text-link" href="${cn?'../our-story/zh-cn.html':'../our-story/'}">${t('閱讀 DURAS 品牌故事','阅读 DURAS 品牌故事')} ${icon()}</a></p></div></div><div class="section-heading" style="margin-top:75px"><div><div class="eyebrow">OUR SERVICES</div><h2>${t('從選豆，到你的下一杯','从选豆，到你的下一杯')}</h2></div></div>${greenArrival()}<div class="steps"><article class="step"><div class="editorial-photo"><img src="../shared/origin/grading.webp" width="502" height="331" loading="lazy" decoding="async" alt="">${motif('coffee-list')}</div><span>01</span><h3>${t('精品咖啡選購','精品咖啡选购')}</h3><p>${t('依產地、處理法與風味挑選熟豆，加入詢價清單，一次確認數量與供應。','依产地、处理法与风味挑选熟豆，加入询价清单，一次确认数量与供应。')}</p></article><article class="step"><div class="editorial-photo"><img src="../shared/origin/sack.webp" width="502" height="331" loading="lazy" decoding="async" alt="">${motif('roaster')}</div><span>02</span><h3>${t('生豆與客製代烘','门店与企业采购')}</h3><p>${t('從生豆代烘目錄選擇品項，提出烘焙偏好、包裝及數量，交由專人確認安排。','从熟豆目录出发，沟通使用场景、风味偏好、包装与数量，确认采购方案。')}</p></article><article class="step"><div class="editorial-photo"><img src="../shared/collection/filter.webp" loading="lazy" alt="">${motif('drip')}</div><span>03</span><h3>${t('耳掛與日常分享','品牌与通路合作')}</h3><p>${t('一般耳掛與藝伎耳掛均為 10 入，適合旅行、辦公室沖泡或日常分享。','欢迎就咖啡供应与渠道合作联系。提供需求与联系方式，让沟通更有效率。')}</p></article></div><div class="service-band"><div><h3>${t('有自己的烘焙喜好？一起聊聊。','为您的咖啡需求，找到合适的选择。')}</h3><p>${t('生豆代烘的豆單與費用都整理好了。烘後重量、交期與包裝方式，確認需求時一起說明。','提供采购品项、数量、配送地区与时间需求，专人确认实际供货、价格及配送安排。')}</p></div>${cn?link('contact','提出合作需求'+icon(),'button'):link('roasting','看生豆代烘豆單'+icon(),'button')}</div></div></section>${cta()}`}
function journal(){return `${pageHead('journal','NOTES ON COFFEE',t('讀懂豆單上的小細節，也為日常多留一點品味的空間。','读懂豆单上的小细节，也为日常多留一点品味的空间。'))}<section class="section"><div class="wrap"><div class="journal-grid"><article class="article"><div class="editorial-photo"><img src="../shared/origin/flowers.webp" width="502" height="331" loading="lazy" decoding="async" alt=""></div><span>01 &nbsp; / &nbsp; TASTING</span><h2>${t('從風味詞，找到你的喜好','从风味词，找到你的喜好')}</h2><p>${t('豆單裡的花香、莓果、蜂蜜與堅果，是描述杯中感受的語言。先選一個讓你感興趣的方向，再慢慢建立自己的風味記憶。','豆单里的花香、莓果、蜂蜜与坚果，是描述杯中感受的语言。先选一个让你感兴趣的方向，再慢慢建立自己的风味记忆。')}</p><ul><li>${t('喜歡花果調性，可以選花魁谷或綻放翡翠。','喜欢花果调性，可以选花魁谷或绽放翡翠。')}</li><li>${t('喜歡巧克力和桃子香，可以從緋紅果韻開始。','偏好坚果感：可以从龙津壕 13 号开始。')}</li><li>${t('風味描述依原豆單，實際感受也因沖煮而異。','风味描述依原豆单，实际感受也因冲煮而异。')}</li></ul><a class="text-link" href="index.html#flavor-finder">${t('依風味選豆','按风味选豆')} ${icon()}</a></article><article class="article"><div class="editorial-photo"><img src="../shared/origin/samples.webp" width="502" height="331" loading="lazy" decoding="async" alt=""></div><span>02 &nbsp; / &nbsp; SELECTION</span><h2>${t('讀懂一張咖啡豆單','读懂一张咖啡豆单')}</h2><p>${t('品名之外，還有四個值得留意的欄位：產地、品種、處理法與規格。把這些資訊一起閱讀，選豆會更有方向。','品名之外，还有四个值得留意的栏目：产地、品种、处理法与规格。把这些信息一起阅读，选豆会更有方向。')}</p><ul><li>${t('產地與海拔：認識咖啡的生長背景。','产地与海拔：认识咖啡的生长背景。')}</li><li>${t('品種與處理法：留意不同品項的差異。','品种与处理法：留意不同品项的差异。')}</li><li>${t('規格與價格：熟豆、耳掛和生豆各自比較。','留意各款的 100 g、120 g 或半磅标示。13 号另有一磅装。')}</li></ul>${link('coffee',t('打開豆單','打开豆单')+icon(),'text-link')}</article><article class="article"><div class="editorial-photo"><img src="../shared/collection/notes.webp" loading="lazy" alt=""></div><span>03 &nbsp; / &nbsp; BREWING</span><h2>${t('讓每次沖煮，都有一點發現','让每次冲煮，都有一点发现')}</h2><p>${t('留一張小筆記，記下用豆、研磨、粉水比例與品飲感受。下一次只調整一個條件，更容易發現你喜歡的方向。','留一张小笔记，记下用豆、研磨、粉水比例与品饮感受。下一次只调整一个条件，更容易发现你喜欢的方向。')}</p><ul><li>${t('先描述感受，再決定是否調整。','先描述感受，再决定是否调整。')}</li><li>${t('比較溫度變化時，杯中風味的不同。','比较温度变化时，杯中风味的不同。')}</li><li>${t('帶著筆記與我們交流你的喜好。','带着笔记与我们交流你的喜好。')}</li></ul>${link('contact',t('分享沖煮筆記','分享冲煮笔记')+icon(),'text-link')}</article></div></div></section>${cta()}`}
function contact(){return `${pageHead('contact','A GOOD CONVERSATION STARTS HERE',t('選豆諮詢、代烘與合作需求，歡迎與我們聊聊。','选豆咨询、采购与合作需求，欢迎与我们聊聊。'))}<section class="section"><div class="wrap contact-grid"><div class="contact-info"><div class="eyebrow">${cn?'XIAMEN · MAINLAND':'TAICHUNG · TAIWAN'}</div><h2>${esc(C.brand)}</h2><p class="fine">${esc(C.company)}</p><dl>${LINE?`<div class="contact-line"><dt>${motif('message')}${t('LINE 官方帳號','LINE 官方账号')}</dt><dd><div class="line-row"><div><a class="number" href="${esc(LINE.url)}" ${lineAttrs}>${esc(LINE.handle||'LINE')}</a><p class="fine">${t('選豆、詢價與訂購，傳訊息最快。','选豆、询价与订购，发消息最快。')}</p><div class="form-buttons"><a class="button line-button" href="${esc(lineChat())}" ${lineAttrs}>${lineMark()}${t('傳 LINE 給我們','发 LINE 给我们')}</a><a class="text-link" href="${esc(LINE.url)}" ${lineAttrs}>${t('加入好友','加入好友')} ${NE}</a></div></div>${LINE.qr?`<figure class="line-qr"><img src="${esc(LINE.qr)}" width="132" height="132" alt="${t('LINE 官方帳號','LINE 官方账号')} ${esc(LINE.handle)} ${t('加入好友 QR Code','加好友二维码')}" loading="lazy"><figcaption>${t('手機 LINE 掃描加入','手机 LINE 扫描加入')}</figcaption></figure>`:''}</div></dd></div>`:''}<div><dt>${motif('handset')}${t('聯絡電話','联系电话')}</dt><dd><a class="number" href="tel:${C.phoneDial}">${esc(C.phone)}</a></dd></div>${cn?`<div><dt>${motif('parcel')}${t('商務聯繫','商务联系')}</dt><dd>${esc(C.contactPerson)} · CEO<br><a href="mailto:${C.email}">${esc(C.email)}</a></dd></div>`:''}<div><dt>${motif('globe')}${cn?'公司联系地址（法律文书送达地址）':'公司聯絡地址'}</dt><dd>${esc(C.address)}<p class="fine">${t('若需拜訪或取貨，請先電話確認安排。','此为资料所载公司联系地址；到访或取货请先联系确认。')}</p></dd></div></dl>${link('connect',t('查看所有社群入口','查看所有社群入口')+icon(),'text-link')}${cn?`<details><summary>付款方式 · 微信支付 / 支付宝</summary><p class="fine">请先联系确认订单、金额与收款方，再使用所提供的收款码。此处展示原始付款资料，不会自动创建订单或确认到账。</p><div class="payment-grid"><figure><a href="assets/wechat-pay.jpg" target="_blank" rel="noopener"><img src="assets/wechat-pay.jpg" alt="提供的微信支付收款码" loading="lazy"></a><figcaption>微信支付 · 点击查看原图</figcaption></figure><figure><a href="assets/alipay.jpg" target="_blank" rel="noopener"><img src="assets/alipay.jpg" alt="提供的支付宝收款码" loading="lazy"></a><figcaption>支付宝 · 点击查看原图</figcaption></figure></div></details>`:''}</div><form class="inquiry-form" id="contact-form"><h2>${t('整理你的咖啡需求','整理你的咖啡需求')}</h2><p class="fine">${LINE?t('產生一段詢價內容，可以直接用 LINE 傳給我們，或複製後提供。','生成一段询价内容，复制或发送给我们。'):t('產生一段詢價內容，複製後提供給我們。','生成一段询价内容，复制或用邮件发送给我们。')}</p><label for="customer-name">${t('如何稱呼你','如何称呼你')}</label><input id="customer-name" name="customerName" autocomplete="name" maxlength="60" required placeholder="${t('姓名或公司名稱','姓名或公司名称')}"><label for="customer-contact">${t('聯絡方式','联系方式')}</label><input id="customer-contact" name="customerContact" maxlength="100" required placeholder="${LINE?t('電話、Email 或 LINE ID','电话、Email 或 LINE ID'):t('電話或 Email','电话或 Email')}"><label for="inquiry-type">${t('需求類型','需求类型')}</label><select id="inquiry-type" name="inquiryType"><option>${t('咖啡選購','咖啡选购')}</option><option>${t('生豆代烘','门店采购')}</option><option>${t('企業與通路合作','企业与渠道合作')}</option><option>${t('其他諮詢','其他咨询')}</option></select><label for="customer-message">${t('需求內容','需求内容')}</label><textarea id="customer-message" name="customerMessage" maxlength="2000" placeholder="${t('喜好的風味、品項、數量與時間需求⋯','喜欢的风味、品项、数量与时间需求…')}"></textarea><p class="fine" id="form-list-note"></p><div class="form-buttons"><button class="button" type="submit">${t('產生詢價內容','生成询价内容')}${icon()}</button><button type="button" class="text-link" data-list>${t('查看詢價清單','查看询价清单')}</button></div><p class="fine">${t('本表單僅在此裝置產生文字，不會自動送出或儲存聯絡資料。','本表单仅在此设备生成文字，不会自动发送或保存联系资料。')}</p><div id="form-result" class="form-result" aria-live="polite"></div></form></div></section><section class="section story"><div class="wrap faq"><div class="eyebrow">GOOD TO KNOW</div><h2>${t('訂購前，想知道的事','订购前，想知道的事')}</h2><details><summary>${t('如何確認價格與供應？','如何确认价格与供应？')}</summary><p>${t('將喜歡的熟豆或耳掛加入詢價清單，提供規格、數量及配送地點，專人會確認台幣價格、運費與供應。',`本期熟豆与挂耳包标示人民币${priceWord||'价格'}。选择品项和包装规格后，提供数量与配送地点，即可咨询供应及发货时间。`)}</p></details><details><summary>${t('是否提供配送？','是否提供配送？')}</summary><p>${t(`${freeFrom===null?'本期熟豆與耳掛的運費請洽詢。':`本期熟豆與耳掛滿 ${money(freeFrom)} 免運。`}${greenIssue.trim()}生豆展場單滿 ${money(D.greenShippingThreshold||3000)} 免運，配送地區及到貨時間請聯絡確認。`,`${freeFrom===null?'本期熟豆和挂耳包的运费请咨询。':`本期熟豆和挂耳包满 ${money(freeFrom)} 免运。`}配送地区及到货时间请在订购前确认。`)}</p></details>${LINE?`<details><summary>${t('可以用 LINE 詢問嗎？','可以用 LINE 咨询吗？')}</summary><p>${t(`可以。加入 LINE 官方帳號 ${esc(LINE.handle)}，選豆、詢價與訂購都能直接傳訊息；在本頁整理好的詢價內容，也能按「用 LINE 傳送」帶進對話。其他社群入口籌備中，啟用後會在「社群匯聚」頁面統一提供。`,`可以。加入 LINE 官方账号 ${esc(LINE.handle)}，即可直接发消息咨询。`)}</p></details>`:`<details><summary>${t('社群帳號何時可以連結？','社群账号何时可以连接？')}</summary><p>${t('官方社群入口籌備中。啟用後會於「社群匯聚」頁面統一提供連結；目前可透過本頁電話聯絡。','官方社群入口筹备中。启用后会于「社群汇聚」页面统一提供链接；目前可通过本页电话或邮箱联系。')}</p></details>`}</div></section>`}
function privacy(){return `${pageHead('privacy','WEBSITE INFORMATION',t('簡單、透明的網站使用說明。','简单、透明的网站使用说明。'))}<section class="section"><div class="wrap privacy"><h2>${t('本機詢價清單','本地询价清单')}</h2><p>${t('選取的咖啡品項會儲存在目前瀏覽器的 localStorage，方便在不同頁面查看。您可在清單中移除品項，或使用下方按鈕清除本站的詢價清單。','选取的咖啡品项会保存在当前浏览器的 localStorage，方便在不同页面查看。您可在清单中移除品项，或使用下方按钮清除本站的询价清单。')}</p><button class="button outline" id="clear-data">${t('清除本機詢價清單','清除本地询价清单')}</button><h2>${t('收藏與風味配對','收藏与风味配对')}</h2><p>${t('收藏的商品編號只會留在這個瀏覽器。開啟頁首的愛心即可查看或移除。風味配對依當期熟豆單比對，關閉視窗後不會儲存答案。','收藏的商品编号只会保存在这个浏览器。打开页首的爱心即可查看或移除。风味配对按当期熟豆单匹配，关闭窗口后不会保存答案。')}</p><h2>${t('聯絡資料與外部連結','联系资料与外部链接')}</h2><p>${t('詢價表單僅在您的裝置產生文字，本網站不會自動傳送姓名與聯絡資料。您選擇複製內容、開啟 LINE 或郵件程式後，由您決定是否傳送。外部社群、地圖與購物平台由各平台提供服務，依其規範處理資料。','询价表单仅在您的设备生成文字，本网站不会自动发送姓名与联系资料。您选择复制内容或打开邮件程序后，由您决定是否发送。外部社群、地图与购物平台由各平台提供服务，依其规则处理数据。')}</p><h2>${t('商品與價格資訊','商品与价格信息')}</h2><p>${t('商品內容依品牌提供的豆單整理，網站顯示為參考資訊。價格、庫存、批次、配送與服務條件，請以雙方確認的訂單內容為準。品項視覺為系列示意，咖啡情境圖不代表實際包裝。','商品内容依品牌提供的豆单整理，网站显示为参考信息。价格、库存、批次、配送与服务条件，请以双方确认的订单内容为准。品项视觉为系列示意，咖啡情境图不代表实际包装。')}</p><h2>${t('影像來源','影像来源')}</h2><p>${t('品牌標誌、豆單及聯絡資料由品牌提供。山景、咖啡園、採收、乾燥、生豆、烘焙、沖煮及品飲情境與地區、商品和風味插畫均為 AI 生成示意。其他咖啡情境攝影：','品牌标志、豆单及联系资料由品牌提供。山景、咖啡园、采收、干燥、生豆、烘焙、冲煮及品饮场景与地区、商品和风味插画均为 AI 生成示意。其他咖啡情境摄影：')}<a class="text-link" target="_blank" rel="noopener noreferrer" href="https://www.pexels.com/photo/a-cup-of-black-coffee-585754/">Toni Cuenca / Pexels</a> · <a class="text-link" target="_blank" rel="noopener noreferrer" href="https://unsplash.com/photos/a-bag-of-coffee-beans-next-to-a-coffee-grinder-i7oqDlMFVxc">Ricardo Díaz / Unsplash</a></p></div></section>`}
document.querySelector('#app').innerHTML=header()+`<main id="main">${({home,coffee,roasting,story,journal,connect,contact,privacy}[page]||home)()}</main>`+footer()+mobileBar()+`<dialog id="detail-dialog" aria-labelledby="dialog-title"><button class="dialog-close" aria-label="${t('關閉視窗','关闭窗口')}">×</button><div class="dialog-content" id="dialog-body"></div></dialog><div class="toast" role="status" hidden></div>`;
const dialog=document.querySelector('#detail-dialog');let toastTimer;
// 閉合手機選單，讓焦點回到呼叫它的按鈕。
const menuButton = document.querySelector('.menu-toggle');
function closeMenu() {
  if (menuButton.getAttribute('aria-expanded') === 'true') menuButton.click();
}
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !dialog.open && menuButton.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menuButton.focus();
  }
});
document.addEventListener('click', event => {
  if (!event.target.closest('.nav, .menu-toggle')) closeMenu();
});
function toast(s){const el=document.querySelector('.toast');el.textContent=s;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,3500)}
// 加入第一款時，順便說下一步
const addedText=()=>t('已加入詢價清單','已加入询价清单')+(inquiry.length===1?t('，選好後打開清單就能詢問','，选好后打开清单就能咨询'):`，共 ${inquiry.length} 款`);
function invalidateInquiry(){const result=document.querySelector('#form-result');if(result&&result.innerHTML.trim())result.innerHTML='<p>'+t('需求已更新，請重新產生詢價內容。','需求已更新，请重新生成询价内容。')+'</p>'}
function saveList(){invalidateInquiry();markAdded();document.querySelectorAll('.dock-count').forEach(n=>n.textContent=inquiry.length||'');document.querySelector('.mobile-dock').dataset.next=nextStep();try{localStorage.setItem(storageKey,JSON.stringify(inquiry))}catch{}document.querySelector('#bag-count').textContent=inquiry.length?`(${inquiry.length})`:'';updateFormNote()}
function openDialog(html){document.querySelector('#dialog-body').innerHTML=html;if(!dialog.open)dialog.showModal()}
// 看品項介紹時按手機的「返回」，是關掉介紹、回到豆單原來的位置，不會離開這一頁
function openBean(id){showProduct(id);if(dialog.open&&!history.state?.bean)history.pushState({bean:true},'')}
if(history.state?.bean)history.back();      // 看介紹時重新整理：回到豆單
window.addEventListener('popstate',()=>{if(dialog.open)dialog.close()});
dialog.addEventListener('close',()=>{if(!dialog.open&&history.state?.bean)history.back()});
function showProduct(id){let p=allProducts.find(p=>p.id===id);if(!p)return;if(tieredGreen(p))return showGreenProduct(p);if(isRoasting(p))return showRoasting(p);openDialog(`${dialogPhoto(p)}<div class="eyebrow">${originEN(p)} / ${esc(p.category==='green'?t('到港生豆','到港生豆'):p.category==='drip'?t('精品耳掛','精品挂耳'):t('精品熟豆','精品熟豆'))}</div><h2 id="dialog-title">${esc(p.name)}</h2><div class="flavor-tags">${p.notes.map(n=>`<span>${esc(n)}</span>`).join('')}</div><dl><div><dt>${t('咖啡產地','咖啡产地')}</dt><dd>${esc(p.origin||t('請洽詢確認','请咨询确认'))}</dd></div><div><dt>${t('咖啡品種','咖啡品种')}</dt><dd>${esc(p.variety||t('依批次確認','依批次确认'))}</dd></div><div><dt>${t('處理方式','处理方式')}</dt><dd>${esc(p.process||t('請洽詢確認','请咨询确认'))}</dd></div><div><dt>${t('生長海拔','生长海拔')}</dt><dd>${esc(p.altitude||t('請洽詢確認','请咨询确认'))}</dd></div></dl>${p.variants?`<label for="variant-select" class="fine">${t('選擇規格','选择规格')}</label><select id="variant-select" style="padding:8px;background:transparent;margin-left:12px">${p.variants.map(v=>`<option value="${esc(v.weight)}" ${v.weight===p.weight?'selected':''}>${esc(v.weight)} · ${money(v.price)}</option>`).join('')}</select>`:''}<p class="fine">${roastedTerms}</p><div class="dialog-footer"><div class="price" id="modal-price">${packPriceHtml(p)}</div><button class="button" data-add="${p.id}">${t('加入詢價清單','加入询价清单')} ＋</button></div>`);const sel=document.querySelector('#variant-select');if(sel)sel.addEventListener('change',()=>{let v=p.variants.find(x=>x.weight===sel.value);document.querySelector('#modal-price').innerHTML=packPriceHtml(v)})}

// 代烘的豆子跟熟豆、生豆同名時，用同一張圖
const pictured=p=>{const same=s=>s.name.replace(/\s/g,''),twin=isRoasting(p)&&allProducts.find(x=>!isRoasting(x)&&same(x)===same(p));return twin?{...p,id:twin.id,image:p.image||twin.image,icon:p.icon||twin.icon}:p};
// 豆單上只有字：捲到哪裡，就先把那幾款介紹裡的圖載好，點開時才不用等
const warm='IntersectionObserver' in window?new IntersectionObserver(seen=>{for(const {isIntersecting,target} of seen)if(isIntersecting){
  warm.unobserve(target);const p=allProducts.find(x=>x.id===target.querySelector('[data-product]').dataset.product),src=p&&/src="([^"]+)"/.exec(dialogPhoto(pictured(p)));if(src)new Image().src=src[1];
}},{rootMargin:'200px'}):null;
function warmUp(){if(warm)document.querySelectorAll('.bean-row').forEach(li=>warm.observe(li))}
function showRoasting(p){
 const fee=roastFee();
 openDialog(`${dialogPhoto(pictured(p))}<div class="eyebrow">${originEN(p)} / 生豆代烘</div>${p.series?`<p class="coffee-series">${esc(p.series)}</p>`:''}<h2 id="dialog-title">${esc(p.name)}</h2><div class="flavor-tags">${p.notes.map(n=>`<span>${esc(n)}</span>`).join('')}</div><dl><div><dt>咖啡產地</dt><dd>${esc(p.origin||'請洽詢確認')}</dd></div><div><dt>咖啡品種</dt><dd>${esc(p.variety||'請洽詢確認')}</dd></div><div><dt>處理方式</dt><dd>${esc(p.process||'請洽詢確認')}</dd></div><div><dt>生長海拔</dt><dd>${esc(p.altitude||'請洽詢確認')}</dd></div></dl><p class="fine">價格以每公斤生豆計算。${fee===null?'代烘與包裝費用請洽詢。':`另有代烘費用＋包裝費 ${money(fee)}。`}想要的烘焙度、數量與交期，詢價時一起告訴我們。</p><div class="dialog-footer"><div class="price">${Number.isFinite(p.price)?money(p.price)+'<small>每公斤</small>':'價格洽詢'}</div>${p.soldOut?'<p class="bean-out">目前缺貨</p>':`<button class="button" data-add="${p.id}">加入詢價清單 ＋</button>`}</div>`);
}
function showGreenProduct(p){
 const first=p.tiers.find(v=>v.minimumKg===1)||p.tiers[0];
 openDialog(`${dialogPhoto(p)}<div class="eyebrow">GREEN COFFEE / ${[greenDate.en,greenDate.y].filter(Boolean).join(' ')}</div>${p.series?`<p class="coffee-series">${esc(p.series)}</p>`:''}<h2 id="dialog-title">${esc(p.name)}</h2><div class="flavor-tags">${p.notes.map(n=>`<span>${esc(n)}</span>`).join('')}</div><dl><div><dt>咖啡產地</dt><dd>${esc(p.origin||'本期豆單未載明，請洽詢確認')}</dd></div><div><dt>咖啡品種</dt><dd>${esc(p.variety||'依批次確認')}</dd></div><div><dt>處理方式</dt><dd>${esc(p.process||'請洽詢確認')}</dd></div><div><dt>生長海拔</dt><dd>${esc(p.altitude||'請洽詢確認')}</dd></div></dl><div class="tier-picker"><label for="tier-select">選擇需求量級距</label><select id="tier-select" aria-describedby="tier-range">${p.tiers.map(v=>`<option value="${v.minimumKg}" ${v.minimumKg===first.minimumKg?'selected':''}>${v.minimumKg} 公斤級距 · ${money(v.unitPrice)}／公斤（未稅）</option>`).join('')}</select><p id="tier-range">需求量：${tierRange(p,first.minimumKg)}；確切公斤數於詢價時確認。</p></div><p class="fine">${esc(greenTerms())}</p><div class="dialog-footer tier-footer"><div class="price" id="modal-price" aria-live="polite">${unitPriceHtml(first,true)}</div><button class="button" data-add="${p.id}">加入詢價清單 ＋</button></div>`);
 document.querySelector('#tier-select').addEventListener('change',e=>{const v=p.tiers.find(x=>x.minimumKg===Number(e.target.value));document.querySelector('#modal-price').innerHTML=unitPriceHtml(v,true);document.querySelector('#tier-range').textContent='需求量：'+tierRange(p,v.minimumKg)+'；確切公斤數於詢價時確認。'});
}
function addToInquiry(id){const p=allProducts.find(x=>x.id===id);if(!p)return;let entry;if(tieredGreen(p)){const v=p.tiers.find(x=>x.minimumKg===Number(document.querySelector('#tier-select')?.value));if(!v)return;entry={id:p.id,weight:p.weight,tierKg:v.minimumKg,unitPrice:v.unitPrice}}else entry={id:p.id,weight:document.querySelector('#variant-select')?.value||p.weight};const existing=inquiry.find(x=>x.id===entry.id&&x.weight===entry.weight&&x.tierKg===entry.tierKg);if(existing){if(tieredGreen(p)&&existing.unitPrice!==entry.unitPrice){existing.unitPrice=entry.unitPrice;saveList()}toast(t('此品項與級距已在清單中','此品项与级距已在清单中'))}else{inquiry.push(entry);saveList();toast(addedText())}dialog.close()}

function inquiryText(){return inquiry.map((x,i)=>{let p=allProducts.find(p=>p.id===x.id);return isRoasting(p)?`${i+1}. ${p.name} / ${roastQuote(p).replaceAll(' · ',' / ')} / 數量與烘焙度待確認`:tieredGreen(p)?`${i+1}. ${p.name} / ${greenDate.text}到港生豆 / 需求量：${tierRange(p,x.tierKg)}（${x.tierKg} 公斤級距） / ${money(x.unitPrice)}／公斤，未稅（非訂單總價） / 確切公斤數、代烘及包裝費另洽`:`${i+1}. ${p.name} / ${x.weight} / ${packQuote(p,x.weight)} / ${t('數量待確認','数量待确认')}`}).join('\n')}
function showList(){openDialog(`<div class="eyebrow">YOUR COFFEE SELECTION</div><h2 id="dialog-title">${t('我的詢價清單','我的询价清单')}</h2>${inquiry.length?inquiry.map((x,i)=>{let p=allProducts.find(p=>p.id===x.id);return `<div class="list-item"><div><strong>${esc(p.name)}</strong><small>${isRoasting(p)?roastQuote(p):tieredGreen(p)?`${x.tierKg} 公斤級距 · ${esc(tierRange(p,x.tierKg))} · 到港生豆<br>${money(x.unitPrice)}／公斤 · 未稅 · 非訂單總價`:`${esc(x.weight)} · ${p.category==='drip'?t('精品耳掛','挂耳包'):t('精品熟豆','精品熟豆')} · ${packQuote(p,x.weight)}`}</small></div><button data-remove="${i}" aria-label="${t('移除','移除')} ${esc(p.name)}${tieredGreen(p)?' '+x.tierKg+' 公斤級距':''}">${t('移除','移除')}</button></div>`}).join('')+`<p class="fine">${inquiry.some(x=>isRoasting(allProducts.find(p=>p.id===x.id)))&&roastFee()!==null?`生豆代烘另有代烘費用＋包裝費 ${money(roastFee())}。`:''}${t('這是詢價清單，尚未建立訂單。數量、供應與價格於聯繫時確認。','这是询价清单，尚未建立订单。数量、供应与价格于联系时确认。')}</p><textarea class="list-note" id="list-text" readonly aria-label="${t('詢價內容','询价内容')}">${esc(inquiryText())}</textarea>${LINE?`<p class="fine">${t('按「用 LINE 詢問」會開啟與我們的對話並帶入清單，同時複製一份；若沒有自動帶入，直接貼上即可。','点击「用 LINE 咨询」会打开对话并带入清单，同时复制一份；若未自动带入，直接粘贴即可。')}</p><p>${link('contact',t('其他聯絡方式','其他联系方式')+icon(),'text-link')}</p>`:''}<div class="dialog-footer list-send">${LINE?`<a class="button line-button" id="line-list" href="${esc(lineChat(`${C.brand} ${t('詢價清單','询价清单')}\n${inquiryText()}`))}" ${lineAttrs}>${lineMark()}${t(`用 LINE 詢問這 ${inquiry.length} 款`,`用 LINE 咨询这 ${inquiry.length} 款`)}</a>`:link('contact',t('聯絡我們確認','联系我们确认')+icon(),'button')}<button class="button outline" id="copy-list">${t('複製清單','复制清单')}</button></div>`:`<div class="empty"><p>${t('先選一款喜歡的咖啡，加入你的清單。','先选一款喜欢的咖啡，加入你的清单。')}</p>${link('coffee',menuName+icon(),'button')}</div>`}`)}
function copyQuiet(text){try{navigator.clipboard.writeText(text).catch(()=>{})}catch{}}
async function copyText(text,field){try{await navigator.clipboard.writeText(text);toast(t('已複製，可貼給我們確認需求。','已复制，可粘贴给我们确认需求。'))}catch{if(field){field.focus();field.select()}toast(t('請選取文字並手動複製。','请选择文字并手动复制。'))}}
function updateFormNote(){let n=document.querySelector('#form-list-note');if(n)n.textContent=inquiry.length?t(`已選 ${inquiry.length} 個品項，會一併加入詢價內容。`,`已选 ${inquiry.length} 个品项，会一并加入询价内容。`):t('尚未選豆也沒關係，直接描述需求即可。','尚未选豆也没关系，直接描述需求即可。')}
document.addEventListener('click',e=>{let el=e.target.closest('button,a');if(!el)return;if(el.matches('.menu-toggle')){let expanded=el.getAttribute('aria-expanded')==='true';el.setAttribute('aria-expanded',String(!expanded));el.setAttribute('aria-label',expanded?t('開啟選單','打开菜单'):t('關閉選單','关闭菜单'));document.querySelector('.nav').classList.toggle('open',!expanded)}if(el.matches('.dialog-close'))dialog.close();if(el.dataset.product){if(el.href){if(e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault()}openBean(el.dataset.product)}if(el.hasAttribute('data-list'))showList();if(el.dataset.add)addToInquiry(el.dataset.add);if(el.hasAttribute('data-remove')){inquiry.splice(Number(el.dataset.remove),1);saveList();showList()}if(el.id==='copy-list')copyText(inquiryText(),document.querySelector('#list-text'));if(el.id==='line-list')copyQuiet(`${C.brand} ${t('詢價清單','询价清单')}\n${inquiryText()}`);if(el.id==='clear-data'){inquiry=[];saveList();toast(t('已清除詢價清單','已清除询价清单'))}if(el.dataset.socialFilter){document.querySelectorAll('[data-social-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===el)));renderPlatforms(el.dataset.socialFilter)}if(el.dataset.qr){const p=C.platforms.find(x=>x.id===el.dataset.qr);if(p&&safeQr(p.qr))openDialog(`<h2 id="dialog-title">${esc(p.name)}</h2>${typeof p.handle==='string'&&p.handle?`<p class="platform-handle">${esc(p.handle)}</p>`:''}<img class="qr-dialog-img" src="${esc(safeQr(p.qr))}" alt="${esc(p.name)} QR Code" style="max-height:450px;margin:auto"><p class="fine qr-hint">${p.id==='line'?t('打開手機的 LINE，用「加入好友」裡的 QR Code 掃描。','打开手机 LINE，使用「添加好友」中的二维码扫描。'):t('用手機掃描 QR Code。','用手机扫描二维码。')}</p>`)} });
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
let category='roasted';
function renderCatalog(){const q=document.querySelector('#coffee-search').value.trim().toLocaleLowerCase(),origin=document.querySelector('#origin-filter').value,flavor=document.querySelector('#flavor-filter').value,list=view==='list';const re={floral:/花|茶/,fruity:/果|莓|柑|橘|橙|柚|桃|檸|柠|葡萄|梅/,nutty:/堅|坚|榛|可可|巧克力|夏威夷/,sweet:/糖|蜜/};const fits=(p,kind)=>p.category===kind&&(!origin||country(p)===origin)&&(!q||[p.name,p.series,p.origin,p.process,p.variety,...p.notes].join(' ').toLocaleLowerCase().includes(q))&&(!flavor||re[flavor].test(p.notes.join(' '))),rows=allProducts.filter(p=>fits(p,category)),extras=list&&category==='roasted'?allProducts.filter(p=>fits(p,'drip')):[];document.querySelector('#coffee-results').innerHTML=rows.length||extras.length?list?beanSheet(category,rows,extras):rows.map(card).join(''):`<div class="empty"><h3>${t('還沒找到這個風味','还没找到这个风味')}</h3><p>${t('試試其他關鍵字，或清除篩選條件。','试试其他关键词，或清除筛选条件。')}</p><button class="button outline" id="reset-filters">${t('清除篩選','清除筛选')}</button></div>`;document.querySelector('#catalog-context').innerHTML=category==='green'&&!list?'<span class="eyebrow">GREEN COFFEE / '+(greenDate.y?greenDate.en.slice(0,3)+' '+greenDate.y:greenDate.en)+'</span><h2>'+esc(D.greenHeading||'本期到港生豆')+'</h2><p>依需求量選擇 '+greenSteps+'；顯示金額均為每公斤未稅單價。</p>':'';document.querySelector('#result-count').textContent=`共 ${rows.length+extras.length} 款${list?'':'咖啡'}`;document.querySelector('#catalog-note').textContent=catalogNote(category);document.querySelector('#catalog-source').hidden=list;document.querySelector('#reset-filters')?.addEventListener('click',()=>{document.querySelector('#coffee-search').value='';document.querySelector('#origin-filter').value='';document.querySelector('#flavor-filter').value='';renderCatalog()})}
// 首頁的大按鈕還在畫面上時，底部先不重複強調「看豆單」
if(page==='home'){const dock=document.querySelector('.mobile-dock');if('IntersectionObserver' in window)new IntersectionObserver(([e])=>dock.classList.toggle('is-quiet',e.isIntersecting),{rootMargin:'-76px 0px 0px'}).observe(document.querySelector('.go-main'));else dock.classList.remove('is-quiet')}
if(page==='coffee'){const params=new URLSearchParams(location.search),bean=allProducts.find(p=>p.id===params.get('bean')&&!isRoasting(p)),requested=params.get('category');category=bean?.category||(['roasted','green','drip'].includes(requested)?requested:'roasted');document.querySelectorAll('[data-category]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category===category)));const initialFlavor=params.get('flavor');if(flavorChoices.some(f=>f.id===initialFlavor))document.querySelector('#flavor-filter').value=initialFlavor;renderCatalog();['coffee-search','origin-filter','flavor-filter'].forEach(id=>document.getElementById(id).addEventListener(id==='coffee-search'?'input':'change',renderCatalog));document.querySelectorAll('[data-category]').forEach(el=>el.addEventListener('click',()=>{category=el.dataset.category;document.querySelectorAll('[data-category]').forEach(b=>b.setAttribute('aria-pressed',String(b===el)));document.querySelector('#origin-filter').value='';document.querySelector('#flavor-filter').value='';document.querySelector('#coffee-search').value='';renderCatalog()}));document.querySelectorAll('[data-view]').forEach(el=>el.addEventListener('click',()=>{view=el.dataset.view;document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b===el)));renderCatalog()}))}
if(page==='coffee'){const beanId=new URLSearchParams(location.search).get('bean');if(beanId&&allProducts.some(p=>p.id===beanId&&!isRoasting(p)))showProduct(beanId)}
if(page==='coffee'){warmUp();new MutationObserver(warmUp).observe(document.querySelector('#coffee-results'),{childList:true})}
if(page==='roasting'){markAdded();warmUp();const bean=D.roasting.find(p=>p.id===new URLSearchParams(location.search).get('bean'));if(bean)showProduct(bean.id)}
if(page==='connect'){renderPlatforms();feed()}
if(page==='contact'){updateFormNote();document.querySelector('#contact-form').addEventListener('input',e=>{if(e.target.id!=='generated-inquiry')invalidateInquiry()});document.querySelector('#contact-form').addEventListener('change',e=>{if(e.target.id!=='generated-inquiry')invalidateInquiry()});document.querySelector('#contact-form').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget),text=`${C.brand} ${t('詢價需求','询价需求')}\n${t('稱呼','称呼')}：${f.get('customerName')}\n${t('聯絡方式','联系方式')}：${f.get('customerContact')}\n${t('需求類型','需求类型')}：${f.get('inquiryType')}\n\n${inquiryText()}\n\n${f.get('customerMessage')}`.replace(/\n{3,}/g,'\n\n').trim();document.querySelector('#form-result').innerHTML=`<label for="generated-inquiry">${t('詢價內容已整理完成，尚未送出。','询价内容已整理完成，尚未发送。')}</label><textarea id="generated-inquiry" readonly>${esc(text)}</textarea><div class="form-buttons">${LINE?`<a class="button line-button" id="line-generated" href="${esc(lineChat(text))}" ${lineAttrs}>${lineMark()}${t('用 LINE 傳送','用 LINE 发送')}</a>`:''}<button class="button${LINE?' outline':''}" type="button" id="copy-generated">${t('複製詢價內容','复制询价内容')}</button>${C.email?`<a class="button outline" href="mailto:${C.email}?subject=${encodeURIComponent(C.brand+' 咖啡咨询')}&body=${encodeURIComponent(text)}">${t('開啟郵件寄送','打开邮件发送')}</a>`:`<a class="button outline" href="tel:${C.phoneDial}">電話聯絡</a>`}</div>${LINE?`<p class="fine">${t('按「用 LINE 傳送」會開啟與我們的對話並帶入內容，同時複製一份；若沒有自動帶入，直接貼上即可。','点击「用 LINE 发送」会打开对话并带入内容，同时复制一份；若未自动带入，直接粘贴即可。')}</p>`:''}`;document.querySelector('#copy-generated').addEventListener('click',()=>copyText(text,document.querySelector('#generated-inquiry')));{const ls=document.querySelector('#line-generated');if(ls)ls.addEventListener('click',()=>copyQuiet(text))}document.querySelector('#form-result').scrollIntoView({behavior:'smooth',block:'center'})})}
})();
