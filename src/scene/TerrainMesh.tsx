import { useMemo } from 'react';
import * as THREE from 'three';
import type { CampusEnvironmentDataset, CampusGroundData } from '../types/campus';
import { createTerrainSampler } from '../utils/coordinates';
import { getTerrainGrassPbr } from '../utils/pbrTextures';

interface TerrainMeshProps {
  terrain: CampusEnvironmentDataset['terrain'];
  grounds: CampusGroundData[];
}

function pointInPoly(x: number, y: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function TerrainMesh({ terrain, grounds }: TerrainMeshProps) {
  const { surfaceGeom, baseSkirtGeom } = useMemo(() => {
    const grid = terrain.gridLocal;
    const xMin = grid[0][0][0];
    const xMax = grid[0][terrain.cols - 1][0];
    const nMin = grid[0][0][1];
    const nMax = grid[terrain.rows - 1][0][1];

    const zMin = -nMax;
    const zMax = -nMin;
    const width = xMax - xMin;
    const depth = zMax - zMin;

    const segX = 160;
    const segZ = 220;
    const geom = new THREE.PlaneGeometry(width, depth, segX, segZ);
    geom.rotateX(-Math.PI / 2);

    const cx = (xMin + xMax) / 2;
    const cz = (zMin + zMax) / 2;
    geom.translate(cx, 0, cz);

    const sampler = createTerrainSampler(terrain);

    // Precompute graded level pads for major sports fields & water pond so they sit flat without clipping
    const flatPads = grounds
      .filter((g) => g.kind === 'sports' || g.kind === 'water')
      .map((g) => {
        const xs = g.footprintLocal.map((p) => p[0]);
        const ys = g.footprintLocal.map((p) => p[1]);
        return {
          poly: g.footprintLocal,
          minX: Math.min(...xs) - 10,
          maxX: Math.max(...xs) + 10,
          minY: Math.min(...ys) - 10,
          maxY: Math.max(...ys) + 10,
          elev: g.baseElevationMeters,
        };
      });

    const pos = geom.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const lowColor = new THREE.Color('#d2d6c4');
    const midColor = new THREE.Color('#c7ceb9');
    const hillColor = new THREE.Color('#bab79e');
    const sportsGrassColor = new THREE.Color('#679857');
    const tmpColor = new THREE.Color();

    // Expanded green terrain zones around Cricket Ground & Athletics Track (east, north)
    const cricketGreenZone: [number, number][] = [
      [-310, 502],
      [-261, 518],
      [-218, 524],
      [-164, 532],
      [-136, 365],
      [-280, 345],
      [-328, 398],
      [-326, 462],
    ];
    const athleticsGreenZone: [number, number][] = [
      [-162, 531],
      [-4, 530],
      [4, 515],
      [-1, 474],
      [20, 464],
      [15, 348],
      [-84, 329],
      [-135, 352],
    ];

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const north = -vz;
      let elev = sampler(vx, vz);

      // Grade terrain flat inside sports grounds & ponds
      for (const pad of flatPads) {
        if (vx >= pad.minX && vx <= pad.maxX && north >= pad.minY && north <= pad.maxY) {
          if (pointInPoly(vx, north, pad.poly)) {
            elev = pad.elev;
            break;
          }
        }
      }

      pos.setY(i, elev);

      if (pointInPoly(vx, north, cricketGreenZone) || pointInPoly(vx, north, athleticsGreenZone)) {
        tmpColor.copy(sportsGrassColor);
      } else {
        const t = Math.max(0, Math.min(1, (elev + 10) / 38));
        if (t < 0.5) {
          tmpColor.copy(lowColor).lerp(midColor, t * 2);
        } else {
          tmpColor.copy(midColor).lerp(hillColor, (t - 0.5) * 2);
        }
      }
      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.computeVertexNormals();

    const skirt = new THREE.BoxGeometry(width + 4, 24, depth + 4);
    skirt.translate(cx, -26, cz);

    return { surfaceGeom: geom, baseSkirtGeom: skirt };
  }, [terrain, grounds]);

  const pbr = useMemo(() => getTerrainGrassPbr(), []);

  return (
    <group name="campus-terrain">
      <mesh geometry={surfaceGeom} receiveShadow>
        <meshStandardMaterial
          vertexColors
          map={pbr?.map}
          bumpMap={pbr?.bumpMap}
          bumpScale={0.28}
          roughnessMap={pbr?.roughnessMap}
          roughness={0.94}
          metalness={0.02}
        />
      </mesh>
      <mesh geometry={baseSkirtGeom}>
        <meshStandardMaterial color="#b9b5aa" roughness={0.9} metalness={0.05} />
      </mesh>
    </group>
  );
}
