// 風味玻璃窗的圖樣：把一支豆子的風味詞畫成一扇彩繪玻璃圓窗。
// 由內到外，每一圈對應豆單上的一個風味；同一支豆子每次畫出來都一樣。
// 只用 Canvas 2D。畫出來的圖給 shared/flavor-window.js 當玻璃，也直接當成選豆的小圓窗。
(() => {
'use strict';
const TAU = Math.PI * 2, LEAD = '#130d0a';

/* ---------- 風味詞 → 圖案與顏色 ----------
   順序就是比對的優先順序，例如「檸檬卡士達」是檸檬，「紫葡萄及莓果汁的酸甜口感」是葡萄。
   glass：亮、中、暗三色玻璃；dot：文字旁的色點 */
const KINDS = [
  ['cocoa',   /可可|巧克力/,                          {glass: ['#f0b070', '#b05a2a', '#5c2512'], ground: ['#4a6a4e', '#1c3527'], dot: '#c0703a'}],
  ['bergamot', /佛手柑|萊姆|莱姆|青檸|青柠/,             {glass: ['#f2f58c', '#bcd040', '#6c9429'], ground: ['#7a2436', '#3a0e1a'], dot: '#bccd4c'}],
  ['lemon',   /檸檬|柠檬|柚/,                         {glass: ['#fff4a8', '#ffd63e', '#e0a012'], ground: ['#2c6a62', '#0f322f'], dot: '#f5cb3c'}],
  ['grape',   /葡萄|黑加侖|黑加仑/,                     {glass: ['#dca0e0', '#9445a0', '#4c1a58'], ground: ['#8a6a24', '#40300e'], dot: '#a55cb0'}],
  ['blueberry', /藍莓|蓝莓|黑莓/,                      {glass: ['#bcc6ff', '#5e69c4', '#282f70'], ground: ['#8c5a20', '#42280c'], dot: '#7a84dc'}],
  ['berry',   /莓|櫻桃|樱桃|漿果|浆果|梅/,              {glass: ['#ff9c94', '#dc2440', '#860d28'], ground: ['#2f6a4a', '#103222'], dot: '#e23f52'}],
  ['star',    /楊桃|杨桃|熱帶|热带|鳳梨|凤梨/,           {glass: ['#fffba0', '#ecd834', '#a8a020'], ground: ['#1f5f5a', '#0b2e2c'], dot: '#e8d846'}],
  ['stone',   /桃|杏(?!仁)|李/,                       {glass: ['#ffe2b4', '#ff9c62', '#cf5632'], ground: ['#4a6e3a', '#1e361b'], dot: '#f79a68'}],
  ['pear',    /梨|蘋果|苹果/,                         {glass: ['#fbf8b4', '#d9d356', '#98982c'], ground: ['#74303a', '#36121a'], dot: '#d6d160'}],
  ['mangosteen', /山竹|荔枝/,                        {glass: ['#dc8cba', '#8f326c', '#4c163c'], ground: ['#5c7a34', '#26380f'], dot: '#b85690'}],
  ['melon',   /瓜/,                                 {glass: ['#eefac0', '#b4da7c', '#6ea452'], ground: ['#8c4220', '#42190b'], dot: '#b2d87e'}],
  ['citrus',  /柑|橘|橙/,                            {glass: ['#ffdc8c', '#ff9c26', '#d85c10'], ground: ['#1f5a5c', '#0a2c2e'], dot: '#fba03c'}],
  ['nut',     /堅果|坚果|榛|杏仁|核桃/,                {glass: ['#ffdfa8', '#dda050', '#945a24'], ground: ['#6a2a30', '#301014'], dot: '#dda660'}],
  ['honey',   /糖|蜜|甜/,                            {glass: ['#ffe898', '#ffb22e', '#c06c10'], ground: ['#6e2c22', '#32110c'], dot: '#f8b440'}],
  ['tea',     /茶|草|月桂|香草/,                      {glass: ['#eef2a8', '#aec052', '#5f7c32'], ground: ['#7c4a1e', '#3a200a'], dot: '#b6c464'}],
  ['floral',  /花|茉莉|接骨木/,                       {glass: ['#fffdf0', '#fff0cc', '#e8c98a'], ground: ['#33704e', '#113624'], dot: '#f9ebc6'}],
  ['juice',   /汁|酸|酒|發酵|发酵/,                    {glass: ['#ffb074', '#ee4e30', '#981c1c'], ground: ['#35604e', '#132e24'], dot: '#ee6442'}],
  ['cherry',  /果/,                                 {glass: ['#ff9a80', '#d8262c', '#7c0c1a'], ground: ['#3c6c3c', '#173419'], dot: '#e0403c'}],
  ['bean',    /./,                                  {glass: ['#ecb878', '#9c5c2c', '#522812'], ground: ['#4c6644', '#1f3020'], dot: '#b67a46'}]
];
const kindOf = note => { const k = KINDS.find(k => k[1].test(note)) || KINDS[KINDS.length - 1]; return {kind: k[0], ...k[2]}; };

/* ---------- 固定的亂數：同一支豆子畫出來都一樣 ---------- */
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
const dice = seed => () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const css = (c, k = 1) => `rgb(${c.map(v => Math.max(0, Math.min(255, Math.round(v * k)))).join()})`;
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function draw(ctx, size, bean) {
  const rnd = dice(hash(bean.id)), notes = bean.notes.slice(0, 6).map(n => ({text: n, ...kindOf(n)}));
  if (!notes.length) notes.push({text: '', ...kindOf('')});
  while (notes.length < 3) notes.push({...notes[notes.length % 2 ? 0 : notes.length - 1], echo: true});       // 風味詞不到三個，圖樣照樣畫滿
  const fold = 5 + hash(bean.id + 'k') % 4;                                                                    // 五到八瓣
  ctx.save(); ctx.setTransform(size / 2, 0, 0, size / 2, size / 2, size / 2);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.clearRect(-1, -1, 2, 2);
  ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.clip();
  ctx.fillStyle = LEAD; ctx.fillRect(-1, -1, 2, 2);

  // 一片玻璃：中間亮、邊緣暗，每片深淺略有不同，最後描鉛條
  const pane = (path, glass, {x = 0, y = 0, r = .15, lead = .0125, shade = 0, flat = 0} = {}) => {
    const [hi, mid, lo] = glass.map(rgb), k = .84 + .3 * rnd() + shade, g = ctx.createRadialGradient(x - r * .18, y - r * .22, 0, x, y, r);
    g.addColorStop(0, css(blend(hi, mid, flat), k)); g.addColorStop(.55, css(mid, k)); g.addColorStop(1, css(blend(mid, lo, .8), k));
    ctx.fillStyle = g; ctx.fill(path);
    if (lead) { ctx.strokeStyle = LEAD; ctx.lineWidth = lead; ctx.stroke(path); }
  };
  const line = (path, w, color = LEAD) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(path); };
  const P = d => new Path2D(d), disc = (x, y, r) => { const p = new Path2D(); p.arc(x, y, r, 0, TAU); return p; };
  const at = (angle, r, fn, turn = 0) => { ctx.save(); ctx.rotate(angle); ctx.translate(0, -r); ctx.rotate(turn); fn(); ctx.restore(); };
  const sector = (r0, r1, a0, a1) => { const p = new Path2D(); p.arc(0, 0, r1, a0, a1); p.arc(0, 0, r0, a1, a0, true); p.closePath(); return p; };
  const pair = c => [css(blend(rgb(c[0]), [255, 255, 255], .12)), c[0], c[1]].map(v => v[0] === '#' ? v : '#' + v.match(/\d+/g).map(n => (+n).toString(16).padStart(2, '0')).join(''));

  /* 圖案：畫在以 (0,0) 為中心、半徑 s 的圓裡，上方朝外 */
  const LEAF = ['#c4dd86', '#5d9a4c', '#24592f'];
  const leaf = (x, y, s, turn, glass = LEAF) => { ctx.save(); ctx.translate(x, y); ctx.rotate(turn); pane(P(`M0 ${s}C${-s * .62} ${s * .35} ${-s * .5} ${-s * .55} 0 ${-s}C${s * .5} ${-s * .55} ${s * .62} ${s * .35} 0 ${s}Z`), glass, {r: s, y: -s * .1, lead: .009}); line(P(`M0 ${s}L0 ${-s * .7}`), .005); ctx.restore(); };
  const ART = {
    floral(s, g) {
      for (let i = 0; i < 5; i++) { ctx.save(); ctx.rotate(TAU * (i + .5) / 5); leaf(0, -s * .74, s * .3, 0); ctx.restore(); }
      for (let i = 0; i < 5; i++) { ctx.save(); ctx.rotate(TAU * i / 5); pane(P(`M0 ${-s * .1}C${-s * .56} ${-s * .42} ${-s * .4} ${-s} 0 ${-s * .9}C${s * .4} ${-s} ${s * .56} ${-s * .42} 0 ${-s * .1}Z`), g, {y: -s * .55, r: s * .55, lead: .0095}); line(P(`M0 ${-s * .3}L0 ${-s * .62}`), .004, '#a9803e'); ctx.restore(); }
      pane(disc(0, 0, s * .2), ['#ffe69a', '#f0a92e', '#b56a14'], {r: s * .2, lead: .009});
    },
    citrus(s, g) { slice(s, g, 8); }, lemon(s, g) { slice(s, g, 9); }, bergamot(s, g) { slice(s, g, 10); },
    berry(s, g) {
      leaf(-s * .46, -s * .56, s * .36, -.9); leaf(s * .46, -s * .56, s * .36, .9);
      for (const [x, y, r] of [[-.4, .2, .43], [.4, .2, .43], [0, -.28, .43], [0, .56, .38]]) bead(x * s, y * s, r * s, g);
    },
    blueberry(s, g) { leaf(0, -s * .7, s * .34, 0); for (const [x, y, r] of [[-.42, -.02, .45], [.42, -.02, .45], [0, .5, .46]]) { bead(x * s, y * s, r * s, g); crown(x * s, y * s, r * s * .34); } },
    grape(s, g) {
      leaf(-s * .4, -s * .72, s * .36, -1.05); leaf(s * .4, -s * .72, s * .36, 1.05);
      for (const [x, y] of [[-.52, -.24], [0, -.3], [.52, -.24], [-.27, .16], [.27, .16], [0, .58]]) bead(x * s, y * s, s * .31, g);
    },
    stone(s, g) { leaf(s * .5, -s * .62, s * .38, .95); pane(P(`M0 ${-s * .55}C${s * .5} ${-s * .85} ${s} ${-s * .4} ${s * .86} ${s * .18}C${s * .74} ${s * .7} ${s * .3} ${s * .95} 0 ${s * .92}C${-s * .3} ${s * .95} ${-s * .74} ${s * .7} ${-s * .86} ${s * .18}C${-s} ${-s * .4} ${-s * .5} ${-s * .85} 0 ${-s * .55}Z`), g, {x: -s * .1, r: s * .98}); line(P(`M0 ${-s * .55}C${s * .34} ${-s * .1} ${s * .3} ${s * .45} 0 ${s * .92}`), .008); },
    pear(s, g) { leaf(s * .34, -s * .74, s * .3, 1.1); pane(P(`M0 ${-s * .82}C${s * .42} ${-s * .82} ${s * .3} ${-s * .22} ${s * .56} ${s * .08}C${s * .92} ${s * .5} ${s * .5} ${s * .95} 0 ${s * .95}C${-s * .5} ${s * .95} ${-s * .92} ${s * .5} ${-s * .56} ${s * .08}C${-s * .3} ${-s * .22} ${-s * .42} ${-s * .82} 0 ${-s * .82}Z`), g, {y: s * .35, r: s * .95}); pane(P(`M0 ${s * .1}C${-s * .28} ${s * .4} ${-s * .2} ${s * .66} 0 ${s * .7}C${s * .2} ${s * .66} ${s * .28} ${s * .4} 0 ${s * .1}Z`), ['#fffbe0', '#f2e6a8', '#cdb860'], {y: s * .45, r: s * .35, lead: .007}); },
    mangosteen(s, g) { pane(disc(0, 0, s * .94), g, {r: s}); pane(disc(0, 0, s * .66), ['#e9a9c4', '#b4527f', '#7a2450'], {r: s * .7, lead: .008}); for (let i = 0; i < 6; i++) { ctx.save(); ctx.rotate(TAU * i / 6); pane(P(`M0 ${-s * .05}C${-s * .3} ${-s * .2} ${-s * .28} ${-s * .58} 0 ${-s * .58}C${s * .28} ${-s * .58} ${s * .3} ${-s * .2} 0 ${-s * .05}Z`), ['#fffdf4', '#fbeed6', '#e2c49c'], {y: -s * .36, r: s * .34, lead: .008}); ctx.restore(); } },
    star(s, g) {
      const tip = i => { const a = TAU * i / 5 - TAU / 4; return [Math.cos(a) * s * .98, Math.sin(a) * s * .98]; }, dip = i => { const a = TAU * (i + .5) / 5 - TAU / 4; return [Math.cos(a) * s * .5, Math.sin(a) * s * .5]; };
      for (let i = 0; i < 5; i++) { const [x, y] = tip(i), [a, b] = dip(i), [c, d] = dip(i + 4); pane(P(`M0 0L${c} ${d}Q${(c + x) / 2 - y * .06} ${(d + y) / 2 + x * .06} ${x} ${y}Z`), g, {x: x * .5, y: y * .5, r: s * .6, lead: .008, shade: .12}); pane(P(`M0 0L${a} ${b}Q${(a + x) / 2 + y * .06} ${(b + y) / 2 - x * .06} ${x} ${y}Z`), g, {x: x * .5, y: y * .5, r: s * .6, lead: .008, shade: -.14}); }
    },
    melon(s, g) { for (const [dy, k] of [[-.34, 1], [.36, -1]]) { ctx.save(); ctx.translate(0, dy * s); ctx.scale(1, k); pane(P(`M${-s * .92} ${-s * .1}A${s * .92} ${s * .74} 0 0 0 ${s * .92} ${-s * .1}Z`), g, {r: s, y: s * .1}); pane(P(`M${-s * .66} ${-s * .1}A${s * .66} ${s * .48} 0 0 0 ${s * .66} ${-s * .1}Z`), ['#fff0c4', '#fbc887', '#e08a4c'], {r: s * .7, lead: .007}); for (const x of [-.3, 0, .3]) pane(P(`M${x * s} ${s * .02}q${-s * .06} ${s * .1} 0 ${s * .16}q${s * .06} ${-s * .06} 0 ${-s * .16}Z`), ['#7a4a22', '#5a3012', '#3a1c0a'], {lead: 0}); ctx.restore(); } },
    cocoa(s, g) { leaf(-s * .56, -s * .34, s * .4, -.75); leaf(s * .56, -s * .34, s * .4, .75); const w = s * .5; pane(P(`M0 ${-s * .96}C${w * 1.2} ${-s * .5} ${w * 1.2} ${s * .5} 0 ${s * .96}C${-w * 1.2} ${s * .5} ${-w * 1.2} ${-s * .5} 0 ${-s * .96}Z`), g, {r: s * .9}); line(P(`M0 ${-s * .96}C${w * .42} ${-s * .4} ${w * .42} ${s * .4} 0 ${s * .96}C${-w * .42} ${s * .4} ${-w * .42} ${-s * .4} 0 ${-s * .96}`), .008); },
    nut(s, g) { leaf(0, -s * .58, s * .38, .5, ['#d6c27a', '#a08a3e', '#5f5020']); pane(P(`M0 ${-s * .78}C${s * .95} ${-s * .2} ${s * .8} ${s * .86} 0 ${s * .92}C${-s * .8} ${s * .86} ${-s * .95} ${-s * .2} 0 ${-s * .78}Z`), g, {y: s * .15, r: s * .95}); for (const x of [-.34, 0, .34]) line(P(`M${x * s * .3} ${-s * .42}Q${x * s * 1.5} ${s * .2} ${x * s * .7} ${s * .66}`), .006); },
    honey(s, g) { const hex = (x, y, r) => { const p = new Path2D(); for (let i = 0; i < 6; i++) p[i ? 'lineTo' : 'moveTo'](x + r * Math.sin(TAU * i / 6), y - r * Math.cos(TAU * i / 6)); p.closePath(); return p; }; for (let i = 0; i < 6; i++) { const a = TAU * (i + .5) / 6, x = Math.sin(a) * s * .62, y = -Math.cos(a) * s * .62; pane(hex(x, y, s * .355), g, {x, y, r: s * .4, lead: .009}); } pane(hex(0, 0, s * .355), ['#fff3c0', '#ffce5a', '#e0922a'], {r: s * .36, lead: .009}); },
    tea(s, g) { leaf(-s * .4, s * .08, s * .66, -.62, g); leaf(s * .4, s * .08, s * .66, .62, g); leaf(0, -s * .2, s * .76, 0, g); },
    juice(s, g) { for (const [x, y, k] of [[-.42, .22, .62], [.42, .22, .62], [0, -.2, .8]]) pane(P(`M${x * s} ${(y - k) * s}C${(x + k * .3) * s} ${(y - k * .3) * s} ${(x + k * .56) * s} ${(y + k * .1) * s} ${(x + k * .5) * s} ${(y + k * .42) * s}A${k * .52 * s} ${k * .52 * s} 0 1 1 ${(x - k * .5) * s} ${(y + k * .42) * s}C${(x - k * .56) * s} ${(y + k * .1) * s} ${(x - k * .3) * s} ${(y - k * .3) * s} ${x * s} ${(y - k) * s}Z`), g, {x: x * s, y: (y + k * .35) * s, r: k * s * .8, lead: .009}); },
    cherry(s, g) { line(P(`M0 ${-s * .8}C${-s * .05} ${-s * .4} ${-s * .4} ${-s * .2} ${-s * .44} ${s * .1}M0 ${-s * .8}C${s * .1} ${-s * .4} ${s * .4} ${-s * .2} ${s * .44} ${s * .1}`), .012, '#3c6a34'); leaf(s * .34, -s * .68, s * .34, 1.2); leaf(-s * .34, -s * .68, s * .34, -1.2); bead(-s * .44, s * .4, s * .46, g); bead(s * .44, s * .4, s * .46, g); },
    bean(s, g) { ctx.save(); ctx.rotate(.5); pane(P(`M0 ${-s * .92}C${s * .78} ${-s * .8} ${s * .78} ${s * .8} 0 ${s * .92}C${-s * .78} ${s * .8} ${-s * .78} ${-s * .8} 0 ${-s * .92}Z`), g, {x: -s * .15, r: s * .92}); line(P(`M0 ${-s * .92}C${-s * .3} ${-s * .4} ${s * .32} ${s * .3} 0 ${s * .92}`), .013); ctx.restore(); }
  };
  const bead = (x, y, r, g) => { pane(disc(x, y, r), g, {x, y, r: r * 1.05, lead: .0095}); ctx.fillStyle = '#ffffff55'; ctx.beginPath(); ctx.ellipse(x - r * .32, y - r * .36, r * .2, r * .13, -.7, 0, TAU); ctx.fill(); };
  const crown = (x, y, r) => { ctx.save(); ctx.translate(x, y); const p = new Path2D(); for (let i = 0; i < 10; i++) { const a = TAU * i / 10, k = i % 2 ? r * .45 : r; p[i ? 'lineTo' : 'moveTo'](Math.sin(a) * k, -Math.cos(a) * k); } p.closePath(); ctx.fillStyle = '#171b44'; ctx.fill(p); ctx.restore(); };
  const slice = (s, g, n) => {
    pane(disc(0, 0, s * .96), g, {r: s}); pane(disc(0, 0, s * .8), ['#fffdf0', '#fff0c8', '#ecd08c'], {r: s * .8, lead: .006});
    for (let i = 0; i < n; i++) { ctx.save(); ctx.rotate(TAU * i / n); const w = Math.tan(Math.PI / n) * .86; pane(P(`M0 ${-s * .1}L${-s * .7 * w} ${-s * .64}Q0 ${-s * .8} ${s * .7 * w} ${-s * .64}Z`), g, {y: -s * .48, r: s * .42, lead: .0055, shade: i % 2 ? .1 : -.02}); ctx.restore(); }
  };

  /* ---------- 窗格：中心圓窗、一圈大花瓣、一圈圓窗、外緣一圈扇形 ----------
     第一個風味是花瓣，第二個在圓窗裡，第三個在扇形裡，第四個在花瓣之間，第五個跟第二個交錯，第六個跟第三個交錯 */
  const [one, two, three, four = null, five = null, six = null] = notes, step = TAU / fold, polar = (a, r) => [Math.sin(a) * r, -Math.cos(a) * r], dark = c => ['#' + rgb(c.ground[0]).map(v => Math.min(255, v + 26).toString(16).padStart(2, '0')).join(''), c.ground[0], c.ground[1]];
  const CORE = .165, HEAD = .43, MID = .665, EDGE = .915, wide = Math.min(.135, Math.sin(step / 2) * HEAD * .86);
  // 底
  for (let j = 0; j < fold * 2; j++) { const a = j * step / 2 - TAU / 4, [x, y] = polar((j + .5) * step / 2, .42); pane(sector(CORE, .56, a, a + step / 2), dark(one), {x, y, r: .2, lead: .009}); }
  // 花瓣
  for (let j = 0; j < fold; j++) at(j * step, 0, () => {
    const w = wide, p = P(`M0 ${-CORE * .8}C${-w * .5} ${-CORE * 1.3} ${-w * 1.05} ${-HEAD + w * .9} ${-w} ${-HEAD}A${w} ${w} 0 0 1 ${w} ${-HEAD}C${w * 1.05} ${-HEAD + w * .9} ${w * .5} ${-CORE * 1.3} 0 ${-CORE * .8}Z`);
    pane(p, one.glass, {y: -HEAD * .82, r: .25, lead: .017});
    for (const k of [-1, 1]) line(P(`M0 ${-CORE}Q${k * w * .5} ${-HEAD * .6} ${k * w * .42} ${-HEAD + w * .6}`), .005, css(rgb(one.glass[2]), .8));
    ctx.save(); ctx.translate(0, -HEAD); pane(disc(0, 0, w * .8), dark(one), {r: w * .85, lead: .011}); ART[one.kind](w * .7, one.glass); ctx.restore();
  });
  // 花瓣之間
  for (let j = 0; j < fold; j++) at((j + .5) * step, .5, () => { const s = Math.min(.066, Math.sin(step / 2) * .5 - wide * .72); if (s < .03) return; const c = four || three; pane(disc(0, 0, s), dark(c), {r: s, lead: .012}); ART[c.kind](s * .82, c.glass); });
  line(disc(0, 0, .565), .022); line(disc(0, 0, .565), .005, '#8a6234');
  // 圓窗
  const many = fold * 2, gap = TAU / many, big = Math.min((.775 - .575) / 2, Math.sin(gap / 2) * MID * .97);
  for (let j = 0; j < many; j++) { const a = (j + .5) * gap - TAU / 4; for (const [r0, r1] of [[.565, MID], [MID, .785]]) { const [x, y] = polar((j + 1) * gap, (r0 + r1) / 2); pane(sector(r0, r1, a, a + gap), r0 < .6 ? dark(three) : dark(two), {x, y, r: .13, lead: .009}); } }
  for (let j = 0; j < many; j++) at(j * gap, .675, () => { const c = five && j % 2 ? five : two; pane(disc(0, 0, big), c.glass, {r: big * 1.05, lead: .015}); pane(disc(0, 0, big * .84), dark(c), {r: big * .86, lead: .009}); ART[c.kind](big * .73, c.glass); });
  line(disc(0, 0, .785), .022); line(disc(0, 0, .785), .005, '#8a6234');
  // 扇形
  const arcs = fold * (fold > 6 && !(six && fold % 2) ? 3 : 4), arc = TAU / arcs, lun = Math.min(EDGE - .797, Math.sin(arc / 2) * EDGE * .93);
  for (let j = 0; j < arcs; j++) { const a = (j + .5) * arc - TAU / 4, [x, y] = polar((j + 1) * arc, .82); pane(sector(.785, EDGE, a, a + arc), dark(two), {x, y, r: .1, lead: .009}); }
  for (let j = 0; j < arcs; j++) at(j * arc, EDGE, () => { const c = six && j % 2 ? six : three; pane(P(`M${-lun} 0A${lun} ${lun} 0 0 0 ${lun} 0Z`), c.glass, {y: lun * .4, r: lun, lead: .013}); pane(P(`M${-lun * .84} 0A${lun * .84} ${lun * .84} 0 0 0 ${lun * .84} 0Z`), dark(c), {y: lun * .4, r: lun * .9, lead: .007}); ctx.translate(0, lun * .4); ART[c.kind](lun * .38, c.glass); });
  // 中心：一朵咖啡花
  pane(disc(0, 0, CORE), ['#5f9a68', '#2c6644', '#123625'], {r: CORE, lead: .022}); ART.floral(CORE * .84, KINDS.find(k => k[0] === 'floral')[2].glass);
  // 外框的珠子
  const beads = arcs * 2;
  for (let j = 0; j < beads; j++) { const a = TAU * (j + .5) / beads - TAU / 4, b = TAU / beads, [x, y] = polar((j + 1) * b, .952); pane(sector(EDGE, .985, a, a + b), j % 2 ? ['#ffeab0', '#f0b048', '#ac6a1c'] : ['#a83c44', '#742030', '#3c0c18'], {x, y, r: .06, lead: .009}); }
  line(disc(0, 0, EDGE), .026); line(disc(0, 0, EDGE), .006, '#8a6234'); line(disc(0, 0, .987), .03);
  ctx.restore();
  return notes.filter(x => !x.echo).map(({text, dot}) => ({text, dot}));
}
window.DURAS_GLASS = {draw, kindOf};
})();
