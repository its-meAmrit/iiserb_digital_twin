import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type {
  CampusBuildingData,
  CampusEnvironmentDataset,
  CampusGroundData,
  CampusRoadData,
} from '../types/campus';
import { localToThreeJs } from '../utils/coordinates';
import { getAsphaltPbr, getConcretePbr, getFoliagePbr } from '../utils/pbrTextures';

interface EnvironmentLayerProps {
  environment: CampusEnvironmentDataset;
  buildings: CampusBuildingData[];
  sampleTerrain: (x: number, z: number) => number;
  nightMode?: boolean;
}

const PRIMARY_ROAD_TYPES = new Set([
  'trunk',
  'trunk_link',
  'primary',
  'secondary',
  'tertiary',
  'residential',
  'unclassified',
  'service',
]);

function sampleSmoothRoadPolyline(pts: number[][]): [number, number][] {
  const clean: [number, number][] = [];
  for (const p of pts) {
    if (
      clean.length === 0 ||
      Math.hypot(p[0] - clean[clean.length - 1][0], p[1] - clean[clean.length - 1][1]) >= 0.35
    ) {
      clean.push([p[0], p[1]]);
    }
  }
  if (clean.length < 2) return clean;
  if (clean.length === 2) {
    const [e1, n1] = clean[0];
    const [e2, n2] = clean[1];
    const len = Math.hypot(e2 - e1, n2 - n1);
    const steps = Math.max(1, Math.ceil(len / 8));
    const out: [number, number][] = [];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      out.push([e1 + (e2 - e1) * t, n1 + (n2 - n1) * t]);
    }
    return out;
  }

  let totalLen = 0;
  for (let i = 0; i < clean.length - 1; i++) {
    totalLen += Math.hypot(clean[i + 1][0] - clean[i][0], clean[i + 1][1] - clean[i][1]);
  }
  const vecs = clean.map(([e, n]) => new THREE.Vector2(e, n));
  const curve = new THREE.SplineCurve(vecs);
  (curve as unknown as { curveType?: string }).curveType = 'centripetal';
  const divisions = Math.max(clean.length * 4, Math.min(280, Math.ceil(totalLen / 3.2)));
  const spaced = curve.getSpacedPoints(divisions);
  return spaced.map((v) => [v.x, v.y]);
}

interface PrimarySegXZ {
  roadIdx: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  halfW: number;
}

function buildPrimaryRoadSegments(roads: CampusRoadData[]): PrimarySegXZ[] {
  const segs: PrimarySegXZ[] = [];
  roads.forEach((road, roadIdx) => {
    if (!PRIMARY_ROAD_TYPES.has(road.highway) || road.pointsLocal.length < 2) return;
    const halfW = Math.max(road.widthMeters, 5.2) * 0.5;
    for (let i = 0; i < road.pointsLocal.length - 1; i++) {
      const a = localToThreeJs(road.pointsLocal[i][0], road.pointsLocal[i][1], 0);
      const b = localToThreeJs(road.pointsLocal[i + 1][0], road.pointsLocal[i + 1][1], 0);
      segs.push({ roadIdx, ax: a[0], az: a[2], bx: b[0], bz: b[2], halfW });
    }
  });
  return segs;
}

function isInsideOtherRoad(
  px: number,
  pz: number,
  selfRoadIdx: number,
  segs: PrimarySegXZ[],
  pad: number
): boolean {
  for (const s of segs) {
    if (s.roadIdx === selfRoadIdx) continue;
    const vx = s.bx - s.ax;
    const vz = s.bz - s.az;
    const l2 = vx * vx + vz * vz;
    if (l2 < 1e-4) continue;
    const t = Math.max(0, Math.min(1, ((px - s.ax) * vx + (pz - s.az) * vz) / l2));
    const cx = s.ax + t * vx;
    const cz = s.az + t * vz;
    const limit = s.halfW + pad;
    if ((px - cx) * (px - cx) + (pz - cz) * (pz - cz) < limit * limit) {
      return true;
    }
  }
  return false;
}

function computeMiterNormals(threePts: [number, number, number][]): [number, number, number][] {
  const n = threePts.length;
  const norms: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    let tx = 0;
    let tz = 0;
    if (i > 0) {
      const dx = threePts[i][0] - threePts[i - 1][0];
      const dz = threePts[i][2] - threePts[i - 1][2];
      const l = Math.hypot(dx, dz) || 1;
      tx += dx / l;
      tz += dz / l;
    }
    if (i < n - 1) {
      const dx = threePts[i + 1][0] - threePts[i][0];
      const dz = threePts[i + 1][2] - threePts[i][2];
      const l = Math.hypot(dx, dz) || 1;
      tx += dx / l;
      tz += dz / l;
    }
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    // Perpendicular in XZ plane
    let nx = -tz;
    let nz = tx;
    // Clamp miter scale on tight curves so corners never spike or twist
    if (i > 0 && i < n - 1) {
      const dx1 = threePts[i][0] - threePts[i - 1][0];
      const dz1 = threePts[i][2] - threePts[i - 1][2];
      const l1 = Math.hypot(dx1, dz1) || 1;
      const segNx = -dz1 / l1;
      const segNz = dx1 / l1;
      const dot = nx * segNx + nz * segNz;
      if (dot > 0.35) {
        const scale = Math.min(1.32, 1 / Math.max(0.55, dot));
        nx *= scale;
        nz *= scale;
      }
    }
    norms.push([nx, 0, nz]);
  }
  return norms;
}

function buildSidewalkAndCenterlineGeometry(
  roads: CampusRoadData[],
  sampleTerrain: (x: number, z: number) => number
): { sidewalkGeom: THREE.BufferGeometry; centerlineGeom: THREE.BufferGeometry } {
  const swPos: number[] = [];
  const swNorm: number[] = [];
  const swIdx: number[] = [];
  let swOff = 0;

  const clPos: number[] = [];
  const clNorm: number[] = [];
  const clIdx: number[] = [];
  let clOff = 0;

  const primarySegs = buildPrimaryRoadSegments(roads);

  roads.forEach((road, roadIdx) => {
    if (!PRIMARY_ROAD_TYPES.has(road.highway)) return;
    const smoothPts = sampleSmoothRoadPolyline(road.pointsLocal);
    if (smoothPts.length < 2) return;

    const threePts = smoothPts.map(([e, n]) => {
      const p = localToThreeJs(e, n, 0);
      return [p[0], sampleTerrain(p[0], p[2]), p[2]] as [number, number, number];
    });
    const mNorms = computeMiterNormals(threePts);

    const roadHalfW = Math.max(road.widthMeters, 5.2) * 0.5;
    const walkW = 1.5;

    // Left & right raised footpaths, skipping segments inside intersecting road junctions
    for (const side of [-1, 1]) {
      const inner = roadHalfW * side;
      const outer = (roadHalfW + walkW) * side;
      for (let i = 0; i < threePts.length - 1; i++) {
        const [p1x, p1y, p1z] = threePts[i];
        const [p2x, p2y, p2z] = threePts[i + 1];
        const [n1x, , n1z] = mNorms[i];
        const [n2x, , n2z] = mNorms[i + 1];

        const mid = (inner + outer) * 0.5;
        const m1x = p1x + n1x * mid;
        const m1z = p1z + n1z * mid;
        const m2x = p2x + n2x * mid;
        const m2z = p2z + n2z * mid;
        if (
          isInsideOtherRoad(m1x, m1z, roadIdx, primarySegs, 0.5) ||
          isInsideOtherRoad(m2x, m2z, roadIdx, primarySegs, 0.5)
        ) {
          continue;
        }

        swPos.push(
          p1x + n1x * inner, p1y + 0.58, p1z + n1z * inner,
          p1x + n1x * outer, p1y + 0.58, p1z + n1z * outer,
          p2x + n2x * inner, p2y + 0.58, p2z + n2z * inner,
          p2x + n2x * outer, p2y + 0.58, p2z + n2z * outer
        );
        for (let k = 0; k < 4; k++) swNorm.push(0, 1, 0);
        if (side === 1) {
          swIdx.push(swOff, swOff + 2, swOff + 1, swOff + 1, swOff + 2, swOff + 3);
        } else {
          swIdx.push(swOff, swOff + 1, swOff + 2, swOff + 1, swOff + 3, swOff + 2);
        }
        swOff += 4;
      }
    }

    // Smooth dashed centerline, trimmed cleanly outside intersections
    const cw = 0.14;
    for (let i = 0; i < threePts.length - 1; i += 2) {
      const [p1x, p1y, p1z] = threePts[i];
      const [p2x, p2y, p2z] = threePts[i + 1];
      if (Math.hypot(p2x - p1x, p2z - p1z) < 1.2) continue;
      if (
        isInsideOtherRoad(p1x, p1z, roadIdx, primarySegs, 1.2) ||
        isInsideOtherRoad(p2x, p2z, roadIdx, primarySegs, 1.2)
      ) {
        continue;
      }
      const [n1x, , n1z] = mNorms[i];
      const [n2x, , n2z] = mNorms[i + 1];
      clPos.push(
        p1x + n1x * cw, p1y + 0.56, p1z + n1z * cw,
        p1x - n1x * cw, p1y + 0.56, p1z - n1z * cw,
        p2x + n2x * cw, p2y + 0.56, p2z + n2z * cw,
        p2x - n2x * cw, p2y + 0.56, p2z - n2z * cw
      );
      for (let k = 0; k < 4; k++) clNorm.push(0, 1, 0);
      clIdx.push(clOff, clOff + 2, clOff + 1, clOff + 1, clOff + 2, clOff + 3);
      clOff += 4;
    }
  });

  const sidewalkGeom = new THREE.BufferGeometry();
  sidewalkGeom.setAttribute('position', new THREE.Float32BufferAttribute(swPos, 3));
  sidewalkGeom.setAttribute('normal', new THREE.Float32BufferAttribute(swNorm, 3));
  sidewalkGeom.setIndex(swIdx);

  const centerlineGeom = new THREE.BufferGeometry();
  centerlineGeom.setAttribute('position', new THREE.Float32BufferAttribute(clPos, 3));
  centerlineGeom.setAttribute('normal', new THREE.Float32BufferAttribute(clNorm, 3));
  centerlineGeom.setIndex(clIdx);

  return { sidewalkGeom, centerlineGeom };
}

function buildRoadRibbonGeometry(
  roads: CampusRoadData[],
  sampleTerrain: (x: number, z: number) => number,
  isPrimary: boolean
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  for (const road of roads) {
    const primaryRoad = PRIMARY_ROAD_TYPES.has(road.highway);
    if (primaryRoad !== isPrimary) continue;

    const smoothPts = sampleSmoothRoadPolyline(road.pointsLocal);
    if (smoothPts.length < 2) continue;

    const halfW = (isPrimary ? Math.max(road.widthMeters, 5.2) : Math.min(road.widthMeters, 2.8)) * 0.5;
    const yLift = isPrimary ? 0.52 : 0.38;

    const threePts = smoothPts.map(([e, n]) => {
      const p = localToThreeJs(e, n, 0);
      return [p[0], sampleTerrain(p[0], p[2]) + yLift, p[2]] as [number, number, number];
    });
    const mNorms = computeMiterNormals(threePts);

    const baseOff = vertOffset;
    let distAcc = 0;
    for (let i = 0; i < threePts.length; i++) {
      const [px, py, pz] = threePts[i];
      if (i > 0) {
        distAcc += Math.hypot(px - threePts[i - 1][0], pz - threePts[i - 1][2]);
      }
      const [nx, , nz] = mNorms[i];
      positions.push(
        px + nx * halfW, py, pz + nz * halfW,
        px - nx * halfW, py, pz - nz * halfW
      );
      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, distAcc * 0.14, 1, distAcc * 0.14);
      if (i < threePts.length - 1) {
        const a = baseOff + i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    vertOffset += threePts.length * 2;

    // Add circular asphalt junction caps at road endpoints to eliminate gaps at T-junctions & forks
    if (isPrimary) {
      const capSegs = 10;
      for (const endPt of [threePts[0], threePts[threePts.length - 1]]) {
        const [cx, cy, cz] = endPt;
        const centerIdx = vertOffset;
        positions.push(cx, cy + 0.004, cz);
        normals.push(0, 1, 0);
        uvs.push(0.5, 0.5);
        vertOffset++;
        for (let k = 0; k <= capSegs; k++) {
          const a = (Math.PI * 2 * k) / capSegs;
          positions.push(cx + Math.cos(a) * halfW, cy + 0.004, cz + Math.sin(a) * halfW);
          normals.push(0, 1, 0);
          uvs.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
          vertOffset++;
        }
        for (let k = 0; k < capSegs; k++) {
          indices.push(centerIdx, centerIdx + 1 + k, centerIdx + 2 + k);
        }
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return geom;
}

function buildGroundShape(ground: CampusGroundData): THREE.Shape | null {
  if (ground.footprintLocal.length < 3) return null;
  const shape = new THREE.Shape();
  const pts = ground.footprintLocal;
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();
  return shape;
}

function GroundPatch({
  ground,
  sampleTerrain,
}: {
  ground: CampusGroundData;
  sampleTerrain: (x: number, z: number) => number;
}) {
  const geom = useMemo(() => {
    const shape = buildGroundShape(ground);
    if (!shape) return null;
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const isGradedPad = ground.kind === 'sports' || ground.kind === 'water';
    const lift =
      ground.kind === 'water'
        ? 0.45
        : ground.kind === 'sports'
        ? 0.68
        : 0.16;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const baseY = isGradedPad ? ground.baseElevationMeters : sampleTerrain(vx, vz);
      pos.setY(i, baseY + lift);
    }
    g.computeVertexNormals();
    return g;
  }, [ground, sampleTerrain]);

  if (!geom) return null;

  const color =
    ground.kind === 'water'
      ? '#498299'
      : ground.kind === 'sports'
      ? ground.sport === 'running'
        ? '#b5634b'
        : ground.sport === 'basketball' || ground.sport === 'tennis' || ground.sport === 'badminton'
        ? '#456f68'
        : '#679857'
      : ground.kind === 'meadow'
      ? '#9db383'
      : '#c9c4b6';

  return (
    <mesh geometry={geom} receiveShadow>
      <meshStandardMaterial
        color={color}
        roughness={ground.kind === 'water' ? 0.18 : 0.9}
        metalness={ground.kind === 'water' ? 0.22 : 0.02}
      />
    </mesh>
  );
}

function SportsMarkings({
  grounds,
}: {
  grounds: CampusGroundData[];
}) {
  return (
    <group name="sports-markings">
      {grounds
        .filter((g) => g.kind === 'sports')
        .map((g) => {
          const [tx, , tz] = localToThreeJs(g.centroidLocal[0], g.centroidLocal[1], 0);
          const ty = g.baseElevationMeters + 0.78;

          if (g.officialCode === 'C-05') {
            // Cricket Ground: central 22-yard clay pitch + boundary ring
            return (
              <group key={g.osmId} position={[tx, ty, tz]}>
                <mesh rotation={[-Math.PI / 2, 0, 0.35]}>
                  <planeGeometry args={[3.2, 21]} />
                  <meshStandardMaterial color="#dac79f" roughness={0.92} />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[56, 56.9, 56]} />
                  <meshBasicMaterial color="#f1f5f9" transparent opacity={0.7} />
                </mesh>
              </group>
            );
          }

          if (g.officialCode === 'C-06') {
            // Athletic Track: green infield + oval lane markings
            return (
              <group key={g.osmId} position={[tx, ty, tz]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[0.92, 1.48, 1]}>
                  <circleGeometry args={[39, 44]} />
                  <meshStandardMaterial color="#679857" roughness={0.92} />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[0.92, 1.48, 1]} position={[0, 0.03, 0]}>
                  <ringGeometry args={[43, 44, 48]} />
                  <meshBasicMaterial color="#f8fafc" transparent opacity={0.65} />
                </mesh>
              </group>
            );
          }

          if (g.sport === 'soccer') {
            // Football Ground: center circle & halfway line
            return (
              <group key={g.osmId} position={[tx, ty, tz]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[9.0, 9.5, 32]} />
                  <meshBasicMaterial color="#f8fafc" transparent opacity={0.75} />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0.25]}>
                  <planeGeometry args={[62, 0.6]} />
                  <meshBasicMaterial color="#f8fafc" transparent opacity={0.75} />
                </mesh>
              </group>
            );
          }

          if (g.sport === 'basketball' || g.sport === 'tennis') {
            return (
              <mesh key={g.osmId} position={[tx, ty, tz]} rotation={[-Math.PI / 2, 0, 0.25]}>
                <ringGeometry args={[4.2, 4.6, 24]} />
                <meshBasicMaterial color="#f8fafc" transparent opacity={0.65} />
              </mesh>
            );
          }

          return null;
        })}
    </group>
  );
}

function HilltopFlagMast({
  sampleTerrain,
}: {
  sampleTerrain: (x: number, z: number) => number;
}) {
  // Verified Copernicus DEM eastern hilltop ridge (east=345.79, north=-333.91 -> Three x=345.79, z=333.91)
  const fx = 345.8;
  const fz = 333.9;
  const fy = sampleTerrain(fx, fz);

  return (
    <group name="hilltop-flag-mast" position={[fx, fy, fz]}>
      {/* Circular hilltop viewing plinth */}
      <mesh position={[0, 0.35, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[7.5, 8.8, 0.9, 24]} />
        <meshStandardMaterial color="#b9b1a1" roughness={0.88} />
      </mesh>
      <mesh position={[0, 0.9, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[3.8, 4.4, 0.45, 24]} />
        <meshStandardMaterial color="#8f887b" roughness={0.85} />
      </mesh>
      {/* 100-foot (30.5 m) Flag Mast */}
      <mesh position={[0, 16.2, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.38, 30.5, 10]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.25} />
      </mesh>
      {/* Tricolour banner */}
      <group position={[3.2, 29.5, 0]}>
        <mesh position={[0, 1.0, 0]}>
          <boxGeometry args={[6.0, 1.0, 0.08]} />
          <meshStandardMaterial color="#ea580c" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.0, 0]}>
          <boxGeometry args={[6.0, 1.0, 0.08]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.6} />
        </mesh>
        <mesh position={[0, -1.0, 0]}>
          <boxGeometry args={[6.0, 1.0, 0.08]} />
          <meshStandardMaterial color="#15803d" roughness={0.6} />
        </mesh>
      </group>
    </group>
  );
}

function mulberry32(seed: number) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pointInPolygon2D(x: number, y: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function EnvironmentLayer({
  environment,
  buildings,
  sampleTerrain,
  nightMode = false,
}: EnvironmentLayerProps) {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const crownRef = useRef<THREE.InstancedMesh>(null);
  const leafClusterARef = useRef<THREE.InstancedMesh>(null);
  const leafClusterBRef = useRef<THREE.InstancedMesh>(null);
  const lampPoleRef = useRef<THREE.InstancedMesh>(null);
  const lampBulbRef = useRef<THREE.InstancedMesh>(null);

  const primaryRoadGeom = useMemo(
    () => buildRoadRibbonGeometry(environment.roads, sampleTerrain, true),
    [environment.roads, sampleTerrain]
  );

  const walkwayGeom = useMemo(
    () => buildRoadRibbonGeometry(environment.roads, sampleTerrain, false),
    [environment.roads, sampleTerrain]
  );

  const { sidewalkGeom, centerlineGeom } = useMemo(
    () => buildSidewalkAndCenterlineGeometry(environment.roads, sampleTerrain),
    [environment.roads, sampleTerrain]
  );

  const lampInstances = useMemo(() => {
    const lamps: { x: number; y: number; z: number }[] = [];
    for (const r of environment.roads) {
      if (!PRIMARY_ROAD_TYPES.has(r.highway)) continue;
      const roadHalfW = Math.max(r.widthMeters, 5.2) * 0.5;
      for (let i = 0; i < r.pointsLocal.length - 1; i++) {
        const [x1, y1] = r.pointsLocal[i];
        const [x2, y2] = r.pointsLocal[i + 1];
        const segLen = Math.hypot(x2 - x1, y2 - y1);
        if (segLen < 20) continue;
        const count = Math.floor(segLen / 38);
        const nx = -(y2 - y1) / segLen;
        const ny = (x2 - x1) / segLen;
        for (let k = 1; k <= count; k++) {
          const t = k / (count + 1);
          const side = k % 2 === 0 ? 1 : -1;
          const off = roadHalfW + 1.1;
          const ex = x1 + (x2 - x1) * t + nx * off * side;
          const nyCoord = y1 + (y2 - y1) * t + ny * off * side;
          if (Math.abs(ex) > 650 || Math.abs(nyCoord) > 850) continue;
          const [tx, , tz] = localToThreeJs(ex, nyCoord, 0);
          lamps.push({ x: tx, y: sampleTerrain(tx, tz) + 0.5, z: tz });
        }
      }
    }
    return lamps.slice(0, 420);
  }, [environment.roads, sampleTerrain]);

  const treeInstances = useMemo(() => {
    const rand = mulberry32(202604);
    const candidates: { x: number; y: number; z: number; scale: number; tint: number }[] = [];

    const buildingBoxes = buildings.map((b) => {
      const xs = b.footprintLocalAbs.map((p) => p[0]);
      const ys = b.footprintLocalAbs.map((p) => p[1]);
      return {
        minX: Math.min(...xs) - 4.5,
        maxX: Math.max(...xs) + 4.5,
        minY: Math.min(...ys) - 4.5,
        maxY: Math.max(...ys) + 4.5,
        poly: b.footprintLocalAbs,
      };
    });

    const exclusionGrounds = environment.grounds.filter(
      (g) => g.kind === 'sports' || g.kind === 'water'
    );

    const isClear = (east: number, north: number): boolean => {
      for (const bb of buildingBoxes) {
        if (east >= bb.minX && east <= bb.maxX && north >= bb.minY && north <= bb.maxY) {
          if (pointInPolygon2D(east, north, bb.poly)) return false;
          return false;
        }
      }
      for (const g of exclusionGrounds) {
        if (pointInPolygon2D(east, north, g.footprintLocal)) return false;
      }
      for (const r of environment.roads) {
        for (let i = 0; i < r.pointsLocal.length - 1; i++) {
          const [x1, y1] = r.pointsLocal[i];
          const [x2, y2] = r.pointsLocal[i + 1];
          const dx = x2 - x1;
          const dy = y2 - y1;
          const l2 = dx * dx + dy * dy;
          if (l2 < 1e-4) continue;
          const t = Math.max(0, Math.min(1, ((east - x1) * dx + (north - y1) * dy) / l2));
          const px = x1 + t * dx;
          const py = y1 + t * dy;
          if (Math.hypot(east - px, north - py) < r.widthMeters * 0.72 + 1.5) {
            return false;
          }
        }
      }
      return true;
    };

    // 1. Avenue trees along campus roads & Design Street walkways
    for (const r of environment.roads) {
      if (!['residential', 'service', 'footway', 'unclassified'].includes(r.highway)) continue;
      for (let i = 0; i < r.pointsLocal.length - 1; i++) {
        const [x1, y1] = r.pointsLocal[i];
        const [x2, y2] = r.pointsLocal[i + 1];
        const segLen = Math.hypot(x2 - x1, y2 - y1);
        if (segLen < 12) continue;
        const steps = Math.floor(segLen / 15);
        const nx = -(y2 - y1) / segLen;
        const ny = (x2 - x1) / segLen;
        for (let s = 1; s <= steps; s++) {
          if (rand() < 0.35) continue;
          const frac = s / (steps + 1);
          const side = rand() > 0.5 ? 1 : -1;
          const offset = r.widthMeters * 0.75 + 2.6 + rand() * 3.2;
          const ex = x1 + (x2 - x1) * frac + nx * offset * side;
          const nyCoord = y1 + (y2 - y1) * frac + ny * offset * side;
          if (Math.abs(ex) > 490 || Math.abs(nyCoord) > 920) continue;
          if (!isClear(ex, nyCoord)) continue;
          const [tx, , tz] = localToThreeJs(ex, nyCoord, 0);
          const ty = sampleTerrain(tx, tz);
          candidates.push({
            x: tx,
            y: ty,
            z: tz,
            scale: 0.72 + rand() * 0.65,
            tint: rand(),
          });
        }
      }
    }

    // 2. Eastern hill ridge woodland & general green campus groves
    for (let i = 0; i < 650; i++) {
      const onHill = rand() < 0.45;
      const ex = onHill ? 175 + rand() * 260 : -390 + rand() * 780;
      const nyCoord = onHill ? -650 + rand() * 820 : -880 + rand() * 1720;
      if (!isClear(ex, nyCoord)) continue;
      const [tx, , tz] = localToThreeJs(ex, nyCoord, 0);
      const ty = sampleTerrain(tx, tz);
      candidates.push({
        x: tx,
        y: ty,
        z: tz,
        scale: 0.78 + rand() * 0.78,
        tint: rand(),
      });
    }

    return candidates.slice(0, 780);
  }, [buildings, environment.grounds, environment.roads, sampleTerrain]);

  useEffect(() => {
    if (!trunkRef.current || !crownRef.current || !leafClusterARef.current || !leafClusterBRef.current) return;
    const dummy = new THREE.Object3D();
    const colorA = new THREE.Color('#3f683a');
    const colorB = new THREE.Color('#65944f');
    const tmp = new THREE.Color();

    treeInstances.forEach((t, idx) => {
      const yaw = t.tint * Math.PI * 2;
      dummy.position.set(t.x, t.y + 1.45 * t.scale, t.z);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      trunkRef.current!.setMatrixAt(idx, dummy.matrix);

      // Main leafy canopy crown
      dummy.position.set(t.x, t.y + 4.15 * t.scale, t.z);
      dummy.scale.set(t.scale * 1.05, t.scale * 0.92, t.scale * 1.05);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      crownRef.current!.setMatrixAt(idx, dummy.matrix);

      // Secondary offset leaf bough A
      dummy.position.set(
        t.x + Math.cos(yaw) * 1.05 * t.scale,
        t.y + 3.6 * t.scale,
        t.z + Math.sin(yaw) * 1.05 * t.scale
      );
      dummy.scale.set(t.scale * 0.78, t.scale * 0.72, t.scale * 0.78);
      dummy.rotation.set(0.2, yaw + 1.1, 0.1);
      dummy.updateMatrix();
      leafClusterARef.current!.setMatrixAt(idx, dummy.matrix);

      // Secondary offset leaf bough B
      dummy.position.set(
        t.x - Math.cos(yaw + 0.6) * 0.95 * t.scale,
        t.y + 4.65 * t.scale,
        t.z - Math.sin(yaw + 0.6) * 0.95 * t.scale
      );
      dummy.scale.set(t.scale * 0.72, t.scale * 0.68, t.scale * 0.72);
      dummy.rotation.set(-0.15, yaw + 2.3, -0.1);
      dummy.updateMatrix();
      leafClusterBRef.current!.setMatrixAt(idx, dummy.matrix);

      tmp.copy(colorA).lerp(colorB, t.tint);
      crownRef.current!.setColorAt(idx, tmp);
      leafClusterARef.current!.setColorAt(idx, tmp.clone().offsetHSL(0.015, 0.04, 0.04));
      leafClusterBRef.current!.setColorAt(idx, tmp.clone().offsetHSL(-0.015, 0.02, 0.07));
    });

    trunkRef.current.instanceMatrix.needsUpdate = true;
    crownRef.current.instanceMatrix.needsUpdate = true;
    leafClusterARef.current.instanceMatrix.needsUpdate = true;
    leafClusterBRef.current.instanceMatrix.needsUpdate = true;
    if (crownRef.current.instanceColor) crownRef.current.instanceColor.needsUpdate = true;
    if (leafClusterARef.current.instanceColor) leafClusterARef.current.instanceColor.needsUpdate = true;
    if (leafClusterBRef.current.instanceColor) leafClusterBRef.current.instanceColor.needsUpdate = true;
  }, [treeInstances]);

  useEffect(() => {
    if (!lampPoleRef.current || !lampBulbRef.current) return;
    const dummy = new THREE.Object3D();
    lampInstances.forEach((l, idx) => {
      dummy.position.set(l.x, l.y + 2.6, l.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      lampPoleRef.current!.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(l.x, l.y + 5.25, l.z);
      dummy.updateMatrix();
      lampBulbRef.current!.setMatrixAt(idx, dummy.matrix);
    });
    lampPoleRef.current.instanceMatrix.needsUpdate = true;
    lampBulbRef.current.instanceMatrix.needsUpdate = true;
  }, [lampInstances]);

  const asphaltPbr = useMemo(() => getAsphaltPbr(), []);
  const concretePbr = useMemo(() => getConcretePbr(), []);
  const foliagePbr = useMemo(() => getFoliagePbr(), []);

  return (
    <group name="campus-environment">
      {environment.grounds.map((g) => (
        <GroundPatch key={g.osmId} ground={g} sampleTerrain={sampleTerrain} />
      ))}

      <SportsMarkings grounds={environment.grounds} />

      <HilltopFlagMast sampleTerrain={sampleTerrain} />

      {/* Paved campus roads with Asphalt PBR */}
      <mesh geometry={primaryRoadGeom} receiveShadow>
        <meshStandardMaterial
          color="#565d6b"
          map={asphaltPbr?.map}
          bumpMap={asphaltPbr?.bumpMap}
          bumpScale={0.08}
          roughnessMap={asphaltPbr?.roughnessMap}
          roughness={0.86}
          metalness={0.05}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Roadside footpaths / sidewalks & dashed lane markings */}
      <mesh geometry={sidewalkGeom} receiveShadow>
        <meshStandardMaterial
          color="#d6cfc2"
          map={concretePbr?.map}
          roughnessMap={concretePbr?.roughnessMap}
          roughness={0.92}
          metalness={0.02}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh geometry={centerlineGeom}>
        <meshBasicMaterial color="#e2e8f0" side={THREE.DoubleSide} />
      </mesh>

      {/* Pedestrian walkways & paths */}
      <mesh geometry={walkwayGeom} receiveShadow>
        <meshStandardMaterial
          color="#d6cbb8"
          map={concretePbr?.map}
          roughness={0.9}
          metalness={0.02}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Instanced roadside street lamps (2 draw calls total) */}
      {lampInstances.length > 0 && (
        <group name="campus-street-lamps">
          <instancedMesh ref={lampPoleRef} args={[undefined, undefined, lampInstances.length]}>
            <cylinderGeometry args={[0.07, 0.11, 5.2, 6]} />
            <meshStandardMaterial color="#334155" roughness={0.6} metalness={0.5} />
          </instancedMesh>
          <instancedMesh ref={lampBulbRef} args={[undefined, undefined, lampInstances.length]}>
            <sphereGeometry args={[0.24, 8, 8]} />
            <meshBasicMaterial color={nightMode ? '#fde047' : '#f1f5f9'} />
          </instancedMesh>
        </group>
      )}

      {/* Illustrative multi-clustered leafy vegetation (4 instanced draw calls) */}
      {treeInstances.length > 0 && (
        <group name="illustrative-trees-approximate">
          <instancedMesh
            ref={trunkRef}
            args={[undefined, undefined, treeInstances.length]}
            castShadow
          >
            <cylinderGeometry args={[0.2, 0.34, 2.9, 6]} />
            <meshStandardMaterial color="#6e5744" roughness={0.95} />
          </instancedMesh>
          <instancedMesh
            ref={crownRef}
            args={[undefined, undefined, treeInstances.length]}
            castShadow
            receiveShadow
          >
            <dodecahedronGeometry args={[2.1, 1]} />
            <meshStandardMaterial
              map={foliagePbr?.map}
              bumpMap={foliagePbr?.bumpMap}
              bumpScale={0.18}
              roughness={0.86}
              metalness={0.02}
              alphaTest={0.32}
              side={THREE.DoubleSide}
            />
          </instancedMesh>
          <instancedMesh
            ref={leafClusterARef}
            args={[undefined, undefined, treeInstances.length]}
            castShadow
            receiveShadow
          >
            <dodecahedronGeometry args={[1.55, 1]} />
            <meshStandardMaterial
              map={foliagePbr?.map}
              bumpMap={foliagePbr?.bumpMap}
              bumpScale={0.16}
              roughness={0.85}
              metalness={0.02}
              alphaTest={0.32}
              side={THREE.DoubleSide}
            />
          </instancedMesh>
          <instancedMesh
            ref={leafClusterBRef}
            args={[undefined, undefined, treeInstances.length]}
            castShadow
            receiveShadow
          >
            <dodecahedronGeometry args={[1.45, 1]} />
            <meshStandardMaterial
              map={foliagePbr?.map}
              bumpMap={foliagePbr?.bumpMap}
              bumpScale={0.16}
              roughness={0.85}
              metalness={0.02}
              alphaTest={0.32}
              side={THREE.DoubleSide}
            />
          </instancedMesh>
        </group>
      )}
    </group>
  );
}
