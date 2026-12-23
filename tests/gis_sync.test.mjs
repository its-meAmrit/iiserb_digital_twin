import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');

test('useCampusData and GisReviewPanel share canonical gisSync utility', () => {
  const hookSrc = fs.readFileSync(path.join(ROOT, 'src/hooks/useCampusData.ts'), 'utf8');
  const panelSrc = fs.readFileSync(path.join(ROOT, 'src/components/GisReviewPanel.tsx'), 'utf8');
  const syncSrc = fs.readFileSync(path.join(ROOT, 'src/utils/gisSync.ts'), 'utf8');

  assert.match(hookSrc, /from '\.\.\/utils\/gisSync'/);
  assert.match(hookSrc, /GIS_EDITS_EVENT/);
  assert.match(hookSrc, /applyGisEditsToGeoJson/);
  assert.match(panelSrc, /from '\.\.\/utils\/gisSync'/);
  assert.match(panelSrc, /validateGeoJsonImport/);
  assert.match(panelSrc, /mergeReviewedGeoJson/);
  assert.match(syncSrc, /GIS_EDITS_STORAGE_KEY = 'iiserb_gis_edits_v1'/);
});

test('sync_gis_pipeline.py --audit runs cleanly and reports valid counts', () => {
  const out = execFileSync('python', ['scripts/gis/sync_gis_pipeline.py', '--audit'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  const parsed = JSON.parse(out);
  assert.ok(parsed.audit.geojson_count >= 55 && parsed.audit.geojson_count <= 85);
  assert.ok(parsed.audit.campus_buildings_count >= 70);
});

test('sync_gis_pipeline.py --merge rejects invalid coords and preserves verified buildings', () => {
  const tmpFile = path.join(ROOT, 'tests', '_tmp_gis_merge_test.geojson');
  try {
    const sample = {
      type: 'FeatureCollection',
      features: [
        // Invalid swapped lat/lon -> should be rejected
        {
          type: 'Feature',
          id: 'bad_swapped',
          properties: { name: 'Bad', category: 'other' },
          geometry: {
            type: 'Polygon',
            coordinates: [[[23.288, 77.274], [23.289, 77.274], [23.289, 77.275], [23.288, 77.274]]],
          },
        },
        // Attempt to overwrite verified Mess 2 without --force-verified -> should be skipped
        {
          type: 'Feature',
          id: 'way/413257691',
          properties: { name: 'Overwritten Name', category: 'academic', verification_status: 'verified' },
          geometry: {
            type: 'Polygon',
            coordinates: [[[77.274, 23.288], [77.2745, 23.288], [77.2745, 23.2885], [77.274, 23.288]]],
          },
        },
        // Valid new feature -> should be accepted
        {
          type: 'Feature',
          id: 'manual_test_1',
          properties: { name: 'Test New Structure', category: 'service', status: 'proposed' },
          geometry: {
            type: 'Polygon',
            coordinates: [[[77.274, 23.288], [77.2742, 23.288], [77.2742, 23.2882], [77.274, 23.288]]],
          },
        },
      ],
    };
    fs.writeFileSync(tmpFile, JSON.stringify(sample));
    const out = execFileSync(
      'python',
      ['scripts/gis/sync_gis_pipeline.py', '--merge', tmpFile],
      { cwd: ROOT, encoding: 'utf8' }
    );
    const jsonStart = out.search(/\{\s*"merge"/);
    const parsed = JSON.parse(out.slice(jsonStart));
    assert.equal(parsed.merge.invalid, 1);
    assert.equal(parsed.merge.skipped_verified, 1);
    assert.equal(parsed.merge.added, 1);
    assert.deepEqual(parsed.merge.changed_ids, ['manual_test_1']);
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
});
