import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

test('Phase 6 environment assessment, Blender script, and manifest exist', () => {
  const files = [
    'research/environment_assessment.md',
    'scripts/blender/generate_environment.py',
    'public/models/environment/environment_manifest.json',
  ];
  for (const f of files) {
    assert.ok(fs.existsSync(path.join(ROOT, f)), `Missing Phase 6 file: ${f}`);
  }
});

test('environment_manifest.json separates confirmed vs illustrative assets and all GLBs exist', () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'models', 'environment', 'environment_manifest.json'), 'utf8')
  );
  assert.ok(manifest.assets.length >= 5);
  const confirmed = manifest.assets.filter((a) => a.classification === 'confirmed');
  const illustrative = manifest.assets.filter((a) => a.classification === 'illustrative');
  assert.ok(confirmed.length >= 1, 'Expected confirmed terrain asset');
  assert.ok(illustrative.length >= 4, 'Expected illustrative vegetation/bench assets');

  for (const a of manifest.assets) {
    assert.ok(fs.existsSync(path.join(ROOT, 'public', a.modelUrl)), `Missing GLB: ${a.modelUrl}`);
  }
});

test('DEM terrain grid is continuous with finite elevations in expected Bhopal range', () => {
  const env = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'data', 'campus_environment.json'), 'utf8')
  );
  const { rows, cols, gridLocal } = env.terrain;
  assert.equal(gridLocal.length, rows);
  assert.equal(gridLocal[0].length, cols);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const [e, n, z] = gridLocal[r][c];
      assert.ok(Number.isFinite(e) && Number.isFinite(n) && Number.isFinite(z));
      assert.ok(z > -30 && z < 45, `Unexpected relative elevation: ${z}`);
    }
  }
});
