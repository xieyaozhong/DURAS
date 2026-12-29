// 「用 GitHub 登入」設定。兩個值都不是機密，可以公開；Client secret 只放在 Cloudflare 登入中繼。
// 設定步驟見 README 的「用 GitHub 登入」。兩個值都填好後，後台會顯示「用 GitHub 登入」按鈕；
// 留空時只提供貼 Token 的連結方式。
window.DURAS_ADMIN_LOGIN = {
  clientId: 'Iv23limQrPWp3ozAubsi',   // GitHub App duras-admin-xieyaozhong 的 Client ID
  tokenProxy: 'https://duras-github-login.handsomeboy784.workers.dev',  // Cloudflare 登入中繼（cloudflare/github-login-worker.js）
  account: 'xieyaozhong'              // 預設用哪個 GitHub 帳號登入（只是帳號名稱，不是密碼）。每台裝置都能在後台改成別的
};
