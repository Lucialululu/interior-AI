import gsap from '/node_modules/gsap/index.js';

/* 100 bpm: one beat is 0.6 s, one bar 2.4 s. Scenes change on bars. */
const FPS = 60, END = 33.6;
const $ = (s) => document.querySelector(s);
const cues = []; // sound cues, read by audio.py
const cue = (t, name, v = 1) => cues.push({ t, name, v });
const tl = gsap.timeline({ paused: true });
tl.set({}, {}, END);
const win = (f) => $(f).contentWindow;
const app = () => win('#app');
const module = (w, path) => w.eval(`import('${path}')`); // the site's own running module

/* ---------- Lettering ---------- */
function say(text, { x = 960, y = 540, size = 104, track = 0.02, from, to, align = 'center', scrim = true, slow = 1 }) {
  const n = document.createElement('div');
  n.className = 'say';
  n.style.cssText = `font-size:${size}px;letter-spacing:${track}em;left:${x}px;top:${y}px;`;
  for (const ch of text) { const s = document.createElement('span'); s.textContent = ch; n.append(s); }
  $('#says').append(n);
  gsap.set(n, { xPercent: align === 'center' ? -50 : 0, yPercent: -50 });
  tl.set(n, { visibility: 'visible' }, from);
  tl.fromTo(n.children, { opacity: 0, filter: 'blur(14px)', y: size * 0.32 }, { opacity: 1, filter: 'blur(0px)', y: 0, duration: 0.7 * slow, ease: 'power3.out', stagger: { amount: 0.32 * slow, from: align === 'center' ? 'center' : 'start' } }, from);
  tl.fromTo(n, { scale: 1 }, { scale: 1.045, duration: to - from + 0.5, ease: 'none' }, from);
  if (to < END) {
    tl.to(n.children, { opacity: 0, filter: 'blur(12px)', duration: 0.4, ease: 'power2.in', stagger: { amount: 0.1, from: 'edges' } }, to);
    tl.set(n, { visibility: 'hidden' }, to + 0.55);
  }
  if (scrim) { // the scene falls out of focus behind the words, and back in after them
    tl.to('#scrim', { opacity: 0.75, duration: 0.6 }, from).to('#scrim', { opacity: 0, duration: 0.6 }, to);
    tl.fromTo('#cam', { filter: 'blur(0px)' }, { filter: 'blur(20px)', duration: 0.55, ease: 'power2.out', immediateRender: false }, from - 0.1);
    tl.to('#cam', { filter: 'blur(0px)', duration: 0.7, ease: 'power2.inOut' }, to).set('#cam', { filter: 'none' }, to + 0.71);
  }
  return n;
}

/* ---------- Scenes ---------- */
const PHONE = 26.4, LAST = 28.8;
const spine = { v: -9 }; // height of the top of the spine, while the film sets it
let cards = [];
function build(samples) {
  // opening: the spine rises, the name arrives
  tl.fromTo('#dark', { opacity: 1 }, { opacity: 0, duration: 0.5, ease: 'power1.out' }, 0);
  tl.fromTo(spine, { v: -4.6 }, { v: -1.0, duration: 2.6, ease: 'power3.out' }, 0);
  say('Interior', { from: 0.45, to: 3.35, size: 214, track: 0.1, y: 400, scrim: false, slow: 1.35 });
  say('A private gallery for rooms you love', { from: 1.1, to: 3.3, size: 40, track: 0.06, y: 560, scrim: false });
  cue(0, 'rise'); cue(2.4, 'bell');

  say('Drop in pictures', { from: 4.95, to: 6.15, size: 116 });
  cue(4.8, 'whoosh');

  // six samples in the hand, then let go
  cards = samples.map((src, i) => { const n = new Image(); n.src = src; n.className = 'held'; $('#hand').append(n); return n; });
  cards.forEach((n, i) => {
    const k = i - 2.5;
    tl.set(n, { visibility: 'visible' }, 6.2);
    tl.fromTo(n, { rotation: k * 2, xPercent: -50, yPercent: -40, scale: 0.7, opacity: 0 }, { rotation: k * 7.5, xPercent: -50 + k * 17, yPercent: -62 + Math.abs(k) * 5, scale: 1, opacity: 1, duration: 0.55, ease: 'back.out(1.6)' }, 6.2 + i * 0.03);
    tl.to(n, { scale: 0.3, opacity: 0, rotation: k * 22, yPercent: -20, duration: 0.42, ease: 'power2.in' }, DROP + i * 0.025);
  });
  cue(6.25, 'cards'); cue(DROP, 'drop');
  say('Claude', { from: 8.1, to: 10.2, size: 96, x: 110, y: 480, align: 'left', scrim: false });
  say('sorts them', { from: 8.25, to: 10.2, size: 96, x: 110, y: 592, align: 'left', scrim: false });
  for (let i = 0; i < 6; i++) cue(DROP + 0.45 + i * 0.12, 'glass', i);
  for (let i = 0; i < 6; i++) cue(DROP + 3.0 + i * 0.09, 'suck', i);

  cue(10.8, 'whoosh');
  say('You wander through them', { from: 14.55, to: 16.1, size: 104 });
  cue(14.4, 'whoosh'); cue(16.8, 'big');

  // the phone
  tl.set('#phones', { visibility: 'visible' }, PHONE - 0.3).fromTo('#phones', { opacity: 0 }, { opacity: 1, duration: 0.3 }, PHONE - 0.3);
  gsap.set('#pa', { left: 1010, top: 118 }); gsap.set('#pb', { left: 1440, top: 92 });
  tl.fromTo('#pa', { y: 1050, rotation: -14 }, { y: 0, rotation: -4, duration: 1.05, ease: 'power3.out' }, PHONE - 0.2);
  tl.fromTo('#pb', { y: 1150, rotation: 15 }, { y: 0, rotation: 4, duration: 1.05, ease: 'power3.out' }, PHONE - 0.05);
  tl.to('#pa', { y: -20, rotation: -3, duration: 1.6, ease: 'none' }, PHONE + 0.85).to('#pb', { y: -28, rotation: 3, duration: 1.5, ease: 'none' }, PHONE + 1);
  say('Take it', { from: PHONE + 0.1, to: 28.35, size: 150, x: 110, y: 460, align: 'left', scrim: false });
  say('with you', { from: PHONE + 0.25, to: 28.35, size: 150, x: 110, y: 632, align: 'left', scrim: false });
  cue(PHONE - 0.2, 'whoosh');

  // the end: back where it began
  tl.to('#dark', { opacity: 1, duration: 0.35, ease: 'power2.in' }, LAST - 0.4).set('#phones', { visibility: 'hidden' }, LAST);
  tl.to('#dark', { opacity: 0, duration: 0.8 }, LAST);
  tl.fromTo(spine, { v: -5 }, { v: -1.0, duration: 2.4, ease: 'power3.out', immediateRender: false }, LAST);
  say('Interior', { from: LAST + 0.15, to: END, size: 214, track: 0.1, y: 400, scrim: false, slow: 1.4 });
  say('A private gallery for rooms you love', { from: LAST + 0.95, to: END, size: 40, track: 0.06, y: 560, scrim: false });
  tl.to('#dark', { opacity: 1, duration: 0.7, ease: 'power1.in' }, END - 0.75);
  cue(LAST, 'end');
}

/* ---------- Camera over the page: focus in page pixels, and zoom ---------- */
const cam = { x: 640, y: 360, z: 1 };
function camera() {
  const shot = (t, d, to, ease = 'sine.inOut') => tl.to(cam, { ...to, duration: d, ease }, t);
  shot(3.7, 1.1, { x: 760, y: 330, z: 1.14 });      // the two choices
  shot(4.8, 0.9, { x: 640, y: 360, z: 1 }, 'power2.inOut');
  shot(7.5, 3.0, { x: 800, y: 360, z: 1.12 });      // pictures being read
  shot(10.7, 1.0, { x: 640, y: 360, z: 1 });     // rooms
  shot(11.7, 2.6, { x: 600, y: 360, z: 1.05 }, 'none');
  shot(14.4, 0.9, { x: 640, y: 360, z: 1 }, 'power2.inOut');
  shot(20.95, 0.85, { x: 960, y: 372, z: 1.36 }, 'power2.inOut'); // everything known about it
  shot(22.45, 0.75, { x: 640, y: 360, z: 1 }, 'power2.inOut');
}
function view() {
  const s = 1.5 * cam.z, w = 960 / s, h = 540 / s;
  return { s, x: gsap.utils.clamp(w, 1280 - w, cam.x), y: gsap.utils.clamp(h, 720 - h, cam.y) };
}
const toPage = ([x, y]) => { const v = view(); return { x: 960 + (x - v.x) * v.s, y: 540 + (y - v.y) * v.s }; };

/* ---------- The mouse. Points are [time, x, y] or [time, selector] in page pixels ---------- */
const DROP = 7.2;
const room = (n) => `.rooms li:nth-child(${n}) a`;
const PATH = [
  [3.55, 420, 640], [3.95, 380, 420], [4.3, '.entry a:nth-child(2)'], [4.8, '.entry a:nth-child(2)'], [5.2, 900, 420], [5.5, null],
  [6.2, 330, 760], [6.7, 640, 470], [7.05, 840, 350], [7.25, 850, 345], [7.7, 900, 560], [8.1, null],
  [10.1, 1180, 420], [10.55, '.menu a:nth-child(1)'], [10.85, '.menu a:nth-child(1)'], [11.35, 560, 240], [11.85, room(6)], [12.45, room(6)],
  [12.85, room(3)], [13.35, room(3)], [13.7, room(1)], [14.5, room(1)], [15.1, 420, 520], [15.7, 760, 560], [16.4, 980, 420], [17.1, 1010, 250], [17.8, 760, 180],
  [18.6, 420, 420], [19.2, 560, 560], [19.8, 760, 400], [20.25, 690, 330], [20.5, 690, 330], [21.2, 880, 470], [21.9, 1010, 520], [22.5, 1130, 420], [23.15, '.detail__close'], [23.45, '.detail__close'],
  [23.8, 1130, 170], [24.3, '.menu__view'], [24.65, '.menu__view'], [25.2, 900, 300], [25.8, 560, 420], [26.5, 420, 380], [26.7, null],
  [28.9, 1300, 620], [29.6, 960, 560], [30.3, 420, 600], [31.0, 300, 420], [31.8, 640, 520], [32.6, 980, 460], [33.7, 1100, 560],
];
const CLICKS = [4.8, 10.8, 14.4, 20.4, 23.4, 24.6];
function place(p) {
  if (typeof p[1] !== 'string') return p[1] === null ? null : p.slice(1);
  const r = app().document.querySelector(p[1])?.getBoundingClientRect();
  return r ? [r.left + Math.min(r.width * 0.5, 130), r.top + r.height / 2] : [640, 360];
}
function along(t) {
  const i = PATH.findLastIndex((p) => p[0] <= t);
  const a = PATH[i], b = PATH[i + 1];
  if (!a || a[1] === null || !b) return null;
  const A = place(a), B = place(b);
  if (!B) return A;
  const near = (p) => (p && p[1] !== null ? place(p) : null);
  const P = near(PATH[i - 1]), Q = near(PATH[i + 2]);
  const u = (t - a[0]) / (b[0] - a[0]);
  const hold = (p) => typeof p[1] === 'string'; // come to rest on things that are pressed
  return [0, 1].map((k) => {
    const m0 = P && !hold(a) ? ((B[k] - P[k]) / (b[0] - PATH[i - 1][0])) * (b[0] - a[0]) * 0.8 : 0;
    const m1 = Q && !hold(b) ? ((Q[k] - A[k]) / (PATH[i + 2][0] - a[0])) * (b[0] - a[0]) * 0.8 : 0;
    return (2 * u ** 3 - 3 * u * u + 1) * A[k] + (u ** 3 - 2 * u * u + u) * m0 + (-2 * u ** 3 + 3 * u * u) * B[k] + (u ** 3 - u * u) * m1;
  });
}
const held = (t) => t >= 6.1 && t < DROP + 0.5; // a file drag: the browser sends no mouse moves

/* ---------- What the person does ---------- */
const todo = [];
const at = (t, fn) => todo.push({ t, fn });
const key = (name) => { const w = app(); w.document.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: name, bubbles: true })); };
const wheel = (w, dy) => w.document.querySelector('canvas').dispatchEvent(new w.WheelEvent('wheel', { deltaY: dy, bubbles: true, cancelable: true }));
function drag(type, files) {
  const w = app(), e = new w.Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'dataTransfer', { value: { types: ['Files'], files: files ?? [] } });
  w.document.body.dispatchEvent(e);
}
const hold = (on) => app().document.documentElement.classList.toggle('film-hold', on);
function script() {
  at(0, () => hold(true)); at(3.5, () => hold(false));
  at(4.8, () => hold(true)); at(6.0, () => hold(false));
  at(6.45, () => drag('dragenter'));
  at(DROP, () => { const w = app(); drag('drop', Array.from({ length: 6 }, (_, i) => new w.File(['sample'], `sample-${i + 1}.webp`, { type: 'image/webp' }))); });
  at(7.75, () => hold(true)); at(10.45, () => hold(false));
  at(14.4, () => hold(true)); at(16.1, () => hold(false));
  [16.8, 17.4, 18].forEach((t, i) => { at(t, () => key('ArrowDown')); cue(t, 'step', i); });
  for (let i = 0; i < 26; i++) at(18.6 + i / 60 * 1.5, () => wheel(app(), 74)); // a long flick
  cue(18.6, 'flick');
  for (const t of CLICKS) cue(t, 'click');
  cue(20.4, 'open'); cue(23.4, 'close'); cue(24.6, 'grid');
  for (let i = 0; i < 50; i++) at(25.3 + i / 50, () => { app().document.querySelector('.grid')?.scrollBy(0, 9 * Math.sin((i / 50) * Math.PI)); });
  // while the phones are on screen, the big page goes back to its first screen
  at(PHONE + 0.2, async () => { hold(true); (await module(app(), '/src/state/view.ts')).toggleGrid(); (await module(app(), '/src/flow/route.ts')).go({ screen: 'entry' }); });
  [26.9, 27.5, 28.1].forEach((t) => at(t, () => { const w = win('#fa'); w.document.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); }));
  todo.sort((a, b) => a.t - b.t);
}

/* ---------- Frame by frame ---------- */
const rest = (ms = 0) => new Promise((r) => __clock.real.setTimeout(r, ms));
let was = null;
window.__film = {
  frames: Math.round(END * FPS), cues,
  async ready() {
    await document.fonts.load('100px "Interior Mono"');
    const all = ['#app', '#fa', '#fb'];
    // let every page load and settle on its own clock
    for (let i = 0; i < 260; i++) { for (const f of all) win(f).__clock?.step(1000 / FPS); await rest(i < 60 ? 60 : 12); }
    for (const f of all) if (!win(f).document.querySelector('canvas') || !win(f).__motion) throw new Error(`No 3D scene in ${f}`);
    const w = app();
    const style = w.document.createElement('style');
    style.textContent = '.film-hold .screen { opacity: 0 !important; visibility: hidden !important; }';
    w.document.head.append(style);
    // stand in for the gallery server: accepts each dropped file and names the sample it became
    const real = w.fetch.bind(w);
    let n = 0;
    w.fetch = (url, init) => String(url) === '/api/images'
      ? new w.Promise((r) => { const id = String(n++); w.setTimeout(() => r(new w.Response(JSON.stringify({ id, duplicate: false }), { headers: { 'content-type': 'application/json' } })), 190); })
      : real(url, init);
    const { useGallery } = await module(w, '/src/gallery/store.ts');
    const { source, all: items } = useGallery.getState();
    for (const it of items) for (const l of [0, 1, 2]) source.url(it, l); // draw every sample now, not mid-shot
    build([0, 1, 2, 3, 4, 5].map((i) => source.url(items[i], 1)));
    camera(); script();
    await Promise.all(cards.map((c) => c.decode()));
  },
  mouse(i) {
    const t = i / FPS;
    tl.seek(t + 0.001, false);
    const p = along(t), out = [];
    const on = p && !held(t);
    if (on) {
      const at = toPage(p);
      out.push({ type: 'mouseMoved', ...at });
      for (const c of CLICKS) if (Math.round(c * FPS) === i) out.push({ type: 'mousePressed', ...at }, { type: 'mouseReleased', ...at });
    } else if (was) app().__motion.pointer.present = false;
    was = on;
    if (p && held(t)) for (const n of cards) gsap.set(n, { x: p[0], y: p[1] });
    return out;
  },
  async frame(i) {
    const t = i / FPS, w = app();
    while (todo.length && todo[0].t <= t + 1e-6) await todo.shift().fn();
    if (t < 3.4 || t >= LAST) w.__motion.stage.top = spine.v;
    const v = view();
    $('#cam').style.transform = `translate(960px,540px) scale(${v.s}) translate(${-v.x}px,${-v.y}px)`;
    __clock.step(1000 / FPS);
    w.__clock.step(1000 / FPS);
    if (t > PHONE - 0.4 && t < LAST + 0.1) for (const f of ['#fa', '#fb']) win(f).__clock.step(1000 / FPS);
    await rest(3);
    const s = w.__motion;
    return { t, state: { path: w.location.pathname, front: Math.round(s.scroll.target), cards: s.stage.cards > 0.99, open: s.stage.open > 0.99, hover: Number.isFinite(s.pointer.hover), activity: w.document.querySelector('.activity')?.textContent } };
  },
};
