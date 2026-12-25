// Syntax-check every server and browser module. Pure Node, so it runs the same on Windows and Linux.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dirs = ['src/server', 'public/js', 'public/js/pages', 'scripts', 'functions/api'];
let failed = 0;
for (const d of dirs) {
  for (const f of readdirSync(join(root, d)).filter((n) => /\.(m?js)$/.test(n))) {
    const r = spawnSync(process.execPath, ['--check', join(root, d, f)], { stdio: 'inherit' });
    if (r.status !== 0) failed++;
  }
}
if (failed) { console.error(`${failed} file(s) failed the syntax check`); process.exit(1); }
console.log('Syntax OK');
