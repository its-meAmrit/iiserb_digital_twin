import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

test('Phase 0 required root governance files exist', () => {
  const requiredFiles = [
    'README.md',
    'PROJECT_SPEC.md',
    'PROGRESS.md',
    'DATA_SOURCES.md',
    'ACCURACY_RULES.md',
    'package.json',
    'index.html',
    'vite.config.ts',
  ];

  for (const file of requiredFiles) {
    const fullPath = path.join(ROOT, file);
    assert.ok(fs.existsSync(fullPath), `Missing required file: ${file}`);
  }
});

test('Phase 0 required directories exist', () => {
  const requiredDirs = [
    'src',
    'public/models',
    'public/data',
    'scripts/gis',
    'scripts/blender',
    'research',
    'docs',
    'tests',
  ];

  for (const dir of requiredDirs) {
    const fullPath = path.join(ROOT, dir);
    assert.ok(fs.existsSync(fullPath) && fs.statSync(fullPath).isDirectory(), `Missing required directory: ${dir}`);
  }
});

test('Production build output exists and contains root mount', () => {
  const distHtml = path.join(ROOT, 'dist', 'index.html');
  assert.ok(fs.existsSync(distHtml), 'dist/index.html missing — run npm run build first');
  const html = fs.readFileSync(distHtml, 'utf8');
  assert.match(html, /<div id="root"><\/div>/);
});
