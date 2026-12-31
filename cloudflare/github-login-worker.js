// DURAS 後台的登入中繼（Cloudflare Worker，免費方案即可）。
//
// 官網是 GitHub Pages 靜態網站，沒有自己的伺服器。這支程式替後台做三件事：
//   1. 網站管理者「用 GitHub 登入」：把一次性授權碼換成登入權杖。Client secret 只存在 Cloudflare。
//   2. 業主用帳號密碼登入：帳號、密碼檢查與代為發布都在 owner-desk.js，業主不需要 GitHub。
//   3. LINE 官方帳號：客人問豆單時自動回最新的圖片、更新圖文選單，見 line-desk.js。
//
// 在 Cloudflare：Workers & Pages → 這個 Worker → Settings → Variables and Secrets 新增
//   GITHUB_CLIENT_SECRET  GitHub App 的 Client secret（請選 Secret）
// 其他設定（GITHUB_CLIENT_ID、ALLOWED_ORIGIN、GITHUB_REPO、GITHUB_BRANCH、LINE_HOOK）寫在 wrangler.toml。
//
// 端點（皆為 POST、JSON）：
//   /token    {code, redirect_uri}  → 用 GitHub 回傳的一次性授權碼換取登入權杖
//   /refresh  {refresh_token}       → 權杖到期（GitHub App 預設 8 小時）時換新
//   /owner/…                        → 業主帳號，見 owner-desk.js
//   /box                            → 上面任何一個，整包加密後由別的主機轉送過來（大陸連不到 workers.dev），見 box.js
//   /line/hook                      → LINE 的主機把客人的訊息送過來，用簽章確認是不是真的

import {allowedOrigins, signIn} from './github-token.js';
export {OwnerDesk} from './owner-desk.js';

const desk = env => env.OWNER_DESK.get(env.OWNER_DESK.idFromName('main'));

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = allowedOrigins(env), path = new URL(request.url).pathname.replace(/\/+$/, '');
    // 轉送的主機不一定會附上 Origin；信封本身已經加密，沒附上就當成是從官網來的
    if (path === '/box' && request.method === 'POST' && (!origin || allowed.includes(origin)) && env.OWNER_DESK) {
      const res = await desk(env).fetch(request), out = new Response(res.body, res);
      out.headers.set('Access-Control-Allow-Origin', origin || allowed[0]); out.headers.set('Vary', 'Origin');
      return out;
    }
    // LINE 的主機直接送過來，沒有 Origin。沒帶簽章的不用理
    if (path === '/line/hook') return request.method === 'POST' && request.headers.has('X-Line-Signature') && env.OWNER_DESK ? desk(env).fetch(request) : new Response(null, {status: 404});
    const originOk = allowed.includes(origin);
    const cors = originOk
      ? {'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400', Vary: 'Origin'}
      : {Vary: 'Origin'};
    const reply = (status, body) => new Response(JSON.stringify(body), {
      status,
      headers: {...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'}
    });

    if (request.method === 'OPTIONS') return new Response(null, {status: originOk ? 204 : 403, headers: cors});
    if (!originOk) return reply(403, {error: 'origin_not_allowed'});
    if (request.method !== 'POST') return reply(405, {error: 'method_not_allowed'});
    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return reply(500, {error: 'not_configured'});

    if (path.startsWith('/owner/')) {
      if (!env.OWNER_DESK) return reply(500, {error: 'not_configured'});
      const res = await desk(env).fetch(request), out = new Response(res.body, res);
      for (const [name, value] of Object.entries(cors)) out.headers.set(name, value);
      return out;
    }

    let input;
    try { input = await request.json(); } catch { return reply(400, {error: 'bad_json'}); }
    if (!input || typeof input !== 'object') return reply(400, {error: 'bad_json'});

    const {status, ...data} = await signIn(env, path, input);
    return reply(status, data);
  },

  // 每週一次：替業主帳號的 GitHub 連線續期（半年沒用會失效），順便清掉過期的登入
  async scheduled(event, env, ctx) {
    if (env.OWNER_DESK) ctx.waitUntil(desk(env).keep());
  }
};
