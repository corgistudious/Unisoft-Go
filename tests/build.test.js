// Automatic cache busting: the build output must give every changed file a new URL,
// keep HTML uncached and let hashed files be cached long-term.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, readFileSync, writeFileSync, existsSync, readdirSync, statSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../scripts/build.mjs';

const repo = fileURLToPath(new URL('..', import.meta.url));
const made = [];
const tmp = (p) => { const d = mkdtempSync(join(tmpdir(), `usg-${p}-`)); made.push(d); return d; };
after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });

/** A throw-away copy of the sources, so tests can change files without touching the repo. */
function sourceCopy() {
  const root = tmp('src');
  cpSync(join(repo, 'public'), join(root, 'public'), { recursive: true });
  cpSync(join(repo, 'src', 'locales'), join(root, 'src', 'locales'), { recursive: true });
  return root;
}
const buildFrom = (root) => { const out = tmp('dist'); return { out, ...build({ root, out, quiet: true }) }; };
const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const read = (out, url) => readFileSync(join(out, ...url.split('?')[0].split('/').filter(Boolean)), 'utf8');
const exists = (out, url) => existsSync(join(out, ...url.split('?')[0].split('/').filter(Boolean)));

test('build: index.html points only at hashed JS, CSS and existing preloads', () => {
  const b = buildFrom(repo);
  const html = read(b.out, '/index.html');
  assert.match(b.version, /^[0-9a-f]{10}$/);
  assert.match(b.css, /^\/css\/app\.[0-9a-f]{10}\.css$/);
  assert.equal(b.js, `/js/${b.version}/app.js`);
  assert.ok(html.includes(`<script type="module" src="${b.js}">`));
  assert.ok(html.includes(`href="${b.css}"`));
  assert.ok(!html.includes('/js/app.js') && !html.includes('/css/app.css'), 'no unhashed entry points');
  assert.ok(html.includes(`<meta name="usg-build" content="${b.version}">`));
  const preloads = [...html.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(preloads.length >= 4);
  for (const u of [b.js, b.css, ...preloads]) assert.ok(exists(b.out, u), `${u} exists`);
  assert.ok(!existsSync(join(b.out, 'css', 'app.css')), 'unhashed CSS is not shipped');
  assert.ok(!existsSync(join(b.out, 'js', 'app.js')), 'unhashed JS is not shipped');
});

test('build: every ES module import (static, indirect and lazy) resolves inside the versioned folder', () => {
  const b = buildFrom(repo);
  const base = join(b.out, 'js', b.version);
  const files = walk(base).filter((f) => f.endsWith('.js'));
  assert.ok(files.some((f) => f.endsWith(join('pages', 'admin.js'))), 'lazy admin module is versioned too');
  let imports = 0;
  for (const f of files) {
    const code = readFileSync(f, 'utf8');
    for (const m of code.matchAll(/(?:from\s+|import\()\s*['"]([^'"]+)['"]/g)) {
      imports++;
      assert.ok(m[1].startsWith('./') || m[1].startsWith('../'), `relative import ${m[1]} in ${f}`);
      assert.ok(existsSync(join(dirname(f), m[1])), `${m[1]} imported by ${f} exists`);
    }
  }
  assert.ok(imports > 15);
});

test('build: locale files are content-hashed and the app loads them through build-info.js', () => {
  const b = buildFrom(repo);
  const info = read(b.out, `/js/${b.version}/build-info.js`);
  assert.ok(info.includes(`BUILD_VERSION = '${b.version}'`));
  for (const l of ['en', 'vi']) {
    assert.match(b.locales[l], new RegExp(`^/locales/${l}\\.[0-9a-f]{10}\\.json$`));
    assert.ok(info.includes(b.locales[l]));
    assert.deepEqual(JSON.parse(read(b.out, b.locales[l])), JSON.parse(readFileSync(join(repo, 'src', 'locales', `${l}.json`), 'utf8')));
  }
  const app = readFileSync(join(repo, 'public', 'js', 'app.js'), 'utf8');
  assert.ok(app.includes("from './build-info.js'") && app.includes('LOCALE_URLS[l]'));
  assert.ok(!app.includes('`/locales/${'), 'no hard-coded locale path');
});

test('build: images get ?v=<hash> where referenced; absolute og:image URL stays stable', () => {
  const b = buildFrom(repo);
  const html = read(b.out, '/index.html');
  const refs = [...html.matchAll(/"(\/assets\/[^"]+)"/g), ...read(b.out, `/js/${b.version}/app.js`).matchAll(/(\/assets\/[^\s"'`]+)/g)].map((m) => m[1]);
  assert.ok(refs.length > 3);
  for (const r of refs) {
    const [path, q] = r.split('?v=');
    const hash = createHash('sha256').update(readFileSync(join(b.out, ...path.split('/').filter(Boolean)))).digest('hex').slice(0, 10);
    assert.equal(q, hash, `${r} carries the file's hash`);
  }
  assert.ok(html.includes('content="https://unisoftgo.com/assets/brand/unisoftgo-logo-960.png"'));
  assert.match(read(b.out, '/manifest.webmanifest'), /icon-192\.png\?v=[0-9a-f]{10}/);
});

test('build: identical sources give identical URLs; CRLF line endings (Windows) do not change them', () => {
  const a = buildFrom(repo);
  const b = buildFrom(repo);
  assert.equal(a.version, b.version);
  assert.equal(a.css, b.css);
  assert.deepEqual(a.locales, b.locales);
  const root = sourceCopy();
  for (const f of walk(join(root, 'public', 'js')).concat(join(root, 'public', 'css', 'app.css'))) {
    writeFileSync(f, readFileSync(f, 'utf8').replace(/\n/g, '\r\n'));
  }
  const w = buildFrom(root);
  assert.equal(w.version, a.version, 'JS version is the same on a CRLF checkout');
  assert.equal(w.css, a.css, 'CSS hash is the same on a CRLF checkout');
  rmSync(root, { recursive: true, force: true });
});

test('build: changing a module that is only imported indirectly gives every module a new URL', () => {
  const before = buildFrom(repo);
  const root = sourceCopy();
  // icons.js is imported by ui.js, never directly by index.html or app.js.
  const icons = join(root, 'public', 'js', 'icons.js');
  writeFileSync(icons, readFileSync(icons, 'utf8') + '\n// changed\n');
  const after = buildFrom(root);
  assert.notEqual(after.version, before.version);
  assert.ok(read(after.out, '/index.html').includes(`/js/${after.version}/app.js`));
  assert.ok(!read(after.out, '/index.html').includes(before.version));
  assert.equal(after.css, before.css, 'CSS URL unchanged when CSS did not change');
  assert.deepEqual(after.locales, before.locales, 'locale URLs unchanged when locales did not change');
  rmSync(root, { recursive: true, force: true });
});

test('build: changing a locale or the CSS changes its URL and the JS version that references it', () => {
  const before = buildFrom(repo);
  const root = sourceCopy();
  const vi = join(root, 'src', 'locales', 'vi.json');
  const data = JSON.parse(readFileSync(vi, 'utf8'));
  data.nav.home = data.nav.home + ' ';
  writeFileSync(vi, JSON.stringify(data));
  const css = join(root, 'public', 'css', 'app.css');
  writeFileSync(css, readFileSync(css, 'utf8') + '\n.x{}\n');
  const after = buildFrom(root);
  assert.notEqual(after.locales.vi, before.locales.vi);
  assert.equal(after.locales.en, before.locales.en);
  assert.notEqual(after.css, before.css);
  assert.notEqual(after.version, before.version, 'build-info.js (new locale URL) is a new module version');
  rmSync(root, { recursive: true, force: true });
});

test('headers: HTML is never cached long-term; hashed files are immutable on both domains', () => {
  const b = buildFrom(repo);
  const rules = {};
  let cur = null;
  for (const line of read(b.out, '/_headers').split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) { cur = line.trim(); rules[cur] = []; } else rules[cur].push(line.trim());
  }
  assert.ok(rules['/*'].includes('Cache-Control: no-cache'), 'HTML (and every unlisted file) revalidates every time');
  for (const p of ['/js/*', '/css/*', '/locales/*']) {
    assert.deepEqual(rules[p], ['! Cache-Control', 'Cache-Control: public, max-age=31536000, immutable'], p);
  }
  const admin = rules['https://admin.unisoftgo.com/*'];
  assert.ok(admin.includes('X-Robots-Tag: noindex, nofollow'));
  assert.ok(!admin.some((h) => /^Cache-Control/i.test(h)), 'admin host uses the same cache rules (would otherwise merge into hashed files)');
  assert.ok(!read(b.out, '/_headers').includes('THEME_HASH'));
  const inline = read(b.out, '/index.html').match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.ok(read(b.out, '/_headers').includes(`'sha256-${createHash('sha256').update(inline).digest('base64')}'`));
});

test('build: missing hashed files are real 404s, while the site keeps SPA routing', () => {
  const b = buildFrom(repo);
  for (const d of ['js', 'css', 'locales']) assert.ok(existsSync(join(b.out, d, '404.html')), `${d}/404.html`);
  assert.ok(!existsSync(join(b.out, '404.html')), 'no top-level 404.html (it would turn off SPA routing on Pages)');
});

test('stale build: a failed lazy import or locale fetch reloads once per build', () => {
  const app = readFileSync(join(repo, 'public', 'js', 'app.js'), 'utf8');
  assert.match(app, /import\('\.\/pages\/admin\.js'\)\.catch\(reloadForNewBuild\)/);
  assert.match(app, /if \(tried === BUILD_VERSION\) throw err;/);
});
