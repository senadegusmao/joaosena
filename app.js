{
const $ = id => document.getElementById(id), root = document.documentElement;
const N = PROJECTS.length, RAD = Math.PI / 180, SPAN = 172;
// com poucos projetos a cena é uma vitrine: a câmera passeia pouco e nunca olha para o vazio
const FEW = N < 5, REACH = FEW ? 8 : 27, LIMIT = 13;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const calm = matchMedia('(prefers-reduced-motion:reduce)');

/* ---------- molas: criticamente amortecidas, solução exata, então o movimento é igual em 60 ou 120 Hz
   e pode ser interrompido a qualquer momento sem perder velocidade ---------- */
const all = [];
const spring = (x, w, eps = 1e-3) => { const s = { x, v: 0, t: x, w, eps, next: null, at: 0 }; all.push(s); return s; };
const to = (s, t, delay = 0) => { if (delay && !calm.matches) { s.next = t; s.at = performance.now() + delay; } else { s.t = t; s.next = null; } wake(); };
const set = (s, x) => { s.x = s.t = x; s.v = 0; s.next = null; };
const step = (s, dt, now) => {
  let live = false;
  if (s.next !== null) { if (now >= s.at) { s.t = s.next; s.next = null; } live = true; }
  const d = s.x - s.t;
  if (d === 0 && s.v === 0) return live;
  if (Math.abs(d) < s.eps && Math.abs(s.v) < s.eps * 8) { s.x = s.t; s.v = 0; return live; }
  const w = calm.matches ? 400 : s.w, e = Math.exp(-w * dt), j = (s.v + w * d) * dt;
  s.x = s.t + (d + j) * e; s.v = (s.v - w * j) * e;
  return true;
};

/* ---------- estado ---------- */
let lang = (navigator.language || 'pt').toLowerCase().startsWith('pt') ? 'pt' : 'en';
try { lang = localStorage.getItem('lang') || lang; } catch {}
let mode = 'load', cur = -1, hover = -1, focus = -1, ready = false;
const yaw = spring(0, 5, .01), pitch = spring(0, 5, .01), dim = spring(0, 11), open = spring(0, 8), info = spring(0, 8);
let base = 0, mx = 0, my = 0, drift = true;

const slide = n => ({ n, ar: ratio(n), tex: null, hi: null, hiBusy: false, rank: 0, busy: null, in: spring(0, 9) });
let tall = false;
const cards = PROJECTS.map((p, i) => ({
  p, i, g: p, cover: p.cover ? slide(p.cover) : null, o: spring(0, 9.5), h: spring(0, 9.5), pos: spring(0, 9), fade: spring(1, 14), lit: spring(0, 12), intro: spring(0, 3.2),
  slides: p.imgs.map(slide),
  k: 0, hk: 0, swap: 0, C: [0, 0, -1], U: [0, 0, 0], V: [0, 0, 0], a: 0, w: 1, hh: 1, ghost: null, reel: null,
}));
const face = c => c.cover || c.slides[0], lead = c => face(c).ar; // o que aparece na home

/* ---------- WebGL ---------- */
const cv = $('gl');
// sem pedir a placa dedicada: em Mac com duas placas, cada quadro teria de viajar de uma para a outra até a tela
const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
let U = {}, aniso;
// weak: a máquina não segurou 60 fps; sai o desfoque da barra e, em movimento, a cena é desenhada a 1,5x
let weak = false; try { weak = sessionStorage.getItem('weak') === '1'; } catch {}
const small = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 700;

function initGL() {
  const vs = `#version 300 es
uniform vec3 C,U,V;uniform vec2 F;out vec2 v;
void main(){vec2 a=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;v=a;vec3 p=C+U*a.x+V*a.y;gl_Position=vec4(p.xy*F,0.,-p.z);}`;
  const fs = `#version 300 es
precision highp float;in vec2 v;out vec4 o;
uniform sampler2D T;uniform vec2 S,K;uniform float R,A,B,E,I,Y;uniform bool G;
void main(){
  vec2 uv=vec2(.5+.5*v.x*K.x,.5-.5*v.y*K.y+Y*(1.-K.y)*.5);
  if(G){vec4 g=texture(T,uv)*A;
    float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; // ruído de 1/255 contra faixas no degradê
    o=vec4(max(g.rgb+n/255.*step(.002,g.a),0.),g.a);return;}
  vec2 q=abs(v*S)-S+R;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-R,w=fwidth(d);
  float m=clamp(-d/w,0.,1.);
  vec3 c=mix(vec3(.1),texture(T,uv,B).rgb,I);
  c+=E*(1.-smoothstep(0.,1.5*w,abs(d+w)))*(1.-c);
  o=vec4(c*A*m,A*m);
}`;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(pr));
  gl.useProgram(pr);
  for (const u of ['C', 'U', 'V', 'F', 'S', 'K', 'R', 'A', 'B', 'E', 'I', 'G', 'Y']) U[u] = gl.getUniformLocation(pr, u);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.bindVertexArray(gl.createVertexArray());
  const dbg = gl.getExtension('WEBGL_debug_renderer_info'), gpu = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  root.classList.toggle('glass', !weak && !/Intel|Mali|PowerVR|Adreno.*[ -][1-6]\d\d|SwiftShader|llvmpipe/i.test(gpu));
  const x = gl.getExtension('EXT_texture_filter_anisotropic');
  aniso = x && [x.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(x.MAX_TEXTURE_MAX_ANISOTROPY_EXT))];
}
function upload(src, premul) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  return finish(t, src);
}
function finish(t, src) {
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso[0], aniso[1]);
  gl.generateMipmap(gl.TEXTURE_2D);
  if (src.close) src.close();
  return t;
}
// imagem grande vai para a GPU em faixas, uma por quadro: enviada de uma vez, ela travaria a animação
const STRIPS = 'userAgentData' in navigator, STRIP = 520000;
function send(src, keep, done) {
  const { width: w, height: h } = src; let t = null, y = 0;
  queue.push(() => {
    if (!keep()) { if (t) gl.deleteTexture(t); if (src.close) src.close(); done(null); return; }
    if (!STRIPS || !w || w * h < STRIP * 1.5) { done(upload(src, false)); return; }
    if (!t) { t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1 + Math.floor(Math.log2(Math.max(w, h))), gl.RGBA8, w, h); } else gl.bindTexture(gl.TEXTURE_2D, t);
    if (y >= h) { done(finish(t, src)); return; }
    const n = Math.min(h - y, Math.ceil(STRIP / w));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, n, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); y += n; return true; // ainda falta
  });
  wake();
}
// tamanhos em img/: t 640 px · m 1920 px · l 3840 px · g já borrada para o fundo
const file = (n, x) => `img/${String(n).padStart(2, '0')}-${x}.webp`;
// decodifica fora da thread principal; o envio para a GPU sai um por quadro
async function fetchImg(url, alpha) {
  try { const r = await fetch(url); if (!r.ok) throw 0; return await createImageBitmap(await r.blob(), alpha ? { premultiplyAlpha: 'premultiply' } : undefined); } catch {}
  const im = new Image(); im.src = url; await im.decode(); return im;
}
const queue = [];
const RANK = { t: 1, m: 2 };
function loadSlide(s, size = 'm') {
  if (s.rank >= RANK[size]) return Promise.resolve();
  if (s.busy) return s.busy.then(() => loadSlide(s, size));
  return s.busy = fetchImg(file(s.n, size)).then(b => new Promise(res => {
    send(b, () => true, t => { const old = s.tex; s.tex = t; s.rank = RANK[size]; if (old) gl.deleteTexture(old); s.busy = null; to(s.in, 1); res(); });
  })).catch(() => { s.busy = null; });
}
const drop = s => { if (s.hi) { gl.deleteTexture(s.hi); s.hi = null; } };
// com a imagem parada, troca pela versão grande se a tela tiver pixels para mostrá-la
let sharpT = 0;
function sharpen() {
  clearTimeout(sharpT); if (small) return;
  sharpT = setTimeout(async () => {
    const c = cards[cur]; if (!c) return; const s = c.slides[c.k], here = () => cards[cur] === c && c.slides[c.k] === s;
    c.slides.forEach((x, k) => { if (Math.abs(k - c.k) > 1) drop(x); });
    if (!BIG.has(s.n) || s.hi || s.hiBusy || heroRect(s.ar).w * dpr < 1920 * 1.04) return;
    s.hiBusy = true;
    try {
      const b = await fetchImg(file(s.n, 'l'));
      await new Promise(res => send(b, here, t => { s.hi = t; res(); }));
    } catch {} finally { s.hiBusy = false; }
  }, 650);
}
const KEEP = FEW && !small; // poucos projetos: tudo fica pronto na GPU e nada é enviado durante o voo
const free = s => { drop(s); if (KEEP) return; if (s.tex) { gl.deleteTexture(s.tex); s.tex = null; s.rank = 0; set(s.in, 0); } };
// só as vizinhas da imagem aberta ficam na GPU; as distantes voltam do cache quando se chega perto
function around(c) {
  const near = [0, 1, -1, 2, -2].map(d => c.slides[c.k + d]).filter(Boolean);
  c.slides.forEach((s, k) => { if (k && Math.abs(k - c.k) > 4) free(s); if (s.reel && k && c.k && Math.abs(k - c.k) < 4) mount(s.reel); }); // o vídeo do meio do projeto baixa quando se chega perto
  near.reduce((q, s) => q.then(() => cards[cur] === c && loadSlide(s)), Promise.resolve());
}
function trim() { // solta da GPU as imagens de projetos fechados; as capas da home ficam
  for (const c of cards) if (c.i !== cur && c.h.x < .01) c.slides.forEach((s, k) => k || c.cover ? free(s) : drop(s));
}

/* ---------- layout ---------- */
let W = 1, H = 1, P = 800, dpr = 1, unit = 1, tw = 60, th = 78, gap = 7, top0 = 24;
let scale = 0; // pixels desenhados por pixel de tela agora
function fit(s) { if (s === scale) return; scale = s; cv.width = Math.round(W * s); cv.height = Math.round(H * s); gl.viewport(0, 0, cv.width, cv.height); }
function resize() {
  W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
  scale = 0; fit(dpr);
  P = Math.max(W * .56, H * .42);
  unit = Math.sqrt(W * H) * (W < 700 ? 1.5 : 1.16);
  tall = W / H < 1.05; for (const c of cards) c.g = tall && c.p.tall ? { ...c.p, ...c.p.tall } : c.p;
  top0 = W < 700 ? 16 : 24; gap = W < 700 ? 5 : 7;
  tw = Math.max(clamp(W * .044, 0, 72), Math.min(44, (W - 32 - (N - 2) * gap) / (N - 1)));
  th = tw / 1.6;
  wake();
}
function heroRect(ar) {
  const y0 = top0 + th + (W < 700 ? 18 : 24), y1 = H - (W < 800 ? 16 : 24) - 64 - (W < 700 ? 16 : 24);
  const maxW = W - (W < 700 ? 32 : 48), maxH = Math.max(120, y1 - y0);
  let w = maxW, h = w / ar; if (h > maxH) { h = maxH; w = h * ar; }
  if (ar === REEL) { // vídeo em pixels inteiros: a tela o mostra sem reamostrar as bordas
    w = Math.round(w); h = Math.round(w / ar); return { x: Math.round((W - w) / 2) + w / 2, y: Math.round((y0 + y1 - h) / 2) + h / 2, w, h };
  }
  return { x: W / 2, y: (y0 + y1) / 2, w, h };
}

/* ---------- vídeo ----------
   parado: um <video> comum por cima da cena, que a placa de vídeo exibe sozinha (nenhum quadro de JS).
   em movimento: o vídeo pausa e o quadro atual vira textura, uma única vez, para as molas levarem.
   nunca decodifica vídeo e anima a cena ao mesmo tempo: é isso que mantém as transições em 60 fps ---------- */
const reels = [], stage = $('stage'), ctl = $('ctl'), snd = $('snd'), fsb = $('fs'), net = navigator.connection || {};
// sound: o que a pessoa quer (ligado de início) · blocked: o navegador só deixou tocar mudo até o primeiro clique
let sound = true, blocked = false, eat = 0;
const audible = () => sound && !blocked;
// c.reel: o vídeo que abre o projeto · s.reel: o de cada imagem, k é a posição dela
for (const c of cards) c.slides.forEach((s, k) => {
  const name = REELS[s.n]; if (!name) return;
  reels.push(s.reel = { c, k, name, uhd: REELS_4K.has(s.n), silent: SILENT.has(s.n), from: REEL_AT[s.n] || 0, el: null, tex: null, list: null, q: 0, fell: -1, retry: 3, live: false, ready: false, solid: false, held: false, shown: 0, off: false, box: '', hush: 0, stall: 0, asked: false, want: false, stale: false, t0: 0, free: false, src: false });
  if (!k) c.reel = s.reel;
});
// a melhor versão que o aparelho decodifica por hardware; sem hardware, H.264, a mais leve de decodificar
// as capas borradas só aparecem no menu: chegam depois da entrada, ou assim que ele abrir
let ghosts = false;
function loadGhosts() {
  if (ghosts) return; ghosts = true;
  for (const c of cards) fetchImg(file(face(c).n, 'g'), true).then(b => { queue.push(() => { c.ghost = upload(b, true); }); wake(); }).catch(() => {});
}
const lists = {}, codecs = uhd => lists[uhd] = lists[uhd] || (async () => {
  if (net.saveData || /2g|3g/.test(net.effectiveType || '')) return ['lite', 'h264'];
  const el = document.createElement('video'), hw = [], sw = [];
  const all = uhd ? [['hevc', 'hvc1.2.4.L153.B0', 3840], ['h264', 'avc1.640033', 2560]] : [['av1', 'av01.0.09M.10', 1920], ['hevc', 'hvc1.2.4.L123.B0', 1920], ['h264', 'avc1.64002a', 1920]];
  if (uhd && Math.max(screen.width, screen.height) * (devicePixelRatio || 1) <= 2560) all.reverse(); // tela sem pixels para 4K
  for (const [id, c, width] of all) {
    const contentType = `video/mp4; codecs="${c}"`; if (!el.canPlayType(contentType)) continue;
    let i = { supported: true };
    try { i = await navigator.mediaCapabilities.decodingInfo({ type: 'file', video: { contentType, width, height: width * 9 / 16, bitrate: uhd ? 8e6 : 5e6, framerate: 60 } }); } catch {}
    if (i.supported) i.smooth && i.powerEfficient ? hw.push(id) : sw.unshift(id);
  }
  if (uhd && sw.includes('h264')) sw.sort((a, b) => (b === 'h264') - (a === 'h264')); // sem hardware, 4K não roda liso
  return [...hw, ...sw, 'lite'];
})();
for (const r of reels) {
  const el = r.el = document.createElement('video');
  el.className = 'reel'; el.muted = el.defaultMuted = true; el.loop = el.playsInline = true; el.preload = 'auto';
  el.disablePictureInPicture = el.disableRemotePlayback = true; el.setAttribute('aria-hidden', 'true');
  const ok = () => { clearTimeout(r.stall); if (!el.seeking && !el.paused && el.readyState > 1) { r.ready = true; wake(); } };
  el.addEventListener('playing', ok); el.addEventListener('seeked', ok);
  el.addEventListener('error', () => { if (r.list && r.q < r.list.length - 1) { r.q++; load(r, el.currentTime); } });
  // rede que não acompanha: continua do mesmo ponto na versão leve
  el.addEventListener('waiting', () => { clearTimeout(r.stall); r.stall = setTimeout(() => {
    if (!r.list || !r.live) return; const lite = r.list.indexOf('lite'); if (el.readyState > 2 || lite <= r.q) return;
    if (r.shown) grab(r); r.fell = r.q; r.q = lite; load(r, el.currentTime);
  }, 2500); });
  // há navegador que aceita o som e pausa sozinho logo depois, sem dar erro: segue mudo até o primeiro gesto
  el.addEventListener('pause', () => {
    const ua = navigator.userActivation;
    if (r.want && r.live && !el.muted && !document.hidden && performance.now() - r.t0 < 2000 && !(ua && ua.hasBeenActive)) hushed(r);
  });
  el.addEventListener('webkitendfullscreen', () => { if (r.live) play(r); }); // o iPhone pausa ao sair do player dele
  stage.prepend(el);
}
function mount(r) { if (r.src) return; r.src = true; codecs(r.uhd).then(l => { r.list = l; load(r); }); }
function load(r, at = r.from) {
  r.ready = false; const el = r.el; el.src = `video/${r.name}.${r.list[r.q]}.mp4?v=1`;
  if (at) el.addEventListener('loadedmetadata', () => { el.currentTime = at; }, { once: true });
  if (r.live) play(r); wake();
}
function play(r, asked) {
  const el = r.el; if (asked) r.asked = true;
  if (!r.list || (calm.matches && !r.asked)) return; // movimento reduzido: só toca se pedirem
  r.want = true; r.t0 = performance.now(); blocked = false; el.muted = !sound || r.silent; if (sound) { if (el.paused) el.volume = 0; ramp(r, 1, el.currentTime < r.from + .3 ? 160 : 600); }
  const p = el.play(); ui();
  if (p) p.catch(e => { // som automático recusado: começa mudo e liga no primeiro clique, toque ou tecla
    if (e.name === 'NotAllowedError' && !el.muted) hushed(r);
  });
}
function hushed(r) { r.hush++; blocked = true; r.el.muted = true; ui(); if (r.live) r.el.play().catch(() => {}); }
function gesture() {
  for (const r of reels) if (!r.free) { r.free = true; if (r.el.paused && !r.live) { r.el.play().catch(() => {}); r.el.pause(); } } // o Safari libera o som por elemento, e só dentro de um gesto
  const r = reelOpen(); if (blocked && r && r.live) { eat = performance.now(); r.el.volume = 0; r.el.currentTime = r.from; play(r, true); } // o som chegou agora: o vídeo recomeça junto com ele
}
for (const e of ['mousedown', 'touchend', 'keydown']) document.addEventListener(e, gesture, { capture: true, passive: true });
for (const e of ['click', 'keyup']) addEventListener(e, () => setTimeout(() => { eat = 0; }));
function ramp(r, v, ms, done) {
  const el = r.el, id = ++r.hush, a = el.volume, t0 = performance.now();
  const f = () => { if (id !== r.hush) return; const k = clamp((performance.now() - t0) / ms, 0, 1); el.volume = clamp(mix(a, v, k * k * (3 - 2 * k)), 0, 1); if (k < 1) requestAnimationFrame(f); else if (done) done(); };
  f();
}
const reelOpen = () => { const c = cards[cur]; return mode === 'project' && c && !c.hk && c.slides[c.k].reel || null; };
function pause(r) { r.want = false; if (sound && !document.hidden) ramp(r, 0, 180, () => r.el.pause()); else { r.hush++; r.el.pause(); } }
// ao abrir um projeto com vídeo: baixa e volta ao começo; ele toca quando a capa pousa (reelFrame)
function cue(c) {
  const r = c.reel; if (!r) return; mount(r);
  if (!r.live && r.el.currentTime > r.from + .05) rewind(r);
}
// saiu de vista: volta ao começo já escondido, e a capa cobre até ele tocar de novo
function rewind(r) {
  r.stale = r.ready = r.held = false; r.hush++; r.el.pause();
  if (r.fell >= 0 && r.retry-- > 0) { r.q = r.fell; r.fell = -1; load(r); } else r.el.currentTime = r.from; // tinha caído para a versão leve: tenta a melhor de novo
}
function setSound(on) {
  const r = reelOpen(); if (!r || r.silent || performance.now() - eat < 1500) return; // este mesmo clique acabou de ligar o som
  sound = on; if (on) return play(r, true);
  blocked = false; ui(); ramp(r, 0, 220, () => { r.el.muted = true; });
}
/* tela cheia: o palco leva o vídeo e os nossos botões; no iPhone, que não permite isso, abre o player do sistema */
const full = () => document.fullscreenElement || document.webkitFullscreenElement || null;
let fsAt = 0;
function toggleFull() {
  if (full()) return (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  const r = reelOpen(), go = stage.requestFullscreen || stage.webkitRequestFullscreen; if (!r) return; if (r.el.paused) play(r, true);
  if (!go) { if (r.el.webkitEnterFullscreen) try { r.el.webkitEnterFullscreen(); } catch {} return; }
  const p = go.call(stage, { navigationUI: 'hide' });
  if (p) p.then(() => small && screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {});
}
for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, () => { fsAt = performance.now(); ui(); poke(); wake(); });
// controles: aparecem com o mouse sobre o vídeo e somem quando ele sai ou descansa; no toque, um toque os mostra
let restT = 0;
const rest = () => { clearTimeout(restT); for (const e of [ctl, stage]) e.classList.remove('show'); };
function poke() {
  if (!ctl.classList.contains('show')) for (const e of [ctl, stage]) e.classList.add('show');
  clearTimeout(restT); restT = setTimeout(() => ctl.matches(':hover') && !coarse.matches ? poke() : rest(), 2600);
}
const coarse = matchMedia('(hover:none)');
stage.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') poke(); });
stage.addEventListener('pointerup', e => { if (e.target === stage && e.pointerType !== 'mouse') poke(); });
ctl.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !full() && e.relatedTarget !== cv) rest(); });
ctl.addEventListener('click', e => { if (e.detail) { document.activeElement.blur(); poke(); } }); // clique não deixa foco: senão os botões não sumiriam
function grab(r) {
  if (!r.tex) {
    gl.bindTexture(gl.TEXTURE_2D, r.tex = gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  } else gl.bindTexture(gl.TEXTURE_2D, r.tex);
  r.held = true;
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, r.el); gl.generateMipmap(gl.TEXTURE_2D);
}
let sndBox = '', sndOn = false;
// leva o <video> pela mesma perspectiva da cena nos últimos pixels do pouso
function follow(r, still) {
  const c = r.c, q = heroRect(REEL), st = r.el.style, box = [q.x - q.w / 2, q.y - q.h / 2, q.w, q.h];
  if (box.join() !== r.box) { r.box = box.join(); st.left = box[0] + 'px'; st.top = box[1] + 'px'; st.width = q.w + 'px'; st.height = q.h + 'px'; }
  if (still) { st.transform = 'none'; return; }
  if (r.k) { const d = r.k - c.pos.x; st.transform = `translateY(${(d * H * .92).toFixed(3)}px) scale(${(1 - .08 * Math.abs(d)).toFixed(5)})`; return; }
  const X = W / 2 - q.x, Y = H / 2 - q.y, a = 2 / q.w, b = -2 / q.h, col = (v, k) => { const w = -v[2] / P * k; return [v[0] * k + X * w, -v[1] * k + Y * w, 0, w]; };
  st.transform = `matrix3d(${[...col(c.U, a), ...col(c.V, b), 0, 0, 1, 0, ...col(c.C, 1)].map(n => +n.toFixed(8)).join()})`;
}
function reelFrame(now) {
  let live = false, open = false;
  for (const r of reels) {
    const c = r.c, el = r.el; if (!el) continue;
    if (r.off) { el.classList.remove('on'); r.off = false; } // sai um quadro depois de a textura assumir: sem piscar
    const near = cur === c.i && c.k === r.k && !c.hk && mode === 'project' && c.h.x > .985 && c.o.x > .985 && Math.abs(c.pos.x - r.k) < .015;
    const still = near && c.h.x === 1 && c.o.x === 1 && c.pos.x === r.k;
    if (near) {
      open = true; ctl.classList.toggle('silent', r.silent); const box = W + 'x' + H;
      if (box !== sndBox) { sndBox = box; const q = heroRect(REEL), m = W < 700 ? 4 : 10; ctl.style.left = q.x + q.w / 2 - 88 - m + 'px'; ctl.style.top = q.y + q.h / 2 - 44 - m + 'px'; }
    }
    if (r.stale && !near && !r.shown && !r.off && cur === c.i && Math.abs(c.pos.x - r.k) > .98) rewind(r);
    if (near && !r.live) { // toda vez que o vídeo volta à tela: do começo e com som
      r.live = sound = true; if (r.stale) { r.stale = r.ready = false; el.currentTime = r.from; }
      if (!document.hidden) play(r);
    }
    const show = near && r.ready;
    if (show) { follow(r, still); if (!r.shown) { r.shown = now; el.classList.add('on'); } }
    else if (r.shown) { if (r.ready) grab(r); r.shown = 0; r.off = live = true; }
    if (!near && r.live) { r.live = false; r.stale = true; clearTimeout(r.stall); pause(r); }
    r.solid = show && now - r.shown > 240; if (show && !r.solid) live = true;
    if (r.held && c.i !== cur && c.h.x < .02) r.held = false;
  }
  if (open !== sndOn) { sndOn = open; ctl.classList.toggle('on', open); if (!open) { rest(); if (full()) toggleFull(); } }
  return live;
}

/* ---------- régua de progresso, com os traços do mmt.club ----------
   um traço por imagem do projeto aberto: os percorridos acesos, os próximos apagados.
   Segue a mesma mola das imagens, então acompanha até o arraste */
const TICKS = Math.max(...cards.map(c => c.slides.length)), read = $('read'); read.innerHTML = Array.from({ length: TICKS }, (_, i) => `<i style="--i:${i}"></i>`).join('');
const ticks = [...read.children], lit = spring(0, 16, 2e-3), shownLit = ticks.map(() => -1); let shownN = -1;
function ruler() {
  const c = cards[cur]; if (!c) { lit.t = 0; return; }
  const n = c.slides.length; lit.t = clamp(c.pos.x, 0, n - 1) + 1;
  if (n === shownN) return; shownN = n;
  read.style.setProperty('--n', n); ticks.forEach((e, i) => e.classList.toggle('on', n > 1 && i < n));
}
function drawRuler() {
  for (let i = 0; i < TICKS; i++) { const o = Math.round((.18 + .82 * clamp(lit.x - i, 0, 1)) * 100) / 100; if (o !== shownLit[i]) ticks[i].style.opacity = shownLit[i] = o; }
}

/* ---------- quadro ---------- */
let raf = 0, last = 0;
function wake() { if (!raf && ready !== null && gl) raf = requestAnimationFrame(frame); }
const wrap = a => ((a + SPAN / 2) % SPAN + SPAN) % SPAN - SPAN / 2;
const thumbs = cards.map(() => ({ x: 0, y: 0, w: 0, h: 0 }));

function layoutThumbs() {
  let sum = 0; for (const c of cards) sum += (tw + gap) * (1 - c.h.x);
  let x = W / 2 - (sum - gap) / 2;
  cards.forEach((c, i) => { const f = 1 - c.h.x, w = tw, t = thumbs[i]; t.w = w; t.h = th; t.x = x + w * f / 2; t.y = top0 + t.h / 2; x += (w + gap) * f; });
}
// pose de cada cartão = cena 3D → (miniatura → aberto), tudo em espaço de câmera
function pose(c) {
  const p = c.g, o = c.o.x, h = c.h.x, k = 1 - c.intro.x;
  const raw = wrap(p.a - yaw.x), a = clamp(raw + k * 26 * Math.sign(raw || 1), -78, 78) * RAD, ph = pitch.x * RAD;
  c.a = Math.abs(raw);
  const r = P * p.r * (1 + k * 1.1), ar = lead(c), sw = unit * p.s * p.r, sh = sw / ar;
  let X = r * Math.sin(a), Y = -p.y * H * p.r, Z = -r * Math.cos(a);
  const cp = Math.cos(ph), sp = Math.sin(ph); [Y, Z] = [Y * cp - Z * sp, Y * sp + Z * cp];
  c.sC = [X, Y, Z]; c.sw = sw; c.sh = sh; c.sa = a; c.sp = ph;
  let w = sw, hh = sh, aa = a, pp = ph, d = 0;
  if (o > 0) {
    const t = thumbs[c.i], q = heroRect(c.slides[c.hk].ar);
    d = -c.pos.x; const z = 1 - .08 * Math.min(1, Math.abs(d));
    const dx = mix(t.x, q.x, h) - W / 2, dy = H / 2 - mix(t.y, q.y + d * H * .92, h), dw = mix(t.w, q.w * z, h), dh = mix(t.h, q.h * z, h);
    X = mix(X, dx, o); Y = mix(Y, dy, o); Z = mix(Z, -P, o); w = mix(sw, dw, o); hh = mix(sh, dh, o); aa = a * (1 - o); pp = ph * (1 - o);
  }
  c.C[0] = X; c.C[1] = Y; c.C[2] = Z; c.w = w; c.hh = hh; c.d = d; orient(c, aa, pp, w, hh);
}
function orient(c, a, p, w, h) {
  const ca = Math.cos(a), sa = Math.sin(a), cp = Math.cos(p), sp = Math.sin(p);
  c.U[0] = ca * w / 2; c.U[1] = -sa * sp * w / 2; c.U[2] = sa * cp * w / 2;
  c.V[0] = 0; c.V[1] = cp * h / 2; c.V[2] = sp * h / 2;
}
function quad(tex, C, u, v, w, h, r, ar, alpha, blur, edge, on, focus = 0) {
  if (alpha < .004) return;
  const q = w / h, kx = q > ar ? 1 : q / ar, ky = q > ar ? ar / q : 1;
  gl.bindTexture(gl.TEXTURE_2D, tex || blank);
  gl.uniform3f(U.C, C[0], C[1], C[2]); gl.uniform3f(U.U, u[0], u[1], u[2]); gl.uniform3f(U.V, v[0], v[1], v[2]);
  gl.uniform2f(U.S, w / 2, h / 2); gl.uniform2f(U.K, kx, ky);
  gl.uniform1f(U.R, r); gl.uniform1f(U.A, alpha); gl.uniform1f(U.B, blur); gl.uniform1f(U.E, edge); gl.uniform1f(U.I, tex ? on : 0); gl.uniform1i(U.G, 0); gl.uniform1f(U.Y, focus);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
let blank;
const order = cards.slice(), far = cards.slice().sort((a, b) => b.p.r - a.p.r), yawAt = i => cards[i].g.a;
let t0 = 0;

// em voo ou trocando de imagem
const moving = () => { if (open.x !== open.t) return true; for (const c of cards) if (c.o.x !== c.o.t || c.h.x !== c.h.t || c.pos.x !== c.pos.t) return true; return false; };
// durante o movimento, a placa só recebe imagem se for a que está na tela
const hold = () => { const c = cards[cur]; return !!c && !!c.slides[c.k].tex && moving(); };
// vigia: se muitos quadros seguidos atrasam, alivia a cena até o fim da visita
let seen60 = 0, late = 0;
function watch(ms) {
  if (weak || !ready || intro || ms > 120) return; seen60++; if (ms > 21) late++;
  if (seen60 < 90) return; if (late > 20) { weak = true; root.classList.remove('glass'); try { sessionStorage.setItem('weak', '1'); } catch {} } seen60 = late = 0;
}

function frame(now) {
  raf = 0;
  if (last && !queue.length) watch(now - last);
  const dt = Math.min(.05, last ? (now - last) / 1000 : 1 / 60); last = now;
  if (queue.length && !hold() && !queue[0]()) queue.shift();
  if (drift && mode === 'home' && !calm.matches) { if (FEW) { t0 += dt; base = Math.sin(t0 * .32) * (tall ? 2 : 3); } else base += dt * 1.6; aim(); }
  let live = queue.length > 0 || (drift && mode === 'home' && !calm.matches);
  ruler(); for (const s of all) if (step(s, dt, now)) live = true;
  drawRuler();

  layoutThumbs(); for (const c of cards) pose(c);
  if (reelFrame(now)) live = true;
  if (weak) { const m = moving(); fit(m ? Math.min(dpr, 1.5) : dpr); if (m) live = true; } // parou: volta à resolução cheia
  const g = info.x * (1 - open.x), bg = 13 / 255 * open.x; // projeto aberto: fundo liso, #0D0D0D
  gl.clearColor(bg, bg, bg, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform2f(U.F, 2 * P / W, 2 * P / H);

  // fundo desfocado, só no menu da home: texturas já borradas que surgem no lugar de cada imagem
  if (g > .003) {
    gl.uniform1i(U.G, 1); gl.uniform2f(U.K, 1, 1); gl.uniform1f(U.Y, 0);
    for (const c of far) if (c.ghost) {
      const A = g * .32 * (1 - smooth(56, 68, c.a)); if (A < .004) continue;
      const pu = c.U.slice(), pv = c.V.slice(); orient(c, c.sa, c.sp, c.sw * 1.7, c.sh + c.sw * .7);
      gl.bindTexture(gl.TEXTURE_2D, c.ghost);
      gl.uniform3f(U.C, ...c.sC); gl.uniform3f(U.U, ...c.U); gl.uniform3f(U.V, ...c.V); gl.uniform1f(U.A, A);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); c.U = pu; c.V = pv;
    }
  }
  // aberto e parado fica sob as miniaturas; em voo, por cima
  const rank = c => c.i === cur ? (c.h.x > .985 ? .6 : 3) : c.h.x > .015 ? 2 : c.o.x;
  for (const c of cards) c.rank = rank(c);
  order.sort((a, b) => a.rank - b.rank || b.p.r - a.p.r);
  for (const c of order) {
    if (c.slides.some(s => s.reel && s.reel.solid)) continue; // o <video> já cobre a imagem
    const o = c.o.x, h = c.h.x, s0 = face(c), first = c.slides[0], lit = c.lit.x;
    let A = mix(clamp(1.12 - c.p.r * .34, .5, .8) + (FEW ? .12 : 0), .07, dim.x * (1 - lit)); A = mix(A, 1, lit);
    A *= 1 - smooth(56, 68, c.a); A = mix(A, 1, Math.min(1, o * 1.6)); A *= mix(1, c.fade.x, o * (1 - h));
    A *= s0.in.x * smooth(0, .8, c.intro.x) * mix(1, 0, info.x * (1 - o));
    const off = Math.min(1, Math.abs(c.d)) * h * o;
    const r = mix(c.sw * .035, mix(6, W < 700 ? 16 : 22, h), o);
    // a capa vira a primeira imagem durante o voo; já aberta, só a primeira imagem é desenhada
    const swap = c.cover && !c.hk && first.tex ? smooth(.12, .7, Math.min(o, h)) * first.in.x : 0;
    if (swap < .999) quad(s0.hi || s0.tex, c.C, c.U, c.V, c.w, c.hh, r, s0.ar, A * (1 - off * off), off * 3, (c.reel ? 0 : .1 * o) + (focus === c.i ? .8 : 0), s0.in.x, c.p.focus || 0);
    if (swap) quad(first.hi || first.tex, c.C, c.U, c.V, c.w, c.hh, r, first.ar, swap * (1 - off * off) * mix(1, c.fade.x, o * (1 - h)), off * 3, c.reel ? 0 : .1 * o, 1);
    if (c.reel && c.reel.held && !c.hk) quad(c.reel.tex, c.C, c.U, c.V, c.w, c.hh, r, REEL, smooth(.15, .85, Math.min(o, h)) * (1 - off * off), off * 3, 0, 1);
    // na saída, a imagem que estava aberta encolhe junto e se dissolve na capa
    if (c.hk) { const s = c.slides[c.hk], q = Math.min(o, h), v = s.reel && s.reel.held; quad(v ? s.reel.tex : s.hi || s.tex, c.C, c.U, c.V, c.w, c.hh, r, s.ar, smooth(.15, .85, q), 0, s.reel ? 0 : .1 * o, v ? 1 : s.in.x); }
    if (h * o > .01 && c.slides.length > 1) for (let k = 1; k < c.slides.length; k++) {
      if (k === c.hk) continue;
      const d = k - c.pos.x, ad = Math.min(1, Math.abs(d)); if (ad >= .995) continue;
      const s = c.slides[k], R = heroRect(s.ar), z = 1 - .08 * ad;
      const C = [R.x - W / 2, H / 2 - (R.y + d * H * .92), -P];
      const v = s.reel && s.reel.held;
      quad(v ? s.reel.tex : s.hi || s.tex, C, [R.w * z / 2, 0, 0], [0, R.h * z / 2, 0], R.w * z, R.h * z, r, s.ar, (1 - ad * ad) * h * o, ad * 3, s.reel ? 0 : .1, v ? 1 : s.in.x);
    }
  }
  if (mode === 'home' && lastPt && !dragging) pick(lastPt[0], lastPt[1]);
  // solta o estado de saída quando o cartão chega
  for (const c of cards) if (c.i !== cur) { if (c.hk && Math.min(c.o.x, c.h.x) < .02) c.hk = 0; if (c.o.x < .01 && c.o.t === 0 && c.o.next === null && c.h.x) set(c.h, 0); }
  if (live) wake(); else last = 0;
}

/* ---------- câmera e cursor ---------- */
let lastPt = null, dragging = false;
function aim() {
  if (FEW && !dragging) { const l = tall ? 6 : LIMIT; base = clamp(base, -l, l); }
  const k = mode === 'home' ? 1 : .18;
  yaw.t = base + mx * REACH * k; pitch.t = my * 7 * k; wake();
}
function hit(x, y) {
  const dx = x - W / 2, dy = H / 2 - y, dz = -P;
  for (let i = order.length - 1; i >= 0; i--) {
    const c = order[i]; if (c.a > 62 && c.o.x < .5) continue;
    const u = c.U, v = c.V, n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const den = n[0] * dx + n[1] * dy + n[2] * dz; if (Math.abs(den) < 1e-6) continue;
    const t = (n[0] * c.C[0] + n[1] * c.C[1] + n[2] * c.C[2]) / den; if (t <= 0) continue;
    const q = [dx * t - c.C[0], dy * t - c.C[1], dz * t - c.C[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    if (Math.abs(dot(q, u)) <= dot(u, u) && Math.abs(dot(q, v)) <= dot(v, v)) return c.i;
  }
  return -1;
}
// passar o mouse já começa a baixar o vídeo: ao abrir, ele entra tocando
let warmT = 0;
function warm(i) { clearTimeout(warmT); const r = i >= 0 && cards[i].reel; if (r && !r.src && !net.saveData) warmT = setTimeout(() => mount(r), 90); }
const onReel = (x, y) => { if (!reelOpen()) return false; const q = heroRect(REEL); return Math.abs(x - q.x) <= q.w / 2 && Math.abs(y - q.y) <= q.h / 2; };
function setHover(i) {
  if (i === hover) return; hover = i; cv.classList.toggle('over', i >= 0); warm(i);
  if (mode === 'home') {
    const g = i < 0 ? null : PROJECTS[i].group;
    to(dim, i < 0 ? 0 : 1); cards.forEach(c => to(c.lit, c.i === i ? 1 : g && c.p.group === g ? .55 : 0));
  } else if (mode === 'project') {
    const vis = cards.filter(c => c.i !== cur), at = vis.findIndex(c => c.i === i);
    vis.forEach((c, j) => to(c.fade, at < 0 || j === at ? 1 : .2)); if (cur >= 0) to(cards[cur].fade, 1);
  }
}
function pick(x, y) {
  if (mode === 'home') setHover(intro ? -1 : hit(x, y));
  else if (mode === 'project') {
    let i = -1;
    if (y < top0 + th * 1.55) for (const c of cards) { const t = thumbs[c.i]; if (c.i !== cur && Math.abs(x - t.x) <= t.w / 2 + gap / 2 && y <= top0 + t.h) i = c.i; }
    setHover(i); hot(i < 0 && onReel(x, y));
  } else setHover(-1);
}
const hot = on => { on ? poke() : rest(); };

let down = null;
const seen = () => { drift = false; };
cv.addEventListener('pointerdown', e => {
  if (e.button) return; cv.setPointerCapture(e.pointerId); seen();
  down = { x: e.clientX, y: e.clientY, b: base, p: cur >= 0 ? cards[cur].pos.x : 0, mx, my, moved: false, touch: e.pointerType !== 'mouse', v: 0, lx: e.clientX, ly: e.clientY, lt: e.timeStamp };
});
cv.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') lastPt = [e.clientX, e.clientY];
  if (!down) {
    if (e.pointerType !== 'mouse') return;
    seen(); mx = e.clientX / W * 2 - 1; my = e.clientY / H * 2 - 1; aim(); pick(e.clientX, e.clientY); return;
  }
  const dx = e.clientX - down.x, dy = e.clientY - down.y;
  if (!down.moved && Math.hypot(dx, dy) > 6) { down.moved = dragging = true; cv.classList.add('drag'); if (mode === 'home') { yaw.w = 16; setHover(-1); } }
  const dtm = Math.max(1, e.timeStamp - down.lt), inst = (mode === 'project' ? e.clientY - down.ly : e.clientX - down.lx) / dtm;
  down.v = mix(down.v, inst, .4); down.lx = e.clientX; down.ly = e.clientY; down.lt = e.timeStamp;
  if (!down.moved) return;
  if (mode === 'home') { base = down.b - dx / P / RAD * .85; if (FEW && Math.abs(base) > LIMIT) base = Math.sign(base) * (LIMIT + (Math.abs(base) - LIMIT) * .25); if (down.touch) my = clamp(down.my - dy / H * 2, -1, 1); aim(); }
  else if (mode === 'project') {
    const c = cards[cur], n = c.slides.length - 1; let p = down.p - dy / (H * .92);
    if (p < 0) p *= .3; if (p > n) p = n + (p - n) * .3;
    c.pos.w = 30; to(c.pos, p);
  }
});
function release(e) {
  if (!down) return; const D = down; down = null; dragging = false; cv.classList.remove('drag');
  const v = e.timeStamp - D.lt > 80 ? 0 : D.v;
  if (mode === 'home' && D.moved) {
    yaw.w = 5; base -= v * 260 / P / RAD;
    if (!D.touch) { const n = e.clientX / W * 2 - 1; base += (mx - n) * REACH; mx = n; my = e.clientY / H * 2 - 1; }
    aim();
  } else if (mode === 'project' && D.moved) {
    const c = cards[cur]; c.pos.w = 9; const moved = c.pos.t - D.p;
    const dir = v < -.35 || moved > .16 ? 1 : v > .35 || moved < -.16 ? -1 : 0;
    const edge = (dir > 0 && c.k === c.slides.length - 1) || (dir < 0 && c.k === 0);
    if (dir && !edge) go(c.k + dir); else if (edge && (Math.abs(v) > .35 || Math.abs(moved) > .1)) { to(c.pos, c.k); nav(dir); } else to(c.pos, c.k);
  } else if (!D.moved && e.type === 'pointerup') tap(e.clientX, e.clientY, D.touch);
}
cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release);
document.addEventListener('pointerleave', e => { lastPt = null; setHover(-1); if (e.pointerType === 'mouse') rest(); });
cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !ctl.contains(e.relatedTarget)) rest(); if (!down) { lastPt = null; setHover(-1); } });

function tap(x, y, touch) {
  if (mode === 'info') return toggleInfo();
  if (mode === 'home') { const i = hit(x, y); if (i >= 0) openP(i); return; }
  if (mode !== 'project') return;
  let i = -1; for (const c of cards) { const t = thumbs[c.i]; if (c.i !== cur && Math.abs(x - t.x) <= t.w / 2 + gap / 2 && y <= top0 + t.h + (touch ? 8 : 0)) i = c.i; }
  if (i >= 0) return openP(i);
  if (noted) return toggleNote(false);
  if (onReel(x, y)) return touch && ctl.classList.contains('show') ? rest() : poke(); // o som só muda no botão: um clique duplo na capa não silencia
  const c = cards[cur], r = heroRect(c.slides[c.k].ar);
  if (Math.abs(x - r.x) > r.w / 2 + 8 || Math.abs(y - r.y) > r.h / 2 + 8) closeP();
}
let wl = 0, wt = 0, ws = 0, wa = 0;
addEventListener('wheel', e => {
  if ($('info').contains(e.target)) return; e.preventDefault(); if (full()) return; seen(); lastPt = e.target === cv ? [e.clientX, e.clientY] : null;
  const m = e.deltaMode ? 24 : 1, dy = (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * m;
  if (mode === 'home') { base += clamp(dy, -160, 160) * .055; aim(); return; }
  if (mode !== 'project') return;
  // um gesto = uma imagem, mesmo com a inércia do trackpad
  const t = e.timeStamp, fresh = t - wt > 160, kick = Math.abs(dy) > Math.abs(wl) * 1.7 && Math.abs(dy) > 30 && t - ws > 420;
  if (fresh || kick) wa = 0; wt = t; wl = dy;
  if (wa === null) return; wa += dy;
  if (Math.abs(wa) > 24 && t - ws > 260) { nav(Math.sign(wa)); ws = t; wa = null; }
}, { passive: false });

/* ---------- projeto ---------- */
const url = id => { try { history[location.hash ? 'replaceState' : 'pushState'](null, '', '#' + id); } catch {} };
function setMode(m) {
  document.querySelector('meta[name=theme-color]').content = m === 'project' ? '#0D0D0D' : '#000000'; mode = m; root.dataset.mode = m; if (m !== 'project') hot(false); ui(); }
function leave(c) { c.hk = c.k; set(c.pos, 0); c.k = 0; }

function openP(i, quiet) {
  if (i === cur) return; seen();
  const prev = cur, first = prev < 0; hover = -2; setHover(-1);
  if (prev >= 0) { const c = cards[prev]; leave(c); to(c.h, 0); }
  cur = i; const c = cards[i]; c.hk = 0; c.k = 0; set(c.pos, 0);
  if (first) {
    set(lit, 0); cards.forEach(k => { to(k.lit, 0); to(k.fade, 1); });
    to(open, 1); to(dim, 0); to(c.o, 1); to(c.h, 1);
    cards.filter(k => k !== c).sort((a, b) => a.i - b.i).forEach((k, n) => { to(k.o, 1, 40 + n * 28); to(k.h, 0); });
  } else { to(c.o, 1); to(c.h, 1); }
  loadSlide(c.slides[0]);
  if (mode === 'info') to(info, 0);
  setMode('project'); if (noted) { fillNote(); $('note').getAnimations({ subtree: true }).forEach(x => x.finish()); $('note').animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.16,1,.3,1)' }); } cue(c); aim(); if (!quiet) url(PROJECTS[i].id);
  setTimeout(() => { if (cur === i) { around(c); trim(); sharpen(); } }, FEW ? 1100 : 380);
}
function closeP(quiet) {
  if (cur < 0) return; clearTimeout(sharpT); setTimeout(() => cur < 0 && trim(), 1500); const c = cards[cur]; leave(c); cur = -1; hover = -2;
  to(open, 0); to(c.o, 0); cards.filter(k => k !== c).forEach((k, n) => { to(k.o, 0, 30 + n * 22); to(k.fade, 1); });
  // a câmera gira para receber a imagem de volta à vista
  const off = wrap(c.g.a - (base + mx * REACH)); if (Math.abs(off) > 34) base += off - Math.sign(off) * 24;
  toggleNote(false); setMode('home'); setHover(-1); aim();
  if (!quiet) try { history.replaceState(null, '', location.pathname + location.search); } catch {}
}

function go(k) {
  const c = cards[cur]; if (c.hk) return; c.k = k; c.pos.w = 9; to(c.pos, k); around(c);
  hot(false); sharpen(); ui();
}
function nav(d) {
  if (cur < 0) return; const c = cards[cur], k = c.k + d;
  if (k >= 0 && k < c.slides.length) go(k); else openP((cur + d + N) % N);
}
function toggleInfo() {
  seen(); loadGhosts(); const on = mode !== 'info'; to(info, on ? 1 : 0); setHover(-1); setMode(on ? 'info' : 'home'); aim();
}

/* ---------- painel do projeto: nome, descrição e live site ---------- */
let noted = false;
function fillNote() {
  const c = cards[cur]; if (!c) return; const t = T[lang], [title, , about] = c.p[lang], L = c.p.link;
  $('nt').textContent = title; $('nd').textContent = about; $('nr').textContent = c.p.role || ROLE; $('nl').hidden = !L;
  if (L) { $('na').href = L[1]; $('na').setAttribute('aria-label', `${t.live}, ${title} (${t.tab})`); }
  sizeNote();
}
// a barra abre só até a altura do conteúdo
const sizeNote = () => $('bar').style.setProperty('--note', $('note').offsetHeight + 64 + 'px');
function toggleNote(on = !noted) {
  if (on === noted || (on && mode !== 'project')) return; if (on) fillNote();
  noted = on; root.toggleAttribute('data-note', on); ui();
}

/* ---------- interface ---------- */
function ui() {
  const t = T[lang], c = cards[cur];
  if (c) {
    const n = c.slides.length;
    $('live').textContent = `${c.p[lang][0]}, ${c.k + 1} ${t.of} ${n}`;
  }
  snd.setAttribute('aria-pressed', audible()); snd.setAttribute('aria-label', audible() ? t.off : t.on);
  fsb.setAttribute('aria-pressed', !!full()); fsb.setAttribute('aria-label', full() ? t.small : t.full);
  $('app').setAttribute('aria-label', mode === 'home' ? t.open : t.close); $('app').setAttribute('aria-expanded', mode === 'info');
  const inP = mode === 'project' && c;
  $('name').setAttribute('aria-label', inP ? `${c.p[lang][0]}, ${t.about}` : t.home); inP ? $('name').setAttribute('aria-expanded', noted) : $('name').removeAttribute('aria-expanded');
  $('up').setAttribute('aria-label', t.up); $('dn').setAttribute('aria-label', t.dn);
}
function text() {
  root.lang = lang === 'pt' ? 'pt-BR' : 'en'; const t = T[lang];
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = t[e.dataset.t]);
  $('pt').setAttribute('aria-pressed', lang === 'pt'); $('en').setAttribute('aria-pressed', lang === 'en');
  [...$('list').children].forEach((li, i) => li.firstChild.textContent = PROJECTS[i][lang][0]); fillNote(); ui();
}
const setLang = l => { lang = l; try { localStorage.setItem('lang', l); } catch {} text(); };
$('wm').innerHTML = [...'João Sena'].map((c, i) => c === ' ' ? ' ' : `<i style="--i:${i}">${c}</i>`).join('');
{ // e-mail montado em tempo de execução: não fica legível no HTML para robôs de spam
  const u = ['senadegusmao', 'gmail.com'].join('@'), m = $('mail'); m.href = 'mailto:' + u; m.firstChild.textContent = u;
}
$('list').innerHTML = PROJECTS.map(() => '<li><button></button></li>').join('');
[...$('list').querySelectorAll('button')].forEach((b, i) => {
  b.onclick = () => openP(i);
  b.onfocus = () => { if (!b.matches(':focus-visible')) return; seen(); focus = i; lastPt = null; if (mode === 'home') { base = yawAt(i) - mx * REACH + yawTurn(i); aim(); } setHover(i === cur ? -1 : i); wake(); };
  b.onblur = () => { focus = -1; setHover(-1); wake(); };
});
const yawTurn = i => Math.round((base + mx * REACH - yawAt(i)) / SPAN) * SPAN;
$('pt').onclick = () => setLang('pt'); $('en').onclick = () => setLang('en');
$('app').onclick = () => noted ? toggleNote(false) : mode === 'project' ? closeP() : toggleInfo();
$('name').onclick = () => mode === 'project' ? toggleNote() : mode === 'info' ? toggleInfo() : (seen(), base = Math.round((base + mx * REACH) / SPAN) * SPAN - mx * REACH, aim());
snd.onclick = () => setSound(!audible()); fsb.onclick = toggleFull;
$('up').onclick = () => nav(-1); $('dn').onclick = () => nav(1);
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key;
  if (reelOpen()) { if (k === 'm' || k === 'M') return setSound(!audible()); if (k === 'f' || k === 'F') return toggleFull(); }
  if (full() || (k === 'Escape' && performance.now() - fsAt < 400)) return; // em tela cheia o Esc só sai dela
  if (k === 'Escape') { if (noted) toggleNote(false); else if (mode === 'project') closeP(); else if (mode === 'info') toggleInfo(); return; }
  if (mode === 'project') {
    if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); nav(k === 'ArrowDown' ? 1 : -1); }
    if (k === 'ArrowRight' || k === 'ArrowLeft') { e.preventDefault(); openP((cur + (k === 'ArrowRight' ? 1 : -1) + N) % N); }
  } else if (mode === 'home' && (k === 'ArrowRight' || k === 'ArrowLeft')) { seen(); base += k === 'ArrowRight' ? 17 : -17; aim(); }
});
// endereços antigos continuam abrindo o projeto certo
const named = () => PROJECTS.findIndex(p => [p.id, ...(p.was || [])].includes(location.hash.slice(1)));
const route = () => { const i = named(); if (i >= 0) openP(i, true); else if (cur >= 0) closeP(true); };
addEventListener('popstate', route); addEventListener('hashchange', route);
addEventListener('resize', () => { if (gl) resize(); if (noted) sizeNote(); });
document.addEventListener('visibilitychange', () => { last = 0; for (const r of reels) if (r.live) document.hidden ? pause(r) : play(r); if (!document.hidden) wake(); });
// voltou pelo histórico, com a página guardada na memória: vale como abrir o link de novo
addEventListener('pageshow', e => { if (e.persisted) for (const r of reels) if (r.live) { sound = true; r.el.currentTime = r.from; if (!document.hidden) play(r); } });

/* ---------- início ---------- */
let intro = true;
function plain() {
  root.classList.add('nogl'); root.classList.remove('boot'); ready = null; setMode('home');
  $('plain').innerHTML = PROJECTS.map(p => `<section id="${p.id}"><h2>${p[lang][0]}</h2><p>${p[lang][2]}</p>${p.imgs.map(n => REELS[n] ? `<video src="video/${REELS[n]}.h264.mp4?v=1" poster="${file(n, 'm')}" preload="none" muted autoplay loop playsinline controls></video>` : `<img loading="lazy" src="${file(n, 'm')}" alt="${p[lang][0]}">`).join('')}</section>`).join('');
}
async function start() {
  text();
  if (!gl) return plain();
  try { initGL(); } catch (e) { console.error(e); return plain(); }
  cv.addEventListener('webglcontextlost', e => {
    e.preventDefault(); let again = true;
    try { again = Date.now() - (+sessionStorage.getItem('gl') || 0) < 3e4; sessionStorage.setItem('gl', Date.now()); } catch {}
    if (again) plain(); else location.reload(); // uma nova tentativa; se cair de novo, lista simples
  });
  blank = upload(new ImageData(1, 1), false);
  resize(); root.classList.remove('boot');
  { const c = cards[named()]; if (c && c.reel) mount(c.reel); } // link direto: o vídeo vem primeiro
  const slow = new Promise(r => setTimeout(r, 2200)); // rede lenta: entra com o que já chegou, o resto surge no lugar
  await Promise.race([slow, Promise.all([Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]), ...cards.map(async c => {
    await loadSlide(face(c), 't'); if (!ready) set(face(c).in, 1);
  })])]);
  ready = true;
  setTimeout(() => {
    setMode('home'); set(yaw, FEW ? -13 : -34); aim();
    far.forEach((c, i) => to(c.intro, 1, 60 + i * 70));
    const linked = named() >= 0;
    setTimeout(() => { intro = false; if (linked) route(); }, calm.matches ? 0 : linked ? 700 : 1100);
    // depois da entrada: capas em tamanho cheio e, com folga de rede e CPU, o resto no cache
    const idle = window.requestIdleCallback || (f => setTimeout(f, 300));
    const rest = small || net.saveData || KEEP ? [] : PROJECTS.flatMap(p => p.cover ? p.imgs : p.imgs.slice(1));
    const pull = () => { const k = rest.shift(); if (k === undefined) return; const im = new Image(); im.onload = im.onerror = () => idle(pull); im.src = file(k, 'm'); };
    // capa em tamanho cheio também no celular: são só duas e a tela é Retina
    setTimeout(() => cards.reduce((q, c) => q.then(() => small && !FEW ? 0 : loadSlide(face(c))), Promise.resolve())
      .then(() => FEW && cards.flatMap(c => KEEP ? c.slides : c.slides.slice(0, 1)).reduce((q, s) => q.then(() => new Promise(r => idle(r))).then(() => loadSlide(s)), Promise.resolve())), 1300);
    setTimeout(pull, 3200); setTimeout(loadGhosts, 1800);
  }, 260);
}
start();
}
