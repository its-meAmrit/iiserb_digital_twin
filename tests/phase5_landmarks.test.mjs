import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

test('Phase 5 landmark evidence sheets, source blends, and validation doc exist', () => {
  const required = [
    'docs/ARCHITECTURE_VALIDATION.md',
    'research/architecture/PRIORITY_QUEUE.md',
    'research/architecture/A-01_Infinity_evidence.md',
    'research/architecture/A-02_Elements_evidence.md',
    'research/architecture/A-08_Lumen_evidence.md',
    'research/architecture/A-09_Plasma_evidence.md',
    'research/architecture/A-10_Ensemble_evidence.md',
    'research/architecture/D-06_VisitorsHostel_evidence.md',
    'research/architecture/B-01_to_B-08_Hostels_evidence.md',
    'public/models/landmarks/landmark_manifest.json',
  ];
  for (const f of required) {
    assert.ok(fs.existsSync(path.join(ROOT, f)), `Missing Phase 5 deliverable: ${f}`);
  }
});

test('landmark_manifest.json has 14 scale-verified LOD2 landmarks with .blend, .glb, and 4 renders each', () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'models', 'landmarks', 'landmark_manifest.json'), 'utf8')
  );
  assert.equal(manifest.count, 14);
  assert.equal(manifest.landmarks.length, 14);
  for (const lm of manifest.landmarks) {
    assert.equal(lm.lod, 'LOD2');
    assert.ok(lm.validation?.scale_verified, `Scale verification failed for ${lm.id}`);
    assert.ok(fs.existsSync(path.join(ROOT, lm.sourceBlend)), `Missing .blend: ${lm.sourceBlend}`);
    assert.ok(fs.existsSync(path.join(ROOT, 'public', lm.modelUrl)), `Missing .glb: ${lm.modelUrl}`);
    assert.equal(lm.renders.length, 4, `Expected 4 inspection renders for ${lm.id}`);
    for (const r of lm.renders) {
      assert.ok(fs.existsSync(path.join(ROOT, r)), `Missing render PNG: ${r}`);
    }
  }
});
