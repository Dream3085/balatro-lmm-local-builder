#!/usr/bin/env node
// Build a Lovely-enabled Balatro APK locally by driving a local copy of
// Lovely Mobile Maker in headless Edge/Chrome. Node.js 22+ is required.
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

function parseArgs(argv) {
  const opts = {
    site: '.lmm-site',
    out: 'dist/balatro-mod.apk',
    name: 'Balatro Mod',
    bundle: 'systems.shorty.lmm.balatro',
    browser: '',
    game: '',
    icon: '',
    iconRound: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') {
      console.log(`Usage:
  node tools/build-apk.mjs --game <Balatro.exe> [options]

Required:
  --game <file>        Path to your Steam Balatro.exe

Options:
  --site <dir>         Directory created by setup-lmm.mjs (default .lmm-site)
  --out <file>         Output APK path (default dist/balatro-mod.apk)
  --name <text>        Android app name (default "Balatro Mod")
  --bundle <id>        Android package name (default systems.shorty.lmm.balatro)
  --icon <file>        Optional square PNG/JPG used as the launcher icon
  --icon-round         Clip a custom icon to a circle (off by default)
  --browser <file>     Path to Edge/Chrome/Chromium if auto-detection fails`);
      process.exit(0);
    }
    if (a === '--icon-round') { opts.iconRound = true; continue; }
    if (!a.startsWith('--')) throw new Error(`Unexpected argument: ${a}`);
    const key = a.slice(2);
    if (!['site', 'out', 'name', 'bundle', 'browser', 'game', 'icon'].includes(key)) {
      throw new Error(`Unknown option: ${a}`);
    }
    const value = argv[++i];
    if (!value) throw new Error(`Missing value for ${a}`);
    opts[key] = value;
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
if (!opts.game) {
  console.error('Missing --game <path to Balatro.exe>. Use --help for usage.');
  process.exit(2);
}
if (!/^[\w.]+$/.test(opts.bundle)) {
  console.error('The bundle ID may only contain letters, digits, underscores and dots.');
  process.exit(2);
}
const gamePath = path.resolve(opts.game);
const iconPath = opts.icon ? path.resolve(opts.icon) : '';
const siteDir = path.resolve(opts.site);
const outPath = path.resolve(opts.out);
const gameBase = path.basename(gamePath);
const state = { browser: null, server: null, cdp: null };
const tempRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'lmm-local-'));
const profileDir = path.join(tempRoot, 'browser-profile');
const downloadDir = path.join(tempRoot, 'downloads');
await fsp.mkdir(profileDir, { recursive: true });
await fsp.mkdir(downloadDir, { recursive: true });

for (const [file, label] of [[gamePath, 'game file'], [path.join(siteDir, 'base.apk'), 'local mirror (base.apk)']]) {
  if (!fs.existsSync(file)) {
    console.error(`Missing ${label}: ${file}\nRun setup-lmm.mjs first, or check --game/--site.`);
    await cleanup(2);
  }
}
if (iconPath && !fs.existsSync(iconPath)) {
  console.error(`Missing icon file: ${iconPath}`);
  await cleanup(2);
}
if (fs.existsSync(outPath)) await fsp.rm(outPath, { force: true });
await fsp.mkdir(path.dirname(outPath), { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.wasm': 'application/wasm', '.apk': 'application/octet-stream',
  '.pem': 'application/x-x509-ca-cert', '.png': 'image/png', '.json': 'application/json',
};

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const u = new URL(req.url, 'http://127.0.0.1');
        let rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
        if (!rel) rel = 'index.html';
        const file = path.join(siteDir, rel);
        if (!file.startsWith(siteDir) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
          res.writeHead(404); res.end('not found'); return;
        }
        const stat = fs.statSync(file);
        res.writeHead(200, {
          'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
          'Content-Length': stat.size,
        });
        fs.createReadStream(file).pipe(res);
      } catch (e) {
        try { res.writeHead(500); res.end(String(e)); } catch {}
      }
    });
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const port = s.address().port;
      s.close(() => resolve(port));
    });
  });
}

function findBrowser() {
  if (opts.browser) return opts.browser;
  const candidates = [];
  if (process.platform === 'win32') {
    for (const base of [process.env['PROGRAMFILES(X86)'], process.env.PROGRAMFILES, process.env.LOCALAPPDATA]) {
      if (!base) continue;
      candidates.push(path.join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
      candidates.push(path.join(base, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    }
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
    candidates.push('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
    candidates.push('/Applications/Chromium.app/Contents/MacOS/Chromium');
  } else {
    candidates.push('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser');
    candidates.push('/usr/bin/microsoft-edge', '/snap/bin/chromium');
  }
  for (const p of candidates) if (p && fs.existsSync(p)) return p;
  throw new Error('Could not find Edge/Chrome/Chromium. Pass --browser <path>.');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);

async function cleanup(code) {
  try { state.cdp?.close(); } catch {}
  try { state.browser?.kill(); } catch {}
  try { state.server?.close(); } catch {}
  await sleep(400);
  try { await fsp.rm(tempRoot, { recursive: true, force: true, maxRetries: 3, retryDelay: 250 }); } catch {}
  process.exit(code);
}

const tempIpc = path.join(tempRoot, 's');
let cdp;
let nextId = 0;
const pending = new Map();
const pageState = { text: '' };

async function send(method, params = {}) {
  const id = ++nextId;
  return await new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    cdp.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`Page evaluation failed: ${JSON.stringify(r.exceptionDetails).slice(0, 1500)}`);
  return r.result?.value;
}

async function poll(desc, fn, timeoutMs = 300_000, intervalMs = 1000) {
  const start = Date.now();
  let lastLog = -1;
  while (Date.now() - start < timeoutMs) {
    let value;
    try { value = await fn(); } catch { value = undefined; }
    if (value) return value;
    const bucket = Math.floor((Date.now() - start) / 5000);
    if (bucket > lastLog) { lastLog = bucket; log(`[wait] ${desc} (${Math.round((Date.now() - start) / 1000)}s)`); }
    await sleep(intervalMs);
  }
  throw new Error(`Timed out waiting for: ${desc}`);
}

async function getPageWs(port) {
  for (let i = 0; i < 120; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      const page = list.find((x) => x.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(200);
  }
  throw new Error('Headless browser DevTools endpoint did not become ready.');
}

try {
  state.server = await startServer();
  const httpPort = state.server.address().port;
  const cdpPort = await freePort();
  const browser = findBrowser();
  state.browser = spawn(browser, [
    `--remote-debugging-port=${cdpPort}`,
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update',
    '--mute-audio', '--window-size=1280,1000', `--user-data-dir=${profileDir}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let browserErr = '';
  state.browser.stderr.on('data', (d) => { browserErr += String(d); if (browserErr.length > 8000) browserErr = browserErr.slice(-8000); });
  state.browser.on('exit', (code) => { if (code && pageState.text === '') pageState.text = `Browser exited before finishing (code ${code}). ${browserErr}`; });

  const wsUrl = await getPageWs(cdpPort);
  cdp = state.cdp = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    cdp.onopen = resolve;
    cdp.onerror = () => reject(new Error('Could not connect to the browser DevTools WebSocket.'));
  });
  cdp.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id) {
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(JSON.stringify(msg.error))); else p.resolve(msg.result);
    } else if (msg.method === 'Page.downloadWillBegin') {
      log('[download]', msg.params.suggestedFilename || 'file');
    }
  };

  await send('Page.enable'); await send('Runtime.enable'); await send('DOM.enable');
  for (const [method, params] of [
    ['Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir }],
    ['Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir, eventsEnabled: true }],
  ]) {
    try { await send(method, params); } catch {}
  }
  await send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/` });
  await poll('page loaded', () => evaluate(`document.readyState==='complete' && !!document.querySelector('#gamefile')`), 30_000);

  log('[1/5] selecting game file');
  let doc = await send('DOM.getDocument', { depth: 1 });
  const gameInput = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#gamefile' });
  await send('DOM.setFileInputFiles', { nodeId: gameInput.nodeId, files: [gamePath] });
  await evaluate(`(()=>{const f=document.querySelector('#gamefile');f.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await poll('game file accepted', () => evaluate(`!document.querySelector('#step2').classList.contains('collapsed') && document.querySelector('#step1 .status').innerText.includes('Valid')`), 180_000);

  log('[2/5] selecting Android');
  await evaluate(`(()=>{const s=document.querySelector('#step2 select');s.value='android';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await poll('metadata step ready', () => evaluate(`!document.querySelector('#step4').classList.contains('collapsed') && document.querySelector('#meta-name').value.length>0`), 180_000);

  if (iconPath) {
    log('[3/5] setting custom icon');
    await evaluate(`document.querySelector('#meta-icon').click()`);
    await evaluate(`(()=>{const d=[...document.querySelectorAll('.meta-icon-list>div')].find(x=>x.innerText.trim()==='Custom');if(!d)throw new Error('Custom icon button not found');d.click();})()`);
    doc = await send('DOM.getDocument', { depth: 1 });
    const iconInput = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#icon-upload' });
    await send('DOM.setFileInputFiles', { nodeId: iconInput.nodeId, files: [iconPath] });
    await evaluate(`(()=>{const i=document.querySelector('#icon-upload');i.dispatchEvent(new Event('change',{bubbles:true}));const r=document.querySelector('#icon-round');r.checked=${opts.iconRound ? 'true' : 'false'};r.dispatchEvent(new Event('change',{bubbles:true}));const c=document.querySelector('#icon-crop');c.checked=true;c.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await poll('custom icon accepted', () => evaluate(`document.querySelector('.meta-icon-list>div.active')?.innerText.trim()==='Custom' && document.querySelector('#icon-upload').files.length===1`), 30_000);
  } else {
    log('[3/5] using default Balatro icon');
  }

  log('[4/5] generating APK');
  await evaluate(`(()=>{const n=document.querySelector('#meta-name');const b=document.querySelector('#meta-bundle');n.value=${JSON.stringify(opts.name)};b.value=${JSON.stringify(opts.bundle)};n.dispatchEvent(new Event('input',{bubbles:true}));b.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#meta-ready').click();})()`);
  await poll('generation started', () => evaluate(`!document.querySelector('#step5').classList.contains('collapsed')`), 60_000);
  await poll('generation finished', async () => {
    const raw = await evaluate(`JSON.stringify({step6:!document.querySelector('#step6').classList.contains('collapsed'),text:document.querySelector('#step5').innerText})`);
    const o = JSON.parse(raw);
    if (!o.step6) {
      if (/An error ocurred|An error occurred/i.test(o.text)) throw new Error('LMM reported: ' + o.text);
      return false;
    }
    return true;
  }, 600_000, 2000);

  log('[5/5] waiting for download');
  let apk = '';
  const waitStart = Date.now();
  while (Date.now() - waitStart < 90_000) {
    const files = (await fsp.readdir(downloadDir)).filter((f) => /\.apk$/i.test(f));
    for (const f of files) {
      const p = path.join(downloadDir, f);
      const s1 = (await fsp.stat(p)).size;
      await sleep(1200);
      const s2 = (await fsp.stat(p)).size;
      if (s1 === s2 && s1 > 1_000_000) { apk = p; break; }
    }
    if (apk) break;
    await sleep(500);
  }
  if (!apk) throw new Error('The APK download did not appear.');
  await fsp.copyFile(apk, outPath);
  const buf = await fsp.readFile(outPath);
  const hash = crypto.createHash('sha256').update(buf).digest('hex');
  log('\nBuilt:', outPath);
  log('Size :', (buf.length / 1048576).toFixed(2), 'MiB');
  log('SHA256:', hash);
  await cleanup(0);
} catch (e) {
  console.error('\nBuild failed:', e?.message || e);
  try { console.error('Page state:\n' + await evaluate(`document.body.innerText.slice(0,4000)`)); } catch {}
  await cleanup(1);
}
