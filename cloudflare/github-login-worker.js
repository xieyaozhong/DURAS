// DURAS 商品後台的 GitHub 登入中繼（Cloudflare Worker，免費方案即可）。
//
// 官網是 GitHub Pages 靜態網站，GitHub 不允許瀏覽器直接把登入授權碼換成權杖，
// 也不能把 Client secret 放進網站。這支程式只做一件事：替後台完成這個交換。
// Client secret 只存在 Cloudflare，網站與瀏覽器都看不到。
//
// 在 Cloudflare：Workers & Pages → 這個 Worker → Settings → Variables and Secrets 新增
//   GITHUB_CLIENT_ID      GitHub App 的 Client ID（Text）
//   GITHUB_CLIENT_SECRET  GitHub App 的 Client secret（請選 Secret）
//   ALLOWED_ORIGIN        https://xieyaozhong.github.io（多個網域用逗號分隔）
//
// 端點（皆為 POST、JSON）：
//   /token    {code, redirect_uri}  → 用 GitHub 回傳的一次性授權碼換取登入權杖
//   /refresh  {refresh_token}       → 權杖到期（GitHub App 預設 8 小時）時換新

const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGIN || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);
    const originOk = allowed.includes(origin);
    const cors = originOk
      ? {'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin'}
      : {Vary: 'Origin'};
    const reply = (status, body) => new Response(JSON.stringify(body), {
      status,
      headers: {...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'}
    });

    if (request.method === 'OPTIONS') return new Response(null, {status: originOk ? 204 : 403, headers: cors});
    if (!originOk) return reply(403, {error: 'origin_not_allowed'});
    if (request.method !== 'POST') return reply(405, {error: 'method_not_allowed'});
    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return reply(500, {error: 'not_configured'});

    let input;
    try { input = await request.json(); } catch { return reply(400, {error: 'bad_json'}); }
    if (!input || typeof input !== 'object') return reply(400, {error: 'bad_json'});

    const form = new URLSearchParams({client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET});
    const path = new URL(request.url).pathname.replace(/\/+$/, '');
    if (path === '/token' && typeof input.code === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(input.code)) {
      form.set('code', input.code);
      if (typeof input.redirect_uri === 'string') {
        let redirect;
        try { redirect = new URL(input.redirect_uri); } catch { return reply(400, {error: 'bad_redirect_uri'}); }
        if (!allowed.includes(redirect.origin)) return reply(400, {error: 'bad_redirect_uri'});
        form.set('redirect_uri', redirect.href);
      }
    } else if (path === '/refresh' && typeof input.refresh_token === 'string' && input.refresh_token.length > 0 && input.refresh_token.length < 1000) {
      form.set('grant_type', 'refresh_token');
      form.set('refresh_token', input.refresh_token);
    } else {
      return reply(400, {error: 'bad_request'});
    }

    let data;
    try {
      const res = await fetch(GITHUB_TOKEN_URL, {
        method: 'POST',
        headers: {Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'duras-admin-login'},
        body: form
      });
      data = await res.json();
    } catch {
      return reply(502, {error: 'github_unavailable'});
    }
    if (!data || data.error || !data.access_token) {
      return reply(400, {error: (data && data.error) || 'exchange_failed', error_description: (data && data.error_description) || ''});
    }
    return reply(200, {
      access_token: data.access_token,
      expires_in: data.expires_in || null,
      refresh_token: data.refresh_token || null,
      refresh_token_expires_in: data.refresh_token_expires_in || null
    });
  }
};
