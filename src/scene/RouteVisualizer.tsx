import { useMemo } from 'react';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import type { RouteResult } from '../types/campus';

interface RouteVisualizerProps {
  route: RouteResult | null;
}

export function RouteVisualizer({ route }: RouteVisualizerProps) {
  const { startPt, endPt, tubeGeom } = useMemo(() => {
    if (!route || route.pointsThree.length < 2) {
      return { startPt: null, endPt: null, tubeGeom: null };
    }
    const vecs = route.pointsThree.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.15);
    const tube = new THREE.TubeGeometry(curve, Math.max(24, vecs.length * 4), 0.9, 8, false);
    return {
      startPt: route.pointsThree[0],
      endPt: route.pointsThree[route.pointsThree.length - 1],
      tubeGeom: tube,
    };
  }, [route]);

  if (!route || !tubeGeom || !startPt || !endPt) return null;

  return (
    <group name="walking-route">
      <mesh geometry={tubeGeom}>
        <meshStandardMaterial
          color="#0284c7"
          emissive="#0369a1"
          emissiveIntensity={0.45}
          roughness={0.35}
        />
      </mesh>
      <Line
        points={route.pointsThree.map((p) => [p[0], p[1] + 0.95, p[2]])}
        color="#e0f2fe"
        lineWidth={2}
      />

      {/* Origin marker */}
      <mesh position={[startPt[0], startPt[1] + 2.5, startPt[2]]}>
        <sphereGeometry args={[2.2, 16, 16]} />
        <meshStandardMaterial color="#059669" emissive="#047857" emissiveIntensity={0.4} />
      </mesh>

      {/* Destination pin */}
      <mesh position={[endPt[0], endPt[1] + 3.2, endPt[2]]}>
        <coneGeometry args={[2.4, 5.5, 16]} />
        <meshStandardMaterial color="#e11d48" emissive="#be123c" emissiveIntensity={0.4} />
      </mesh>
    </group>
  );
}
