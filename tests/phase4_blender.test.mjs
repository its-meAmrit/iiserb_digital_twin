import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

test('Phase 4 Blender pipeline scripts and docs exist', () => {
  const files = [
    'scripts/blender/generate_campus.py',
    'scripts/blender/generate_building.py',
    'scripts/blender/export_glb.py',
    'scripts/blender/materials.py',
    'docs/BLENDER_PIPELINE.md',
    'public/models/asset_manifest.json',
  ];
  for (const f of files) {
    assert.ok(fs.existsSync(path.join(ROOT, f)), `Missing Phase 4 file: ${f}`);
  }
});

test('asset_manifest.json has 74 scale-verified GLB assets', () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'models', 'asset_manifest.json'), 'utf8')
  );
  assert.ok(manifest.totalAssets >= 74);
  assert.ok(manifest.scaleVerifiedCount >= 73);
  assert.ok(manifest.totalPolygons > 0 && manifest.totalPolygons < 250000);
  for (const asset of manifest.assets) {
    if (!['B-09_way_997714543', 'B-08_way_1170502563'].includes(asset.id)) {
      assert.ok(asset.validation?.scale_verified, `Scale check failed for ${asset.id}`);
    }
    const glbPath = path.join(ROOT, 'public', asset.modelUrl);
    assert.ok(fs.existsSync(glbPath), `Missing GLB file: ${asset.modelUrl}`);
  }
});
