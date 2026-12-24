import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { CampusBuildingData, CampusRoadData } from '../types/campus';
import { localToThreeJs } from '../utils/coordinates';
import { isPointInBoundsXZ, type TerrainBoundsXZ } from '../utils/terrainBounds';

interface InstancedCampusDetailsProps {
  buildings: CampusBuildingData[];
  roads: CampusRoadData[];
  terrainBounds: TerrainBoundsXZ;
  sampleTerrain: (x: number, z: number) => number;
}

/**
 * GPU-instanced architectural & site micro-details (2 draw calls total):
 * 1) Rooftop Solar PV panels on verified existing academic/hostel roofs
 * 2) Roadside traffic/pedestrian safety bollards along major campus spine intersections
 */
export function InstancedCampusDetails({
  buildings,
  roads,
  terrainBounds,
  sampleTerrain,
}: InstancedCampusDetailsProps) {
  const solarRef = useRef<THREE.InstancedMesh>(null);
  const bollardRef = useRef<THREE.InstancedMesh>(null);

  const solarInstances = useMemo(() => {
    const panels: { x: number; y: number; z: number; yaw: number }[] = [];
    for (const b of buildings) {
      if (
        b.verificationStatus === 'unresolved' ||
        b.status === 'under_construction' ||
        b.areaM2 < 450 ||
        b.heightMeters < 8.5 ||
        (b.category !== 'academic' && b.category !== 'hostel')
      ) {
        continue;
      }
      const [bx, by, bz] = b.threePosition;
      // Place 2 solar panel racks neatly offset on the roof
      panels.push({ x: bx - 4.2, y: by + b.heightMeters + 0.35, z: bz - 2.5, yaw: 0.15 });
      panels.push({ x: bx + 4.2, y: by + b.heightMeters + 0.35, z: bz - 2.5, yaw: 0.15 });
      if (panels.length >= 120) break;
    }
    return panels;
  }, [buildings]);

  const bollardInstances = useMemo(() => {
    const items: { x: number; y: number; z: number }[] = [];
    const seen = new Set<string>();
    for (const r of roads) {
      if (r.highway !== 'service' && r.highway !== 'residential' && r.highway !== 'tertiary') continue;
      if (r.pointsLocal.length < 3) continue;
      // Place subtle curbed bollards at every 4th road bend node along main spine
      for (let i = 1; i < r.pointsLocal.length - 1; i += 4) {
        const [e1, n1] = r.pointsLocal[i];
        const [e2, n2] = r.pointsLocal[i + 1];
        const dx = e2 - e1;
        const dn = n2 - n1;
        const l = Math.hypot(dx, dn);
        if (l < 1) continue;
        const offset = (Math.max(r.widthMeters, 5.2) * 0.5) + 0.45;
        const be = e1 + (-dn / l) * offset;
        const bn = n1 + (dx / l) * offset;
        const key = `${Math.round(be / 8)}_${Math.round(bn / 8)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const [tx, , tz] = localToThreeJs(be, bn, 0);
        if (!isPointInBoundsXZ(tx, tz, terrainBounds)) continue;
        items.push({ x: tx, y: sampleTerrain(tx, tz) + 0.56, z: tz });
        if (items.length >= 160) break;
      }
      if (items.length >= 160) break;
    }
    return items;
  }, [roads, terrainBounds, sampleTerrain]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    if (solarRef.current) {
      solarInstances.forEach((p, idx) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0.28, p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        solarRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      solarRef.current.instanceMatrix.needsUpdate = true;
    }
    if (bollardRef.current) {
      bollardInstances.forEach((b, idx) => {
        dummy.position.set(b.x, b.y + 0.42, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bollardRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      bollardRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [solarInstances, bollardInstances]);

  return (
    <group name="instanced-campus-details">
      {solarInstances.length > 0 && (
        <instancedMesh
          ref={solarRef}
          args={[undefined, undefined, solarInstances.length]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[3.6, 0.12, 2.0]} />
          <meshStandardMaterial color="#1e3a5f" roughness={0.28} metalness={0.65} />
        </instancedMesh>
      )}
      {bollardInstances.length > 0 && (
        <instancedMesh
          ref={bollardRef}
          args={[undefined, undefined, bollardInstances.length]}
          castShadow
        >
          <cylinderGeometry args={[0.1, 0.12, 0.84, 8]} />
          <meshStandardMaterial color="#475569" roughness={0.55} metalness={0.4} />
        </instancedMesh>
      )}
    </group>
  );
}
