// 活照片：讓首頁與內頁橫幅的照片動起來。豆子一直傾瀉、熱氣往上飄、枝葉輕輕搖、光線裡有塵埃。
// 畫面仍然是原本的照片，疊在同一個位置；不支援 WebGL2、偏好減少動態效果或省流量時，就顯示原本的照片。
// 每張照片哪裡會動，記在 shared/living/ 的小圖：紅、綠是流動的方向與快慢（128 是不動），藍是搖晃的幅度。
(() => {
'use strict';
const root = new URL('.', document.currentScript.src), still = matchMedia('(prefers-reduced-motion: reduce)');
if (still.matches || (navigator.connection && navigator.connection.saveData)) return;
/* sun：光從哪裡來（照片寬高的比例，可以在畫面外）；rays：光束強度；flow：流動的距離與快慢；sway：搖晃的像素、快慢、細碎程度；dust：塵埃聚集的位置與範圍 */
// 新產地照片只使用環境光和微塵，維持豆子、手部與建築的原貌。
const field = (sun, dust, rays) => ({
  size: [1942, 809], sun, dust, rays, tint: [1, .84, .59], flow: [0, 0], sway: [0, 0, 0]
});
const PHOTOS = {
  'estate.webp': field([.88, .03], [.70, .38, .24], .21),
  'sorting.webp': field([.45, -.44], [.42, .32, .25], .11),
  'patio.webp': field([.96, -.05], [.71, .43, .28], .18),
  'lot.webp': field([.72, -.34], [.51, .27, .22], .14),
  'roast.webp':    {size: [1942, 809], map: 'roast', plate: [1024, 366, 577, 293], sun: [.30, -.75], rays: .30, tint: [1, .80, .56], flow: [92, .085], sway: [1.7, 1.5, 26], dust: [.52, .36, .30], pour: true},
  'highland.webp': {size: [1926, 817], map: 'highland', sun: [.60, -.55], rays: .34, tint: [1, .76, .46], flow: [64, .075], sway: [4.6, .55, 4], dust: [.46, .50, .30]},
  'cherries.webp': {size: [1923, 818], map: 'cherries', sun: [.93, -.45], rays: .36, tint: [1, .80, .50], flow: [0, .05], sway: [7.5, .42, 3], dust: [.52, .42, .36]},
  'brew.webp':     {size: [1881, 836], map: 'brew', sun: [1.22, .02], rays: .34, tint: [1, .72, .42], flow: [70, .10], sway: [2.0, 1.1, 22], dust: [.60, .42, .32]},
  'cup.webp':      {size: [1923, 818], map: 'cup', sun: [.86, -.50], rays: .32, tint: [1, .76, .48], flow: [70, .075], sway: [4.4, .5, 4], dust: [.56, .40, .32]}
};
// 首頁的照片是 <img>，內頁橫幅的照片是 CSS 背景（漸層疊在照片上）
const banner = el => el.tagName !== 'IMG', behind = el => getComputedStyle(el).backgroundImage, address = el => banner(el) ? (/url\("?([^")]+)"?\)\s*$/.exec(behind(el)) || [])[1] || '' : el.currentSrc || el.src;
const file = el => address(el).split('/').pop(), known = el => PHOTOS[file(el)];
const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uP, uM, uC, uN; uniform vec4 uImg, uBox, uPlate; uniform vec2 uR, uSize, uSun; uniform float uT, uD, uA, uRays, uLod; uniform vec3 uTint, uSway, uDust; uniform vec2 uFlow;
vec4 noise(vec2 p) { return textureLod(uN, p, 0.); }
`;
const QUAD = `#version 300 es
in vec3 a; void main() { gl_Position = vec4(a.xy, 0., 1.); }`;
const RAYS = `float rays(vec2 px) { vec2 d = (px - uSun) / uImg.w; float an = atan(d.x, d.y), n = noise(vec2(an * .62 + uT * .0045, uT * .006)).r * .62 + noise(vec2(an * 1.7 - uT * .007, .37 + uT * .004)).g * .5; float s = smoothstep(.44, .98, n); return s * s * 1.5 * smoothstep(2.0, .5, length(d)); }`;
const SHADERS = {
  photo: [QUAD, COMMON + `out vec4 o;
vec3 shot(vec2 uv) { vec3 c = textureLod(uP, uv, uLod).rgb; if (uPlate.z > 0.) { vec2 q = (uv * uSize - uPlate.xy) / uPlate.zw; if (q.x > 0. && q.y > 0. && q.x < 1. && q.y < 1.) { vec4 k = textureLod(uC, q, 0.); c = mix(c, k.rgb, k.a); } } return c; }
void main() { vec2 px = vec2(gl_FragCoord.x, uR.y - gl_FragCoord.y) / uD, b = (px - uBox.xy) / uBox.zw; if (b.x < 0. || b.y < 0. || b.x > 1. || b.y > 1.) discard;
  vec2 uv = (px - uImg.xy) / uImg.zw;
  if (uFlow.x == 0. && uSway.x == 0.) { o = vec4(shot(uv), 1.) * uA; return; }
  vec3 m = textureLod(uM, uv, 0.).rgb; vec2 f = (m.rg * 255. - 128.) / 127.; vec2 q = uv * uSize / uSize.y;
  vec4 w = noise(q * uSway.z * .05 + vec2(uT * uSway.y * .020, uT * uSway.y * .013)); uv += (w.rg - .5) * 2. * smoothstep(.02, 1., m.b) * uSway.x * 2. / uSize;      // 搖晃
  vec3 c; float v = dot(f, f);
  if (v > .0009) { vec4 k = noise(q * .55 + vec2(0., -uT * .012)); vec2 g = (f + (k.rg - .5) * length(f) * .9) * uFlow.x / uSize; float ph = uT * uFlow.y + k.b * 1.6, s = fract(ph), r = fract(ph + .5); c = mix(shot(uv - g * (s - .5)), shot(uv - g * (r - .5)), abs(2. * s - 1.)); }      // 流動：兩張錯開的畫面輪流淡入
  else c = shot(uv);
  o = vec4(c, 1.) * uA; }`],
  // 光束與熱氣，疊在最上面
  veil: [QUAD, COMMON + RAYS + `uniform float uPour; out vec4 o; void main() { vec2 px = vec2(gl_FragCoord.x, uR.y - gl_FragCoord.y) / uD, b = (px - uBox.xy) / uBox.zw; if (b.x < 0. || b.y < 0. || b.x > 1. || b.y > 1.) discard;
  vec2 uv = (px - uImg.xy) / uImg.zw, q = uv * uSize / uSize.y; float air = .45 + 1.0 * noise(q * .30 + vec2(uT * .005, -uT * .008)).b * (.5 + noise(q * .85 - vec2(uT * .009, uT * .006)).r); vec3 c = uTint * rays(px) * air * uRays;
  if (uPour > .5) { vec2 s = (uv * uSize - vec2(1215., 560.)) / vec2(250., 270.); float env = exp(-dot(s, s) * 1.5); vec4 k = noise(q * vec2(.95, .62) + vec2(0., uT * .030)); float d = smoothstep(.42, .95, noise(q * vec2(1.7, 1.1) + (k.rg - .5) * .5 + vec2(0., uT * .052)).b * .62 + k.a * .48); c += vec3(.40, .29, .20) * d * env; }
  o = vec4(c * uA, 0.); }`],
  dust: [COMMON + RAYS + `in vec3 a; out vec3 c; void main() { float s = fract(a.x * 17.3 + a.z * 5.1); vec2 q = uDust.xy + (a.xy - .5) * 2. * uDust.z * vec2(uSize.y / uSize.x * 1.9, 1.25); q.y = uDust.y + (fract(a.y - uT * (.006 + .010 * s)) - .5) * 2.5 * uDust.z; q.x += .012 * sin(uT * (.15 + .2 * s) + a.z * 20.);
  vec2 px = uImg.xy + q * uImg.zw, b = (px - uBox.xy) / uBox.zw; float big = step(.90, a.z), fade = smoothstep(0., .18, fract(a.y - uT * (.006 + .010 * s))) * smoothstep(1., .8, fract(a.y - uT * (.006 + .010 * s))); c = uTint * (.22 + 1.3 * rays(px)) * (.55 + .45 * sin(uT * (.7 + s) + a.x * 30.)) * fade * mix(.85, .20, big) * uA; if (b.x < 0. || b.y < 0. || b.x > 1. || b.y > 1.) c = vec3(0.);
  gl_Position = vec4(px.x * uD / uR.x * 2. - 1., 1. - px.y * uD / uR.y * 2., 0., 1.); gl_PointSize = uD * mix(1.1 + 2.0 * s, 6. + 9. * s, big); }`, `#version 300 es
precision highp float; in vec3 c; out vec4 o; void main() { float d = length(gl_PointCoord - .5); o = vec4(c * smoothstep(.5, .12, d), 0.); }`],
  // 落下的咖啡豆：每一顆都是立體的，會翻滾，光從左上方來
  beans: [COMMON + `in vec3 a; in vec4 b; in vec4 c; out vec2 p; out mat3 K; out vec4 k; void main() { float s = fract(b.x + uT * (.34 + .10 * b.y)), n = floor(b.x + uT * (.34 + .10 * b.y)); vec4 z = fract(c + n * vec4(.381, .617, .271, .749)); float x0 = 1258. + 300. * z.x, lip = 392. - 34. * pow(abs(z.x * 2. - 1.02), 2.4), y1 = 664. + 38. * z.y + 14. * b.y, left = (1. - z.x);
  vec2 at = vec2(x0 - s * (16. + 60. * left * z.z + 178. * pow(z.z, 3.) * left) + 8. * z.w * s, lip - 7. + (y1 - lip) * (.20 * s + .80 * s * s)); float far = b.z, size = (12.6 + 4.2 * (1. - far)); k = vec4(smoothstep(0., .07, s) * smoothstep(1., .955, s), far, smoothstep(1330., 1110., at.x) * .30 + far * .10, z.w);
  vec3 ax = normalize(z.xyz - .5 + vec3(.001)); float t = (z.w - .5) * 6.3 + s * (1.4 + 2.4 * z.y) * (z.z > .5 ? 1. : -1.), C = cos(t), S = sin(t), D = 1. - C; mat3 turn = mat3(C + ax.x * ax.x * D, ax.y * ax.x * D + ax.z * S, ax.z * ax.x * D - ax.y * S, ax.x * ax.y * D - ax.z * S, C + ax.y * ax.y * D, ax.z * ax.y * D + ax.x * S, ax.x * ax.z * D + ax.y * S, ax.y * ax.z * D - ax.x * S, C + ax.z * ax.z * D);
  float yaw = 2.2 + (z.x - .5) * 1.7; mat3 lay = mat3(cos(yaw), sin(yaw), 0., -sin(yaw), cos(yaw), 0., 0., 0., 1.); K = turn * lay; p = a.xy * 1.12; vec2 px = uImg.xy + (at + vec2(a.x, -a.y) * 1.12 * size) / uSize * uImg.zw, e = (px - uBox.xy) / uBox.zw; if (e.y < -.05 || e.y > 1.05) k.x = 0.; gl_Position = vec4(px.x * uD / uR.x * 2. - 1., 1. - px.y * uD / uR.y * 2., 0., 1.); }`,
  COMMON + `in vec2 p; in mat3 K; in vec4 k; out vec4 o; const vec3 A = vec3(1., .80, .40), B = vec3(1., .80, .60);
float cut(vec3 r, vec3 d, vec3 e, out float h) { r /= e; d /= e; float a = dot(d, d), b = dot(r, d), c = dot(r, r) - 1., D = b * b - a * c; h = D < 0. ? 1e3 : (-b - sqrt(D)) / a; return D; }
void main() { if (k.x <= 0.) discard; mat3 I = transpose(K); vec3 r = I * vec3(p, 3.), d = I * vec3(0., 0., -1.); float h1, h2, D1 = cut(r, d, A, h1), D2 = cut(r, d, B, h2); vec3 a = r + d * h1, b = r + d * h2, q, e; bool flat_ = D1 >= 0. && a.z >= 0.; if (flat_) { q = a; e = A; } else if (D2 >= 0. && b.z <= 0.) { q = b; e = B; } else discard;
  vec3 n = normalize(q / (e * e)); float ao = 1., lip = 0.; if (flat_) { float c = q.y - .085 * sin(q.x * 2.7), g = exp(-c * c / .0125) * smoothstep(1., .80, abs(q.x)); n = normalize(n + vec3(0., -c * 9. * g + q.y * .55 * (1. - g), 0.)); ao = 1. - .80 * exp(-c * c / .0032) * smoothstep(1., .85, abs(q.x)); lip = exp(-pow(abs(c) - .115, 2.) / .0016) * smoothstep(.95, .7, abs(q.x)); }
  n = K * n; vec3 L = normalize(vec3(-.52, .66, .54)), H = normalize(L + vec3(0., 0., 1.)); float grain = noise(q.xy * .22 + k.w).r, dif = max(0., dot(n, L)), spec = pow(max(0., dot(n, H)), 52.), wide = pow(max(0., dot(n, H)), 7.), rim = pow(1. - max(0., n.z), 2.4);
  vec3 c = mix(vec3(.082, .024, .009), vec3(.58, .265, .125), pow(dif * .94 + .04, 1.12)) * (.70 + .60 * grain) + vec3(1., .80, .64) * (wide * .21 + spec * .95) + vec3(.34, .19, .11) * rim * (.25 + .6 * max(0., n.x * .6 - n.y * .4)) + vec3(.75, .48, .32) * lip * dif * .32; c *= ao * mix(1.02, .60, k.y); c = mix(c, vec3(.36, .26, .18), k.z);
  float D = flat_ ? D1 : D2, edge = clamp(D / max(1e-4, fwidth(D)) + .5, 0., 1.), f = k.x * edge * uA; o = vec4(c * f, f); }`]
};
function grain(n = 256) {
  const data = new Uint8Array(n * n * 4); let seed = 5; const rnd = () => { seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((seed ^ seed >>> 13) >>> 0) / 4294967296; };
  for (let ch = 0; ch < 4; ch++) { const sum = new Float32Array(n * n); let amp = 1, total = 0;
    for (let cells = 8; cells <= 64; cells *= 2) { const g = Float32Array.from({length: cells * cells}, rnd), step = n / cells; total += amp;
      for (let y = 0; y < n; y++) { const fy = y / step, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), r0 = y0 * cells, r1 = (y0 + 1) % cells * cells; for (let x = 0; x < n; x++) { const fx = x / step, x0 = fx | 0, x1 = (x0 + 1) % cells, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), a = g[r0 + x0] + (g[r0 + x1] - g[r0 + x0]) * sx, b = g[r1 + x0] + (g[r1 + x1] - g[r1 + x0]) * sx; sum[y * n + x] += (a + (b - a) * sy) * amp; } } amp *= .5; }
    for (let i = 0; i < sum.length; i++) data[i * 4 + ch] = Math.max(0, Math.min(255, (sum[i] / total - .5) * 380 + 128)); }
  return data;
}

// host：畫布放在哪個區塊；photos：裡面的照片；whole：畫布蓋滿區塊（輪播），否則只蓋住那張照片
function live(host, photos, whole) {
  if (still.matches) return;
  photos = photos.filter(known); if (!photos.length) return;
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', {alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'default'}); if (!gl) return;
  canvas.setAttribute('aria-hidden', 'true'); canvas.style.cssText = 'position:absolute;pointer-events:none;opacity:0;transition:opacity .9s ease;max-width:none';
  const parallel = gl.getExtension('KHR_parallel_shader_compile'), prog = {}, pours = photos.some(i => known(i).pour);
  for (const [name, [v, f]] of Object.entries(SHADERS)) { if (name === 'beans' && !pours) continue; const p = gl.createProgram(); for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); } ['a', 'b', 'c'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); prog[name] = {p, u: {}}; }
  const attribute = (i, data, n, each) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0); if (each) gl.vertexAttribDivisor(i, 1); };
  const vao = fn => { const v = gl.createVertexArray(); gl.bindVertexArray(v); fn(); gl.bindVertexArray(null); return v; }, rnd = n => Float32Array.from({length: n}, Math.random);
  const quad = vao(() => attribute(0, new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), DUST = 74, specks = vao(() => attribute(0, rnd(DUST * 3), 3)), BEANS = 220;
  const order = [...Array(BEANS).keys()].map(i => 1 - (i + .5) / BEANS), rain = pours && vao(() => { attribute(0, new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3); attribute(1, Float32Array.from(order.flatMap(far => [Math.random(), Math.random(), far, 0])), 4, true); attribute(2, rnd(BEANS * 4), 4, true); });
  const texture = (source, repeat, mip) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); if (source instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, source); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (mip) gl.generateMipmap(gl.TEXTURE_2D); if (!repeat) for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return x; };
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const noise = texture(grain(), true), loaded = new Map(), picture = src => new Promise((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => ok(i)); i.onerror = no; i.src = src; });
  // 照片用頁面上已經載入的同一個檔案，另外只多下載很小的動態地圖
  const load = img => { if (!loaded.has(img)) { const k = known(img), entry = {k, img, ready: false}; loaded.set(img, entry); entry.wait = Promise.all([picture(address(img)), k.map ? picture(new URL(`living/${k.map}-motion.webp`, root).href) : null, k.plate ? picture(new URL(`living/${k.map}-plate.webp`, root).href) : null]).then(([p, m, c]) => { if (dead) return; entry.p = texture(p, false, true); entry.m = m ? texture(m) : noise; entry.c = c && texture(c); entry.ready = true; }); } return loaded.get(img); };
  let dead = false, alive = false, visible = true, raf = 0, last = 0, time = 20 + Math.random() * 30, scale = 1, slow = 16, frames = 0, lag = 16, drawn = false, dpr = 1, W = 0, T = 0; const hand = {x: 0, to: 0}, layers = [];
  const shade = document.createElement('i'); shade.setAttribute('aria-hidden', 'true');      // 內頁橫幅的漸層，要在活照片上面
  const pick = () => whole ? photos.find(i => i.classList.contains('current')) : photos[0];
  function measure() {
    const cloth = banner(photos[0]), h = whole || cloth ? {left: 0, top: 0, w: host.clientWidth, h: host.clientHeight} : {left: photos[0].offsetLeft, top: photos[0].offsetTop, w: photos[0].offsetWidth, h: photos[0].offsetHeight}; W = h.w; T = h.h; if (!W || !T) return;
    Object.assign(canvas.style, {zIndex: whole ? 'auto' : cloth ? -2 : getComputedStyle(photos[0]).zIndex, left: h.left + 'px', top: h.top + 'px', width: W + 'px', height: T + 'px'}); dpr = Math.min(devicePixelRatio || 1, W < 700 ? 1.75 : 1.5) * scale; const w = Math.round(W * dpr), t = Math.round(T * dpr); if (canvas.width !== w || canvas.height !== t) { canvas.width = w; canvas.height = t; }
    if (cloth) shade.style.backgroundImage = behind(host).replace(/,\s*url\([^)]*\)\s*$/, ''); for (const l of layers) place(l);
  }
  function place(l) {
    const {img, k} = l.photo, s = getComputedStyle(img), cloth = banner(img), [px, py] = (cloth ? s.backgroundPosition.split(',').pop().trim() : s.objectPosition).split(' ').map(v => /%$/.test(v) ? parseFloat(v) / 100 : .5), x = whole ? img.offsetLeft : 0, y = whole ? img.offsetTop : 0, w = cloth ? img.clientWidth : img.offsetWidth, h = cloth ? img.clientHeight : img.offsetHeight, z = Math.max(w / k.size[0], h / k.size[1]);
    const [ox, oy] = s.transformOrigin.split(' ').map(parseFloat); Object.assign(l, {rect: [x, y, w, h], full: [x + (w - k.size[0] * z) * px, y + (h - k.size[1] * z) * py, k.size[0] * z, k.size[1] * z], from: [x + ox, y + oy], zoom: 0}); follow(l);
  }
  // 照片本來就有慢慢推近的動畫（experience.css 的 camera），跟著同一個比例走
  function follow(l) {
    const v = pick() === l.photo.img ? parseFloat(getComputedStyle(l.photo.img).scale) || 1 : l.zoom || 1; if (v === l.zoom) return; l.zoom = v;
    const grow = ([x, y, w, h]) => [l.from[0] + (x - l.from[0]) * v, l.from[1] + (y - l.from[1]) * v, w * v, h * v]; l.box = grow(l.rect); l.at = grow(l.full);
  }
  function use(name, l) {
    const {p, u} = prog[name], {k} = l.photo; gl.useProgram(p); gl.uniform2f(u.uR, canvas.width, canvas.height); gl.uniform1f(u.uD, canvas.width / W); gl.uniform1f(u.uT, time); gl.uniform1f(u.uA, l.alpha); gl.uniform4f(u.uImg, ...l.at); gl.uniform4f(u.uBox, ...l.box); gl.uniform2f(u.uSize, ...k.size); gl.uniform4f(u.uPlate, ...(k.plate || [0, 0, 0, 0]));
    gl.uniform2f(u.uSun, l.at[0] + (k.sun[0] + hand.x * .16) * l.at[2], l.at[1] + k.sun[1] * l.at[3]); gl.uniform1f(u.uRays, k.rays); gl.uniform3f(u.uTint, ...k.tint); gl.uniform2f(u.uFlow, ...k.flow); gl.uniform3f(u.uSway, ...k.sway); gl.uniform3f(u.uDust, ...k.dust); gl.uniform1f(u.uPour, k.pour ? 1 : 0); gl.uniform1f(u.uLod, Math.max(0, Math.log2(k.size[0] / (l.at[2] * canvas.width / W)) - .35)); gl.uniform1i(u.uP, 0); gl.uniform1i(u.uM, 1); gl.uniform1i(u.uC, 2); gl.uniform1i(u.uN, 3);
  }
  function render() {
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND);
    for (const l of layers) { if (!l.photo.ready) continue; follow(l); const {p, m, c, k} = l.photo; [p, m, c || m, noise].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); use('photo', l); gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLES, 0, 3); if (k.pour) { use('beans', l); gl.bindVertexArray(rain); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, W < 700 ? 170 : BEANS); }
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE); use('veil', l); gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLES, 0, 3); use('dust', l); gl.bindVertexArray(specks); gl.drawArrays(gl.POINTS, 0, DUST); }
    gl.bindVertexArray(null);
  }
  function frame(at) {
    raf = 0; if (dead || !alive || !visible) return; const gap = last ? at - last : 16; last = at; lag += Math.min(50, gap);
    // 跟不上（每秒不到 26 格）就降解析度，再不行就停下來，顯示原本的照片。iPhone 省電模式固定每秒 30 格，不算跟不上
    if (drawn && gap < 250 && ++frames > 12) { slow = slow * .92 + gap * .08; if (frames > 50 && slow > 38) { if (scale > .55) { scale *= .8; frames = 0; slow = 16; measure(); lag = 99; } else if (slow > 70) { quit(); return; } } }
    drawn = lag > 12; if (!drawn) { wake(); return; }
    const dt = lag / 1000; lag = 0; time += dt; hand.x += (hand.to - hand.x) * (1 - Math.exp(-dt * 2.6)); for (const l of layers) if (l.alpha < 1) l.alpha = Math.min(1, l.alpha + dt / .7); while (layers.length > 1 && layers[1].alpha >= 1) layers.shift();
    render(); wake();
  }
  function wake() { if (!raf && alive && visible && !dead && !document.hidden) raf = requestAnimationFrame(frame); }
  function change() { if (dead) return; const img = pick(); if (!img || (layers.length && layers[layers.length - 1].photo.img === img)) return; const photo = load(img); photo.wait.then(() => { if (dead || pick() !== img) return; const l = {photo, alpha: layers.length ? 0 : 1}; layers.push(l); if (layers.length > 2) layers.shift(); place(l); if (!alive) begin(); wake(); }).catch(() => { if (!alive) quit(); }); }
  function begin() { alive = true; measure(); render(); if (banner(photos[0])) { Object.assign(host.style, {isolation: 'isolate', position: 'relative'}); shade.style.cssText += ';position:absolute;inset:0;z-index:-1;pointer-events:none;opacity:0;transition:opacity .9s ease'; host.prepend(canvas, shade); } else if (whole) host.append(canvas); else photos[0].after(canvas); requestAnimationFrame(() => { if (dead) return; canvas.style.opacity = shade.style.opacity = '1'; host.classList.add('is-living'); }); wake(); }
  function quit() { dead = true; canvas.remove(); shade.remove(); host.classList.remove('is-living'); const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); }
  function start() {
    if (dead || gl.isContextLost()) return;
    if (parallel && Object.values(prog).some(q => !gl.getProgramParameter(q.p, parallel.COMPLETION_STATUS_KHR))) { setTimeout(start, 40); return; }
    for (const [name, {p, u}] of Object.entries(prog)) { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error(name, gl.getProgramInfoLog(p), ...(gl.getAttachedShaders(p) || []).map(s => gl.getShaderInfoLog(s))); dead = true; return; } for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } } change();
  }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!dead) { dead = true; canvas.remove(); shade.remove(); host.classList.remove('is-living'); } });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = 0; wake(); }).observe(host); new ResizeObserver(() => { if (alive && !dead) { measure(); render(); wake(); } }).observe(host);      // 改變大小會清空畫布，馬上重畫才不會閃
  document.addEventListener('visibilitychange', () => { last = 0; wake(); }); still.addEventListener('change', () => { if (still.matches && !dead) quit(); }); host.parentElement.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') hand.to = e.clientX / innerWidth - .5; });
  if (whole) new MutationObserver(change).observe(host, {attributes: true, attributeFilter: ['class'], subtree: true});
  start(); const tool = {debug(v) { if (v.time !== undefined) time = v.time; for (const l of layers) l.alpha = 1; while (layers.length > 1) layers.shift(); measure(); render(); }, gap() { const l = layers[layers.length - 1]; follow(l); const a = l.photo.img.getBoundingClientRect(), b = canvas.getBoundingClientRect(); return Math.max(Math.abs(b.left + l.box[0] - a.left), Math.abs(b.top + l.box[1] - a.top), Math.abs(l.box[2] - a.width), Math.abs(l.box[3] - a.height)); }, get alive() { return alive && !dead; }, get now() { return layers.length ? file(layers[layers.length - 1].photo.img) : ''; }}; (window.DURAS_LIVING = window.DURAS_LIVING || []).push(tool);
}
const go = () => { const hero = document.querySelector('.pour-over'), scenes = document.querySelector('.cover .scenes'); if (hero) live(hero, [...hero.querySelectorAll('img.hero-photo')], false); if (scenes) live(scenes, [...scenes.querySelectorAll('img')], true); const head = document.querySelector('.page-head'); if (head) live(head, [head], false); };
// 等頁面先載入完，不拖慢第一眼看到的照片
const later = () => (window.requestIdleCallback ? requestIdleCallback(go, {timeout: 1500}) : setTimeout(go, 200));
if (document.readyState === 'complete') later(); else addEventListener('load', later, {once: true});
})();
