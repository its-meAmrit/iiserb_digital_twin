import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

interface LhcParkingLotProps {
  sampleTerrain: (x: number, z: number) => number;
}

// Centered in the open quad in front (west) of Lecture Hall Complex (A-10),
// bounded by way/955319088 (E), way/365571295 (W), way/422385843 (N), way/417844324 (S)
const LOT_X = -56.5;
const LOT_Z = 10.0;
const LOT_YAW = 0.166; // Parallel to way/955319088
const LOT_W = 32.0;
const LOT_L = 74.0;

/**
 * Procedural Parking Lot in front of the Lecture Hall Complex (A-10)
 * with ~96 marked parking bays, wheel stops, and scattered parked vehicles.
 */
export function LhcParkingLot({ sampleTerrain }: LhcParkingLotProps) {
  const stripeRef = useRef<THREE.InstancedMesh>(null);
  const stopRef = useRef<THREE.InstancedMesh>(null);
  const carBodyRef = useRef<THREE.InstancedMesh>(null);
  const carCabinRef = useRef<THREE.InstancedMesh>(null);

  const lotY = useMemo(() => sampleTerrain(LOT_X, LOT_Z) + 0.52, [sampleTerrain]);

  const { stripes, stops, cars } = useMemo(() => {
    const stripeList: { x: number; z: number; len: number; horiz: boolean }[] = [];
    const stopList: { x: number; z: number }[] = [];
    const carList: { x: number; z: number; yaw: number; color: string }[] = [];

    const bayStep = 2.85;
    const bayDepth = 4.9;
    const rowCount = Math.floor((LOT_L - 6.0) / bayStep); // ~23 bays per column
    const startZ = -((rowCount - 1) * bayStep) / 2;

    // 4 columns of parking bays: outer-west, inner-west, inner-east, outer-east
    // Leaves two 5.2 m driving aisles in between
    const colOffsets = [-12.8, -2.5, 2.5, 12.8];
    const carColors = ['#e2e8f0', '#94a3b8', '#334155', '#1e3a5f', '#7f1d1d', '#cbd5e1'];

    colOffsets.forEach((cx, colIdx) => {
      const facingRight = colIdx === 0 || colIdx === 2;
      const dir = facingRight ? 1 : -1;

      // Long spine line along the back of each bay column
      stripeList.push({
        x: cx - dir * (bayDepth * 0.5),
        z: 0,
        len: (rowCount - 1) * bayStep,
        horiz: false,
      });

      for (let r = 0; r < rowCount; r++) {
        const cz = startZ + r * bayStep;
        // Painted bay divider line
        stripeList.push({
          x: cx,
          z: cz - bayStep * 0.5,
          len: bayDepth,
          horiz: true,
        });
        if (r === rowCount - 1) {
          stripeList.push({
            x: cx,
            z: cz + bayStep * 0.5,
            len: bayDepth,
            horiz: true,
          });
        }

        // Concrete wheel stop near back of bay
        stopList.push({
          x: cx - dir * (bayDepth * 0.34),
          z: cz,
        });

        // Deterministic parked cars (~26% occupancy)
        const hash = Math.abs(Math.sin((colIdx + 1) * 31.7 + (r + 1) * 17.3) * 43758.5453) % 1;
        if (hash < 0.26) {
          carList.push({
            x: cx + dir * 0.15,
            z: cz,
            yaw: facingRight ? Math.PI / 2 : -Math.PI / 2,
            color: carColors[(colIdx * 7 + r) % carColors.length],
          });
        }
      }
    });

    return { stripes: stripeList, stops: stopList, cars: carList };
  }, []);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();

    if (stripeRef.current) {
      stripes.forEach((s, i) => {
        dummy.position.set(s.x, 0.08, s.z);
        dummy.rotation.set(0, s.horiz ? 0 : Math.PI / 2, 0);
        dummy.scale.set(s.len, 0.02, 0.11);
        dummy.updateMatrix();
        stripeRef.current!.setMatrixAt(i, dummy.matrix);
      });
      stripeRef.current.instanceMatrix.needsUpdate = true;
    }

    if (stopRef.current) {
      stops.forEach((st, i) => {
        dummy.position.set(st.x, 0.13, st.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.18, 0.12, 1.65);
        dummy.updateMatrix();
        stopRef.current!.setMatrixAt(i, dummy.matrix);
      });
      stopRef.current.instanceMatrix.needsUpdate = true;
    }

    if (carBodyRef.current && carCabinRef.current) {
      const tmp = new THREE.Color();
      cars.forEach((c, i) => {
        dummy.position.set(c.x, 0.44, c.z);
        dummy.rotation.set(0, c.yaw, 0);
        dummy.scale.set(1.75, 0.62, 3.85);
        dummy.updateMatrix();
        carBodyRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(c.x, 0.92, c.z);
        dummy.scale.set(1.48, 0.46, 2.05);
        dummy.updateMatrix();
        carCabinRef.current!.setMatrixAt(i, dummy.matrix);

        tmp.set(c.color);
        carBodyRef.current!.setColorAt(i, tmp);
      });
      carBodyRef.current.instanceMatrix.needsUpdate = true;
      carCabinRef.current.instanceMatrix.needsUpdate = true;
      if (carBodyRef.current.instanceColor) {
        carBodyRef.current.instanceColor.needsUpdate = true;
      }
    }
  }, [stripes, stops, cars]);

  return (
    <group
      name="lhc-parking-lot"
      position={[LOT_X, lotY, LOT_Z]}
      rotation={[0, LOT_YAW, 0]}
    >
      {/* Concrete perimeter curb skirt (extends into sloped terrain) */}
      <mesh position={[0, -0.22, 0]} receiveShadow>
        <boxGeometry args={[LOT_W + 0.9, 0.56, LOT_L + 0.9]} />
        <meshStandardMaterial color="#cfc6b6" roughness={0.9} />
      </mesh>

      {/* Asphalt parking surface */}
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[LOT_W, 0.12, LOT_L]} />
        <meshStandardMaterial color="#4b525f" roughness={0.88} metalness={0.04} />
      </mesh>

      {/* White painted stall stripes */}
      <instancedMesh ref={stripeRef} args={[undefined, undefined, stripes.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#f8fafc" />
      </instancedMesh>

      {/* Concrete wheel stops */}
      <instancedMesh ref={stopRef} args={[undefined, undefined, stops.length]} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#d4cec3" roughness={0.85} />
      </instancedMesh>

      {/* Parked cars */}
      {cars.length > 0 && (
        <>
          <instancedMesh ref={carBodyRef} args={[undefined, undefined, cars.length]} castShadow receiveShadow>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial roughness={0.35} metalness={0.45} />
          </instancedMesh>
          <instancedMesh ref={carCabinRef} args={[undefined, undefined, cars.length]} castShadow>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial color="#1e293b" roughness={0.2} metalness={0.6} />
          </instancedMesh>
        </>
      )}
    </group>
  );
}
