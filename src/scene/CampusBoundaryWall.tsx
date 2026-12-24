import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clipSegmentToBoundsXZ, type TerrainBoundsXZ } from '../utils/terrainBounds';

interface CampusBoundaryWallProps {
  campusBoundaryPoints: [number, number, number][];
  terrainBounds: TerrainBoundsXZ;
  sampleTerrain: (x: number, z: number) => number;
}

interface WallSegment {
  mx: number;
  my: number;
  mz: number;
  length: number;
  yaw: number;
  pitch: number;
}

// Main Gate portal center [294.35, 890.06] — leave a 34 m gap so the wall meets the wing walls cleanly
const MAIN_GATE_X = 294.35;
const MAIN_GATE_Z = 890.06;
const MAIN_GATE_HALF_OPENING = 17.5;

/**
 * GPU-instanced 3D Campus Boundary Wall + Security Fencing (4 draw calls total):
 * - Masonry lower perimeter wall (1.55 m) with stone coping cap
 * - Vertical steel fence posts every ~3 m + two horizontal security rails (up to 2.45 m)
 * - Clipped to the rendered terrain bounds so no wall floats off the map edge
 */
export function CampusBoundaryWall({
  campusBoundaryPoints,
  terrainBounds,
  sampleTerrain,
}: CampusBoundaryWallProps) {
  const wallRef = useRef<THREE.InstancedMesh>(null);
  const capRef = useRef<THREE.InstancedMesh>(null);
  const railLowerRef = useRef<THREE.InstancedMesh>(null);
  const railUpperRef = useRef<THREE.InstancedMesh>(null);
  const postRef = useRef<THREE.InstancedMesh>(null);

  const { segments, posts } = useMemo(() => {
    const segs: WallSegment[] = [];
    const postList: { x: number; y: number; z: number }[] = [];

    if (campusBoundaryPoints.length < 2) {
      return { segments: segs, posts: postList };
    }

    for (let i = 0; i < campusBoundaryPoints.length - 1; i++) {
      const [ax, , az] = campusBoundaryPoints[i];
      const [bx, , bz] = campusBoundaryPoints[i + 1];

      const clipped = clipSegmentToBoundsXZ(ax, az, bx, bz, terrainBounds);
      if (!clipped) continue;
      const [cx1, cz1, cx2, cz2] = clipped;

      const totalLen = Math.hypot(cx2 - cx1, cz2 - cz1);
      if (totalLen < 0.8) continue;

      // Subdivide long segments into <= 12 m chunks so wall follows terrain slopes smoothly
      const steps = Math.max(1, Math.ceil(totalLen / 12));
      for (let s = 0; s < steps; s++) {
        const t0 = s / steps;
        const t1 = (s + 1) / steps;
        const x1 = cx1 + (cx2 - cx1) * t0;
        const z1 = cz1 + (cz2 - cz1) * t0;
        const x2 = cx1 + (cx2 - cx1) * t1;
        const z2 = cz1 + (cz2 - cz1) * t1;

        const mx = (x1 + x2) * 0.5;
        const mz = (z1 + z2) * 0.5;

        // Leave opening for the Main Gate portal
        if (Math.hypot(mx - MAIN_GATE_X, mz - MAIN_GATE_Z) < MAIN_GATE_HALF_OPENING) {
          continue;
        }

        const y1 = sampleTerrain(x1, z1);
        const y2 = sampleTerrain(x2, z2);
        const my = (y1 + y2) * 0.5;
        const dx = x2 - x1;
        const dz = z2 - z1;
        const horizLen = Math.hypot(dx, dz);
        if (horizLen < 0.4) continue;

        const dy = y2 - y1;
        const length = Math.hypot(horizLen, dy) + 0.12;
        const yaw = Math.atan2(-dz, dx);
        const pitch = Math.atan2(dy, horizLen);

        segs.push({ mx, my, mz, length, yaw, pitch });

        // Fence posts every ~3 m along the segment
        const postCount = Math.max(1, Math.round(horizLen / 3.2));
        for (let p = 0; p <= postCount; p++) {
          if (p === postCount && s < steps - 1) continue;
          const pf = p / postCount;
          const px = x1 + dx * pf;
          const pz = z1 + dz * pf;
          if (Math.hypot(px - MAIN_GATE_X, pz - MAIN_GATE_Z) < MAIN_GATE_HALF_OPENING) {
            continue;
          }
          postList.push({ x: px, y: sampleTerrain(px, pz), z: pz });
        }
      }
    }

    return { segments: segs, posts: postList };
  }, [campusBoundaryPoints, terrainBounds, sampleTerrain]);

  useLayoutEffect(() => {
    if (
      !wallRef.current ||
      !capRef.current ||
      !railLowerRef.current ||
      !railUpperRef.current
    ) {
      return;
    }

    const dummy = new THREE.Object3D();
    segments.forEach((s, idx) => {
      dummy.rotation.set(0, s.yaw, s.pitch, 'YXZ');

      // 1. Lower masonry wall (1.55 m tall, 0.36 m thick)
      dummy.position.set(s.mx, s.my + 0.72, s.mz);
      dummy.scale.set(s.length, 1.55, 0.36);
      dummy.updateMatrix();
      wallRef.current!.setMatrixAt(idx, dummy.matrix);

      // 2. Coping cap (0.12 m tall, 0.44 m wide)
      dummy.position.set(s.mx, s.my + 1.54, s.mz);
      dummy.scale.set(s.length, 0.12, 0.44);
      dummy.updateMatrix();
      capRef.current!.setMatrixAt(idx, dummy.matrix);

      // 3. Lower horizontal security fence rail (at 1.98 m)
      dummy.position.set(s.mx, s.my + 1.98, s.mz);
      dummy.scale.set(s.length, 0.05, 0.05);
      dummy.updateMatrix();
      railLowerRef.current!.setMatrixAt(idx, dummy.matrix);

      // 4. Upper horizontal security fence rail (at 2.38 m)
      dummy.position.set(s.mx, s.my + 2.38, s.mz);
      dummy.scale.set(s.length, 0.05, 0.05);
      dummy.updateMatrix();
      railUpperRef.current!.setMatrixAt(idx, dummy.matrix);
    });

    wallRef.current.instanceMatrix.needsUpdate = true;
    capRef.current.instanceMatrix.needsUpdate = true;
    railLowerRef.current.instanceMatrix.needsUpdate = true;
    railUpperRef.current.instanceMatrix.needsUpdate = true;
  }, [segments]);

  useLayoutEffect(() => {
    if (!postRef.current) return;
    const dummy = new THREE.Object3D();
    posts.forEach((p, idx) => {
      dummy.position.set(p.x, p.y + 2.02, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postRef.current!.setMatrixAt(idx, dummy.matrix);
    });
    postRef.current.instanceMatrix.needsUpdate = true;
  }, [posts]);

  if (segments.length === 0) return null;

  return (
    <group name="campus-boundary-wall">
      {/* Sandstone / concrete perimeter wall */}
      <instancedMesh
        ref={wallRef}
        args={[undefined, undefined, segments.length]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#cfc5b4" roughness={0.9} metalness={0.02} />
      </instancedMesh>

      {/* Stone coping cap */}
      <instancedMesh
        ref={capRef}
        args={[undefined, undefined, segments.length]}
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#b3a896" roughness={0.88} metalness={0.03} />
      </instancedMesh>

      {/* Lower steel fence rail */}
      <instancedMesh
        ref={railLowerRef}
        args={[undefined, undefined, segments.length]}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#334155" roughness={0.42} metalness={0.62} />
      </instancedMesh>

      {/* Upper steel fence rail */}
      <instancedMesh
        ref={railUpperRef}
        args={[undefined, undefined, segments.length]}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#334155" roughness={0.42} metalness={0.62} />
      </instancedMesh>

      {/* Vertical steel fence posts */}
      {posts.length > 0 && (
        <instancedMesh
          ref={postRef}
          args={[undefined, undefined, posts.length]}
          castShadow
        >
          <cylinderGeometry args={[0.045, 0.045, 0.94, 6]} />
          <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.65} />
        </instancedMesh>
      )}
    </group>
  );
}
