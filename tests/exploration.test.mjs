import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

test('ExploreController integrates building collision, road constraint, and boundary clamp', () => {
  const ctrlSrc = fs.readFileSync(path.join(ROOT, 'src/controls/ExploreController.tsx'), 'utf8');
  const physSrc = fs.readFileSync(path.join(ROOT, 'src/utils/explorationPhysics.ts'), 'utf8');

  assert.match(ctrlSrc, /export type ExploreMode = 'orbit' \| 'drive' \| 'drone'/);
  assert.match(ctrlSrc, /export const DRONE_WAYPOINTS/);
  assert.match(ctrlSrc, /resolveBuildingCollision/);
  assert.match(ctrlSrc, /constrainToRoadCorridor/);
  assert.match(ctrlSrc, /constrainToCampusBoundary/);

  assert.match(physSrc, /export function resolveBuildingCollision/);
  assert.match(physSrc, /export function constrainToCampusBoundary/);
  assert.match(physSrc, /export function constrainToRoadCorridor/);
});
