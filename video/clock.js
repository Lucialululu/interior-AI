// Injected into every frame before its own scripts. Replaces real time with a clock the
// film steps by hand, so each video frame shows exactly 1/60 s of the real site.
(() => {
  const real = { setTimeout: window.setTimeout.bind(window) };
  let now = 0, id = 1, rafs = [], timers = [];
  const epoch = 1.7e12;
  performance.now = () => now;
  Date.now = () => epoch + now;
  window.requestAnimationFrame = (fn) => { rafs.push({ id: ++id, fn }); return id; };
  window.cancelAnimationFrame = (n) => { rafs = rafs.filter((r) => r.id !== n); };
  const add = (fn, ms = 0, args, every) => { timers.push({ id: ++id, fn, at: now + Math.max(ms || 0, every ? 1 : 0), args, every: every ? Math.max(ms, 1) : 0 }); return id; };
  window.setTimeout = (fn, ms, ...a) => add(fn, ms, a, false);
  window.setInterval = (fn, ms, ...a) => add(fn, ms, a, true);
  window.clearTimeout = window.clearInterval = (n) => { timers = timers.filter((t) => t.id !== n); };
  let seed = 7;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  Object.defineProperty(window, 'devicePixelRatio', { get: () => 2 });
  if (window.name === 'phone') {
    const mm = window.matchMedia.bind(window);
    const answer = (matches) => ({ matches, addEventListener() {}, removeEventListener() {} });
    window.matchMedia = (q) => (/hover|fine/.test(q) ? answer(false) : /coarse/.test(q) ? answer(true) : mm(q));
  }
  const started = new WeakMap();
  window.__clock = {
    real,
    get now() { return now; },
    step(dt) {
      const end = now + dt;
      for (;;) {
        const due = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        now = Math.max(now, due.at);
        if (due.every) due.at += due.every; else timers = timers.filter((t) => t !== due);
        due.fn(...due.args);
      }
      now = end;
      const run = rafs; rafs = [];
      for (const r of run) r.fn(now);
      for (const a of document.getAnimations()) { // CSS transitions
        if (!started.has(a)) { a.pause(); started.set(a, now - dt); }
        const t = now - started.get(a);
        if (t >= a.effect.getComputedTiming().endTime) a.finish(); else a.currentTime = t;
      }
    },
  };
})();
