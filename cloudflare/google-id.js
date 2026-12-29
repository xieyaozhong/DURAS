// 用 Google 登入：核對瀏覽器拿到的 Google ID 權杖（一張有 Google 簽名的身分證明）。
// 只要用戶端 ID（wrangler.toml 的 GOOGLE_CLIENT_ID），不需要 Google 的 Client secret，也不保存權杖。
// 核對的項目依 https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
const CERTS = 'https://www.googleapis.com/oauth2/v3/certs', ISSUERS = ['https://accounts.google.com', 'accounts.google.com'], MINUTE = 60000;
const unb64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const b64url = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const read = part => JSON.parse(new TextDecoder().decode(unb64url(part)));

// Google 的公鑰會輪替，照它說的時間重新讀取
let keys = [], until = 0, at = 0;
async function load() {
  const res = await fetch(CERTS); if (!res.ok) throw new Error('google_unavailable');
  const age = /max-age=(\d+)/.exec(res.headers.get('Cache-Control') || '');
  keys = (await res.json()).keys || []; at = Date.now(); until = at + Math.min(1440, Math.max(5, age ? age[1] / 60 : 60)) * MINUTE;
}
async function keyFor(kid) {
  if (Date.now() > until) await load();
  let jwk = keys.find(k => k.kid === kid);
  if (!jwk && Date.now() - at > MINUTE) { await load(); jwk = keys.find(k => k.kid === kid); }      // 剛換鑰匙
  return jwk && jwk.kty === 'RSA' ? crypto.subtle.importKey('jwk', {kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true}, {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['verify']) : null;
}

// secret：後台每次產生的亂數，權杖裡的 nonce 是它的雜湊。只拿到權杖、沒有 secret 的人不能拿來登入
// 回傳 {sub, email}；sub 是 Google 給每個帳號的固定代號，email 只用來顯示。不對就回傳 null，連不到 Google 就丟出錯誤
export async function googleUser(env, credential, secret) {
  if (!env.GOOGLE_CLIENT_ID || typeof credential !== 'string' || credential.length > 5000 || typeof secret !== 'string' || !/^[\w-]{43}$/.test(secret)) return null;
  const parts = credential.split('.'); if (parts.length !== 3) return null;
  let head, body, sign; try { head = read(parts[0]); body = read(parts[1]); sign = unb64url(parts[2]); } catch { return null; }
  if (!head || head.alg !== 'RS256' || !body) return null;
  const key = await keyFor(head.kid), now = Date.now();
  if (!key || !await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sign, new TextEncoder().encode(parts[0] + '.' + parts[1]))) return null;
  const nonce = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))));
  if (!ISSUERS.includes(body.iss) || body.aud !== env.GOOGLE_CLIENT_ID || body.nonce !== nonce) return null;
  if (!(body.exp * 1000 > now) || !(body.iat * 1000 < now + 5 * MINUTE)) return null;
  if (typeof body.sub !== 'string' || !/^\w{1,255}$/.test(body.sub) || typeof body.email !== 'string' || String(body.email_verified) !== 'true') return null;
  return {sub: body.sub, email: body.email.toLowerCase().replace(/[<>\s]/g, '').slice(0, 100)};
}
