import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Vite embeds the base path in JS, worker and CSS bundles. Use fresh processes
// to bound memory usage, then share all identical hashed files between hosts.
const vite = fileURLToPath(new URL('./node_modules/vite/bin/vite.js', import.meta.url));
for (const [base, outDir] of [
  ['/zemi/', 'dist'],
  ['/', '.cache/custom'],
]) {
  execFileSync(
    process.execPath,
    ['--max-old-space-size=6144', vite, 'build', '--outDir', outDir, '--logLevel', 'error'],
    {
      stdio: 'inherit',
      env: { ...process.env, PAGES_BASE: base },
    },
  );
}
await import('./pages.mjs');
