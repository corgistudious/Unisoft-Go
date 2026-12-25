import { fileURLToPath } from 'node:url';
// Build: copy public/ → dist/, add locales from src/locales, and pin the inline theme script's CSP hash.
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = `${root}dist`;
rmSync(dist, { recursive: true, force: true });
cpSync(`${root}public`, dist, { recursive: true });
mkdirSync(`${dist}/locales`, { recursive: true });
for (const f of readdirSync(`${root}src/locales`)) {
  const data = JSON.parse(readFileSync(`${root}src/locales/${f}`, 'utf8')); // validates JSON
  writeFileSync(`${dist}/locales/${f}`, JSON.stringify(data));
}
const html = readFileSync(`${dist}/index.html`, 'utf8');
const inline = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const hash = createHash('sha256').update(inline).digest('base64');
const headers = readFileSync(`${dist}/_headers`, 'utf8').replace('sha256-THEME_HASH', `sha256-${hash}`);
writeFileSync(`${dist}/_headers`, headers);
console.log('Built dist/ (theme script hash sha256-%s)', hash);
