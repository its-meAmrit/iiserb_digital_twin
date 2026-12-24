import type { CampusEnvironmentDataset, CampusRoadData } from '../types/campus';

export interface TerrainBoundsXZ {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Computes the rendered terrain XZ bounding box from the DEM grid, inset slightly
 * so perimeter roads, walls, and props never overhang the edge of the terrain mesh.
 */
export function computeTerrainBoundsXZ(
  terrain?: CampusEnvironmentDataset['terrain'] | null,
  insetMeters = 1.5
): TerrainBoundsXZ {
  if (!terrain?.gridLocal?.length) {
    return { minX: -600, maxX: 505, minZ: -915, maxZ: 1005 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const row of terrain.gridLocal) {
    for (const [east, north] of row) {
      const x = east;
      const z = -north;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  }
  return {
    minX: minX + insetMeters,
    maxX: maxX - insetMeters,
    minZ: minZ + insetMeters,
    maxZ: maxZ - insetMeters,
  };
}

export function isPointInBoundsXZ(x: number, z: number, bounds: TerrainBoundsXZ): boolean {
  return x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ;
}

/**
 * Liang-Barsky 2D segment clipper against an axis-aligned XZ bounding box.
 * Returns null if the segment lies completely outside the rendered terrain.
 */
export function clipSegmentToBoundsXZ(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  bounds: TerrainBoundsXZ
): [number, number, number, number] | null {
  const dx = bx - ax;
  const dz = bz - az;
  let t0 = 0;
  let t1 = 1;

  const checks: [number, number][] = [
    [-dx, ax - bounds.minX],
    [dx, bounds.maxX - ax],
    [-dz, az - bounds.minZ],
    [dz, bounds.maxZ - az],
  ];

  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }

  return [ax + t0 * dx, az + t0 * dz, ax + t1 * dx, az + t1 * dz];
}

/**
 * Clips a road's local polylines to the rendered terrain bounds so no road
 * segment extends off the edge of the rendered map.
 */
export function clipRoadToBounds(
  road: CampusRoadData,
  bounds: TerrainBoundsXZ
): CampusRoadData[] {
  const pts = road.pointsLocal;
  if (pts.length < 2) return [];

  const runs: [number, number, number][][] = [];
  let current: [number, number, number][] = [];

  for (let i = 0; i < pts.length - 1; i++) {
    const [e1, n1, z1] = pts[i];
    const [e2, n2, z2] = pts[i + 1];
    // Convert (east, north) -> Three.js (x=east, z=-north)
    const clipped = clipSegmentToBoundsXZ(e1, -n1, e2, -n2, bounds);
    if (!clipped) {
      if (current.length >= 2) runs.push(current);
      current = [];
      continue;
    }
    const [cx1, cz1, cx2, cz2] = clipped;
    const ce1 = cx1;
    const cn1 = -cz1;
    const ce2 = cx2;
    const cn2 = -cz2;
    const segLen = Math.hypot(ce2 - ce1, cn2 - cn1);
    if (segLen < 0.2) continue;

    if (current.length === 0) {
      current.push([ce1, cn1, z1]);
    } else {
      const prev = current[current.length - 1];
      if (Math.hypot(prev[0] - ce1, prev[1] - cn1) > 0.25) {
        if (current.length >= 2) runs.push(current);
        current = [[ce1, cn1, z1]];
      }
    }
    current.push([ce2, cn2, z2]);
  }
  if (current.length >= 2) runs.push(current);

  return runs.map((runPts, idx) => ({
    ...road,
    osmId: runs.length === 1 ? road.osmId : `${road.osmId}_clip_${idx}`,
    pointsLocal: runPts,
  }));
}
