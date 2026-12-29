// labelBrand：商品標籤預設印哪個品牌（duras＝DURAS 獨樂思・台灣，ljh＝L.J.H DURAS 龙津壕・大陆）；單一商品可在後台另選。
// 官方平台設定：填入完整 https 網址；沒有帳號時保留 null。
// handle 是平台上的帳號 ID（LINE 需填 @ 開頭的 ID，網站會用它開啟對話並帶入詢價內容）。
// socialPosts 格式：{platform, title, summary, url}；只放品牌已確認的內容。
window.DURAS_SITE = {
  "region": "tw",
  "brand": "DURAS 獨樂思",
  "labelBrand": "duras",
  "company": "獨樂思農經生技股份有限公司",
  "phone": "04-2471-8388",
  "phoneDial": "+886424718388",
  "email": null,
  "address": "台中市西區精誠路303號",
  "contactPerson": null,
  "otherSite": "../cn/index.html",
  "platforms": [
    {
      "id": "instagram",
      "name": "Instagram",
      "mark": "IG",
      "category": "community",
      "description": "品牌影像、風味靈感與咖啡日常。",
      "url": null,
      "qr": null
    },
    {
      "id": "line",
      "name": "LINE 官方帳號",
      "mark": "L",
      "category": "service",
      "description": "選豆諮詢、訂購聯繫與服務消息。",
      "handle": "@688qnldb",
      "url": "https://line.me/R/ti/p/%40688qnldb",
      "qr": "assets/line-qr.svg"
    },
    {
      "id": "facebook",
      "name": "Facebook",
      "mark": "f",
      "category": "community",
      "description": "品牌消息、咖啡分享與活動紀錄。",
      "url": null,
      "qr": null
    },
    {
      "id": "youtube",
      "name": "YouTube",
      "mark": "▶",
      "category": "video",
      "description": "沖煮分享、產地故事與品牌影音。",
      "url": null,
      "qr": null
    },
    {
      "id": "threads",
      "name": "Threads",
      "mark": "@",
      "category": "community",
      "description": "輕鬆交流，分享生活裡的咖啡片刻。",
      "url": null,
      "qr": null
    },
    {
      "id": "tiktok",
      "name": "TikTok",
      "mark": "♪",
      "category": "video",
      "description": "短影音與一杯咖啡的日常靈感。",
      "url": null,
      "qr": null
    },
    {
      "id": "xiaohongshu",
      "name": "小紅書",
      "mark": "紅",
      "category": "community",
      "description": "風味筆記與咖啡生活提案。",
      "url": null,
      "qr": null
    },
    {
      "id": "x",
      "name": "X",
      "mark": "X",
      "category": "community",
      "description": "即時品牌訊息與咖啡話題。",
      "url": null,
      "qr": null
    },
    {
      "id": "shopee",
      "name": "蝦皮購物",
      "mark": "S",
      "category": "shop",
      "description": "官方商品與線上選購入口。",
      "url": null,
      "qr": null
    },
    {
      "id": "momo",
      "name": "momo 購物",
      "mark": "m",
      "category": "shop",
      "description": "官方通路與商品選購入口。",
      "url": null,
      "qr": null
    },
    {
      "id": "pinkoi",
      "name": "Pinkoi",
      "mark": "P",
      "category": "shop",
      "description": "咖啡禮品與生活風格選物入口。",
      "url": null,
      "qr": null
    }
  ],
  "socialPosts": []
};
