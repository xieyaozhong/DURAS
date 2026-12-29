// 登入設定。這裡的值都不是機密，可以公開；Client secret 只放在 Cloudflare 登入中繼。
// 設定步驟見 README 的「用 GitHub 登入」。都填好後，後台可以「用 GitHub 登入」，也能讓業主用帳號密碼登入；
// 留空時只提供貼 Token 的連結方式。
window.DURAS_ADMIN_LOGIN = {
  clientId: 'Iv23limQrPWp3ozAubsi',   // GitHub App duras-admin-xieyaozhong 的 Client ID
  tokenProxy: 'https://duras-github-login.handsomeboy784.workers.dev',  // Cloudflare 登入中繼（cloudflare/github-login-worker.js）
  account: 'xieyaozhong'              // 預設用哪個 GitHub 帳號登入（只是帳號名稱，不是密碼）。每台裝置都能在後台改成別的
};
