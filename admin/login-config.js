// 登入設定。這裡的值都不是機密，可以公開；Client secret 只放在 Cloudflare 登入中繼。
// 設定步驟見 README 的「用 GitHub 登入」。都填好後，後台可以「用 GitHub 登入」，也能讓業主用帳號密碼登入；
// 留空時只提供貼 Token 的連結方式。
window.DURAS_ADMIN_LOGIN = {
  clientId: 'Iv23limQrPWp3ozAubsi',   // GitHub App duras-admin-xieyaozhong 的 Client ID
  tokenProxy: 'https://duras-github-login.handsomeboy784.workers.dev',  // Cloudflare 登入中繼（cloudflare/github-login-worker.js）
  account: 'xieyaozhong',             // 預設用哪個 GitHub 帳號登入（只是帳號名稱，不是密碼）。每台裝置都能在後台改成別的
  // 業主用 Google 登入：Google 的用戶端 ID（跟 wrangler.toml 的 GOOGLE_CLIENT_ID 要一樣），取得方式見 README。留空就不顯示 Google 登入
  google: '986784185224-0npfqcomjgl9jjsvq7fqmmihdga0eqdn.apps.googleusercontent.com',
  home: 'https://xieyaozhong.github.io/DURAS/admin/',                    // 後台在官網上的網址
  // 大陸連不到 workers.dev，後台會自動改走這個備用入口（Render 免費靜態網站，設定在 render.yaml），由它轉送給上面的登入中繼；
  // 傳的內容先用 entranceKey（登入中繼的公鑰）加密。後台網頁也能從這個網址打開，給業主在大陸用。兩個值留空就不使用備用入口。
  entrance: 'https://duras-login.onrender.com',
  entranceKey: 'BIznoaUsfWkOFgYvr4N1NrQa2TpLI8ndNn97Gji3jIElzNZxWh37qY3XjwRX--ufuVYuKWPmIOH-pB8b1qu1QDM'
};
