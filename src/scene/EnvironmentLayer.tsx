import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type {
  CampusBuildingData,
  CampusEnvironmentDataset,
  CampusGroundData,
  CampusRoadData,
} from '../types/campus';
import { localToThreeJs } from '../utils/coordinates';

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

  for (const road of roads) {
    if (!PRIMARY_ROAD_TYPES.has(road.highway)) continue;
    const pts = road.pointsLocal;
    if (pts.length < 2) continue;
    const roadHalfW = Math.max(road.widthMeters, 5.2) * 0.5;
    const walkW = 1.5;

    for (let i = 0; i < pts.length - 1; i++) {
      const [e1, n1] = pts[i];
      const [e2, n2] = pts[i + 1];
      const segLen = Math.hypot(e2 - e1, n2 - n1);
      if (segLen < 0.5) continue;

      const steps = Math.max(1, Math.ceil(segLen / 10));
      for (let s = 0; s < steps; s++) {
        const t1 = s / steps;
        const t2 = (s + 1) / steps;
        const p1 = localToThreeJs(e1 + (e2 - e1) * t1, n1 + (n2 - n1) * t1, 0);
        const p2 = localToThreeJs(e1 + (e2 - e1) * t2, n1 + (n2 - n1) * t2, 0);
        const dx = p2[0] - p1[0];
        const dz = p2[2] - p1[2];
        const len = Math.hypot(dx, dz);
        if (len < 0.1) continue;
        const nx = -dz / len;
        const nz = dx / len;
        const y1 = sampleTerrain(p1[0], p1[2]);
        const y2 = sampleTerrain(p2[0], p2[2]);

        // Left & right raised roadside footpaths
        for (const side of [-1, 1]) {
          const inner = roadHalfW * side;
          const outer = (roadHalfW + walkW) * side;
          swPos.push(
            p1[0] + nx * inner, y1 + 0.58, p1[2] + nz * inner,
            p1[0] + nx * outer, y1 + 0.58, p1[2] + nz * outer,
            p2[0] + nx * inner, y2 + 0.58, p2[2] + nz * inner,
            p2[0] + nx * outer, y2 + 0.58, p2[2] + nz * outer
          );
          for (let k = 0; k < 4; k++) swNorm.push(0, 1, 0);
          if (side === 1) {
            swIdx.push(swOff, swOff + 2, swOff + 1, swOff + 1, swOff + 2, swOff + 3);
          } else {
            swIdx.push(swOff, swOff + 1, swOff + 2, swOff + 1, swOff + 3, swOff + 2);
          }
          swOff += 4;
        }

        // Dashed centerline on alternating steps
        if (s % 2 === 0 && len > 2.5) {
          const cw = 0.14;
          clPos.push(
            p1[0] + nx * cw, y1 + 0.56, p1[2] + nz * cw,
            p1[0] - nx * cw, y1 + 0.56, p1[2] - nz * cw,
            p2[0] + nx * cw, y2 + 0.56, p2[2] + nz * cw,
            p2[0] - nx * cw, y2 + 0.56, p2[2] - nz * cw
          );
          for (let k = 0; k < 4; k++) clNorm.push(0, 1, 0);
          clIdx.push(clOff, clOff + 2, clOff + 1, clOff + 1, clOff + 2, clOff + 3);
          clOff += 4;
        }
      }
    }
  }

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
  const indices: number[] = [];
  let vertOffset = 0;

  for (const road of roads) {
    const primaryRoad = [
      'trunk',
      'trunk_link',
      'primary',
      'secondary',
      'tertiary',
      'residential',
      'unclassified',
      'service',
    ].includes(road.highway);
    if (primaryRoad !== isPrimary) continue;

    const pts = road.pointsLocal;
    if (pts.length < 2) continue;
    const halfW = (isPrimary ? Math.max(road.widthMeters, 5.2) : Math.min(road.widthMeters, 2.8)) * 0.5;
    const yLift = isPrimary ? 0.52 : 0.38;

    for (let i = 0; i < pts.length - 1; i++) {
      const [e1, n1] = pts[i];
      const [e2, n2] = pts[i + 1];
      const segLen = Math.hypot(e2 - e1, n2 - n1);
      if (segLen < 0.1) continue;

      // Subdivide long road segments every ~10m so roads hug the DEM terrain without clipping under slopes
      const steps = Math.max(1, Math.ceil(segLen / 10));
      for (let s = 0; s < steps; s++) {
        const t1 = s / steps;
        const t2 = (s + 1) / steps;
        const p1 = localToThreeJs(e1 + (e2 - e1) * t1, n1 + (n2 - n1) * t1, 0);
        const p2 = localToThreeJs(e1 + (e2 - e1) * t2, n1 + (n2 - n1) * t2, 0);

        const dx = p2[0] - p1[0];
        const dz = p2[2] - p1[2];
        const len = Math.hypot(dx, dz);
        if (len < 0.05) continue;

        const nx = -dz / len;
        const nz = dx / len;

        const y1 = sampleTerrain(p1[0], p1[2]) + yLift;
        const y2 = sampleTerrain(p2[0], p2[2]) + yLift;

        positions.push(
          p1[0] + nx * halfW, y1, p1[2] + nz * halfW,
          p1[0] - nx * halfW, y1, p1[2] - nz * halfW,
          p2[0] + nx * halfW, y2, p2[2] + nz * halfW,
          p2[0] - nx * halfW, y2, p2[2] - nz * halfW
        );
        for (let k = 0; k < 4; k++) normals.push(0, 1, 0);

        indices.push(
          vertOffset, vertOffset + 2, vertOffset + 1,
          vertOffset + 1, vertOffset + 2, vertOffset + 3
        );
        vertOffset += 4;
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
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
    if (!trunkRef.current || !crownRef.current) return;
    const dummy = new THREE.Object3D();
    const colorA = new THREE.Color('#476d41');
    const colorB = new THREE.Color('#60874e');
    const tmp = new THREE.Color();

    treeInstances.forEach((t, idx) => {
      dummy.position.set(t.x, t.y + 1.4 * t.scale, t.z);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.rotation.set(0, t.tint * Math.PI * 2, 0);
      dummy.updateMatrix();
      trunkRef.current!.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(t.x, t.y + 4.3 * t.scale, t.z);
      dummy.scale.set(t.scale * 1.05, t.scale * 0.95, t.scale * 1.05);
      dummy.updateMatrix();
      crownRef.current!.setMatrixAt(idx, dummy.matrix);

      tmp.copy(colorA).lerp(colorB, t.tint);
      crownRef.current!.setColorAt(idx, tmp);
    });

    trunkRef.current.instanceMatrix.needsUpdate = true;
    crownRef.current.instanceMatrix.needsUpdate = true;
    if (crownRef.current.instanceColor) {
      crownRef.current.instanceColor.needsUpdate = true;
    }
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

  return (
    <group name="campus-environment">
      {environment.grounds.map((g) => (
        <GroundPatch key={g.osmId} ground={g} sampleTerrain={sampleTerrain} />
      ))}

      <SportsMarkings grounds={environment.grounds} />

      <HilltopFlagMast sampleTerrain={sampleTerrain} />

      {/* Paved campus roads with subtle shoulder/curb */}
      <mesh geometry={primaryRoadGeom} receiveShadow>
        <meshStandardMaterial color="#6b7280" roughness={0.85} metalness={0.04} side={THREE.DoubleSide} />
      </mesh>

      {/* Roadside footpaths / sidewalks & dashed lane markings */}
      <mesh geometry={sidewalkGeom} receiveShadow>
        <meshStandardMaterial color="#d6cfc2" roughness={0.92} metalness={0.02} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={centerlineGeom}>
        <meshBasicMaterial color="#e2e8f0" side={THREE.DoubleSide} />
      </mesh>

      {/* Pedestrian walkways & paths */}
      <mesh geometry={walkwayGeom} receiveShadow>
        <meshStandardMaterial color="#d6cbb8" roughness={0.9} metalness={0.02} side={THREE.DoubleSide} />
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

      {/* Illustrative approximate vegetation (2 instanced draw calls) */}
      {treeInstances.length > 0 && (
        <group name="illustrative-trees-approximate">
          <instancedMesh
            ref={trunkRef}
            args={[undefined, undefined, treeInstances.length]}
            castShadow
          >
            <cylinderGeometry args={[0.22, 0.34, 2.8, 6]} />
            <meshStandardMaterial color="#6e5744" roughness={0.95} />
          </instancedMesh>
          <instancedMesh
            ref={crownRef}
            args={[undefined, undefined, treeInstances.length]}
            castShadow
            receiveShadow
          >
            <icosahedronGeometry args={[2.5, 1]} />
            <meshStandardMaterial roughness={0.88} metalness={0.02} />
          </instancedMesh>
        </group>
      )}
    </group>
  );
}
