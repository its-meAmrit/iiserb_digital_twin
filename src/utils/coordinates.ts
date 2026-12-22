import type { CampusEnvironmentDataset } from '../types/campus';

export const ORIGIN_LAT = 23.28814;
export const ORIGIN_LON = 77.27447;

const WGS84_A = 6378137.0;
const WGS84_E2 = 0.0066943799901413165;
const LAT0_RAD = (ORIGIN_LAT * Math.PI) / 180;
const SIN_LAT0 = Math.sin(LAT0_RAD);
const COS_LAT0 = Math.cos(LAT0_RAD);
const DENOM = Math.sqrt(1 - WGS84_E2 * SIN_LAT0 * SIN_LAT0);

export const METERS_PER_DEG_LON = (Math.PI / 180) * (WGS84_A / DENOM) * COS_LAT0;
export const METERS_PER_DEG_LAT =
  (Math.PI / 180) * ((WGS84_A * (1 - WGS84_E2)) / (DENOM * DENOM * DENOM));

export function localToThreeJs(
  eastM: number,
  northM: number,
  elevM = 0
): [number, number, number] {
  return [eastM, elevM, -northM];
}

export function threeJsToLocal(
  x: number,
  y: number,
  z: number
): [number, number, number] {
  return [x, -z, y];
}

export function wgs84ToLocal(lon: number, lat: number): [number, number] {
  return [
    (lon - ORIGIN_LON) * METERS_PER_DEG_LON,
    (lat - ORIGIN_LAT) * METERS_PER_DEG_LAT,
  ];
}

/**
 * Bilinearly samples relative terrain elevation (in meters) at any Three.js (x, z) coordinate
 * using the Copernicus DEM grid stored in campus_environment.json.
 */
export function createTerrainSampler(
  terrain: CampusEnvironmentDataset['terrain'] | undefined
): (x: number, z: number) => number {
  if (!terrain || terrain.rows < 2 || terrain.cols < 2) {
    return () => 0;
  }

  const { rows, cols, gridLocal } = terrain;
  const xMin = gridLocal[0][0][0];
  const xMax = gridLocal[0][cols - 1][0];
  // gridLocal row 0 is South (min north_m), row rows-1 is North (max north_m)
  const nMin = gridLocal[0][0][1];
  const nMax = gridLocal[rows - 1][0][1];

  return (x: number, z: number): number => {
    const north = -z;
    const u = Math.max(0, Math.min(1, (north - nMin) / (nMax - nMin || 1))) * (rows - 1);
    const v = Math.max(0, Math.min(1, (x - xMin) / (xMax - xMin || 1))) * (cols - 1);
    const r0 = Math.min(rows - 2, Math.max(0, Math.floor(u)));
    const c0 = Math.min(cols - 2, Math.max(0, Math.floor(v)));
    const du = u - r0;
    const dv = v - c0;

    const e00 = gridLocal[r0][c0][2];
    const e01 = gridLocal[r0][c0 + 1][2];
    const e10 = gridLocal[r0 + 1][c0][2];
    const e11 = gridLocal[r0 + 1][c0 + 1][2];

    return (
      e00 * (1 - du) * (1 - dv) +
      e01 * (1 - du) * dv +
      e10 * du * (1 - dv) +
      e11 * du * dv
    );
  };
}
