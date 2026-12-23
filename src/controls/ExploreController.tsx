import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { CampusBuildingData, CampusRoadData } from '../types/campus';
import {
  buildBuildingColliders,
  buildRoadSegments,
  constrainToCampusBoundary,
  constrainToRoadCorridor,
  resolveBuildingCollision,
  type XZPoint,
} from '../utils/explorationPhysics';

export type ExploreMode = 'orbit' | 'drive' | 'walk';

export interface DriveTouchInput {
  forward: number; // -1..1
  turn: number; // -1..1
  brake: boolean;
  boost: boolean;
}

export const driveTouchState: DriveTouchInput = {
  forward: 0,
  turn: 0,
  brake: false,
  boost: false,
};

interface ExploreControllerProps {
  mode: ExploreMode;
  sampleTerrain: (x: number, z: number) => number;
  buildings?: CampusBuildingData[];
  roads?: CampusRoadData[];
  campusBoundaryPoints?: [number, number, number][];
  nightMode?: boolean;
  onSpeedChange?: (kmh: number) => void;
}

// Start on main campus approach road near Visitors' Hostel / Main Gate
const START_X = 95;
const START_Z = 470;
const START_YAW = 0.55; // Facing NW into campus

// Start walking on Academic Spine near Central Library / Infinity / LHC
const WALK_START_X = -15;
const WALK_START_Z = 55;
const WALK_EYE_HEIGHT = 1.68;

export function ExploreController({
  mode,
  sampleTerrain,
  buildings = [],
  roads = [],
  campusBoundaryPoints = [],
  nightMode = false,
  onSpeedChange,
}: ExploreControllerProps) {
  const { camera, gl } = useThree();
  const carRef = useRef<THREE.Group>(null);
  const bodyTiltRef = useRef<THREE.Group>(null);

  const colliders = useMemo(() => buildBuildingColliders(buildings), [buildings]);
  const roadSegs = useMemo(() => buildRoadSegments(roads), [roads]);
  const boundaryRingXZ = useMemo<XZPoint[]>(
    () => campusBoundaryPoints.map(([x, , z]) => ({ x, z })),
    [campusBoundaryPoints]
  );

  const posRef = useRef(new THREE.Vector3(START_X, sampleTerrain(START_X, START_Z), START_Z));
  const yawRef = useRef(START_YAW);
  const pitchRef = useRef(-0.14);
  const speedRef = useRef(0);
  const bobPhaseRef = useRef(0);
  const keysRef = useRef<Record<string, boolean>>({});
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });
  const [carVisible, setCarVisible] = useState(false);
  const [braking, setBraking] = useState(false);

  useEffect(() => {
    setCarVisible(mode === 'drive');
    if (mode === 'orbit') {
      speedRef.current = 0;
      setBraking(false);
      onSpeedChange?.(0);
      return;
    }

    const sx = mode === 'walk' ? WALK_START_X : START_X;
    const sz = mode === 'walk' ? WALK_START_Z : START_Z;
    posRef.current.set(sx, sampleTerrain(sx, sz), sz);
    yawRef.current = START_YAW;
    pitchRef.current = mode === 'walk' ? 0.0 : -0.14;
    speedRef.current = 0;
    bobPhaseRef.current = 0;
    onSpeedChange?.(0);
  }, [mode, sampleTerrain, onSpeedChange]);

  useEffect(() => {
    if (mode === 'orbit') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keysRef.current[e.code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };

    const dom = gl.domElement;
    const onPointerDown = (e: PointerEvent) => {
      dragRef.current = { active: true, x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragRef.current.active) return;
      const dx = e.clientX - dragRef.current.x;
      const dy = e.clientY - dragRef.current.y;
      dragRef.current.x = e.clientX;
      dragRef.current.y = e.clientY;
      yawRef.current -= dx * 0.0045;
      pitchRef.current = Math.max(-0.55, Math.min(0.45, pitchRef.current - dy * 0.0035));
    };
    const onPointerUp = () => {
      dragRef.current.active = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      keysRef.current = {};
    };
  }, [mode, gl]);

  useFrame((_, delta) => {
    if (mode === 'orbit') return;
    const dt = Math.min(delta, 0.05);
    const keys = keysRef.current;

    const touch = driveTouchState;
    const keyForward = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
    const keyTurn = (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) - (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0);
    const forward = keyForward !== 0 ? keyForward : touch.forward;
    const turn = keyTurn !== 0 ? keyTurn : touch.turn;
    const sprint = Boolean(keys['ShiftLeft'] || keys['ShiftRight'] || touch.boost);

    if (mode === 'walk') {
      const walkSpeed = sprint ? 4.2 : 1.9;
      yawRef.current += turn * 2.1 * dt;
      const dirX = -Math.sin(yawRef.current);
      const dirZ = -Math.cos(yawRef.current);
      const curSpeed = forward * walkSpeed;

      let nextX = posRef.current.x + dirX * curSpeed * dt;
      let nextZ = posRef.current.z + dirZ * curSpeed * dt;

      const bnd = constrainToCampusBoundary(nextX, nextZ, boundaryRingXZ, 1.5);
      nextX = bnd.x;
      nextZ = bnd.z;

      const col = resolveBuildingCollision(nextX, nextZ, colliders, 0.65);
      nextX = col.x;
      nextZ = col.z;

      posRef.current.x = nextX;
      posRef.current.z = nextZ;
      const groundY = sampleTerrain(nextX, nextZ);
      posRef.current.y = groundY;

      if (Math.abs(curSpeed) > 0.1) {
        bobPhaseRef.current += dt * (sprint ? 11.5 : 7.5);
      }
      const bobOffset = Math.abs(curSpeed) > 0.1 ? Math.sin(bobPhaseRef.current) * 0.035 : 0;

      camera.position.set(nextX, groundY + WALK_EYE_HEIGHT + bobOffset, nextZ);
      camera.lookAt(
        nextX + dirX * 14,
        groundY + WALK_EYE_HEIGHT + bobOffset + Math.sin(pitchRef.current) * 10,
        nextZ + dirZ * 14
      );
      onSpeedChange?.(Math.round(Math.abs(curSpeed) * 3.6));
      return;
    }

    const isBrake = Boolean(keys['Space'] || touch.brake || (forward < 0 && speedRef.current > 0.5));
    if (isBrake !== braking) setBraking(isBrake);

    const accel = 16.0;
    const maxSpeed = sprint ? 25.0 : 18.0;
    if (keys['Space'] || touch.brake) {
      speedRef.current *= Math.max(0, 1 - 6.5 * dt);
    } else if (forward !== 0) {
      speedRef.current = THREE.MathUtils.clamp(
        speedRef.current + forward * accel * dt,
        -7.0,
        maxSpeed
      );
    } else {
      speedRef.current *= Math.max(0, 1 - 2.2 * dt);
    }

    if (Math.abs(speedRef.current) > 0.25) {
      const steerFactor = Math.sign(speedRef.current) * Math.min(1, Math.abs(speedRef.current) / 4.5);
      yawRef.current += turn * 1.9 * steerFactor * dt;
    }

    const dirX = -Math.sin(yawRef.current);
    const dirZ = -Math.cos(yawRef.current);

    let nextX = posRef.current.x + dirX * speedRef.current * dt;
    let nextZ = posRef.current.z + dirZ * speedRef.current * dt;

    // Constrain car to valid campus road corridor, building colliders, and campus boundary
    const road = constrainToRoadCorridor(nextX, nextZ, roadSegs, 4.5);
    nextX = road.x;
    nextZ = road.z;
    if (road.offRoad) {
      speedRef.current *= Math.max(0, 1 - 3.5 * dt);
    }

    const bnd = constrainToCampusBoundary(nextX, nextZ, boundaryRingXZ, 2.5);
    nextX = bnd.x;
    nextZ = bnd.z;
    if (bnd.clamped) {
      speedRef.current *= 0.5;
    }

    const col = resolveBuildingCollision(nextX, nextZ, colliders, 1.8);
    nextX = col.x;
    nextZ = col.z;
    if (col.collided) {
      speedRef.current *= 0.35;
    }

    posRef.current.x = nextX;
    posRef.current.z = nextZ;
    const groundY = sampleTerrain(posRef.current.x, posRef.current.z);
    posRef.current.y = groundY;

    // Sample terrain ahead/behind to pitch car along campus slopes
    const aheadY = sampleTerrain(posRef.current.x + dirX * 2.0, posRef.current.z + dirZ * 2.0);
    const behindY = sampleTerrain(posRef.current.x - dirX * 2.0, posRef.current.z - dirZ * 2.0);
    const slopePitch = Math.atan2(aheadY - behindY, 4.0);

    if (carRef.current) {
      carRef.current.position.set(posRef.current.x, groundY + 0.56, posRef.current.z);
      carRef.current.rotation.set(0, yawRef.current, 0);
    }
    if (bodyTiltRef.current) {
      const targetRoll = turn * Math.min(1, Math.abs(speedRef.current) / 10) * 0.05;
      bodyTiltRef.current.rotation.x = THREE.MathUtils.lerp(bodyTiltRef.current.rotation.x, slopePitch, 0.2);
      bodyTiltRef.current.rotation.z = THREE.MathUtils.lerp(bodyTiltRef.current.rotation.z, targetRoll, 0.15);
    }

    // Smooth chase camera behind car
    const chaseDist = 11.0;
    const chaseHeight = 4.4;
    const desiredCam = new THREE.Vector3(
      posRef.current.x - dirX * chaseDist,
      groundY + chaseHeight,
      posRef.current.z - dirZ * chaseDist
    );
    camera.position.lerp(desiredCam, 1 - Math.exp(-8 * dt));
    camera.lookAt(
      posRef.current.x + dirX * 12,
      groundY + 1.65 + pitchRef.current * 4,
      posRef.current.z + dirZ * 12
    );

    onSpeedChange?.(Math.round(Math.abs(speedRef.current) * 3.6));
  });

  if (!carVisible) return null;

  return (
    <group ref={carRef} name="virtual-campus-car">
      <group ref={bodyTiltRef}>
        {/* Lower chassis */}
        <mesh position={[0, 0.42, 0]} castShadow>
          <boxGeometry args={[1.9, 0.58, 4.3]} />
          <meshStandardMaterial color="#b91c1c" roughness={0.3} metalness={0.45} />
        </mesh>
        {/* Cabin & glasshouse */}
        <mesh position={[0, 0.92, 0.18]} castShadow>
          <boxGeometry args={[1.58, 0.5, 2.15]} />
          <meshStandardMaterial color="#0f172a" roughness={0.15} metalness={0.6} />
        </mesh>
        {/* Roof cap */}
        <mesh position={[0, 1.18, 0.22]} castShadow>
          <boxGeometry args={[1.52, 0.06, 1.85]} />
          <meshStandardMaterial color="#b91c1c" roughness={0.3} metalness={0.45} />
        </mesh>
        {/* Side mirrors */}
        <mesh position={[-1.02, 0.78, -0.55]}>
          <boxGeometry args={[0.18, 0.12, 0.22]} />
          <meshStandardMaterial color="#0f172a" roughness={0.4} />
        </mesh>
        <mesh position={[1.02, 0.78, -0.55]}>
          <boxGeometry args={[0.18, 0.12, 0.22]} />
          <meshStandardMaterial color="#0f172a" roughness={0.4} />
        </mesh>
        {/* Headlights */}
        <mesh position={[-0.65, 0.44, -2.16]}>
          <boxGeometry args={[0.36, 0.16, 0.04]} />
          <meshBasicMaterial color="#fef08a" />
        </mesh>
        <mesh position={[0.65, 0.44, -2.16]}>
          <boxGeometry args={[0.36, 0.16, 0.04]} />
          <meshBasicMaterial color="#fef08a" />
        </mesh>
        {/* Headlight illumination in Night Mode */}
        {nightMode && (
          <pointLight position={[0, 0.9, -4.5]} color="#fef08a" intensity={45} distance={48} decay={1.6} />
        )}
        {/* Taillights */}
        <mesh position={[-0.65, 0.46, 2.16]}>
          <boxGeometry args={[0.38, 0.15, 0.04]} />
          <meshBasicMaterial color={braking ? '#ff1f1f' : '#991b1b'} />
        </mesh>
        <mesh position={[0.65, 0.46, 2.16]}>
          <boxGeometry args={[0.38, 0.15, 0.04]} />
          <meshBasicMaterial color={braking ? '#ff1f1f' : '#991b1b'} />
        </mesh>
        {/* 4 Wheels */}
        {[
          [-0.95, 0.2, -1.3],
          [0.95, 0.2, -1.3],
          [-0.95, 0.2, 1.3],
          [0.95, 0.2, 1.3],
        ].map(([wx, wy, wz], idx) => (
          <mesh key={idx} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.36, 0.36, 0.26, 16]} />
            <meshStandardMaterial color="#0f172a" roughness={0.85} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
