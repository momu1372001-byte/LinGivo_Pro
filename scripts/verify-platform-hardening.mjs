import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const [shell, vite, edge, html, headers, workflow, packageJson] = await Promise.all([
  read('../src/app/AppShell.tsx'),
  read('../vite.config.ts'),
  read('../supabase/functions/lingivo-tutor/index.ts'),
  read('../index.html'),
  read('../public/_headers'),
  read('../.github/workflows/ci.yml'),
  read('../package.json'),
]);

for (const token of ['lazy(', 'Suspense', 'fallback=', 'localStorage.getItem', 'Number.isFinite', 'Date.parse']) {
  assert.ok(shell.includes(token), `App performance/storage guard missing: ${token}`);
}
for (const token of ["target: 'es2020'", 'cssCodeSplit: true', 'sourcemap: false', 'chunkSizeWarningLimit']) {
  assert.ok(vite.includes(token), `Build configuration missing: ${token}`);
}
for (const token of ['allowedOrigins', 'Origin is not allowed', 'rawBody.length > 16000', 'AbortSignal.timeout(25000)', 'consume_ai_request', 'Cache-Control']) {
  assert.ok(edge.includes(token), `AI edge hardening missing: ${token}`);
}
assert.ok(edge.includes('authorization.replace(/^Bearer\\s+/i'), 'Bearer token parsing must use a whitespace matcher');
assert.ok(!edge.includes("Access-Control-Allow-Origin': '*'"), 'Wildcard CORS must not be enabled');
assert.ok(html.includes('Content-Security-Policy') && html.includes("script-src 'self'"), 'WebView CSP meta policy is missing');
assert.ok(!html.includes("'unsafe-eval'"), 'CSP must not enable unsafe-eval');
for (const token of ['X-Content-Type-Options: nosniff', 'X-Frame-Options: DENY', 'Referrer-Policy:', 'Permissions-Policy:', "frame-ancestors 'none'"]) {
  assert.ok(headers.includes(token), `Response security header missing: ${token}`);
}
assert.ok(workflow.includes('phase-10/performance-security-compatibility'), 'Phase 10 pull request trigger is missing');
assert.ok(workflow.includes('npm audit --omit=dev --audit-level=high'), 'Production dependency audit is missing');
const parsedPackage = JSON.parse(packageJson);
assert.equal(parsedPackage.scripts['verify-platform-hardening'], 'node scripts/verify-platform-hardening.mjs');
assert.equal(parsedPackage.overrides?.ws, '8.23.4', 'ws must use a version patched for the current high-severity advisories');
console.log('Phase 10 performance, security and compatibility checks passed.');
