import React, { Component, Suspense, useMemo, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { CATEGORY_META } from '../data/campusConstants';
import type { CampusBuildingData } from '../types/campus';
import { getBrickPbr, getConcretePbr } from '../utils/pbrTextures';
import { deriveBuildingGrammar } from '../utils/shapeGrammar';
import { MainGateModel } from './MainGateModel';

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
  isDimmed: _isDimmed,
}: {
  building: CampusBuildingData;
  isSelected: boolean;
  isHovered: boolean;
  isDimmed: boolean;
}) {
  const grammar = useMemo(() => deriveBuildingGrammar(building), [building]);

  const { plinthGeom, bodyGeom, bandGeoms, windowBandGeoms, roofGeom, coreGeom } = useMemo(() => {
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

    const bodyHeight = Math.max(1.8, building.heightMeters - grammar.plinthHeight - grammar.parapetHeight);

    const plinth = new THREE.ExtrudeGeometry(shape, {
      depth: grammar.plinthHeight,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.12,
      bevelSegments: 1,
    });
    plinth.rotateX(-Math.PI / 2);

    const body = new THREE.ExtrudeGeometry(shape, {
      depth: bodyHeight,
      bevelEnabled: false,
    });
    body.rotateX(-Math.PI / 2);
    body.translate(0, grammar.plinthHeight, 0);

    const bands = grammar.floorBandHeights.map((yBand) => {
      const band = new THREE.ExtrudeGeometry(shape, {
        depth: 0.16,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.1,
        bevelSegments: 1,
      });
      band.rotateX(-Math.PI / 2);
      band.translate(0, yBand, 0);
      return band;
    });

    const levels = Math.max(1, building.levels || Math.round(bodyHeight / 3.5));
    const floorH = bodyHeight / levels;
    const windowBands =
      levels >= 2 || building.category === 'academic'
        ? Array.from({ length: levels }, (_, f) => {
            const winH = Math.max(0.9, floorH * 0.44);
            const yWin = grammar.plinthHeight + f * floorH + floorH * 0.34;
            const win = new THREE.ExtrudeGeometry(shape, {
              depth: winH,
              bevelEnabled: true,
              bevelThickness: 0.01,
              bevelSize: 0.045,
              bevelSegments: 1,
            });
            win.rotateX(-Math.PI / 2);
            win.translate(0, yWin, 0);
            return win;
          })
        : [];

    const roof = new THREE.ExtrudeGeometry(shape, {
      depth: grammar.parapetHeight,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.08,
      bevelSegments: 1,
    });
    roof.rotateX(-Math.PI / 2);
    roof.translate(0, grammar.plinthHeight + bodyHeight, 0);

    let core: THREE.BoxGeometry | null = null;
    if (grammar.hasRoofCore) {
      core = new THREE.BoxGeometry(...grammar.roofCoreDims);
      core.translate(0, building.heightMeters + grammar.roofCoreDims[1] * 0.5, 0);
    }

    return {
      plinthGeom: plinth,
      bodyGeom: body,
      bandGeoms: bands,
      windowBandGeoms: windowBands,
      roofGeom: roof,
      coreGeom: core,
    };
  }, [building.footprintLocalRel, building.holesLocalRel, building.heightMeters, building.levels, building.category, grammar]);

  const meta = CATEGORY_META[building.category];
  const isUncertain =
    building.verificationStatus === 'unresolved' ||
    building.status === 'uncertain' ||
    building.status === 'proposed';
  const isUnderConst = building.status === 'under_construction';

  const facadePbr = useMemo(
    () => (grammar.materialKind === 'brick' ? getBrickPbr() : getConcretePbr()),
    [grammar.materialKind]
  );
  const concretePbr = useMemo(() => getConcretePbr(), []);

  const baseColor = isUncertain
    ? '#94a3b8'
    : isUnderConst
    ? '#3b82f6'
    : meta.color;
  const color = isSelected ? '#e09f3e' : isHovered ? '#6c9ab8' : baseColor;
  const opacity = isUncertain ? 0.6 : isUnderConst ? 0.85 : 1;
  const isTransparent = isUncertain || isUnderConst;

  return (
    <group>
      {/* Rule 1: Plinth */}
      <mesh geometry={plinthGeom} castShadow={!isUncertain} receiveShadow>
        <meshStandardMaterial
          color={isUncertain ? '#cbd5e1' : '#8d867a'}
          map={concretePbr?.map}
          roughnessMap={concretePbr?.roughnessMap}
          roughness={0.88}
          metalness={0.03}
          transparent={isTransparent}
          opacity={opacity}
        />
      </mesh>
      {/* Rule 2: Facade Body with Brick/Concrete PBR */}
      <mesh geometry={bodyGeom} castShadow={!isUncertain} receiveShadow>
        <meshStandardMaterial
          color={color}
          map={!isUncertain && !isUnderConst ? facadePbr?.map : undefined}
          bumpMap={!isUncertain && !isUnderConst ? facadePbr?.bumpMap : undefined}
          bumpScale={0.12}
          roughnessMap={!isUncertain && !isUnderConst ? facadePbr?.roughnessMap : undefined}
          roughness={isUncertain ? 0.92 : 0.78}
          metalness={0.05}
          transparent={isTransparent}
          opacity={opacity}
        />
      </mesh>
      {/* Rule 3: Floor-band Cornices / Chajjas & Glazed Window Ribbons */}
      {!isUncertain &&
        !isUnderConst &&
        windowBandGeoms.map((wg, idx) => (
          <mesh key={`win-${idx}`} geometry={wg} receiveShadow>
            <meshStandardMaterial
              color="#355f78"
              roughness={0.22}
              metalness={0.58}
            />
          </mesh>
        ))}
      {!isUncertain &&
        !isUnderConst &&
        bandGeoms.map((bg, idx) => (
          <mesh key={idx} geometry={bg} castShadow receiveShadow>
            <meshStandardMaterial color="#d4cec3" roughness={0.82} metalness={0.04} />
          </mesh>
        ))}
      {/* Rule 4: Parapet Crown & Rooftop MEP/Stair Core */}
      <mesh geometry={roofGeom} castShadow={!isUncertain} receiveShadow>
        <meshStandardMaterial
          color={isUncertain ? '#cbd5e1' : isUnderConst ? '#93c5fd' : '#d8d2c7'}
          map={concretePbr?.map}
          roughness={0.85}
          metalness={0.04}
          transparent={isTransparent}
          opacity={opacity}
        />
      </mesh>
      {coreGeom && (
        <mesh geometry={coreGeom} castShadow receiveShadow>
          <meshStandardMaterial color="#cfc8bc" map={concretePbr?.map} roughness={0.84} metalness={0.06} />
        </mesh>
      )}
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
      {building.officialCode === 'E-07' ? (
        <MainGateModel
          isSelected={isSelected}
          isHovered={isHovered || localCursor}
          isDimmed={isDimmed}
        />
      ) : useGlbModels && building.modelUrl ? (
        <ModelErrorBoundary fallback={fallback}>
          <Suspense fallback={fallback}>
            <group scale={building.officialCode === 'B-09' ? [1.32, 1.08, 1.32] : [1, 1, 1]}>
              <GlbBuildingInstance
                url={building.modelUrl}
                isSelected={isSelected}
                isHovered={isHovered || localCursor}
                isDimmed={isDimmed}
              />
            </group>
          </Suspense>
        </ModelErrorBoundary>
      ) : (
        fallback
      )}

      {/* Subtle foundation plinth extending into sloped terrain */}
      {building.officialCode !== 'E-07' && building.footprintLocalRel.length >= 3 && (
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
