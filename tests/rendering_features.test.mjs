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

test('Sports field & court markings cover football, cricket, athletics, basketball, and tennis', () => {
  const markingsSrc = fs.readFileSync(path.join(ROOT, 'src/scene/SportsMarkings.tsx'), 'utf8');
  const envSrc = fs.readFileSync(path.join(ROOT, 'src/scene/EnvironmentLayer.tsx'), 'utf8');

  assert.match(envSrc, /import \{ SportsMarkings \} from '\.\/SportsMarkings'/);
  assert.match(markingsSrc, /function FootballPitchMarkings/);
  assert.match(markingsSrc, /function CricketGroundMarkings/);
  assert.match(markingsSrc, /function AthleticsTrackMarkings/);
  assert.match(markingsSrc, /function BasketballCourtMarkings/);
  assert.match(markingsSrc, /function TennisCourtMarkings/);
  assert.match(markingsSrc, /function VolleyballCourtMarkings/);
  assert.match(markingsSrc, /function KhoKhoCourtMarkings/);
  assert.match(markingsSrc, /function HawkSportsComplexCourts/);
});

test('Main Gate architectural model is wired for E-07 Security Office & Main Gate', () => {
  const gateSrc = fs.readFileSync(path.join(ROOT, 'src/scene/MainGateModel.tsx'), 'utf8');
  const meshSrc = fs.readFileSync(path.join(ROOT, 'src/scene/BuildingMesh.tsx'), 'utf8');

  assert.match(gateSrc, /export function MainGateModel/);
  assert.match(gateSrc, /Indian Institute of Science Education and Research Bhopal/);
  assert.match(meshSrc, /import \{ MainGateModel \} from '\.\/MainGateModel'/);
  assert.match(meshSrc, /building\.officialCode === 'E-07'/);
});

test('Campus boundary wall with fencing and terrain bounds clipping are wired', () => {
  const wallSrc = fs.readFileSync(path.join(ROOT, 'src/scene/CampusBoundaryWall.tsx'), 'utf8');
  const boundsSrc = fs.readFileSync(path.join(ROOT, 'src/utils/terrainBounds.ts'), 'utf8');
  const sceneSrc = fs.readFileSync(path.join(ROOT, 'src/scene/CampusScene.tsx'), 'utf8');
  const envSrc = fs.readFileSync(path.join(ROOT, 'src/scene/EnvironmentLayer.tsx'), 'utf8');

  assert.match(wallSrc, /export function CampusBoundaryWall/);
  assert.match(wallSrc, /clipSegmentToBoundsXZ/);
  assert.match(boundsSrc, /export function clipRoadToBounds/);
  assert.match(boundsSrc, /export function computeTerrainBoundsXZ/);
  assert.match(sceneSrc, /<CampusBoundaryWall/);
  assert.match(sceneSrc, /inBoundsBuildings/);
  assert.match(envSrc, /clipRoadToBounds/);
});

test('LHC parking lot with marked slots and parked vehicles is wired in EnvironmentLayer', () => {
  const lotSrc = fs.readFileSync(path.join(ROOT, 'src/scene/LhcParkingLot.tsx'), 'utf8');
  const envSrc = fs.readFileSync(path.join(ROOT, 'src/scene/EnvironmentLayer.tsx'), 'utf8');

  assert.match(lotSrc, /export function LhcParkingLot/);
  assert.match(lotSrc, /<instancedMesh ref=\{stripeRef\}/);
  assert.match(envSrc, /import \{ LhcParkingLot \} from '\.\/LhcParkingLot'/);
  assert.match(envSrc, /<LhcParkingLot sampleTerrain=\{sampleTerrain\}/);
});

test('CampusAdditions covers Satyavatika, lawns, Greenhouse Lab, and AB-03 Construction Site', () => {
  const addSrc = fs.readFileSync(path.join(ROOT, 'src/scene/CampusAdditions.tsx'), 'utf8');
  const envSrc = fs.readFileSync(path.join(ROOT, 'src/scene/EnvironmentLayer.tsx'), 'utf8');

  assert.match(addSrc, /export function CampusAdditions/);
  assert.match(addSrc, /satyavatika-park/);
  assert.match(addSrc, /greenhouse-lab/);
  assert.match(addSrc, /ab03-construction-site/);
  assert.match(envSrc, /<CampusAdditions sampleTerrain=\{sampleTerrain\}/);
});
