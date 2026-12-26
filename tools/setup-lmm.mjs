#!/usr/bin/env node
// Download the Lovely Mobile Maker web build files and the Android base app.
// Tested with Node.js 22+ on Windows.
import fs from 'node:fs/promises';
import path from 'node:path';

const LMM_REPO = 'WilsontheWolf/lovely-mobile-maker';
const LMM_REF_DEFAULT = '2b00deb63e1cc6f4a7abf14e6bbe39a1ff0d4dbc';
const SITE = 'https://lmm.shorty.systems';

function parseArgs(argv) {
  const opts = { dir: '.lmm-site', ref: LMM_REF_DEFAULT, force: false, debug: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--debug') opts.debug = true;
    else if (a === '--force') opts.force = true;
    else if (a === '--dir' || a === '--ref') {
      const v = argv[++i];
      if (!v) throw new Error(`Missing value for ${a}`);
      opts[a.slice(2)] = v;
    } else if (a === '--help' || a === '-h') {
      console.log('Usage: node tools/setup-lmm.mjs [--dir .lmm-site] [--debug] [--force] [--ref <git-commit>]');
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${a}`);
    }
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
const siteDir = path.resolve(opts.dir);

const rawFiles = [
  'index.html', 'faq.html', 'css/main.css',
  'js/main.js', 'js/manifest.js', 'js/platform.js', 'js/state.js', 'js/steps.js',
  'js/icon.js', 'js/img.js', 'js/util.js',
  'img/Balatro.png', 'img/love.png', 'img/love-ios.png', 'img/cat.png', 'img/crt.png',
];
const liveFiles = [
  ['js/pkg/mbf_bindgen.js', `${SITE}/js/pkg/mbf_bindgen.js`],
  ['js/pkg/mbf_bindgen_bg.wasm', `${SITE}/js/pkg/mbf_bindgen_bg.wasm`],
  ['base.apk', `${SITE}/base.apk`],
  ['debug-cert.pem', `${SITE}/debug-cert.pem`],
];

async function exists(file) {
  try { await fs.access(file); return true; } catch { return false; }
}

async function getRange(url, start, end) {
  const res = await fetch(url, {
    headers: { Range: `bytes=${start}-${end}`, 'User-Agent': 'balatro-lmm-local-builder' },
    signal: AbortSignal.timeout(120_000),
  });
  if (res.status !== 206 && res.status !== 200) throw new Error(`HTTP ${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

async function download(url, dest, label, parallel) {
  if (!opts.force && await exists(dest) && (await fs.stat(dest)).size > 0) {
    console.log(`[cached] ${label}`);
    return;
  }
  await fs.mkdir(path.dirname(dest), { recursive: true });
  let done = false;
  if (parallel) {
    try {
      const head = await fetch(url, {
        method: 'HEAD',
        headers: { 'User-Agent': 'balatro-lmm-local-builder' },
        signal: AbortSignal.timeout(30_000),
      });
      const len = Number(head.headers.get('content-length'));
      const ranges = (head.headers.get('accept-ranges') || '').toLowerCase();
      if (head.ok && len > 1024 * 1024 && ranges.includes('bytes')) {
        const parts = 8;
        const step = Math.ceil(len / parts);
        process.stdout.write(`[download] ${label} (${(len / 1048576).toFixed(1)} MB, ${parts} connections)`);
        const chunks = await Promise.all(Array.from({ length: parts }, async (_, i) => {
          const a = i * step;
          const b = Math.min(len - 1, (i + 1) * step - 1);
          return a <= b ? await getRange(url, a, b) : Buffer.alloc(0);
        }));
        const buf = Buffer.concat(chunks);
        if (buf.length !== len) throw new Error(`expected ${len} bytes, got ${buf.length}`);
        await fs.writeFile(dest, buf);
        console.log(' - ok');
        done = true;
      }
    } catch (e) {
      console.warn(`\n[parallel download failed] ${label}: ${e.message}; falling back to a single request`);
    }
  }
  if (!done) {
    process.stdout.write(`[download] ${label} ... `);
    const res = await fetch(url, {
      headers: { 'User-Agent': 'balatro-lmm-local-builder' },
      signal: AbortSignal.timeout(300_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    await fs.writeFile(dest, buf);
    console.log('ok');
  }
}

console.log(`Preparing Lovely Mobile Maker in ${siteDir}`);
for (const file of rawFiles) {
  const url = `https://raw.githubusercontent.com/${LMM_REPO}/${opts.ref}/${file}`;
  await download(url, path.join(siteDir, file), `web/${file}`, false);
}
for (const [destRel, url] of liveFiles) {
  await download(url, path.join(siteDir, destRel), destRel, true);
}

if (opts.debug) {
  const manifest = path.join(siteDir, 'js', 'manifest.js');
  let js = await fs.readFile(manifest, 'utf8');
  if (!js.includes('android:debuggable')) {
    const marker = '    return changed\n}';
    const at = js.indexOf(marker);
    if (at < 0) throw new Error('Unexpected manifest.js layout; cannot add android:debuggable');
    const inject = [
      '    // Added locally by balatro-lmm-local-builder.',
      '    {',
      '        const appForDebug = root.querySelector("application");',
      '        appForDebug.setAttribute("android:debuggable", "true");',
      '        changed = true;',
      '    }',
      '',
    ].join('\n');
    js = js.slice(0, at) + inject + js.slice(at);
    await fs.writeFile(manifest, js);
    console.log('Patched js/manifest.js: android:debuggable=true');
  } else {
    console.log('js/manifest.js already has android:debuggable');
  }
}

console.log('\nDone. Next:');
console.log(`  node tools/build-apk.mjs --game "C:/path/to/Balatro.exe" --site "${siteDir}" --out "dist/balatro-mod.apk"`);
console.log('Add --debug to setup-lmm.mjs if you want to push mods through adb later.');
