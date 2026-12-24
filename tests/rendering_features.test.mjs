import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

test('Shape grammar, PBR textures, instanced details, and soft shadows are wired cleanly', () => {
  const sgSrc = fs.readFileSync(path.join(ROOT, 'src/utils/shapeGrammar.ts'), 'utf8');
  const pbrSrc = fs.readFileSync(path.join(ROOT, 'src/utils/pbrTextures.ts'), 'utf8');
  const instSrc = fs.readFileSync(path.join(ROOT, 'src/scene/InstancedCampusDetails.tsx'), 'utf8');
  const sceneSrc = fs.readFileSync(path.join(ROOT, 'src/scene/CampusScene.tsx'), 'utf8');

  assert.match(sgSrc, /export function deriveBuildingGrammar/);
  assert.match(pbrSrc, /export function getAsphaltPbr/);
  assert.match(pbrSrc, /export function getConcretePbr/);
  assert.match(pbrSrc, /export function getBrickPbr/);
  assert.match(pbrSrc, /export function getTerrainGrassPbr/);
  assert.match(pbrSrc, /export function getFoliagePbr/);
  assert.match(instSrc, /<instancedMesh/);
  assert.match(sceneSrc, /shadows=\{shadowsEnabled \? 'soft' : false\}/);
  assert.match(sceneSrc, /shadow-radius=\{4\.5\}/);
  assert.match(sceneSrc, /<InstancedCampusDetails/);
});
