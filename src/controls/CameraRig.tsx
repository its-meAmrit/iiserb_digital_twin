import { useEffect, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { INITIAL_CAMERA_POSITION, INITIAL_CAMERA_TARGET } from '../data/campusConstants';
import type { CameraViewMode } from '../types/campus';

export interface CameraCommand {
  type: 'focus' | 'reset' | 'viewMode' | 'zoom' | 'north';
  target?: [number, number, number];
  position?: [number, number, number];
  viewMode?: CameraViewMode;
  zoomDelta?: number;
  seq: number;
}

interface CameraRigProps {
  command: CameraCommand | null;
  enabled?: boolean;
  sampleTerrain: (x: number, z: number) => number;
  onBearingChange: (deg: number) => void;
}

export function CameraRig({ command, enabled = true, sampleTerrain, onBearingChange }: CameraRigProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();

  const animatingRef = useRef(false);
  const goalPosRef = useRef(new THREE.Vector3(...INITIAL_CAMERA_POSITION));
  const goalTargetRef = useRef(new THREE.Vector3(...INITIAL_CAMERA_TARGET));
  const lastBearingRef = useRef(0);

  useEffect(() => {
    if (!command) return;
    const controls = controlsRef.current;
    if (!controls) return;

    if (command.type === 'reset') {
      goalPosRef.current.set(...INITIAL_CAMERA_POSITION);
      goalTargetRef.current.set(...INITIAL_CAMERA_TARGET);
      animatingRef.current = true;
    } else if (command.type === 'focus' && command.target) {
      const [tx, ty, tz] = command.target;
      goalTargetRef.current.set(tx, ty + 4, tz);
      if (command.position) {
        goalPosRef.current.set(...command.position);
      } else {
        // Keep current viewing angle direction, zoom nicely to ~115m distance
        const offset = camera.position.clone().sub(controls.target);
        if (offset.length() < 1) offset.set(-80, 75, 95);
        offset.setLength(115);
        offset.y = Math.max(48, Math.min(110, offset.y));
        goalPosRef.current.copy(goalTargetRef.current).add(offset);
      }
      animatingRef.current = true;
    } else if (command.type === 'viewMode') {
      const curTarget = controls.target.clone();
      goalTargetRef.current.copy(curTarget);
      if (command.viewMode === 'topdown') {
        goalPosRef.current.set(curTarget.x, Math.max(320, curTarget.y + 420), curTarget.z + 18);
      } else if (command.viewMode === 'isometric') {
        goalPosRef.current.set(curTarget.x - 280, Math.max(220, curTarget.y + 240), curTarget.z + 320);
      } else {
        goalPosRef.current.set(curTarget.x - 190, Math.max(95, curTarget.y + 110), curTarget.z + 210);
      }
      animatingRef.current = true;
    } else if (command.type === 'zoom' && command.zoomDelta) {
      const offset = camera.position.clone().sub(controls.target);
      const nextLen = Math.max(45, Math.min(1300, offset.length() * command.zoomDelta));
      offset.setLength(nextLen);
      goalTargetRef.current.copy(controls.target);
      goalPosRef.current.copy(controls.target).add(offset);
      animatingRef.current = true;
    } else if (command.type === 'north') {
      const offset = camera.position.clone().sub(controls.target);
      const horiz = Math.hypot(offset.x, offset.z) || 260;
      goalTargetRef.current.copy(controls.target);
      goalPosRef.current.set(controls.target.x, Math.max(offset.y, 120), controls.target.z + horiz);
      animatingRef.current = true;
    }
  }, [command, camera]);

  useFrame((_, delta) => {
    if (!enabled) return;
    const controls = controlsRef.current;
    if (!controls) return;

    if (animatingRef.current) {
      const alpha = 1 - Math.exp(-6.5 * Math.min(delta, 0.05));
      camera.position.lerp(goalPosRef.current, alpha);
      controls.target.lerp(goalTargetRef.current, alpha);
      if (
        camera.position.distanceTo(goalPosRef.current) < 0.8 &&
        controls.target.distanceTo(goalTargetRef.current) < 0.5
      ) {
        camera.position.copy(goalPosRef.current);
        controls.target.copy(goalTargetRef.current);
        animatingRef.current = false;
      }
    }

    // Prevent camera or target from ever dipping underground
    const groundY = sampleTerrain(camera.position.x, camera.position.z);
    if (camera.position.y < groundY + 6) {
      camera.position.y = groundY + 6;
    }
    const targetGround = sampleTerrain(controls.target.x, controls.target.z);
    if (controls.target.y < targetGround) {
      controls.target.y = targetGround;
    }

    controls.update();

    // Calculate compass bearing (0 deg = looking North / -Z)
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    const bearing = Math.round(((Math.atan2(dir.x, -dir.z) * 180) / Math.PI + 360) % 360);
    if (Math.abs(bearing - lastBearingRef.current) >= 1) {
      lastBearingRef.current = bearing;
      onBearingChange(bearing);
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={enabled}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.75}
      panSpeed={0.9}
      zoomSpeed={1.0}
      screenSpacePanning={false}
      touches={{
        ONE: THREE.TOUCH.PAN,
        TWO: THREE.TOUCH.DOLLY_ROTATE,
      }}
      minDistance={38}
      maxDistance={1350}
      minPolarAngle={0.05}
      maxPolarAngle={Math.PI * 0.465}
      onStart={() => {
        animatingRef.current = false;
      }}
    />
  );
}
