// Films the site: node video/capture.mjs [--every=30] [--from=s] [--to=s]
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const { createServer } = await import(join(root, 'node_modules/vite/dist/node/index.js'));
const arg = (k, d) => Number(process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d);
const every = arg('every', 1), from = arg('from', 0), to = arg('to', 999);
const out = join(here, every > 1 ? 'stills' : 'frames');
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });

process.chdir(root);
const server = await createServer({
  root, configFile: join(root, 'vite.config.ts'), cacheDir: join(here, '.vite'), logLevel: 'error', server: { port: 5198, strictPort: true, hmr: false, proxy: {} },
  plugins: [{ name: 'film', configureServer(s) {
    // The film must never reach a real library: anything the page has not answered itself is refused.
    s.middlewares.use('/api', (_, res) => { res.statusCode = 404; res.end('{}'); });
    s.middlewares.use('/film', (req, res) => {
      const f = req.url.split('?')[0];
      res.setHeader('content-type', extname(f) === '.js' ? 'text/javascript' : 'text/html');
      res.end(readFileSync(join(here, f === '/' ? 'film.html' : f), 'utf8'));
    });
  } }],
});
await server.listen();

const profile = mkdtempSync(join(tmpdir(), 'film-'));
const chrome = spawn(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars', '--mute-audio', '--no-first-run',
  '--use-angle=metal', '--window-size=1920,1080', '--force-color-profile=srgb', '--disable-background-timer-throttling', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const stop = async (code) => { chrome.kill(); await server.close(); await new Promise((r) => setTimeout(r, 500)); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); process.exit(code); };
try {
  const port = await new Promise((r) => { let s = ''; chrome.stderr.on('data', (d) => { s += d; const m = s.match(/127\.0\.0\.1:(\d+)/); if (m) r(m[1]); }); });
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((p) => p.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0; const wait = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const { ok, no } = wait.get(m.id); wait.delete(m.id); m.error ? no(new Error(m.error.message)) : ok(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') console.log('PAGE ERROR', m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type !== 'debug') console.log('page:', m.params.args.map((a) => a.value).join(' '));
  };
  const send = (method, params = {}) => new Promise((ok, no) => { wait.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };

  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: readFileSync(join(here, 'clock.js'), 'utf8') });
  await send('Page.navigate', { url: 'http://localhost:5198/film/film.html' });
  for (let i = 0; i < 100 && !(await run('!!window.__film')); i++) await new Promise((r) => setTimeout(r, 200));
  await run('__film.ready()');
  const total = await run('__film.frames');
  let was = '', saved = 0;
  for (let i = 0; i < total; i++) {
    // Real mouse input, so hover styles and links behave as they do for a person.
    for (const m of await run(`__film.mouse(${i})`)) await send('Input.dispatchMouseEvent', { button: m.type === 'mouseMoved' ? 'none' : 'left', clickCount: m.type === 'mouseMoved' ? 0 : 1, ...m });
    const s = await run(`__film.frame(${i})`);
    const now = JSON.stringify(s.state);
    if (now !== was) { console.log(s.t.toFixed(3), now); was = now; }
    if (i % every || s.t < from || s.t > to) continue;
    const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 96 });
    writeFileSync(join(out, `${String(i).padStart(5, '0')}.jpg`), Buffer.from(data, 'base64')); saved++;
  }
  writeFileSync(join(here, 'cues.json'), JSON.stringify(await run('__film.cues')));
  console.log(`${saved} frames in ${out}`);
  await stop(0);
} catch (e) { console.error(e); await stop(1); }
