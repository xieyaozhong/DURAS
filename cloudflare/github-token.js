// 跟 GitHub 換登入權杖。登入中繼（github-login-worker.js）與業主帳號（owner-desk.js）共用。
const TOKEN_URL = 'https://github.com/login/oauth/access_token';
export const allowedOrigins = env => String(env.ALLOWED_ORIGIN || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);

// 後台的 /token 與 /refresh：先檢查欄位再跟 GitHub 換。回傳 {status, …要給瀏覽器的資料}
export async function signIn(env, path, input) {
  const bad = error => ({status: 400, error}), fields = {};
  if (path === '/token' && typeof input.code === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(input.code)) {
    fields.code = input.code;
    if (typeof input.redirect_uri === 'string') {
      let redirect;
      try { redirect = new URL(input.redirect_uri); } catch { return bad('bad_redirect_uri'); }
      if (!allowedOrigins(env).includes(redirect.origin)) return bad('bad_redirect_uri');
      fields.redirect_uri = redirect.href;
    }
  } else if (path === '/refresh' && typeof input.refresh_token === 'string' && input.refresh_token.length > 0 && input.refresh_token.length < 1000) {
    fields.grant_type = 'refresh_token';
    fields.refresh_token = input.refresh_token;
  } else {
    return bad('bad_request');
  }
  return {status: 200, ...await exchange(env, fields)};
}

// fields：{code, redirect_uri} 或 {grant_type: 'refresh_token', refresh_token}
// 成功回傳 GitHub 的權杖資料；失敗回傳 {status, error, error_description}
export async function exchange(env, fields) {
  const form = new URLSearchParams({client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, ...fields});
  let data;
  try {
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: {Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'duras-admin-login'},
      body: form
    });
    data = await res.json();
  } catch {
    return {status: 502, error: 'github_unavailable'};
  }
  if (!data || data.error || !data.access_token) {
    return {status: 400, error: (data && data.error) || 'exchange_failed', error_description: (data && data.error_description) || ''};
  }
  return {
    access_token: data.access_token,
    expires_in: data.expires_in || null,
    refresh_token: data.refresh_token || null,
    refresh_token_expires_in: data.refresh_token_expires_in || null
  };
}
