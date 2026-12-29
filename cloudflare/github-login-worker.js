// DURAS 商品後台的登入中繼（Cloudflare Worker，免費方案即可）。
//
// 官網是 GitHub Pages 靜態網站，沒有自己的伺服器。這支程式替後台做兩件事：
//   1. 網站管理者「用 GitHub 登入」：把一次性授權碼換成登入權杖。Client secret 只存在 Cloudflare。
//   2. 業主用帳號密碼登入：帳號、密碼檢查與代為發布都在 owner-desk.js，業主不需要 GitHub。
//
// 在 Cloudflare：Workers & Pages → 這個 Worker → Settings → Variables and Secrets 新增
//   GITHUB_CLIENT_SECRET  GitHub App 的 Client secret（請選 Secret）
// 其他設定（GITHUB_CLIENT_ID、ALLOWED_ORIGIN、GITHUB_REPO、GITHUB_BRANCH）寫在 wrangler.toml。
//
// 端點（皆為 POST、JSON）：
//   /token    {code, redirect_uri}  → 用 GitHub 回傳的一次性授權碼換取登入權杖
//   /refresh  {refresh_token}       → 權杖到期（GitHub App 預設 8 小時）時換新
//   /owner/…                        → 業主帳號，見 owner-desk.js

import {exchange} from './github-token.js';
export {OwnerDesk} from './owner-desk.js';

const desk = env => env.OWNER_DESK.get(env.OWNER_DESK.idFromName('main'));

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGIN || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);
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

    const path = new URL(request.url).pathname.replace(/\/+$/, '');
    if (path.startsWith('/owner/')) {
      if (!env.OWNER_DESK) return reply(500, {error: 'not_configured'});
      const res = await desk(env).fetch(request), out = new Response(res.body, res);
      for (const [name, value] of Object.entries(cors)) out.headers.set(name, value);
      return out;
    }

    let input;
    try { input = await request.json(); } catch { return reply(400, {error: 'bad_json'}); }
    if (!input || typeof input !== 'object') return reply(400, {error: 'bad_json'});

    const fields = {};
    if (path === '/token' && typeof input.code === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(input.code)) {
      fields.code = input.code;
      if (typeof input.redirect_uri === 'string') {
        let redirect;
        try { redirect = new URL(input.redirect_uri); } catch { return reply(400, {error: 'bad_redirect_uri'}); }
        if (!allowed.includes(redirect.origin)) return reply(400, {error: 'bad_redirect_uri'});
        fields.redirect_uri = redirect.href;
      }
    } else if (path === '/refresh' && typeof input.refresh_token === 'string' && input.refresh_token.length > 0 && input.refresh_token.length < 1000) {
      fields.grant_type = 'refresh_token';
      fields.refresh_token = input.refresh_token;
    } else {
      return reply(400, {error: 'bad_request'});
    }
    const {status = 200, ...data} = await exchange(env, fields);
    return reply(status, data);
  },

  // 每週一次：替業主帳號的 GitHub 連線續期（半年沒用會失效），順便清掉過期的登入
  async scheduled(event, env, ctx) {
    if (env.OWNER_DESK) ctx.waitUntil(desk(env).keep());
  }
};
