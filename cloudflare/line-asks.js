// 客人在 LINE 說的這句話，是不是在問豆單、問的是哪一份。登入中繼（line-desk.js）和後台的「試試看」（admin/line.js）共用，只做判斷，不連線。
// 照關鍵字和句型判斷：常見的問法都聽得懂；聽不懂，或看起來在講別的事（訂單、寄送、保存⋯），就不插話，留給店家自己回。
//
// KEYWORDS 是 LINE 管理後台「自動回應訊息」目前設的關鍵字，那邊要一模一樣才會回。客人剛好傳這些字時，文字由 LINE 回，
// 登入中繼只補圖片；其他問法 LINE 不會回，就由登入中繼連文字一起回。在 LINE 後台改了關鍵字，這裡也要跟著改。
export const KEYWORDS = {roasted: ['熟豆', '熟豆訂單'], green: ['生豆'], roasting: ['生豆代烘', '咖啡代烘'], which: ['豆單', '有豆單嗎？', '咖啡']};
export const WHICH = '請問是生豆還是熟豆呢？';

// 簡體字、注音和異體字先換成一樣的寫法：一個簡體接一個繁體
const PAIRS = '单單价價钱錢卖賣买買吗嗎请請问問挂掛给給传傳发發订訂购購么麼这這个個现現种種类類报報费費帮幫们們还還图圖录錄项項荐薦烦煩询詢参參谢謝热熱寄寄来來没沒时時样樣东東贵貴台臺荳豆ㄇ嗎ㄋ呢';
const SAME = new Map([...PAIRS].flatMap((c, i, all) => i % 2 ? [] : [[c, all[i + 1]]]));

// 哪一份。「林先生豆單」的「生豆」不算
const ROASTING = /代烘|烘豆服務|代客烘|代為烘|代工烘|烘焙代工|咖啡代工|[幫替](?:我們|我|忙|人|客人)*代?烘/, GREEN = /生的?(?:咖啡)?豆|[沒未]烘焙?過?的?(?:咖啡)?豆/, ROASTED = /熟的?(?:咖啡)?豆|耳掛|掛耳|濾掛|[有賣買](?:沒有|賣)?烘焙?[好過]的/;
const LIST = /豆單|豆表|價目表|價格表|價錢表|價位表|報價單|型錄|代烘單/, PRICE = /多少(?:錢|元|塊)|幾元|幾塊|價格|價錢|價位|價目|怎麼賣|怎賣|如何賣|怎麼算|如何算|怎麼計|如何計|計價|費用|收費|怎麼收|報價|售價|單價/;
// 想知道賣什麼、想看官網的：送介紹卡片（line-cards.js）
const INTRO = /介紹|品牌故事|你們的故事|(?:獨樂思|duras|你們)是(?:什麼|誰|做什麼)|賣什麼|賣些什麼|賣哪些|(?:什麼|哪些)(?:商品|產品|服務|東西)|(?:服務|營業)項目|官網|官方網站|網站|網址/;
const ASK = /嗎|呢|麼|嘛|哪|多少|幾|可以|可否|能|是否|請|麻煩|拜託|想|要|給|傳|發|寄|丟|貼|看|索取|參考|提供|推薦|問|求|需|拿|分享|下載|查|有沒有|有無|\?/;

// 看到這些就不插話：別的商品、訂單和寄送、還沒好或看不到的、豆單上某一款的事
const NEVER = new RegExp(['巧克力', '可可豆', '禮盒', '禮品', '送禮', '蛋糕', '甜點', '餅乾', '飲料', '濾杯', '濾紙', '手沖壺', '器材', '器具', '機器', '磨豆機', '烘豆機', '咖啡機', '課程', '教學', '上課', '應徵', '徵才', '打工', '職缺', '合作', '加盟', '經銷', '批發', '團購', '試喝', '試飲', '樣品', '樣本', '贊助', '採訪',
  '取消', '不要', '不用', '不需', '不想', '退貨', '退款', '退費', '換貨', '收到', '付款', '已付', '匯款', '轉帳', '刷卡', '帳號', '帳戶', '發票', '統編', '訂單編號', '我的訂單', '單號', '出貨', '到貨', '寄出', '寄到', '寄送', '寄了', '配送', '宅配', '運費', '免運', '含運', '物流', '超商', '貨運', '取貨', '自取', '拿貨',
  '好了', '完成', '進度', '什麼時候', '甚麼時候', '何時', '幾時', '幾點', '幾天', '多久', '沒有了', '沒了', '賣完', '售完', '完售', '缺貨', '含稅', '未稅', '漲價', '降價', '看不', '打不開', '不清楚', '錯', '看了', '看過', '看完', '有看到', '豆單上', '豆單裡', '豆單中', '豆單內', '照豆單', '按豆單', '依豆單'].join('|'));
// 沒提到「豆單」時，這些也不插話：以前買的、怎麼保存和沖煮、店在哪裡
const OTHER = /昨天|前天|上次|上回|上週|上個月|之前|已經|剛剛|剛才|保存|存放|賞味|期限|過期|新鮮|日期|烘焙度|深焙|淺焙|沖|磨|養豆|養幾|地址|電話|營業|停車|在哪|哪裡|怎麼去|門市/;

// 去掉這些字之後什麼都不剩，就是單純在要豆單，沒有講別的事
const PLAIN = new RegExp(`你好 您好 哈囉 哈嘍 嗨 嘿 hi hello hey 早安 午安 晚安 安安 老闆 老板 店長 店家 小編 貴店 貴公司 你們 您們 你 您 妳們 妳 我們 我 獨樂思 duras 不好意思 打擾了 打擾 請問一下 想請問 請問 請教 請 麻煩 拜託 謝謝 感謝 感恩 謝 thanks thx 3q 一下 問一下 想問 詢問 問 了解 知道 查詢 查 確認 告訴 說 找 家 介紹一下 自我介紹 品牌 店家介紹 官方網站 官網 網站 項目 營業
有沒有 有無 沒有 還有 有 販售 販賣 出售 賣 提供 可不可以 可以 可否 可 能不能 能否 能 是不是 是否 想要 想 要 需要 需 希望 求 給 傳 發 寄 丟 貼 po 看看 看到 看 參考 索取 索 拿 取得 購買 選購 訂購 下訂 訂單 訂 買 分享 下載 推薦 介紹 來 一份 一張 一個 些 份 張 個
做什麼 什麼 甚麼 啥 誰 故事 哪些 哪幾種 哪幾 哪種 哪一種 哪 幾種 幾 種類 種 多少錢 多少 錢 元 塊 價格表 價錢表 價位表 價目表 價格 價錢 價位 價目 價 怎麼賣 怎麼算 怎麼買 怎麼訂 怎麼計 怎麼收 怎麼 怎賣 如何 怎樣 計價 計算 算 費用 收費 報價單 報價 售價 單價
最新 目前 現在 今天 今年 這個月 這月 本月 當月 當季 這期 本期 近期 最近 新 年 月份 月 熟豆單 生豆單 代烘單 豆單 豆表 清單 目錄 型錄 菜單 menu 品項 商品 產品 東西 圖片 照片 圖 檔案 電子檔 pdf 連結 網址 資料 資訊 內容 詳細 完整 全部 所有
咖啡豆單 熟豆 生豆 熟 生 口味 單品豆 精品豆 代客烘豆子 烘豆子 代客烘豆 代為烘 代工 代烘 咖啡豆 咖啡 豆子 豆 精品 單品 耳掛包 耳掛 掛耳包 掛耳 濾掛包 濾掛 到港 服務 沒烘過 沒烘焙 沒烘 未烘焙 未烘過 未烘 烘過 烘焙 烘培 烘豆 烘 幫忙 幫 替 人 客人 忙 焙 培 莊園
了 嗎 呢 吧 啊 阿 呀 喔 哦 噢 唷 耶 欸 誒 嘛 囉 啦 ㄟ ㄛ 勒 咧 捏 那個 那 這個 這 就 也 都 還是 還 再 跟 和 與 及 或 以及 是 在 對 好 嗯 恩 ok 方便 先 直接 的 麼`.split(/\s+/).sort((a, b) => b.length - a.length).join('|'), 'g'), UNIT = /(?:[一二兩三四五六七八九十半每]|\d+)(?:公斤|台斤|斤|公克|克|磅|包|kg|g|盒|入)/g;

// 回傳 null（不回），或 {kind, cats, exact}。kind：list 要看豆單，cats 是哪幾份；which 在要豆單，但沒說哪一種；intro 想知道賣什麼。
// exact：跟 LINE 後台的關鍵字一模一樣，LINE 自己會回文字
export function understand(said, emojis = []) {
  let raw = String(said || ''); for (const [kind, words] of Object.entries(KEYWORDS)) if (words.includes(raw)) return kind === 'which' ? {kind, cats: [], exact: true} : {kind: 'list', cats: [kind], exact: true};
  for (const e of [...(emojis || [])].sort((a, b) => b.index - a.index)) if (e && e.index >= 0 && e.length > 0) raw = raw.slice(0, e.index) + raw.slice(e.index + e.length);      // LINE 自己的表情貼
  const whole = [...raw.normalize('NFKC').toLowerCase()].map(c => SAME.get(c) || c).join(''), text = whole.replace(/[^\p{L}\p{N}]+/gu, '').replace(/([先花學醫])生/g, '$1');
  if (!text || [...text].length > 40 || NEVER.test(text) || /^(?:謝謝|感謝|感恩|謝).*豆單$/.test(text)) return null;
  const list = LIST.test(text), price = PRICE.test(text), ask = ASK.test(text + (/\?/.test(whole) ? '?' : '')), rest = (price || /想|要|買|訂|多少/.test(text) ? text.replace(UNIT, '') : text).replace(/(?:\d+|[一二三四五六七八九十]+)[年月]/g, '').replace(PLAIN, ''), plain = !rest; if (!list && OTHER.test(text)) return null;
  // 「生豆代烘」是一件事；「生豆跟代烘」才是兩份都要
  const many = /跟|和|與|及|還有|以及|、|,/.test(whole), green = GREEN.test(text.replace(/生的?(?:咖啡)?豆的?(?=代)/g, '')), cats = [ROASTED.test(text) && 'roasted', green && 'green', ROASTING.test(text) && 'roasting'].filter(Boolean).filter((cat, _, all) => cat !== 'green' || !all.includes('roasting') || many);
  // 只回「熟的」「生的」「生熟都要」：多半是在回答「請問是生豆還是熟豆呢？」
  if (!cats.length && plain && !/還是/.test(text)) { if (/熟(?:的|生|跟|和|與|都|$)/.test(text)) cats.push('roasted'); if (/生(?:的|熟|跟|和|與|都|$)/.test(text)) cats.push('green'); }
  const which = {kind: 'which', cats: [], exact: false};
  if (cats.length) return plain || price || (list && ask && rest.length <= 14) ? {kind: 'list', cats, exact: false} : null;
  if (list) return plain || (ask && rest.length <= 14) ? which : null;
  if (!plain) return null; if (/目錄|菜單|menu/.test(text)) return which; if (/咖啡|豆子|單品豆|精品豆/.test(text) && (price || ask || /買|訂|目錄|清單|品項|^(?:咖啡豆|豆子)$/.test(text))) return which;
  return INTRO.test(text) ? {kind: 'intro', cats: [], exact: false} : null;
}
