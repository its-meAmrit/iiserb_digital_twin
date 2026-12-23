import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

test('ExploreController integrates building collision, road constraint, boundary clamp, and walk mode', () => {
  const ctrlSrc = fs.readFileSync(path.join(ROOT, 'src/controls/ExploreController.tsx'), 'utf8');
  const physSrc = fs.readFileSync(path.join(ROOT, 'src/utils/explorationPhysics.ts'), 'utf8');

  assert.match(ctrlSrc, /export type ExploreMode = 'orbit' \| 'drive' \| 'walk'/);
  assert.match(ctrlSrc, /resolveBuildingCollision/);
  assert.match(ctrlSrc, /constrainToRoadCorridor/);
  assert.match(ctrlSrc, /constrainToCampusBoundary/);
  assert.match(ctrlSrc, /WALK_EYE_HEIGHT = 1\.68/);

  assert.match(physSrc, /export function resolveBuildingCollision/);
  assert.match(physSrc, /export function constrainToCampusBoundary/);
  assert.match(physSrc, /export function constrainToRoadCorridor/);
});
