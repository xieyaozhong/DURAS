// 風味玻璃窗：選一支豆子，玻璃碎片飛起來，重新拼成它的窗；陽光穿過玻璃，把顏色灑在吧台和咖啡上。
// 圖樣由 flavor-glass.js 畫。這裡用 WebGL2 畫場景，不用外部套件。
// 沒有 WebGL2 時顯示平面的窗；偏好減少動態效果時只畫靜止的畫面，選豆直接換窗。捲到看不見就停。
(() => {
'use strict';
const section = document.querySelector('#flavor-window'), glass = window.DURAS_GLASS, catalog = window.DURAS_CATALOG;
if (!section || !glass || !catalog) return;
const cn = document.documentElement.lang === 'zh-Hans', t = (tw, zh) => cn ? zh : tw;
const beans = (catalog.roasted || []).filter(p => p && !p.hidden && !p.soldOut && Array.isArray(p.notes) && p.notes.length);
if (!beans.length) { section.hidden = true; return; }
const $ = s => section.querySelector(s), still = matchMedia('(prefers-reduced-motion: reduce)');
const stage = $('.glass-stage'), view = $('.glass-view'), lens = document.createElement('i'), info = $('.glass-bean'), picker = $('.glass-picker');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

lens.className = 'glass-lens'; view.append(lens);      // 窗畫在這個圓的位置（flavor-window.css 決定）；下面留給咖啡和照在吧台上的光

/* ---------- 選豆 ---------- */
let current = 0, scene = null;
const paper = (bean, size) => { const c = document.createElement('canvas'); c.width = c.height = size; const notes = glass.draw(c.getContext('2d'), size, bean); return {canvas: c, notes}; };
function describe() {
  const p = beans[current], {notes} = paper(p, 8), more = p.notes.slice(notes.length);
  info.innerHTML = `<h3${[...p.name].length > 8 ? ' class="long"' : ''}>${esc(p.name)}</h3><p class="glass-origin">${[p.origin, p.process, p.variety].filter(Boolean).map(esc).join('・')}</p>
    <ul>${notes.map(n => `<li><i style="background:${n.dot}"></i>${esc(n.text)}</li>`).join('')}${more.map(n => `<li>${esc(n)}</li>`).join('')}</ul>
    <a class="button light" href="coffee.html?bean=${encodeURIComponent(p.id)}" data-product="${esc(p.id)}"><span>${t('看<i>風味與</i>規格', '看<i>风味与</i>规格')}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></a>`;
}
function choose(i, {scroll = true} = {}) {
  if (i === current) return;
  picker.children[current].setAttribute('aria-pressed', 'false'); current = i; const b = picker.children[i]; b.setAttribute('aria-pressed', 'true');
  if (scroll) picker.scrollTo({left: b.offsetLeft - (picker.clientWidth - b.offsetWidth) / 2, behavior: still.matches ? 'auto' : 'smooth'});
  describe(); if (scene) scene.show(beans[i]); else flat();
  if (!scroll) return; const box = e => e && e.offsetHeight ? e.getBoundingClientRect() : null, head = box(document.querySelector('.header')), dock = box(document.querySelector('.mobile-dock'));      // 窗的上緣被標題列遮住時，捲到看得見整扇窗，但不能把選豆列推到底部按鈕後面
  const hidden = (head ? head.bottom : 0) + 6 - lens.getBoundingClientRect().top, spare = (dock ? dock.top : innerHeight) - b.firstChild.getBoundingClientRect().bottom - 8, up = Math.min(hidden, spare); if (up > 14) scrollBy({top: -up, behavior: still.matches ? 'auto' : 'smooth'});
}
beans.forEach((p, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', String(i === current)); b.innerHTML = `<span></span><b>${esc(p.name)}</b>`;
  b.onclick = () => choose(i); picker.append(b);
});
info.addEventListener('click', e => { const a = e.target.closest('[data-product]'); if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) e.preventDefault(); });      // app.js 會打開商品視窗
describe(); section.classList.add('ready');

// 沒有 WebGL2 時：平面的窗
function flat() { const c = paper(beans[current], 900).canvas; lens.replaceChildren(c); section.classList.add('is-flat'); }

/* ---------- 著色器 ---------- */
// 世界座標：窗的半徑是 1，圓心在 (0, H, 0)，牆在 z = 0，吧台在 y = 0，鏡頭在 z = EZ 往牆看
const H = 1.3, EY = 1.72, EZ = 5;
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uW, uN; uniform vec2 uR, uO; uniform float uF, uT, uSun; uniform vec3 uS, uCup;
const float H = ${H}, EY = ${EY}, EZ = ${EZ.toFixed(1)}; const vec3 WARM = vec3(1., .86, .66);
vec3 win(vec2 q, float l) { float r = length(q); if (r > 1.03) return vec3(0.); vec3 c = textureLod(uW, q * .5 + .5, l).rgb; return c * c * smoothstep(1.02, .975, r); }
vec3 sun(vec3 p, float l) { return win(p.xy + uS.xy * p.z - vec2(0., H), l) * WARM; }
vec4 noise(vec2 p) { return textureLod(uN, p, 0.); }
vec3 film(vec3 c) { c *= 1.08; return pow(clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.), vec3(.4545)); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
`;
const QUAD = `#version 300 es
in vec3 a; out vec2 p; void main() { p = a.xy; gl_Position = vec4(a.xy, 0., 1.); }`;
const MESH = `gl_Position = vec4((uO.x * w + uF * P.x) / uR.x * 2. - w, (uO.y * w + uF * (P.y - EY)) / uR.y * 2. - w, 1.0513 * w - .4103, w);`;
// 每一片玻璃的進度 0 → 1：從窗上離開、在空中繞一圈、落進新的窗。第一次出現時從空中開始
const FLIGHT = `uniform float uM, uIntro;
float progress(vec2 c) { float d = .5 * (atan(c.x, -c.y) / 6.2831853 + .5) + .5 * length(c), q = clamp(uM * 1.62 - .62 * d, 0., 1.); return mix(q, .5 + .5 * q, uIntro); }`;
const SHADERS = {
  // 窗現在的樣子：舊玻璃、新玻璃，或是空的（看得到外面的山）
  state: [`#version 300 es
precision highp float; in vec3 a; in vec4 b; in vec2 c; ${FLIGHT} out vec2 p; out float q; void main() { p = a.xy; q = progress(c); if (b.w < 0.) q = -1.; gl_Position = vec4(a.xy, 0., 1.); }`,
  `#version 300 es
precision highp float; in vec2 p; in float q; uniform sampler2D uA, uB; out vec4 o;
float hill(float x, float k, float s) { return sin(x * k + s) * .5 + sin(x * k * 2.3 + s * 1.7) * .25 + sin(x * k * 5.1 + s * .6) * .08; }
void main() {
  if (q < -.5) { float y = p.y; vec3 c = mix(vec3(.98, .96, .92), vec3(1., .90, .76), smoothstep(.8, -.2, y));
    for (int i = 0; i < 4; i++) { float f = float(i); c = mix(c, mix(vec3(.86, .82, .74), vec3(.34, .42, .32), f / 3.), smoothstep(.012, -.012, y + .16 + f * .19 - hill(p.x, 1.7 + f * .8, f * 2.1 + 1.) * (.13 + f * .02)) * (.72 + f * .09)); }
    o = vec4(c, 1.); return; }
  if (q > .015 && q < .985) discard;
  vec2 u = p * .5 + .5; o = vec4(q < .5 ? texture(uA, u).rgb : texture(uB, u).rgb, 1.); }`],
  // 光束：沿著視線把穿過窗的光加起來。平行光在畫面上會收在太陽的位置，所以只要沿一條線取樣
  beam: [QUAD, HEAD + `in vec2 p; out vec4 o; void main() {
  vec2 px = (p * .5 + .5) * uR; vec3 V = vec3((px - uO) / uF, -1.); vec2 A = V.xy * EZ + vec2(0., EY - H), B = vec2(0., EY - H) + uS.xy * EZ, d = B - A;
  float lo = V.y < 0. ? max(0., EZ - EY / -V.y) / EZ : 0., k = dot(d, d), h = dot(A, d), D = h * h - k * (dot(A, A) - 1.), t0 = 1., t1 = 0.;
  if (D > 0.) { D = sqrt(D); t0 = max(lo, (-h - D) / k); t1 = min(.98, (-h + D) / k); }
  vec3 L = vec3(0.); const int N = 16; float j = ign(gl_FragCoord.xy);
  if (t1 > t0) for (int i = 0; i < N; i++) { float s = mix(t0, t1, (float(i) + j) / float(N)); vec2 q = A + d * s; vec3 X = vec3(V.xy * EZ * (1. - s), EZ * s);
    float smoke = .42 + 1.25 * noise(X.xy * .13 + vec2(uT * .006, -uT * .010) + X.z * .05).r * noise(X.xy * .31 - vec2(uT * .013, uT * .004)).g * 1.6;
    L += win(q, 3.) * smoke * smoothstep(0., .10, s) * (1.1 - s); }
  L *= max(0., t1 - t0) / float(N) * WARM * uSun; float m = max(L.r, max(L.g, L.b)) + 1e-4; float low = min(L.r, min(L.g, L.b)); L = max(vec3(0.), mix(vec3(m), L, mix(1.7, 1.15, smoothstep(.12, .5, m) * smoothstep(.3, .62, low / m))));
  o = vec4(sqrt(clamp(L * 3.1, 0., 1.)), 1.); }`],
  // 牆、窗、吧台
  room: [QUAD, HEAD + `in vec2 p; out vec4 o;
float cupShade(vec3 P) { float s = 1.; for (int i = 0; i < 5; i++) { float y = .03 + float(i) * .085, r = i == 0 ? .40 : .165 + float(i) * .026; vec2 q = P.xz + vec2(uS.x, -1.) * (y / uS.y) - uCup.xz; s *= smoothstep(-.035, .05 + y * .06, length(q) - r); } return s; }
void main() {
  vec2 px = (p * .5 + .5) * uR; vec3 V = vec3((px - uO) / uF, -1.), n; vec3 av = textureLod(uW, vec2(.5), 9.).rgb; av = av * av * WARM * uSun; float z = V.y < 0. ? EZ - EY / -V.y : -1.; vec3 c;
  vec3 dir = normalize(V), S = normalize(uS); float face = max(0., dot(dir, S));
  if (z <= 0.) { vec2 q = V.xy * EZ + vec2(0., EY - H); float r = length(q), an = atan(q.y, q.x);
    vec4 k = noise(q * .21), f = noise(q * 1.13 + 3.1); float glow = 1. / (1. + 1.5 * r * r);
    vec3 wall = vec3(.115, .078, .058) * (.62 + .55 * k.r + .25 * f.g); wall *= .85 + .3 * smoothstep(.45, .7, noise(q * .07 + .3).b);
    c = wall * (av * (2.1 * glow + .55 * exp(-max(0., r - 1.1) * 2.4)) + vec3(.030, .026, .024));
    c += av * .42 * exp(-max(0., r - 1.) * 3.2);
    c *= mix(1., .35, smoothstep(1.24, 1.13, r));                                                           // 窗框旁的暗處
    if (r < 1.165) { float u = (r - 1.082) / .082, e = clamp(u, -1., 1.); vec3 m = normalize(vec3(q / r * e, sqrt(max(.02, 1. - e * e))));   // 木框與銅圈
      float light = .16 + .62 * pow(max(0., dot(m, normalize(vec3(-.5, .72, .5)))), 2.) + .5 * pow(max(0., dot(m, normalize(vec3(-.35, -.75, .45)))), 5.); light *= .75 + .5 * smoothstep(.02, .0, abs(r - 1.112)); float g2 = noise(vec2(an * .9, r * 1.6)).r;
      vec3 wood = mix(vec3(.17, .070, .032), vec3(.36, .17, .076), g2) * light * (av * 3.4 + .30), brass = vec3(.86, .58, .27) * (light * 1.6 + .10) * (av * 3.0 + .22);
      vec3 fr = mix(wood, brass, smoothstep(1.035, 1.030, r)); fr += av * .5 * smoothstep(1.05, 1., r) * max(0., -q.y / r) ; c = mix(c, fr, smoothstep(1.165, 1.158, r)); }
    if (r < 1.006) { vec2 u = q + (noise(q * .9).rg - .5) * .006; vec4 s = noise(vec2(q.x * .9 + .2, q.y * .22)), h = noise(q * 2.3);
      vec2 hot = q - vec2(uS.x * .55, .30); float fwd = .74 + .95 * exp(-dot(hot, hot) * 1.15); vec4 h2 = noise(q * 5.7); vec3 g = texture(uW, u * .5 + .5).rgb; g *= g; vec3 b1 = textureLod(uW, u * .5 + .5, 3.2).rgb, b2 = textureLod(uW, u * .5 + .5, 5.).rgb;
      g *= (.60 + .52 * s.r + .26 * h.g + .16 * h2.r) * fwd * (1. + .3 * smoothstep(.70, .80, h2.b)); g += b1 * b1 * .20 * fwd + b2 * b2 * .14; g *= WARM * uSun * 1.75;
      c = mix(c, g, smoothstep(1.004, .996, r)); }
  } else { vec3 P = vec3(V.xy * (EZ - z), z); P.y = 0.; float id = floor(P.z / .74 + .22), seam = abs(fract(P.z / .74 + .22) - .5) * .74; seam = .37 - seam;
    vec4 a1 = noise(vec2(P.x * .055 + id * .31, P.z * .62)), a2 = noise(vec2(P.x * .21 + id * .7, P.z * 3.1)); float grain = a1.r * .65 + a2.g * .45, ring = sin((P.z * 9. + a1.b * 9. + P.x * .25 + id * 3.)) * .5 + .5;
    vec3 al = mix(vec3(.085, .033, .015), vec3(.42, .20, .092), clamp(grain * .9 + ring * .16 - .12, 0., 1.)); al *= .35 + .65 * smoothstep(0., .012, seam); al *= .86 + .2 * a2.b;
    float shade = cupShade(P), foot = length((P.xz - uCup.xz)); float ao = smoothstep(.30, .56, foot) * .75 + .25;
    vec3 W = vec3(0., H, 0.) - P; float w2 = dot(W, W); W /= sqrt(w2); float amb = (.25 + .75 * max(0., -W.z)) * (W.y * .8 + .2) / (.6 + w2) * ao;
    vec3 L = sun(P, 1.2 + P.z * 1.05) * shade; float m = max(L.r, max(L.g, L.b)); L = mix(vec3(m), L, 1.12);
    c = al * (av * amb * 5.2 + L * uSun * S.y * 5.4 + vec3(.022, .018, .016));
    vec3 R = vec3(V.x, -V.y, -1.); vec2 rq = P.xy + R.xy * P.z - vec2(0., H) + (vec2(a1.g, a1.b) - .5) * vec2(.03, .05) * P.z; float F = .05 + .95 * pow(1. - max(0., -dir.y), 5.);
    vec3 re = win(rq * .99, 3. + P.z * .9) * WARM * uSun; float cupBlock = smoothstep(.22, .34, abs(P.x - uCup.x)) ; float beyond = step(P.z, uCup.z);
    c += re * F * (.55 + .6 * a1.r) * 1.7 * ao * mix(cupBlock, 1., beyond);
    c *= smoothstep(0., .10, P.z) * .45 + .55; }
  float gr = ign(gl_FragCoord.xy); o = vec4(film(c) + (gr - .5) / 160., 1.); }`],
  // 杯子、盤子、咖啡
  cup: [HEAD + `in vec3 a; in vec4 b; out vec3 P; out vec3 N; out float m; void main() { P = a + uCup; N = b.xyz; m = b.w; float w = EZ - P.z; ${MESH} }`, HEAD + `in vec3 P; in vec3 N; in float m; out vec4 o; void main() {
  vec3 V = normalize(P - vec3(0., EY, EZ)), n = normalize(N), S = normalize(uS); if (m > .5 && dot(n, V) > 0.) n = -n; vec3 av = textureLod(uW, vec2(.5), 9.).rgb; av = av * av * WARM * uSun; vec3 q = P - uCup; float r = length(q.xz), an = atan(q.z, q.x); vec3 c;
  vec3 W = vec3(0., H, 0.) - P; float w2 = dot(W, W); W /= sqrt(w2);
  if (m > 1.5) {                                                                                             // 咖啡：映出整扇窗
    float w = noise(q.xz * 1.6 + uT * .012).r - .5, w3 = noise(q.zx * 1.1 - uT * .009).g - .5; vec3 k = normalize(vec3(w * .05, 1., w3 * .05)); vec3 R = reflect(V, k); float d = P.z / -R.z; vec2 u = P.xy + R.xy * d - vec2(0., H); float F = .10 + .9 * pow(1. - max(0., -dot(V, k)), 4.);
    c = vec3(.030, .011, .005) * (av * 3. + .1) + win(u, 1.4) * WARM * uSun * F * 1.9; vec3 L = sun(P, 2.6); c += vec3(.10, .038, .014) * L * uSun * 2.2;
    float edge = smoothstep(.196, .232, r); vec4 f = noise(q.xz * 5.); float foam = edge * (.55 + .6 * f.r) * smoothstep(.25, .6, f.g + edge * .4); c = mix(c, vec3(.50, .27, .11) * (av * 1.9 + L * uSun * 2.4 + .02), foam * .8); }
  else { float shell = step(.5, m); vec2 g = shell > .5 ? q.xz : vec2(an * .24, q.y); vec4 s1 = noise(g * 1.3 + shell * .37), s2 = noise(g * 4.6 + .2), s3 = noise(g * 7.3); vec3 al = vec3(.82, .71, .54) * (.82 + .26 * s1.r);
    float dots = smoothstep(.79, .85, s2.b) * .75 + smoothstep(.80, .86, s3.g) * .6; al = mix(al, vec3(.27, .14, .065), clamp(dots, 0., .85)); float rim = shell > .5 ? smoothstep(.372, .392, r) : smoothstep(.345, .368, q.y); al = mix(al, vec3(.33, .16, .07), rim * .8);
    float inside = shell < .5 && dot(n.xz, q.xz) < 0. ? 1. : 0.; vec3 L = sun(P, 2.1) * max(0., dot(n, S)); if (inside > .5) L *= smoothstep(-.12, .10, dot(q.xz, vec2(uS.x, -1.)) * -1. + (q.y - .30) * 1.4);
    if (shell > .5) { float sh = 1.; for (int i = 1; i < 5; i++) { float y = float(i) * .085, rr = .15 + float(i) * .027; sh *= smoothstep(-.02, .05, length(q.xz + vec2(uS.x, -1.) * (max(0., y - q.y) / uS.y)) - rr); } L *= sh; }
    float amb = max(0., dot(n, W) * .6 + .4) / (.7 + w2) * (inside > .5 ? .6 : 1.); if (shell > .5) amb *= smoothstep(.10, .30, r) * .7 + .3;
    c = al * (av * amb * 4.6 + L * uSun * 4.3 + vec3(.028, .022, .018) + vec3(.115, .088, .062) * pow(max(0., dot(n, normalize(vec3(-.62, .42, .66))) * .75 + .25), 1.6) + vec3(.10, .045, .02) * av * max(0., -n.y) * 2.);
    c += vec3(.10, .085, .065) * pow(max(0., dot(reflect(V, n), normalize(vec3(-.55, .62, .56)))), 26.) * (shell > .5 ? .3 : 1.);
    vec3 R = reflect(V, n); if (R.z < 0.) { float d = P.z / -R.z; vec2 u = P.xy + R.xy * d - vec2(0., H); float F = .035 + .8 * pow(1. - max(0., -dot(V, n)), 5.); c += win(u, 3.6) * WARM * uSun * F * 2.4; }
    c += av * pow(max(0., dot(R, W)), 30.) * .5; }
  o = vec4(film(c), 1.); }`],
  // 飛在空中的玻璃片
  shard: [HEAD + FLIGHT + `in vec3 a; in vec4 b; in vec2 c; out vec3 P; out vec3 N; out vec3 G; out float side;
vec3 turn(vec3 v, vec3 k, float t) { float C = cos(t), D = sin(t); return v * C + cross(k, v) * D + k * dot(k, v) * (1. - C); }
void main() { float q = progress(c), s = b.w; G = vec3(a.xy, q); side = 1. - abs(b.z); if (s < 0. || q < .012 || q > .988) { gl_Position = vec4(9.); P = N = vec3(0.); return; }
  vec3 z = fract(s * vec3(17.13, 91.7, 43.3)), k = normalize(z - .5 + vec3(.02, .3, .01)); float w = smoothstep(0., .47, q) * smoothstep(1., .53, q), e = smoothstep(0., 1., q);
  float th = atan(c.y, c.x) + e * (5.2 - 1.9 * z.x) + uIntro * uT * .10 * (1. - smoothstep(.5, .7, q)), R = .75 + 1.55 * sqrt(z.x); vec3 O = vec3(R * cos(th) * .95, H + .25 + (z.y - .5) * 1.9 + .22 * sin(th * 2. + z.z * 6.), 1.35 + R * .55 * sin(th)); O.y = max(O.y, .34);
  float t = 6.2831853 * floor(1. + z.z * 2.999) * e + uIntro * uT * .35 * (1. - smoothstep(.5, .72, q)) * (z.y - .5); P = mix(vec3(c.x, H + c.y, .02), O, w) + turn(vec3(a.xy - c, a.z), k, t) * (1. + .35 * w); N = turn(b.xyz, k, t); float w1 = EZ - P.z; { float w = w1; ${MESH} } }`,
  HEAD + `in vec3 P; in vec3 N; in vec3 G; in float side; uniform sampler2D uA, uB; out vec4 o; void main() { vec3 V = normalize(P - vec3(0., EY, EZ)), n = normalize(N), S = normalize(uS); if (dot(n, V) > 0.) n = -n; vec2 u = G.xy * .5 + .5; vec3 g = G.z < .5 ? texture(uA, u).rgb : texture(uB, u).rgb; g *= g;
  vec3 L = sun(P, 4.); float lit = clamp(max(L.r, max(L.g, L.b)) * 1.3, 0., 1.), tr = abs(dot(n, S)); vec3 R = reflect(V, n); float d = R.z < 0. ? P.z / -R.z : 9.; vec2 ru = P.xy + R.xy * d - vec2(0., H); float re = R.z < 0. ? smoothstep(1.5, .5, length(ru)) : 0.;
  vec3 c = g * (.52 + .9 * pow(max(0., dot(V, S)), 3.) + 3.4 * tr * lit) * uSun * WARM + vec3(1., .9, .74) * (pow(max(0., dot(R, S)), 18.) * 2.2 + re * .16 * (.3 + .7 * pow(1. - max(0., -dot(V, n)), 3.)) + pow(max(0., dot(R, normalize(vec3(-.5, .7, .6)))), 40.) * .35) + vec3(.012, .010, .010);
  if (side > .5) c = mix(g, vec3(.62, .80, .68), .62) * (.30 + 1.5 * lit + .5 * re) * uSun + vec3(1., .95, .84) * pow(max(0., dot(R, S)), 9.) * 1.4;
  float near = smoothstep(.0, .14, G.z) * smoothstep(1., .86, G.z); c = mix(g * 1.5 * uSun * WARM, c, near); o = vec4(film(c), 1.); }`],
  // 熱氣
  steam: [HEAD + `in vec3 a; out vec2 u; out vec3 P; void main() { u = a.xy; P = uCup + vec3(a.x * .46, .33 + a.y * 1.35, .0); float w = EZ - P.z; ${MESH} }`, HEAD + `in vec2 u; in vec3 P; out vec4 o; void main() {
  float y = u.y, sway = (noise(vec2(.13, y * .20 - uT * .018)).r - .5) * 1.3 * y, x = (u.x + sway) / (.30 + .62 * y); vec2 q = vec2(x * .105, y * .25 - uT * .038), w = (noise(q).rg - .5) * .40;
  float n1 = noise(q * vec2(1.3, 1.) + w).b, n2 = noise(q * vec2(2.1, 1.4) - w + .3).g, silk = pow(1. - abs(n1 - .5) * 2., 6.) * .62 + pow(1. - abs(n2 - .5) * 2., 8.) * .5;      // 細絲
  float d = silk * exp(-x * x * 2.6) * smoothstep(0., .13, y) * smoothstep(1., .16, y); vec3 av = textureLod(uW, vec2(.5), 9.).rgb; vec3 L = sun(P, 5.2) * 2.3 + av * av * WARM * .42; o = vec4(sqrt(clamp(L * uSun * d * .52, 0., 1.)), 1.); }`],
  // 光裡的塵埃
  dust: [HEAD + `in vec3 a; uniform float uPx; out vec3 c; void main() { vec3 P = a; float s = fract(a.x * 7.31 + a.z * 3.7); P.y = mod(a.y + uT * .022 * (.35 + s), 2.9); P.x += sin(uT * .19 + a.z * 5.) * .10; P.z = mod(a.z + uT * .010, 3.1) + .1; c = sun(P, 3.) * uSun * (.6 + .7 * s) * (.65 + .35 * sin(uT * (.6 + s) + a.x * 9.)); float w = EZ - P.z; ${MESH} gl_PointSize = clamp(uPx * (.6 + 1.1 * fract(a.z * 9.7)) / w, 1., 9.); if (c.r + c.g + c.b < .03) gl_Position = vec4(9.); }`,
  `#version 300 es
precision highp float; in vec3 c; out vec4 o; void main() { float d = length(gl_PointCoord - .5); o = vec4(sqrt(clamp(c * 1.5, 0., 1.)) * smoothstep(.5, .05, d), 1.); }`],
  lay: [QUAD, `#version 300 es
precision highp float; in vec2 p; uniform sampler2D uL; out vec4 o; void main() { vec2 u = p * .5 + .5, e = 1. / vec2(textureSize(uL, 0)); vec3 c = vec3(0.); for (int i = 0; i < 9; i++) { vec2 d = vec2(float(i % 3) - 1., float(i / 3) - 1.); vec3 k = texture(uL, u + d * e).rgb; c += k * k * (d.x == 0. ? 1. : .6) * (d.y == 0. ? 1. : .6); } c /= 4.84; float m = max(c.r, max(c.g, c.b)) + 1e-4; o = vec4(pow(c / m * (1. - exp(-m * 1.05)), vec3(.4545)) * .80, 1.); }`]
};

/* ---------- 形狀 ---------- */
// 窗切成大小不一的碎片：以錯開的點為中心，切出每一片的多邊形，再加一點厚度
function shards() {
  let seed = 7; const rnd = () => { seed = seed + 0x6d2b79f5 | 0; let v = Math.imul(seed ^ seed >>> 15, 1 | seed); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) / 4294967296; };
  const sites = [[0, 0]], out = []; for (let k = 1; k <= 7; k++) { const n = 5 + k * 5; for (let i = 0; i < n; i++) { const a = (i + .5 * (k % 2) + (rnd() - .5) * .7) / n * 6.28318, r = (k - .15 + (rnd() - .5) * .55) / 7.1; sites.push([r * Math.cos(a), r * Math.sin(a)]); } }
  const edge = Array.from({length: 72}, (_, i) => [1.004 * Math.cos(i / 72 * 6.28318), 1.004 * Math.sin(i / 72 * 6.28318)]);
  const put = (p, n, s, c) => out.push(...p, ...n, s, ...c), T = .0085;
  sites.forEach((s, i) => {
    let poly = edge;
    for (let j = 0; j < sites.length && poly.length; j++) { if (j === i) continue; const o = sites[j], nx = o[0] - s[0], ny = o[1] - s[1], m = (o[0] * o[0] + o[1] * o[1] - s[0] * s[0] - s[1] * s[1]) / 2, next = [];
      for (let k = 0; k < poly.length; k++) { const p = poly[k], q = poly[(k + 1) % poly.length], a = p[0] * nx + p[1] * ny - m, b = q[0] * nx + q[1] * ny - m; if (a <= 0) next.push(p); if (a < 0 && b > 0 || a > 0 && b < 0) { const v = a / (a - b); next.push([p[0] + (q[0] - p[0]) * v, p[1] + (q[1] - p[1]) * v]); } } poly = next; }
    if (poly.length < 3) return; const c = poly.reduce((a, p) => [a[0] + p[0] / poly.length, a[1] + p[1] / poly.length], [0, 0]), id = (i + .5) / sites.length;
    for (let k = 0; k < poly.length; k++) { const p = poly[k], q = poly[(k + 1) % poly.length]; put([...c, T], [0, 0, 1], id, c); put([...p, T], [0, 0, 1], id, c); put([...q, T], [0, 0, 1], id, c); put([...c, -T], [0, 0, -1], id, c); put([...q, -T], [0, 0, -1], id, c); put([...p, -T], [0, 0, -1], id, c);
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, n = [(q[1] - p[1]) / l, (p[0] - q[0]) / l, 0]; for (const v of [[...p, T], [...p, -T], [...q, -T], [...p, T], [...q, -T], [...q, T]]) put(v, n, id, c); }
  });
  return new Float32Array(out);
}
// 杯子、盤子是一條輪廓線轉一圈；把手是一段彎管
function crockery() {
  const out = [], SEG = 56, put = (p, n, m) => out.push(...p, ...n, m);
  const lathe = (pts, m) => { const N = pts.map((_, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < SEG; j++) { const v = (k, s) => { const a = s / SEG * 6.283185, c = Math.cos(a), d = Math.sin(a); return [[pts[k][0] * c, pts[k][1], pts[k][0] * d], [N[k][0] * c, N[k][1], N[k][0] * d], m]; }; for (const [k, s] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) put(...v(k, s)); } };
  const smooth = pts => { const r = []; for (let i = 0; i < pts.length - 1; i++) { const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]]; for (let k = 0; k < 4; k++) { const u = k / 4; r.push([0, 1].map(x => .5 * (2 * b[x] + (c[x] - a[x]) * u + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * u * u + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * u * u * u))); } } r.push(pts[pts.length - 1]); return r; };
  lathe(smooth([[.115, .040], [.135, .046], [.178, .072], [.216, .125], [.238, .195], [.248, .270], [.254, .335], [.256, .362]]), 0); lathe(smooth([[.256, .362], [.251, .370], [.243, .371], [.237, .364]]), 0); lathe([[.237, .364], [.234, .33], [.230, .30]], 0);
  lathe(smooth([[.0, .014], [.12, .014], [.20, .018], [.29, .036], [.365, .060], [.398, .072]]).map(p => p).reverse(), 1); lathe(smooth([[.398, .072], [.404, .066], [.398, .058], [.34, .034], [.24, .004]]), 1);
  for (let j = 0; j < SEG; j++) { const a = j / SEG * 6.283185, b = (j + 1) / SEG * 6.283185; put([0, .312, 0], [0, 1, 0], 2); put([.236 * Math.cos(b), .312, .236 * Math.sin(b)], [0, 1, 0], 2); put([.236 * Math.cos(a), .312, .236 * Math.sin(a)], [0, 1, 0], 2); }
  const path = u => { const a = -1.32 + u * 2.72; return [.262 + .098 * Math.cos(a) - .012, .212 + .098 * Math.sin(a)]; }, yaw = .42, cy = Math.cos(yaw), sy = Math.sin(yaw), M = 16, K = 10;
  const ring = (i, k) => { const u = i / M, [x, y] = path(u), [x2, y2] = path(u + .01), l = Math.hypot(x2 - x, y2 - y), tx = (x2 - x) / l, ty = (y2 - y) / l, a = k / K * 6.283185, w = .021 * (1 + .3 * Math.abs(2 * u - 1)), nx = ty * Math.cos(a), ny = -tx * Math.cos(a), nz = Math.sin(a); const p = [x + nx * w, y + ny * w, nz * w * 1.35]; return [[p[0] * cy - p[2] * sy, p[1], p[0] * sy + p[2] * cy], [nx * cy - nz * sy, ny, nx * sy + nz * cy], 0]; };
  for (let i = 0; i < M; i++) for (let k = 0; k < K; k++) for (const [a, b] of [[i, k], [i + 1, k], [i + 1, k + 1], [i, k], [i + 1, k + 1], [i, k + 1]]) put(...ring(a, b));
  return new Float32Array(out);
}
// 可以無縫重複的雜訊，做木紋、牆面、煙霧用
function grainTexture(n = 256) {
  const data = new Uint8Array(n * n * 4); let seed = 11; const rnd = () => { seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((seed ^ seed >>> 13) >>> 0) / 4294967296; };
  for (let ch = 0; ch < 4; ch++) { const sum = new Float32Array(n * n); let amp = 1, total = 0;
    for (let cells = 8; cells <= 128; cells *= 2) { const g = Float32Array.from({length: cells * cells}, rnd), step = n / cells; total += amp;
      for (let y = 0; y < n; y++) { const fy = y / step, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), r0 = y0 * cells, r1 = (y0 + 1) % cells * cells; for (let x = 0; x < n; x++) { const fx = x / step, x0 = fx | 0, x1 = (x0 + 1) % cells, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), a = g[r0 + x0] + (g[r0 + x1] - g[r0 + x0]) * sx, b = g[r1 + x0] + (g[r1 + x1] - g[r1 + x0]) * sx; sum[y * n + x] += (a + (b - a) * sy) * amp; } } amp *= .55; }
    for (let i = 0; i < sum.length; i++) data[i * 4 + ch] = Math.max(0, Math.min(255, (sum[i] / total - .5) * 400 + 128)); }
  return data;
}

/* ---------- 場景 ---------- */
function build() {
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', {alpha: false, antialias: true, powerPreference: 'default'}); if (!gl) return null;
  const F = gl.FLOAT, parallel = gl.getExtension('KHR_parallel_shader_compile'), prog = {};
  for (const [name, [v, f]] of Object.entries(SHADERS)) { const p = gl.createProgram(); for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); } gl.bindAttribLocation(p, 0, 'a'); gl.bindAttribLocation(p, 1, 'b'); gl.bindAttribLocation(p, 2, 'c'); gl.linkProgram(p); prog[name] = {p, u: {}}; }
  const mesh = (data, sizes) => { const v = gl.createVertexArray(), b = gl.createBuffer(), stride = sizes.reduce((a, n) => a + n, 0); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); let at = 0; sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, F, false, stride * 4, at * 4); at += n; }); gl.bindVertexArray(null); return {v, n: data.length / stride}; };
  const quad = mesh(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), [3]), sky = mesh(new Float32Array([-1, -1, 0, 0, 0, 1, -1, 0, 0, 3, -1, 0, 0, 0, 1, -1, 0, 0, -1, 3, 0, 0, 0, 1, -1, 0, 0]), [3, 4, 2]), glassMesh = mesh(shards(), [3, 4, 2]), cup = mesh(crockery(), [3, 4]), plume = mesh(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0]), [3]);
  const specks = mesh(Float32Array.from({length: 130 * 3}, (_, i) => i % 3 === 0 ? Math.random() * 4.6 - 3.1 : i % 3 === 1 ? Math.random() * 2.9 : Math.random() * 3.1), [3]);
  const texture = (w, h, data, mip) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (!data || mip) for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return x; };
  const target = x => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); return f; };
  const SIZE = 1024, grain = texture(256, 256, grainTexture()), now = texture(SIZE, SIZE, null, true), nowTarget = target(now); let before = texture(SIZE, SIZE, null, true), after = texture(SIZE, SIZE, null, true), light = null, lightTarget = null, lw = 0, lh = 0;
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  function paint(x, bean) { gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, paper(bean, SIZE).canvas); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); }

  let alive = false, dead = false, visible = false, seen = false, raf = 0, last = 0, time = 40, m = 1, intro = 0, dirty = true, next = null, scale = 1, slow = 0, frames = 0, dragging = null, lag = 16, drawn = false, moved = 0, count = 0;
  const sunAt = {a: .62, b: .98}, hand = {x: 0, y: 0, to: 0, up: 0}, box = {w: 0, h: 0, dpr: 1, cx: 0, cy: 0, r: 0};
  function measure() {
    const s = section.getBoundingClientRect(), v = lens.getBoundingClientRect(), w = Math.round(s.width), h = Math.round(s.height), phone = w < 700, cap = phone ? 2 : 1.5;
    box.dpr = Math.min(devicePixelRatio || 1, cap) * scale; Object.assign(box, {w, h, cx: v.left - s.left + v.width / 2, cy: v.top - s.top + v.height / 2, r: v.width / 2 / 1.17});
    const W = Math.max(1, Math.round(w * box.dpr)), T = Math.max(1, Math.round(h * box.dpr)); if (canvas.width !== W || canvas.height !== T) { canvas.width = W; canvas.height = T; }
    const a = Math.max(1, Math.ceil(W / 3.2)), b = Math.max(1, Math.ceil(T / 3.2)); if (a !== lw || b !== lh) { lw = a; lh = b; if (light) { gl.deleteTexture(light); gl.deleteFramebuffer(lightTarget); } light = texture(lw, lh, null); lightTarget = target(light); }
    dirty = true;
  }
  function use(name, w, h, k = 1) {
    const {p, u} = prog[name]; gl.useProgram(p); gl.uniform2f(u.uR, w, h); gl.uniform2f(u.uO, box.cx * box.dpr * k, (box.h - box.cy - box.r * (H - EY)) * box.dpr * k); gl.uniform1f(u.uF, box.r * EZ * box.dpr * k); gl.uniform1f(u.uT, time); gl.uniform1f(u.uSun, 1); gl.uniform3f(u.uS, sunAt.a, sunAt.b, -1); gl.uniform3f(u.uCup, ...(box.w > 800 ? [-.70, 0, 1.06] : [-.64, 0, .82])); gl.uniform1f(u.uM, m); gl.uniform1f(u.uIntro, intro);
    gl.uniform1i(u.uW, 0); gl.uniform1i(u.uN, 1); gl.uniform1i(u.uA, 2); gl.uniform1i(u.uB, 3); gl.uniform1i(u.uL, 4); if (u.uPx) gl.uniform1f(u.uPx, 11 * box.dpr); return u;
  }
  const put = ({v, n}, mode = gl.TRIANGLES) => { gl.bindVertexArray(v); gl.drawArrays(mode, 0, n); };
  function render() {
    count++; [now, grain, before, after, light].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
    const W = canvas.width, T = canvas.height; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    if (dirty) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, nowTarget); gl.viewport(0, 0, SIZE, SIZE); use('state', SIZE, SIZE); if (m < 1) put(sky); put(glassMesh); gl.bindTexture(gl.TEXTURE_2D, now); gl.generateMipmap(gl.TEXTURE_2D); dirty = m < 1; }
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, lightTarget); gl.viewport(0, 0, lw, lh); use('beam', lw, lh, lw / W); put(quad); gl.bindTexture(gl.TEXTURE_2D, light);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, T); use('room', W, T); put(quad);
    gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); use('cup', W, T); put(cup); if (m < 1) { use('shard', W, T); put(glassMesh); }
    gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); use('steam', W, T); put(plume); use('dust', W, T); put(specks, gl.POINTS);
    gl.disable(gl.DEPTH_TEST); use('lay', W, T); put(quad); gl.depthMask(true);
  }
  // 捲動時太陽慢慢移動；手指或滑鼠可以再推一點
  function aim(dt) {
    const r = section.getBoundingClientRect(), p = Math.max(0, Math.min(1, (innerHeight - r.top) / (innerHeight + r.height))), k = dt ? 1 - Math.exp(-dt * 4.2) : 1; hand.x += (hand.to - hand.x) * k; hand.y += (hand.up - hand.y) * k;
    const drift = still.matches ? 0 : Math.sin(time * .11) * .05; sunAt.a = 1.02 - p * .80 - hand.x * .55 + drift; sunAt.b = Math.max(.62, .84 + p * .30 + hand.y * .22);
  }
  function finish() { m = 1; intro = 0; dirty = true; if (next) { const b = next; next = null; begin(b); } }
  function begin(bean) { [before, after] = [after, before]; shown = bean; paint(after, bean); m = still.matches ? 1 : 0; dirty = true; }
  let shown = beans[current];
  function frame(at) {
    raf = 0; if (dead || !visible || !alive) return; const gap = last ? at - last : 16, move = Math.abs(hand.to - hand.x) + Math.abs(hand.up - hand.y); last = at; lag += Math.min(50, gap);
    if (drawn && gap < 250 && ++frames > 12) { slow = slow * .92 + gap * .08; if (frames > 50 && slow > 38 && scale > .55) { scale *= .82; frames = 0; slow = 16; measure(); lag = 99; } }      // 裝置跟不上（每秒不到 26 格）就把解析度降一點。iPhone 省電模式固定每秒 30 格，不算跟不上
    drawn = lag > (m < 1 || move > .01 || at - moved < 500 ? 12 : 30); if (!drawn) { wake(); return; }                                                                            // 沒有變化時畫慢一點，省電
    const dt = lag / 1000; lag = 0; if (!still.matches) time += dt; if (m < 1 && (seen || !intro)) { m = Math.min(1, m + dt / (intro ? 2.8 : next ? 1.4 : 2.9)); dirty = true; if (m === 1) finish(); }
    aim(dt); render(); if (!still.matches || move > .002) wake();
  }
  function wake() { if (!raf && visible && alive && !dead && !document.hidden) raf = requestAnimationFrame(frame); }
  function start() {
    if (dead) return; if (parallel && Object.values(prog).some(q => !gl.getProgramParameter(q.p, parallel.COMPLETION_STATUS_KHR))) { setTimeout(start, 40); return; }
    for (const [name, {p, u}] of Object.entries(prog)) { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error(name, gl.getProgramInfoLog(p), ...gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s))); quit(); return; } for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } }
    paint(after, shown); gl.bindTexture(gl.TEXTURE_2D, before); gl.generateMipmap(gl.TEXTURE_2D); if (!still.matches) { m = 0; intro = 1; } alive = true; measure(); stage.append(canvas); aim(0); render(); requestAnimationFrame(() => section.classList.add('lit')); wake();
  }
  function quit() { dead = true; canvas.remove(); scene = null; section.classList.remove('lit'); flat(); }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); quit(); });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = 0; wake(); }, {rootMargin: '40px'}).observe(section);
  const wait = new IntersectionObserver(([e]) => { if (e.isIntersecting) { seen = true; wait.disconnect(); } }, {threshold: .55}); wait.observe(lens);
  new ResizeObserver(() => { if (!alive || dead) return; measure(); aim(0); render(); wake(); }).observe(section);      // 改變大小會清空畫布，馬上重畫才不會閃
  document.addEventListener('visibilitychange', () => { last = 0; wake(); }); still.addEventListener('change', () => { if (m < 1) finish(); wake(); });
  section.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !dragging) { const r = section.getBoundingClientRect(); hand.to = ((e.clientX - r.left) / r.width - .5) * 1.1; hand.up = -((e.clientY - r.top) / r.height - .5); wake(); } });
  view.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; dragging = {id: e.pointerId, x: e.clientX, from: hand.to}; });
  view.addEventListener('pointermove', e => { if (dragging && dragging.id === e.pointerId) { hand.to = Math.max(-1.1, Math.min(1.1, dragging.from + (e.clientX - dragging.x) / box.w * 2.4)); section.classList.add('moved'); wake(); } });
  for (const k of ['pointerup', 'pointercancel']) view.addEventListener(k, () => { dragging = null; });
  addEventListener('scroll', () => { moved = performance.now(); if (still.matches) wake(); }, {passive: true});
  start();
  return {show(bean) { if (!alive) { shown = bean; return; } if (m < 1) { next = bean; } else begin(bean); wake(); }, get at() { return {m, a: sunAt.a, bean: shown.id, n: count}; }, debug: v => { Object.assign(hand, v.hand || {}); if (v.m !== undefined) { m = v.m; intro = v.intro || 0; dirty = true; } if (v.time) time = v.time; aim(0); render(); }};
}

/* ---------- 快捲到的時候才準備 ---------- */
const medals = () => { let i = 0; const one = () => { if (i >= beans.length) return; picker.children[i].firstChild.append(paper(beans[i], 176).canvas); i++; if (window.requestIdleCallback) requestIdleCallback(one, {timeout: 150}); else setTimeout(one, 60); }; one(); };
const ready = () => { medals(); try { scene = build(); } catch (err) { console.error(err); scene = null; } if (!scene) flat(); };
const calm = fn => { const idle = () => window.requestIdleCallback ? requestIdleCallback(fn, {timeout: 1200}) : setTimeout(fn, 150); if (document.readyState === 'complete') idle(); else addEventListener('load', idle, {once: true}); };      // 等頁面載入完再準備，不拖慢第一個畫面
if ('IntersectionObserver' in window) { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { o.disconnect(); calm(ready); } }, {rootMargin: '700px 0px'}); o.observe(section); } else calm(ready);
window.DURAS_WINDOW = {choose, get scene() { return scene; }};
})();
