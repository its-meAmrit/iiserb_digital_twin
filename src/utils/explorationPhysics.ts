import type { CampusBuildingData, CampusRoadData } from '../types/campus';

export interface XZPoint {
  x: number;
  z: number;
}

export interface BuildingCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  ringXZ: XZPoint[];
}

export interface RoadSegmentXZ {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  halfWidth: number;
}

export function buildBuildingColliders(buildings: CampusBuildingData[]): BuildingCollider[] {
  const colliders: BuildingCollider[] = [];
  for (const b of buildings) {
    const pts = b.footprintLocalAbs;
    if (!pts || pts.length < 3) continue;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    const ringXZ: XZPoint[] = [];
    for (const [east, north] of pts) {
      const x = east;
      const z = -north;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
      ringXZ.push({ x, z });
    }
    colliders.push({ id: b.id, minX, maxX, minZ, maxZ, ringXZ });
  }
  return colliders;
}

export function buildRoadSegments(roads: CampusRoadData[]): RoadSegmentXZ[] {
  const segs: RoadSegmentXZ[] = [];
  for (const r of roads) {
    if (r.highway === 'footway' || r.highway === 'path' || r.highway === 'pedestrian') continue;
    const pts = r.pointsLocal;
    if (!pts || pts.length < 2) continue;
    const halfWidth = (r.widthMeters ?? 5.5) * 0.5;
    for (let i = 0; i < pts.length - 1; i++) {
      segs.push({
        ax: pts[i][0],
        az: -pts[i][1],
        bx: pts[i + 1][0],
        bz: -pts[i + 1][1],
        halfWidth,
      });
    }
  }
  return segs;
}

export function pointInPolygonXZ(x: number, z: number, ring: XZPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].x;
    const zi = ring[i].z;
    const xj = ring[j].x;
    const zj = ring[j].z;
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function closestPointOnSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): { x: number; z: number; distSq: number } {
  const vx = bx - ax;
  const vz = bz - az;
  const l2 = vx * vx + vz * vz;
  if (l2 === 0) {
    const dx = px - ax;
    const dz = pz - az;
    return { x: ax, z: az, distSq: dx * dx + dz * dz };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2));
  const cx = ax + t * vx;
  const cz = az + t * vz;
  const dx = px - cx;
  const dz = pz - cz;
  return { x: cx, z: cz, distSq: dx * dx + dz * dz };
}

export function resolveBuildingCollision(
  x: number,
  z: number,
  colliders: BuildingCollider[],
  radius: number
): { x: number; z: number; collided: boolean } {
  let curX = x;
  let curZ = z;
  let collided = false;

  for (const c of colliders) {
    if (
      curX < c.minX - radius ||
      curX > c.maxX + radius ||
      curZ < c.minZ - radius ||
      curZ > c.maxZ + radius
    ) {
      continue;
    }

    const inside = pointInPolygonXZ(curX, curZ, c.ringXZ);
    let bestDistSq = Infinity;
    let bestCx = curX;
    let bestCz = curZ;

    const n = c.ringXZ.length;
    for (let i = 0; i < n; i++) {
      const a = c.ringXZ[i];
      const b = c.ringXZ[(i + 1) % n];
      const cp = closestPointOnSegment(curX, curZ, a.x, a.z, b.x, b.z);
      if (cp.distSq < bestDistSq) {
        bestDistSq = cp.distSq;
        bestCx = cp.x;
        bestCz = cp.z;
      }
    }

    if (inside) {
      collided = true;
      const dx = bestCx - curX;
      const dz = bestCz - curZ;
      const len = Math.hypot(dx, dz) || 1;
      curX = bestCx + (dx / len) * radius;
      curZ = bestCz + (dz / len) * radius;
    } else if (bestDistSq < radius * radius) {
      collided = true;
      const dx = curX - bestCx;
      const dz = curZ - bestCz;
      const len = Math.hypot(dx, dz) || 1;
      curX = bestCx + (dx / len) * radius;
      curZ = bestCz + (dz / len) * radius;
    }
  }

  return { x: curX, z: curZ, collided };
}

export function constrainToCampusBoundary(
  x: number,
  z: number,
  boundaryRingXZ: XZPoint[],
  insetMeters = 2.0
): { x: number; z: number; clamped: boolean } {
  if (boundaryRingXZ.length < 3) return { x, z, clamped: false };
  if (pointInPolygonXZ(x, z, boundaryRingXZ)) {
    return { x, z, clamped: false };
  }
  let bestDistSq = Infinity;
  let bestCx = x;
  let bestCz = z;
  const n = boundaryRingXZ.length;
  for (let i = 0; i < n; i++) {
    const a = boundaryRingXZ[i];
    const b = boundaryRingXZ[(i + 1) % n];
    const cp = closestPointOnSegment(x, z, a.x, a.z, b.x, b.z);
    if (cp.distSq < bestDistSq) {
      bestDistSq = cp.distSq;
      bestCx = cp.x;
      bestCz = cp.z;
    }
  }
  const dx = bestCx - x;
  const dz = bestCz - z;
  const len = Math.hypot(dx, dz) || 1;
  return {
    x: bestCx + (dx / len) * insetMeters,
    z: bestCz + (dz / len) * insetMeters,
    clamped: true,
  };
}

export function constrainToRoadCorridor(
  x: number,
  z: number,
  roadSegs: RoadSegmentXZ[],
  maxShoulderMeters = 4.5
): { x: number; z: number; offRoad: boolean } {
  if (roadSegs.length === 0) return { x, z, offRoad: false };
  let bestDistSq = Infinity;
  let bestCx = x;
  let bestCz = z;
  let bestLimit = maxShoulderMeters + 2.5;

  for (const s of roadSegs) {
    const cp = closestPointOnSegment(x, z, s.ax, s.az, s.bx, s.bz);
    const limit = s.halfWidth + maxShoulderMeters;
    if (cp.distSq <= limit * limit) {
      return { x, z, offRoad: false };
    }
    if (cp.distSq < bestDistSq) {
      bestDistSq = cp.distSq;
      bestCx = cp.x;
      bestCz = cp.z;
      bestLimit = limit;
    }
  }

  const dx = x - bestCx;
  const dz = z - bestCz;
  const len = Math.hypot(dx, dz) || 1;
  return {
    x: bestCx + (dx / len) * bestLimit,
    z: bestCz + (dz / len) * bestLimit,
    offRoad: true,
  };
}
