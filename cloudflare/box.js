// 加密信封：大陸連不到 workers.dev，業主在大陸時，後台改走別的主機轉送（儲存庫根目錄的 render.yaml）。
// 轉送的主機看得到經過的東西，所以整包內容先在瀏覽器用這裡的公鑰加密；它看不到帳號密碼，也改不了內容。
// 瀏覽器那一半在 admin/account.js 的 sealBox()，兩邊的格式要一致：
//   請求  [1 版本][65 瀏覽器這次用的公鑰][12 IV][密文]     密文是 JSON {path, token, body}
//   回應  [12 IV][密文]                                    密文是 JSON {status, text}
// ECDH P-256 → HKDF-SHA256 → AES-256-GCM。每個請求換一對新的鑰匙；問和答用不同的金鑰，答的 IV 每次隨機，
// 所以就算有人把同一包重送一次，也不會重複用到同一組金鑰和 IV。
const CURVE = {name: 'ECDH', namedCurve: 'P-256'}, HEAD = 1 + 65 + 12;
const bytes = s => new TextEncoder().encode(s);
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const b64url = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

// 登入中繼自己的一對鑰匙：私鑰只存在 Durable Object，公鑰寫在 admin/login-config.js
export async function newLock() {
  const pair = await crypto.subtle.generateKey(CURVE, true, ['deriveBits']);
  return {jwk: await crypto.subtle.exportKey('jwk', pair.privateKey), pub: b64url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)))};
}
export const loadLock = async ({jwk, pub}) => ({pub, raw: unb64url(pub), key: await crypto.subtle.importKey('jwk', jwk, CURVE, false, ['deriveBits'])});

// 打不開（不是用這把公鑰加密的、內容被動過）會丟出錯誤
export async function openBox(u8, lock) {
  if (u8.length < HEAD + 16 || u8[0] !== 1) throw new Error('bad_box');
  const theirs = u8.slice(1, 66), iv = u8.slice(66, HEAD);
  const secret = await crypto.subtle.deriveBits({name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, CURVE, false, [])}, lock.key, 256);
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']), salt = join(theirs, lock.raw);
  const key = (use, can) => crypto.subtle.deriveKey({name: 'HKDF', hash: 'SHA-256', salt, info: bytes('duras-box-1 ' + use)}, base, {name: 'AES-GCM', length: 256}, false, [can]);
  const message = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv}, await key('ask', 'decrypt'), u8.subarray(HEAD))));
  const answer = await key('answer', 'encrypt');
  return {
    message, id: b64url(theirs),
    async reply(text) { const fresh = crypto.getRandomValues(new Uint8Array(12)); return join(fresh, new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv: fresh}, answer, bytes(text)))); }
  };
}
