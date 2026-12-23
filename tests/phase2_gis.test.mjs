import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DATA = path.join(ROOT, 'public', 'data');

test('Phase 2 required GeoJSON, metadata, and validation report exist', () => {
  const files = [
    'public/data/campus_boundary.geojson',
    'public/data/buildings.geojson',
    'public/data/roads.geojson',
    'public/data/walkways.geojson',
    'public/data/grounds.geojson',
    'public/data/building_metadata.json',
    'research/gis_validation_report.md',
  ];
  for (const f of files) {
    assert.ok(fs.existsSync(path.join(ROOT, f)), `Missing Phase 2 deliverable: ${f}`);
  }
});

test('campus_boundary.geojson is valid ~200-acre IISER Bhopal polygon', () => {
  const doc = JSON.parse(fs.readFileSync(path.join(DATA, 'campus_boundary.geojson'), 'utf8'));
  assert.equal(doc.type, 'FeatureCollection');
  assert.equal(doc.features.length, 1);
  const props = doc.features[0].properties;
  assert.ok(props.area_acres > 190 && props.area_acres < 210, `Unexpected area_acres: ${props.area_acres}`);
});

test('buildings.geojson has unique IDs, valid lon/lat ordering, and metric EPSG:32643 coords', () => {
  const doc = JSON.parse(fs.readFileSync(path.join(DATA, 'buildings.geojson'), 'utf8'));
  assert.equal(doc.type, 'FeatureCollection');
  assert.ok(doc.features.length > 50);
  const ids = new Set();
  for (const feat of doc.features) {
    assert.ok(feat.id, 'Missing feature id');
    assert.ok(!ids.has(feat.id), `Duplicate building ID: ${feat.id}`);
    ids.add(feat.id);

    const [lon, lat] = feat.properties.centroid_wgs84;
    assert.ok(lon > 77.2 && lon < 77.35, `Invalid lon order: ${lon}`);
    assert.ok(lat > 23.25 && lat < 23.35, `Invalid lat order: ${lat}`);

    const [e, n] = feat.properties.centroid_epsg32643;
    assert.ok(e > 700000 && e < 750000, `Unexpected UTM 43N easting: ${e}`);
    assert.ok(n > 2500000 && n < 2600000, `Unexpected UTM 43N northing: ${n}`);
  }
});

test('no outside-campus buildings exist in buildings.geojson or campus_buildings.json', () => {
  const py = `
import json
from shapely.geometry import shape, Point
bnd = shape(json.load(open('public/data/campus_boundary.geojson', encoding='utf-8'))['features'][0]['geometry']).buffer(0)
gj = json.load(open('public/data/buildings.geojson', encoding='utf-8'))['features']
outside_gj = [f['id'] for f in gj if not bnd.intersects(shape(f['geometry']).buffer(0))]
cb = json.load(open('public/data/campus_buildings.json', encoding='utf-8'))['buildings']
outside_cb = [b['id'] for b in cb if not bnd.covers(Point(b['centroidWGS84'][0], b['centroidWGS84'][1]))]
print(json.dumps({'outside_gj': outside_gj, 'outside_cb': outside_cb}))
`;
  const out = execFileSync('python', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
  const res = JSON.parse(out);
  assert.deepEqual(res.outside_gj, [], `External buildings found in buildings.geojson: ${res.outside_gj}`);
  assert.deepEqual(res.outside_cb, [], `External buildings found in campus_buildings.json: ${res.outside_cb}`);
});
