// 跟 GitHub 換登入權杖。登入中繼（github-login-worker.js）與業主帳號（owner-desk.js）共用。
const TOKEN_URL = 'https://github.com/login/oauth/access_token';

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
