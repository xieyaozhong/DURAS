# DURAS · Coffee & All Things

台灣獨樂思與中國大陸龍津壕的雙地區咖啡網站。

- [品牌入口](https://xieyaozhong.github.io/DURAS/)
- [台灣網站](https://xieyaozhong.github.io/DURAS/tw/)
- [大陸網站](https://xieyaozhong.github.io/DURAS/cn/)

## 品牌故事與 QR Code

[繁體品牌故事](https://xieyaozhong.github.io/DURAS/our-story/) · [简体品牌故事](https://xieyaozhong.github.io/DURAS/our-story/zh-cn.html)。兩份獨立 HTML 共用 our-story/story.css；品牌故事、核心理念與官網連結不需 JavaScript。頁首照片為 DURAS 提供的老闆親訪莊園實照。若更改分享網址，請重新產生並解碼驗證 our-story/assets/ 下的 PNG、SVG 二維碼。產地照片署名與授權見 our-story/assets/sources.json。

### 咖啡風味翻牌與祝福卡

[直接玩繁體版](https://xieyaozhong.github.io/DURAS/our-story/#coffee-game) · [直接玩简体版](https://xieyaozhong.github.io/DURAS/our-story/zh-cn.html#coffee-game)。配對花香、莓果、可可三組圖案後，每輪可以抽一張卡，並從卡面直接打開當地豆單相應的商品詳情。遊戲在瀏覽器內運作。

遊戲邏輯與版面是 our-story/game.js 及 game.css；卡片資料在 our-story/assets/blessings.js，以商品 ID 對應兩區的豆子。已經下架的豆子不會抽到；要換成別的豆子時，改這個檔案，並保留西班牙語諺語的出處。

## 生豆代烘（台灣站）

[生豆代烘](https://xieyaozhong.github.io/DURAS/tw/roasting.html) 依品牌提供的「獨樂思生豆代烘」價目表整理，共 11 款，價格是每公斤生豆的新台幣價，代烘費用與包裝費 300 元另計。資料在 `tw/catalog.js` 的 `roasting` 與 `roastingFee`，品項、價格、缺貨與代烘費都能在後台的「生豆代烘」豆單改好後更新到官網。

- `soldOut: true` 是缺貨：官網仍然列出，標示「缺貨」並排在最後，不能加入詢價清單。價目表上手寫打叉的 4 款以此標示。`hidden: true` 才是下架不顯示。
- `series` 是名稱旁的特別標示，例如「2026 COE No.1」。
- 這一頁只有台灣站有（`scripts/prerender-core.js` 的 `ONLY`），大陸站沒有相關內容。

## 2026 年 11 月到港生豆報價

[完整台灣生豆豆單](https://xieyaozhong.github.io/DURAS/tw/coffee.html?category=green) · [品牌介紹中的本期到港選豆](https://xieyaozhong.github.io/DURAS/our-story/#november-menu)

依品牌提供的新單及本次確認，台灣到港生豆目錄為 10 款；1／5／30 公斤欄位均是相應級距的 **每公斤未稅單價（TWD）**。本期生豆 NT$3,000 以上免運，配送範圍、稅額、代烘與包裝細節另洽。

每個批次使用獨立商品 ID。品項的 tiers 記錄 minimumKg 與 unitPrice；詢價清單保留級距與單價，不把公斤單價算成包裝總價。熟豆及耳掛維持各自豆單條件。到港月份、免運門檻記在 `greenArrivalMonth`、`greenShippingThreshold`，首頁、精品咖啡、聯絡頁與兩份品牌故事（`our-story/arrivals.js`）都跟著這份資料顯示；品牌故事 HTML 裡寫的是沒有 JavaScript 時的內容。

原始圖：tw/assets/menu-nov-2026.jpg、our-story/assets/menu-nov-2026.jpg。

## 網站內容

2026 年 11 月熟豆單：台灣站 10 款熟豆與 2 款十入耳掛，台幣售價與運費洽詢。大陸站 9 款熟豆與 2 款十入耳掛，採人民幣展場價，滿 ¥500 免運；12 月 30 日依品牌修正後的展場豆單更新，沒有列在單子上的 4 款保留在 `cn/catalog.js`，設為下架。可以下載的豆單 PDF 是各站的 `assets/menu-roasted.pdf`、`menu-roasting.pdf`、`menu-green.pdf`，從後台更新官網時會自動換成同一份；`catalog.js` 的 `sheets` 記著放了哪些、是哪一版。還沒有放 PDF 的豆單，網頁連到原始圖。

### 官網上的豆單

[台灣](https://xieyaozhong.github.io/DURAS/tw/coffee.html) · [大陸](https://xieyaozhong.github.io/DURAS/cn/coffee.html) · [生豆代烘](https://xieyaozhong.github.io/DURAS/tw/roasting.html)。業主在後台更新的豆單，直接顯示在「精品咖啡」和「生豆代烘」頁：標題、標語、分類標題、順序、價格、耳掛和頁尾都照那一份，樣子是展場的紙本豆單。

- **點其中一款，打開它的品項介紹**（風味、產地、品種、處理法、海拔、價格、加入詢價清單）。關掉介紹或按手機的返回，會回到豆單原來的位置。
- 搜尋、產地與風味篩選也作用在豆單上。精品咖啡頁的「豆單／圖卡」可以換成有插圖的卡片。
- 欄位標題寫的是最多品項用的包裝，其他包裝標在自己那一列；生豆是三個級距的價格。
- 畫面在兩站 `app.js` 的 `beanSheet`，樣式在 `shared/roastery.css` 的「豆單」那一段。品項讀 `catalog.js` 的商品資料，標題、標語、頁尾和分類標題讀 `menus`；分類標題記在它下面第一款商品的 ID 上（`parts`）。

### 按鈕的動線

原則：每一屏只有一顆最重的按鈕，指向下一步；按鈕上寫清楚點下去會看到什麼。

- **首頁第一屏**：一顆主要按鈕「看 11 月熟豆單」，第二行的款數和最低價讀 `catalog.js`，業主更新豆單就跟著變（包裝不一致時只寫價格）。底下兩顆是別的路：「兩步找咖啡」直接打開兩個問題；台灣站是「生豆代烘」，大陸站是「品牌与服务」。
- **手機底部**固定三步：看豆單 › 詢價清單 › LINE 詢問（大陸站是「联系我们」）。實心的那一顆是下一步（`app.js` 的 `nextStep`）：還沒選豆時是看豆單，正在看豆單時是詢問，選了豆子之後是詢價清單和款數。首頁的主要按鈕還在畫面上時，底部不另外強調。電腦版選了豆子後，頁首的「詢價清單」變成實心。
- **品項介紹和詢價清單的視窗**：主要按鈕固定在視窗底部，內容再長也不用捲下去找。詢價清單的主要按鈕，台灣站是「用 LINE 詢問這 N 款」，大陸站是「联系我们确认」。
- **手機的「返回」**：開著視窗（品項介紹、詢價清單、兩步找咖啡、收藏）時是關掉視窗、回到原來的位置，寫在 `shared/experience.js`。從連結直接打開的介紹（`?bean=`）例外，返回會回到原來的地方。

樣式在 `shared/roastery.css` 最後面。新增按鈕時，同一屏不要再放第二顆實心的。

入口首頁有莊園、採收、生豆、烘焙與手沖五個主題，可點選圖示、使用左右鍵或在手機滑動。偏好減少動態效果時不會自動輪播。

「兩步找咖啡」依當期上架熟豆的風味配對，入口依所選語言使用台灣或大陸豆單。圖卡和品項介紹裡可以點愛心收藏，兩站的收藏分別保存在瀏覽器，和詢價清單分開。互動由 `shared/experience.js`、`shared/experience.css` 提供。

每站包含首頁、精品咖啡、品牌與服務、咖啡日常、社群匯聚、聯絡及隱私說明；台灣站另有生豆代烘。網站上的箭頭和平台符號採用 SVG 線條圖示。風味導覽及預設商品標籤使用 `shared/` 的植物插畫，後台上傳的照片及指定圖示優先顯示。請不要在頁面文字裡使用 ↗、✳、▶ 這類字元，iPhone 會把它們顯示成 emoji。提供產地／風味／關鍵字篩選、商品規格、詢價清單與文字整理。手機與桌面皆可使用。

社群入口預留台灣 11 個、大陸 12 個，未提供帳號的入口標示即將開放。台灣站的 LINE 官方帳號 `@688qnldb` 已啟用：社群匯聚、聯絡我們、首頁、頁尾、手機快捷列與品牌故事頁都有入口，詢價清單和聯絡表單整理好的內容可按「用 LINE 傳送」帶進對話（同時複製一份）。LINE 的帳號 ID、網址與 QR Code 在 `tw/site-config.js` 的 line 平台（`handle`、`url`、`qr`），QR Code 圖檔是 `tw/assets/line-qr.svg`，更換帳號時三者與 `tw/*.html` 的 JSON-LD `sameAs`、`our-story/index.html` 頁尾連結要一起改。沒有假帳號或自動同步貼文。詢價內容由訪客確認後自行聯繫，不自動寄送；付款素材不等同線上收款或訂單系統。

### 動態效果

- **活照片**（`shared/living-photo.js`）：入口輪播、兩站首頁大圖與內頁橫幅的照片會動。豆子一直傾瀉、熱氣上升、枝葉輕搖、光線裡有塵埃。畫面仍是原本的照片，疊在同一個位置。

不用外部套件，在大陸也能正常顯示。捲到看不見就停止，裝置跟不上會自動降低解析度。瀏覽器不支援 WebGL2，或訪客開了「減少動態效果」時，照片維持原樣不動。

- **換照片**：照片哪裡會動，記在 `shared/living/` 的 `*-motion.webp`（紅、綠是流動的方向與快慢，128 是不動；藍是搖晃的幅度），設定在 `living-photo.js` 開頭的 `PHOTOS`，用檔名對應。換成沒有設定的照片時，會當成一般照片顯示。`roast-plate.webp` 是把空中的豆子修掉的背景，落下的豆子是即時畫上去的。

## 後台（豆單產生器）

[開啟後台](https://xieyaozhong.github.io/DURAS/admin/)（手機、電腦皆可）。後台就是豆單產生器：把豆單改好，可以存成圖片、PDF、列印，也可以直接更新到官網。不登入也能做豆單、存檔案；更新官網、換裝置接著改、看做過的豆單需要登入。

### 做豆單

- **內容**：大陸熟豆、台灣熟豆、生豆代烘、到港生豆各一份，品項與價格取自兩站的 `catalog.js`，也可以從空白開始，或把 Pages、Excel、LINE 的豆單文字整份貼上。可改價、排序、隱藏、加分類標題、最多三欄價格；產地、處理法、品種、風味、包裝都能點選，選項先列豆單裡用過的，再接 `admin/picks.js` 的常用清單。
- **版型**：展場表格、酒標典藏、夜焙燙金、直書雅集、風味圖鑑、規格總表，各有六種配色與四種紙色。
- **Logo**：內建獨樂思、龙津壕共七款。顏色跟著版型的配色與紙色，也能改成單色或原色；造型有牌匾、線框、去框，換版型時自動用建議的那一種。版面的外框與分隔花紋也跟著 Logo 換樣式（葉枝、箭羽、捲草、菱星）。也可以上傳其他圖片（自動去白底，可轉成單色）。
- **字體**：標題、內文、英文數字分開選，繁簡中文共 11 款、西文 8 款。
- **字的大小**（在「字體」分頁）：大標題和內文分開放大，最多到 200%。內文的 100% 是自動排好的大小，往上放大時先收緊行距，一頁放不下就分頁，字不會自己縮回去；頁首、頁尾的小字也跟著變大。「不加頁，放到最大」會找出頁數不變的最大倍率。大標題放大到版面的寬度為止。以前存的豆單（樣式裡的 `scale`）照原來的樣子排，動過拉桿才改用新的算法（`size`）。
- **輸出**：PNG（A4 為 300 dpi、長圖寬 2160 px）、PDF（文字轉外框的向量檔，可交印刷店）、列印。
- **手機操作**：長按品項可以拖曳排序，畫面上的字不會被選取。成品圖在 iPhone 點一下就能存到相簿，Android 用下載或長按圖片。
- 做到一半的豆單會自動存起來：沒登入存在這台裝置，登入後也存到後台（見[換裝置接著改](#換裝置接著改)）。官網後來更新過（例如在別台裝置更新）的話，再打開時，沒改過的豆單會自動跟上；改過的會先問要帶入官網最新的，還是維持這份。

### 換裝置接著改

登入後，每次修改停下來約一秒，就會存到登入中繼（`/owner/work`）。換手機、換電腦，或從微信、LINE 裡打開，登入同一個帳號就能接著改；新裝置登入後，會直接打開上次改的那一份。計算在 `admin/work.js`。

- 每個帳號各存各的，包含版型、自己上傳的 Logo 和準備放上官網的照片。要交給別人接手，用[豆單紀錄](#豆單紀錄)。
- 兩台裝置都改過時逐格合併，各改各的都留著；同一格都改過，就用比較晚改的，另一份放進豆單紀錄。
- 沒登入或沒網路時先存在這台裝置，登入或連上後自動補送。用 Token 連結的只存在這台裝置。
- **微信、LINE 等 App 裡打開的網頁**：存的東西跟手機瀏覽器是分開的，iPhone 的微信登出時還會[全部清掉](https://developers.weixin.qq.com/doc/service/en/guide/h5/adapt_ios.html)。所以沒登入時，後台會寫清楚修改現在存在哪裡；登入後就不受影響。App 裡不能用 Google 登入，要用帳號密碼。
- 移除業主帳號時，他做到一半的豆單會一起刪除。

### 更新到官網

豆單改好後，畫面會寫「有幾處和官網不同」，按「更新到官網」：

1. **自動判斷更新哪裡**：看幣別、繁簡體、品牌與 Logo、QR Code 決定台灣站或大陸站，看內容決定精品熟豆、生豆代烘或到港生豆，並寫出判斷的依據。判斷錯了按「換一個」；兩邊的特徵打架時（例如簡體字卻是台幣）會請使用者自己選。美元豆單、大陸站沒有的分類不會更新官網。
2. **先列出會改變的地方**：新增、改價、供應、修改、下架、順序、月份與免運條件、標題與標語，也可以先看更新後的網頁。確認後才寫入。
3. **寫入官網**：一個 commit 包含該站的 `catalog.js`、可下載的豆單 PDF、給 LINE 用的豆單圖片（台灣站）、商品照片與預先渲染的頁面，GitHub Pages 約 1 分鐘內部署完成，後台會偵測並提示。更新期間官網被別人改過時，會重新對照；要改的地方變了，會請使用者再看一次。

豆單上的東西怎麼對應到官網（計算都在 `admin/sync.js`）：

| 豆單 | 官網 |
|---|---|
| 品名、品種、處理法、海拔、產地、風味、包裝、另一種包裝與價格 | 商品資料。先用商品 ID 對，再用品名對（繁簡體視為相同），所以改名、改寫法不會變成新商品 |
| 價格留空或寫「洽詢」 | 洽詢 |
| 官網有、豆單上沒有，或在豆單上隱藏 | 下架（`hidden: true`，資料保留），也可以選「留在官網」，之後更新時會沿用。用「加回以前的豆子」加回來 |
| 生豆代烘按眼睛關掉 | 標示缺貨（`soldOut: true`），不下架 |
| 副標題的年月 | 熟豆的月份與價格名稱、生豆的到港月份 |
| 頁尾提醒裡的免運金額、代烘費用 | 免運門檻、代烘費 |
| 大標題、副標題、標語、分類標題、頁尾提醒 | [官網上那份豆單](#官網上的豆單)的字（`menus`） |
| 「耳掛與其他」裡的耳掛 | 精品耳掛，也排在熟豆單的最後面 |
| 每款的「官網上的圖片」 | 商品圖片：依風味自動配圖、內建插畫與圖示，或實拍照片（在瀏覽器縮小為最長 1400px 的 JPG，並移除拍攝地點等資訊） |

內建圖庫有 49 款 SVG 線條圖示與 27 張水彩插畫，定義在 `shared/product-icons.js`。兩站的插畫與 11 張咖啡情境圖放在 `shared/collection/`，另有 13 張咖啡園與生豆情境圖放在 `shared/origin/`，由 ImageGen 生成。品牌故事頁保留原有莊園實拍。

### LINE 官方帳號

在後台的「完成」→「LINE 官方帳號」操作，兩件事都跟著台灣站的豆單走。

**連結（只要一次）**：[LINE 官方帳號管理後台](https://manager.line.biz/) → 設定 → Messaging API → 啟用 Messaging API，選擇或新增服務提供者（Provider，**選好之後不能更換**），再把同一頁的 Channel ID 和 Channel secret 貼到後台。需要官方帳號的「管理員」權限；LINE 只在網頁版提供這個設定，手機 App 裡沒有。後台的步驟會直接連到這個帳號的設定頁（`https://manager.line.biz/account/@688qnldb/setting/messaging-api`，ID 讀 `tw/site-config.js`；換成付費 ID 時改連首頁）。

Channel secret 用 `GITHUB_CLIENT_SECRET` 衍生的金鑰加密後存在登入中繼，只用來換 15 分鐘的權杖和核對 LINE 的簽章；後台拿不到，也不會寫進儲存庫。在 LINE 重新產生 Channel secret 之後，要到後台重新連結。

#### 自動回覆

| 客人 | 會收到 |
|---|---|
| 說了要哪一種：「熟豆」「請問有生豆嗎」「代烘怎麼算」⋯ | 一句話、官網連結，和官網目前那一份豆單的圖片 |
| 只說要豆單：「請問有豆單嗎」⋯ | 先問「請問是生豆還是熟豆呢？」，附上熟豆、生豆、生豆代烘三個可以直接點的按鈕 |
| 第一次加入，或問「有賣什麼」、傳「介紹」 | 四張可以左右滑的介紹卡片：精品熟豆、到港生豆、生豆代烘、品牌故事 |
| 其他：訂單、寄送、保存、豆單上某一款⋯ | 不插話，留給店家回 |

圖片、款數和最低價都從官網讀，業主更新台灣站就跟著換，不用再到 LINE 換圖。

1. 在後台打開開關。登入中繼會把自己的網址（`wrangler.toml` 的 `LINE_HOOK`）設成這個帳號的 Webhook 網址，請 LINE 試送一次，再請 LINE 檢查要回的每一種內容。
2. 到 LINE 管理後台的「回應設定」打開「Webhook」（LINE 不讓程式代開），再回到後台，提醒就會消失。

- **怎麼問才算**：規則在 `cloudflare/line-asks.js`，照關鍵字和句型判斷，簡體字、表情貼、語助詞都不影響；聽不懂就不回，不亂猜。後台「看客人會收到什麼」裡的「試試看」用的是同一份規則，可以打一句話看會怎麼回。
- **跟 LINE 管理後台的「自動回應訊息」分工**：那邊要一模一樣的字才會回，圖片也不會跟著官網換，所以只放一句話和官網連結；客人剛好傳那幾個字時，文字由 LINE 回，這裡只補圖片，登入中繼萬一連不上，客人還是收得到連結。那邊的關鍵字寫在 `line-asks.js` 的 `KEYWORDS`，在 LINE 改了要一起改，不然會重複回或漏回。
- **新客人**：歡迎文字是 LINE 管理後台的「加入好友的歡迎訊息」送的，這裡接著送介紹卡片。封鎖之後又解除的不再送一次。卡片的文字、照片和連結在 `cloudflare/line-cards.js`；照片是 `tw/assets/line-*.jpg`（1000 × 650，LINE 不收 WebP），要換請用新的檔名。
- **豆單圖片**：更新台灣站時，豆單每一頁另外存成 1500 像素寬、1 MB 以內的 JPG（`tw/assets/menu-*-1.jpg`⋯），檔名記在 `catalog.js` 的 `sheetPics`，版本（`?v=`）和同一份 PDF 一樣。客人問的時候才去官網讀，所以永遠是官網上的那一份；PDF 換過、圖片還是上一份時，寧可不回圖片。一次最多回五則。
- **客人的訊息**：LINE 會把所有訊息都送到登入中繼。核對簽章之後只判斷是不是在問豆單，不保存內容，也不記錄是誰傳的（官網的「隱私與網站說明」也有寫）。

#### 圖文選單

把台灣站的三份豆單畫成 LINE 官方帳號聊天室下方的圖文選單，一份一個分頁（精品熟豆含耳掛、生豆代烘、到港生豆），直接看得到品名、處理法和價格。中間整塊會打開官網的那一頁；最下面是「完整豆單與風味」「詢問訂購」「電話與地址」。「詢問訂購」會打開鍵盤，先打好「您好，我想詢問：」；官方帳號的「聊天」沒開時，改成打開官網的聯絡頁。不放上去的話，客人看到的就是在 LINE 管理後台做的那一份。

1. **放上 LINE**：先看過樣子再按。在 LINE 管理後台做的圖文選單會收起來，但不會被刪掉；停用這裡的選單，它就會回來。
2. 之後每次更新台灣站，寫入官網後就接著換 LINE，只換有變的分頁。LINE 沒換成功不影響官網，可以在原地再試一次。

- 直接改儲存庫的 `tw/catalog.js` 不會自動換，後台會寫「官網更新過，LINE 上還是舊的」，按一下就好。
- 客人重新進入聊天室才會看到新的；電腦版 LINE 不會顯示圖文選單。沒有上架品項的豆單不會有分頁。
- 不想連結的話，也可以按「存成圖片」（2500 × 1686，1 MB 以內），自己在 LINE 管理後台上傳，但要手動換，也不能切換分頁。
- 選單上的連結由登入中繼組，只能是官網的頁面、切換分頁和打開鍵盤；後台送不進別的網址。

### 豆單紀錄

存成圖片、PDF、列印或更新官網時，會自動留一份：內容、版型、縮圖、自己上傳的 Logo，還有做成了什麼、更新過哪一站、誰做的、什麼時候。也可以按「還沒做完，先存起來」。從左上角的「豆單紀錄」打開任何一份就能接著改或重新輸出；打開前，手上還沒留過的那一份會先存起來。

- 內容和版型完全一樣的算同一份；改過再做就是新的一份，同一天的版本收在一起。
- 登入後存在登入中繼（`cloudflare/owner-desk.js`），業主和網站管理者看到的是同一份紀錄，換手機、換電腦都看得到。沒登入或沒網路時先存在這台裝置，之後自動補送。
- 刪除後 30 天內資料還在，之後每週整理時清掉。最多保留 2000 份。

### 檔案

| 檔案（`admin/`） | 用途 |
|---|---|
| `index.html`、`menu.js`、`menu.css` | 操作介面 |
| `templates.js` | 六種版型、自動縮放與分頁 |
| `engine.js`、`pdf.js` | 排版引擎；同一份繪圖指令輸出 SVG 預覽、PNG 與 PDF |
| `data.js` | 配色、Logo 清單、QR Code、官網商品 → 豆單、貼上文字的解析 |
| `sync.js` | 豆單 → 官網：判斷哪一站、換算商品資料、列出差別（只做計算） |
| `publish.js` | 更新官網的確認畫面、預覽與寫入 |
| `work.js` | 做到一半的豆單存到後台、換裝置接著改、兩邊都改過時合併 |
| `records.js`、`pictures.js` | 豆單紀錄；官網上的商品圖片 |
| `line-menu.js`、`line.js` | LINE 圖文選單的畫面與點選範圍；連結 LINE 官方帳號、自動回覆的開關、圖文選單的預覽與更新 |
| `account.js`、`login-config.js` | 登入、業主帳號、讀寫 GitHub；登入的設定值 |
| `common.js`、`desk.css` | 共用小工具；對話框、紀錄與帳號畫面的樣式 |
| `fonts.js`、`cover.js`、`samples.js` | 字體清單與載入、各字體收字範圍、字體樣張 |
| `logo.js`、`marks.js` | Logo 的向量畫法：造型、上色，以及同一套語彙的外框與花紋；`marks.js` 是描好的橢圓與中文字外框 |
| `picks.js` | 點選輸入的常用選項 |
| `inherit.js` | 把以前「商品後台」還沒發布的修改換算成豆單，每台裝置只做一次；過一陣子就可以移除 |
| `logos/` | Logo 原圖（另有 `thumb/` 小圖），選「原色」時使用 |
| `art/`、`thumbs/` | 風味插畫（`shared/` 插畫的去背版）、版型縮圖 |
| `vendor/` | woff2 解壓縮與 QR Code 產生器（MIT，見 `vendor/LICENSES.txt`） |
| `menu/index.html` | 以前豆單產生器的網址，轉到這裡 |

新增內建 Logo：把去背的 WebP 放進 `logos/`，寬 300 px 的小圖放進 `logos/thumb/`，再到 `data.js` 的 `LOGOS` 加一筆（`w`、`h` 填圖片像素），就能用原色與單色；要跟著版型換色、換造型，還要在 `logo.js` 的 `ART` 加上向量畫法。`獨樂思 金框` 取自品牌提供的截圖，右下角原本被按鈕遮住，以左下角鏡像補上；拿到原檔後直接換掉 `card-duras.webp` 即可。

字體皆為 SIL Open Font License，可商用與印刷。只向 Google Fonts 要求豆單上出現的字，每套約 70 KB；連不上時改用 jsDelivr（主站不通再換它的另一個入口），再不行就用裝置內建字體並提示。QR Code 的微信連結取自官網公開的名片，請不要換成收款碼。

### 業主帳號（不需要 GitHub）

業主用 Google 帳號或自己的帳號密碼登入後台，做豆單、更新官網，不需要 GitHub 帳號，也看不到網站管理者的 GitHub。

1. 網站管理者用 GitHub 登入後台，按右上角的帳號 →「業主帳號」，填業主的稱呼、選登入期限，按「產生設定連結」。第一次會到 GitHub 確認一次身分，並試寫一次確認權限；GitHub App 沒裝好的話，當場會說明怎麼處理。
2. 把連結傳給業主（只能用一次，有效期限可選 7 天到一年）。業主打開後按 Google 登入，或自己設定帳號密碼，管理者看不到密碼。在微信裡打開時，直接設帳號密碼；想用 Google 的話，那一頁可以複製連結，到手機的瀏覽器打開。常去大陸的話兩種都設，Google 在大陸連不到。
3. 之後業主打開 <https://duras-login.onrender.com>（台灣、大陸都打得開）登入即可；官網上的後台 <https://xieyaozhong.github.io/DURAS/admin/> 也是同一個帳號。

- **登入期限**：登入一次可以用 7 天、30 天、90 天、半年或一年（預設一年），從登入那天算起。在「業主帳號」頁隨時可以改，已經登入的裝置會跟著改。
- **忘記密碼、換手機、換人**：同一頁按「重設登入」產生新的連結，重新設定後原本的登入方式會失效；按「移除」後，那個帳號立刻不能登入，正在使用的裝置也會登出。手機遺失時先按「重設登入」並重新設定，或直接「移除」。
- **業主能改什麼**：兩站的商品資料、豆單的標題與說明、月份與免運條件、代烘費、商品照片、可下載的豆單 PDF，以及由這些資料產生的頁面。登入中繼每次都會檢查內容（`cloudflare/owner-check.js`），夾帶程式碼、外部連結、不是豆單產生器做的 PDF，或改到其他檔案都會退回。
- **猜密碼**：同一個網路連錯 6 次後要等 30 秒，之後每次加倍，最多一小時；同一個帳號被連續猜錯 40 次以上時，每次最多等 5 分鐘。
- **寫入用的連線**：業主更新官網時，由登入中繼用網站管理者授權的 GitHub 連線代寫，提交紀錄會註明是業主更新的。中繼每週自動續期；萬一斷線，「業主帳號」頁會出現「重新連結」。GitHub App 的 Client secret 換新後，也要重新連結一次。

帳號資料、豆單紀錄和做到一半的豆單存在 Cloudflare 的 Durable Object（`cloudflare/owner-desk.js`），密碼只存雜湊，部署時自動建立，不必另外設定。刪掉這個 Worker，這些都會不見。

iPhone 的瀏覽器如果連續 7 天沒打開網站，會清掉網頁自己存的登入資料。所以從 <https://duras-login.onrender.com> 登入時，登入中繼另外設定一個只有伺服器讀得到的 cookie，資料被清掉時用它找回登入，才能保持到期限。從官網上的後台登入沒有這個 cookie。

### 用 Google 登入（業主）

需要一個 Google 的用戶端 ID，只要設定一次。沒有填的時候，後台不會出現 Google 登入，業主用帳號密碼。

1. 用任何一個 Google 帳號打開 <https://console.cloud.google.com/auth/clients>，建立或選擇一個專案。第一次會先問應用程式名稱（例如 `DURAS 商品後台`）、支援 Email，目標對象選「外部」。
2. 建立用戶端，類型選「網頁應用程式」，在「已授權的 JavaScript 來源」加入這兩個網址（結尾沒有斜線）：`https://duras-login.onrender.com`、`https://xieyaozhong.github.io`。不必填重新導向 URI。
3. 把用戶端 ID（結尾是 `.apps.googleusercontent.com`）同時填進 `admin/login-config.js` 的 `google` 和 `wrangler.toml` 的 `GOOGLE_CLIENT_ID`，兩個必須一樣。它不是機密；用戶端密鑰（Client secret）用不到，不要放進儲存庫。

剛建立或改過來源網址，Google 要 5 分鐘到幾小時才會生效。想知道生效了沒，在官網和備用入口的任何一頁打開瀏覽器主控台執行下面這行，`200` 是可以用，`403` 是還沒生效或網址沒填對：

```js
fetch('https://accounts.google.com/gsi/status?client_id=' + '用戶端 ID', {credentials: 'omit'}).then(r => console.log(r.status))
```

- 後台只拿業主的 Email 和 Google 給每個帳號的固定代號，用來認人；不會讀取信箱、雲端硬碟等資料。這種用法不必送 Google 審查，應用程式停在「測試中」也能用。
- 只有打開過設定連結、在那裡按了 Google 登入的帳號能進後台，其他 Google 帳號會被擋下。
- 登入中繼（`cloudflare/google-id.js`）用 Google 的公鑰核對簽名、用戶端 ID、期限與一次性的亂數，權杖不會保存。
- **大陸連不到 Google**（2026 年 12 月從大陸 12 個點測，全部連不到 accounts.google.com）。在台灣用 Google 登入後，到大陸仍然保持登入；要在大陸重新登入時，用帳號密碼。

### 大陸的備用入口

登入中繼的網址（workers.dev）在大陸連不到，後台所在的 github.io 也偶爾打不開。所以在 Render 開一個免費的靜態網站 `duras-login` 負責轉送，業主從 <https://duras-login.onrender.com> 進後台，台灣、大陸都能用，不需要 VPN；帳號密碼跟官網上的後台相同。「業主帳號」產生的設定連結也會用這個網址，還沒開通或暫時連不上時才用官網上的。

2026 年 12 月從大陸各地的電信、聯通、移動寬頻與手機網路實測的連線成功次數：workers.dev 0／18、github.io 後台 76／86、duras-login.onrender.com 116／117。大陸的網路狀況會變，之後若連不上，先重新測這三個網址。

**開通（只要一次）**：打開 <https://render.com/deploy?repo=https://github.com/xieyaozhong/DURAS>，登入 Render，填一個名稱後按 Deploy Blueprint。設定都在 `render.yaml`，沒有付費項目。改過 `render.yaml` 而 Render 沒有自動更新時，到 Render 的 Blueprints 按 Manual Sync。

- **`/DURAS/`**：代送官網上的同一份網頁，內容不必另外更新。GitHub 只認官網上的網址，所以這裡只提供業主登入，網站管理者仍到官網上的後台登入。
- **`/box`**：後台連不到登入中繼時自動改走這裡（從官網上的後台打開也一樣）。帳號密碼、登入憑證與要送出的內容，都先在瀏覽器裡用登入中繼的公鑰加密（`cloudflare/box.js`），經過的主機只看得到密文；內容被竄改或重送時，中繼會拒收。例外是上面說的登入 cookie：從這個網址登入時會經過 Render。
- **公鑰**：`admin/login-config.js` 的 `entranceKey`。私鑰由中繼自己產生，存在 Durable Object，不會離開 Cloudflare。重建過 Durable Object 的話公鑰會換新，在能連到中繼的地方執行 `curl https://duras-github-login.handsomeboy784.workers.dev/owner/key -H 'Origin: https://xieyaozhong.github.io' -d '{}'` 取得新的值填回去。
- **不要刪除 Render 上的 `duras-login`**：從這個網址打開後台時，網頁由 Render 代送，等於和 GitHub Pages 一樣要信任主機商。刪除後名稱可能被別人註冊，放上假的登入頁。真的要停用，先請業主改用官網上的後台，把 `entrance` 清空，並從 `wrangler.toml` 的 `ALLOWED_ORIGIN` 移除這個網址。

### 用 GitHub 登入（網站管理者）

設定一次後，工作人員在後台按「用 GitHub 登入」，用平常的 GitHub 帳號授權即可更新官網，不必貼 Token。只有對本儲存庫有寫入權限的帳號能更新官網、看豆單紀錄。

- **保持登入**：GitHub 給的登入每 8 小時到期，後台會自動續期，半年內開過就不用重新登入。網路不穩或 GitHub 暫時連不上時不會登出，同時開好幾個分頁也沒關係。Safari 會清掉連續 7 天沒打開的網站資料，那時要再登入一次。共用的電腦，登入前取消勾選「在這台裝置保持登入」，關掉分頁就會清除。
- **登入視窗**：新裝置會先顯示業主登入，網站管理者切到「網站管理者」；用 GitHub 登入過的裝置會記住。
- **指定帳號**：登入按鈕預設用 `admin/login-config.js` 的 `account`（只是 GitHub 帳號名稱，不是密碼）。每台裝置可以在「換別的帳號」輸入其他帳號，之後都會記住；也可以把 `https://xieyaozhong.github.io/DURAS/admin/?account=帳號名稱` 傳給工作人員，打開就會設定好。
- **從微信、LINE 打開**：登入跟手機瀏覽器不共用，要在 App 裡另外登入一次；LINE 裡可以按「用瀏覽器打開」。

GitHub Pages 是靜態網站，GitHub 不允許瀏覽器直接完成登入交換，所以需要一個免費的小型登入中繼（`cloudflare/github-login-worker.js`）。Client secret 只放在中繼，不會進到網站。

**1. 建立 GitHub App**（<https://github.com/settings/apps/new>）

| 欄位 | 填寫 |
|---|---|
| GitHub App name | 任何未被使用的名稱，例如 `DURAS 商品後台 xieyaozhong` |
| Homepage URL | `https://xieyaozhong.github.io/DURAS/` |
| Callback URL | `https://xieyaozhong.github.io/DURAS/admin/` |
| Expire user authorization tokens | 保持勾選 |
| Webhook → Active | **取消勾選** |
| Repository permissions → Contents | **Read and write** |
| Where can this GitHub App be installed? | Only on this account |

建立後記下 **Client ID**，按 **Generate a new client secret** 並複製 secret（只顯示一次）。再到左側 **Install App** → Install → **Only select repositories** → 選本儲存庫。

**2. 建立 Cloudflare 登入中繼**（免費方案即可）

儲存庫根目錄的 `wrangler.toml` 只會部署 `cloudflare/` 的登入中繼，不影響官網。

1. 登入 <https://dash.cloudflare.com> → Workers & Pages → Create → 匯入 Git 儲存庫，選 `xieyaozhong/DURAS`。
2. 專案名稱填 **`duras-github-login`**（必須與 `wrangler.toml` 的 `name` 相同），組建命令留空，部署命令保持 `npx wrangler deploy` → 部署。
3. 部署完成後，到這個 Worker 的 Settings → Variables and Secrets 新增 `GITHUB_CLIENT_SECRET`，類型選 **Secret**。`ALLOWED_ORIGIN` 已寫在 `wrangler.toml`；`GITHUB_CLIENT_ID` 會在第 3 步一併寫進去。
4. 記下 Worker 網址，例如 `https://duras-github-login.你的帳號.workers.dev`。

**3. 填入 Client ID 與 Worker 網址**：`admin/login-config.js` 的 `clientId` 填 Client ID、`tokenProxy` 填 Worker 網址、`account` 填平常使用的 GitHub 帳號名稱；`wrangler.toml` 的 `[vars]` 加上 `GITHUB_CLIENT_ID = "Client ID"`。這些值都不是機密，commit 到 `main` 後，官網與 Cloudflare 會各自自動部署，後台就會出現「用 GitHub 登入」。

### 用 Token 連結（備用）

後台用 GitHub 的 Fine-grained personal access token 寫入儲存庫，Token 只存在使用者自己的瀏覽器（預設關閉分頁即清除，可選擇在這台裝置記住），不會寫進網站檔案。建立方式：

1. 開啟 <https://github.com/settings/personal-access-tokens/new>。
2. Repository access 選 **Only select repositories**，只勾選本儲存庫。
3. Repository permissions → **Contents** 設為 **Read and write**。
4. 產生後貼到後台的「連結 GitHub」。

用 Token 連結時，豆單紀錄只存在這台裝置。任何人都能打開後台頁面，但沒有寫入權限就無法更新官網。人員異動時，到 GitHub 刪除對方的 Token 或移除協作者權限即可。

### 商品資料欄位

後台在既有欄位外會使用：`image`（`assets/products/` 下的照片路徑）、`icon`（`shared/product-icons.js` 的鍵名）、`hidden: true`（下架，資料保留但網站不顯示、不計數）、`originEn`（產地不在內建對照表時，卡片顯示的英文產地，手動填）、`sheets`（可下載的豆單 PDF）。`roastedHeading`、`greenHeading` 的年月與價格名稱會出現在各頁文字裡，格式要保持「2026 年 11 月⋯」。新商品 ID 由後台產生，建立後不再變更，詢價清單與品牌故事卡片都以 ID 連結，所以下架的商品也不要從 `catalog.js` 刪除。

## 維護

網站是純 HTML、CSS 與 JavaScript，無需安裝套件。

| 檔案 | 用途 |
|---|---|
| `index.html`、`shared/portal.css`、`shared/portal.js` | 地區入口、手動輪播與繁簡切換 |
| `shared/roastery.css` | 兩地區公開頁面及後台預覽的共用樣式 |
| `shared/experience.js`、`shared/experience.css` | 兩步找咖啡、收藏與共用互動 |
| `shared/living-photo.js`、`shared/living/` | 活照片與它的動態地圖 |
| `tw/`、`cn/` | 繁體／簡體網站 |
| 各站 `site-config.js` | 公司、聯絡方式、社群連結、跨站入口 |
| 各站 `catalog.js` | 豆單、規格、參考價格 |
| 各站 `app.js` | 頁面範本與互動 |
| 各站 `site.css`、`premium.css` | 基礎與第二版視覺樣式 |
| `scripts/prerender.mjs` | 更新 HTML 的靜態內容，方便搜尋引擎讀取 |
| `scripts/prerender-core.js` | 預先渲染核心，`prerender.mjs` 與後台共用，兩邊輸出一致 |
| `our-story/arrivals.js` | 品牌故事頁的本期到港與祝福卡，跟著 `catalog.js` 顯示 |
| `shared/han.js` | 繁簡對照表（品牌故事與後台判斷用字共用） |
| `admin/` | 後台：豆單產生器、更新官網、豆單紀錄（檔案說明見上） |
| `admin/login-config.js` | 「用 GitHub 登入」的 Client ID、Google 的用戶端 ID、登入中繼網址、預設帳號、後台網址，以及大陸的備用入口 |
| `cloudflare/github-login-worker.js`、`cloudflare/github-token.js` | 登入中繼（部署在 Cloudflare Workers）：GitHub 登入的權杖交換 |
| `cloudflare/owner-desk.js`、`cloudflare/owner-check.js` | 業主帳號：登入、登入期限、代為更新官網、寫入前的內容檢查；豆單紀錄、做到一半的豆單 |
| `cloudflare/line-desk.js` | LINE 官方帳號：連結、自動回覆、換上新的圖文選單 |
| `cloudflare/line-asks.js`、`cloudflare/line-cards.js` | 客人這句話是不是在問豆單、問哪一份；新客人的介紹卡片。後台的「試試看」和預覽也用這兩份 |
| `cloudflare/google-id.js` | 核對 Google 登入的身分證明 |
| `cloudflare/box.js` | 經過備用入口時的加密與解密 |
| `wrangler.toml` | Cloudflare 部署設定：只部署登入中繼 |
| `render.yaml`、`cloudflare/entrance/` | Render 部署設定：大陸的備用入口 |
| `shared/product-icons.js` | 兩站與後台共用的內建商品圖示 |

在 `platforms` 的對應項目填入官方 HTTPS `url`，或放入 `assets/` 圖片並填寫 `qr`。未填入的項目保持停用。跨平台內容可手動加入 `socialPosts`；自動同步需另行整合官方 API，公開檔案不可存放密碼或 Token。

預先渲染依賴 `app.js` 中的三個標記：`document.querySelector('#app').innerHTML=`、其後換行的 `const dialog=`，以及 `function renderCatalog(){`（單行）。調整 `app.js` 時請保留。

修改 `admin/` 的 CSS 或 JS 後，把 `admin/` 裡所有的 `?v=日期` 換成同一個新版本號，使用者才不會拿到新舊混用的檔案（模組互相引用時也帶版本號，必須一致）：

```sh
grep -rl '?v=' admin | xargs perl -pi -e 's/\?v=\w+/?v=20270101/g'
```

手動修改資料或頁面範本後，在儲存庫根目錄執行：

```sh
node scripts/prerender.mjs
```

公司名稱、電話、地址或網域變更時，還應同步更新 HTML head 中的結構化資料、canonical、hreflang，以及 sitemap。兩站內容獨立維護；共同互動／樣式修改時請同步兩站。

## 預覽與部署

```sh
python -m http.server 8080
```

開啟 http://localhost:8080/。GitHub Pages 從 `main` 分支根目錄發布，推送更新後可在 Actions 檢查 `pages build and deployment`。

## 資料與影像

商品與聯絡資訊依提供的品牌素材整理。價格為參考，幣別依區域標示，供貨、運費、代烘計價及實際報價由品牌確認。公司地址沒有被誤標為門市。

咖啡情境照片與商品標籤示意不宣稱為實物拍攝。影像來源見 `image-sources.json`。既有 LICENSE 保留；品牌標誌、肖像、原始商業素材及第三方攝影依各自權利與授權使用。
