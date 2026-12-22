import React, { Component, Suspense, useMemo, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { CATEGORY_META } from '../data/campusConstants';
import type { CampusBuildingData } from '../types/campus';

interface BuildingMeshProps {
  building: CampusBuildingData;
  isSelected: boolean;
  isHovered: boolean;
  isDimmed: boolean;
  useGlbModels: boolean;
  onSelect: (b: CampusBuildingData) => void;
  onHover: (b: CampusBuildingData | null) => void;
}

class ModelErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function GlbBuildingInstance({
  url,
  isSelected,
  isHovered,
  isDimmed,
}: {
  url: string;
  isSelected: boolean;
  isHovered: boolean;
  isDimmed: boolean;
}) {
  const base = import.meta.env.BASE_URL || '/';
  const resolvedUrl = url.startsWith('/') ? `${base}${url.slice(1)}` : url;
  const gltf = useGLTF(resolvedUrl);

  const clonedScene = useMemo(() => {
    const clone = gltf.scene.clone(true);
    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mat = mesh.material;
        if (mat && !Array.isArray(mat)) {
          const mClone = mat.clone() as THREE.MeshStandardMaterial;
          if (isSelected) {
            mClone.emissive = new THREE.Color('#d97706');
            mClone.emissiveIntensity = 0.28;
          } else if (isHovered) {
            mClone.emissive = new THREE.Color('#38bdf8');
            mClone.emissiveIntensity = 0.2;
          } else {
            mClone.emissiveIntensity = 0;
          }
          if (isDimmed) {
            mClone.transparent = true;
            mClone.opacity = 0.28;
          }
          mesh.material = mClone;
        }
      }
    });
    return clone;
  }, [gltf.scene, isSelected, isHovered, isDimmed]);

  return <primitive object={clonedScene} />;
}

function ProceduralFallbackMassing({
  building,
  isSelected,
  isHovered,
  isDimmed,
}: {
  building: CampusBuildingData;
  isSelected: boolean;
  isHovered: boolean;
  isDimmed: boolean;
}) {
  const { bodyGeom, roofGeom } = useMemo(() => {
    const shape = new THREE.Shape();
    const pts = building.footprintLocalRel;
    if (pts.length >= 3) {
      shape.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        shape.lineTo(pts[i][0], pts[i][1]);
      }
      shape.closePath();

      for (const holePts of building.holesLocalRel) {
        if (holePts.length >= 3) {
          const hole = new THREE.Path();
          hole.moveTo(holePts[0][0], holePts[0][1]);
          for (let i = 1; i < holePts.length; i++) {
            hole.lineTo(holePts[i][0], holePts[i][1]);
          }
          hole.closePath();
          shape.holes.push(hole);
        }
      }
    }

    const body = new THREE.ExtrudeGeometry(shape, {
      depth: building.heightMeters,
      bevelEnabled: false,
    });
    body.rotateX(-Math.PI / 2);

    const roof = new THREE.ExtrudeGeometry(shape, {
      depth: 0.45,
      bevelEnabled: false,
    });
    roof.rotateX(-Math.PI / 2);
    roof.translate(0, building.heightMeters, 0);

    return { bodyGeom: body, roofGeom: roof };
  }, [building.footprintLocalRel, building.holesLocalRel, building.heightMeters]);

  const meta = CATEGORY_META[building.category];
  const isUncertain =
    building.verificationStatus === 'unresolved' ||
    building.status === 'uncertain' ||
    building.status === 'proposed';
  const isUnderConst = building.status === 'under_construction';

  const baseColor = isUncertain
    ? '#94a3b8'
    : isUnderConst
    ? '#3b82f6'
    : meta.color;
  const color = isSelected ? '#e09f3e' : isHovered ? '#6c9ab8' : baseColor;
  const opacity = isDimmed ? 0.22 : isUncertain ? 0.45 : isUnderConst ? 0.68 : 1;
  const isTransparent = isDimmed || isUncertain || isUnderConst;

  return (
    <group>
      <mesh geometry={bodyGeom} castShadow={!isUncertain} receiveShadow>
        <meshStandardMaterial
          color={color}
          roughness={isUncertain ? 0.92 : 0.78}
          metalness={0.05}
          transparent={isTransparent}
          opacity={opacity}
        />
      </mesh>
      <mesh geometry={roofGeom} castShadow={!isUncertain} receiveShadow>
        <meshStandardMaterial
          color={isUncertain ? '#cbd5e1' : isUnderConst ? '#93c5fd' : '#d8d2c7'}
          roughness={0.85}
          metalness={0.04}
          transparent={isTransparent}
          opacity={opacity}
        />
      </mesh>
      {(isUncertain || isUnderConst) && (
        <mesh geometry={bodyGeom}>
          <meshBasicMaterial
            color={isUnderConst ? '#1d4ed8' : '#64748b'}
            wireframe
            transparent
            opacity={0.35}
          />
        </mesh>
      )}
    </group>
  );
}

export function BuildingMesh({
  building,
  isSelected,
  isHovered,
  isDimmed,
  useGlbModels,
  onSelect,
  onHover,
}: BuildingMeshProps) {
  const [localCursor, setLocalCursor] = useState(false);

  const fallback = (
    <ProceduralFallbackMassing
      building={building}
      isSelected={isSelected}
      isHovered={isHovered || localCursor}
      isDimmed={isDimmed}
    />
  );

  return (
    <group
      position={building.threePosition}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(building);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setLocalCursor(true);
        document.body.style.cursor = 'pointer';
        onHover(building);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setLocalCursor(false);
        document.body.style.cursor = 'auto';
        onHover(null);
      }}
    >
      {useGlbModels && building.modelUrl ? (
        <ModelErrorBoundary fallback={fallback}>
          <Suspense fallback={fallback}>
            <GlbBuildingInstance
              url={building.modelUrl}
              isSelected={isSelected}
              isHovered={isHovered || localCursor}
              isDimmed={isDimmed}
            />
          </Suspense>
        </ModelErrorBoundary>
      ) : (
        fallback
      )}

      {/* Subtle foundation plinth extending into sloped terrain */}
      {building.footprintLocalRel.length >= 3 && (
        <mesh position={[0, -0.7, 0]} receiveShadow>
          <cylinderGeometry
            args={[
              Math.max(4, Math.sqrt(building.areaM2) * 0.45),
              Math.max(4.4, Math.sqrt(building.areaM2) * 0.47),
              1.4,
              8,
            ]}
          />
          <meshStandardMaterial color="#9c988e" roughness={0.94} metalness={0.02} />
        </mesh>
      )}

      {/* Subtle selection ring on ground */}
      {(isSelected || isHovered) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.28, 0]}>
          <ringGeometry
            args={[
              Math.max(12, Math.sqrt(building.areaM2) * 0.65),
              Math.max(14, Math.sqrt(building.areaM2) * 0.65 + 2.2),
              36,
            ]}
          />
          <meshBasicMaterial
            color={isSelected ? '#d97706' : '#0284c7'}
            transparent
            opacity={0.75}
          />
        </mesh>
      )}
    </group>
  );
}
