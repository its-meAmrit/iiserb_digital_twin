import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

test('Phase 8 final audit, deployment configs, and credits UI exist', () => {
  const files = [
    'FINAL_AUDIT.md',
    'docs/DEPLOYMENT.md',
    'public/_headers',
    '.github/workflows/deploy.yml',
    'src/components/CreditsModal.tsx',
  ];
  for (const f of files) {
    assert.ok(fs.existsSync(path.join(ROOT, f)), `Missing Phase 8 deliverable: ${f}`);
  }
});

test('Production dist/ exists and stays well within static hosting limits (< 25 MB)', () => {
  const distDir = path.join(ROOT, 'dist');
  assert.ok(fs.existsSync(path.join(distDir, 'index.html')), 'Missing dist/index.html');
  let total = 0;
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, entry.name);
      if (entry.isDirectory()) walk(p);
      else total += fs.statSync(p).size;
    }
  };
  walk(distDir);
  assert.ok(total > 0 && total < 25 * 1024 * 1024, `dist/ size ${total} bytes exceeds 25 MB`);
});
