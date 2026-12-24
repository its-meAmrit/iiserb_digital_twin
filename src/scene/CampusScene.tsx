import { Suspense, useMemo } from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { CameraRig, type CameraCommand } from '../controls/CameraRig';
import { ExploreController, type ExploreMode } from '../controls/ExploreController';
import { INITIAL_CAMERA_POSITION } from '../data/campusConstants';
import type { CampusBuildingData, CampusEnvironmentDataset, RouteResult } from '../types/campus';
import { computeTerrainBoundsXZ, isPointInBoundsXZ } from '../utils/terrainBounds';
import { BuildingMesh } from './BuildingMesh';
import { CampusBoundaryWall } from './CampusBoundaryWall';
import { CampusLabels } from './CampusLabels';
import { EnvironmentLayer } from './EnvironmentLayer';
import { InstancedCampusDetails } from './InstancedCampusDetails';
import { RouteVisualizer } from './RouteVisualizer';
import { TerrainMesh } from './TerrainMesh';

interface CampusSceneProps {
  buildings: CampusBuildingData[];
  environment: CampusEnvironmentDataset;
  sampleTerrain: (x: number, z: number) => number;
  visibleBuildingIds: Set<string>;
  selectedBuilding: CampusBuildingData | null;
  hoveredBuilding: CampusBuildingData | null;
  showLabels: boolean;
  showAllLabels: boolean;
  useGlbModels: boolean;
  lightingMode?: 'day' | 'evening';
  shadowsEnabled?: boolean;
  qualityPreset?: 'standard' | 'high';
  exploreMode?: ExploreMode;
  dronePlaying?: boolean;
  droneJump?: { index: number; seq: number } | null;
  onDroneWaypointChange?: (index: number, label: string) => void;
  onExploreSpeedChange?: (kmh: number) => void;
  activeRoute: RouteResult | null;
  campusBoundaryPoints?: [number, number, number][];
  cameraCommand: CameraCommand | null;
  onSelectBuilding: (b: CampusBuildingData | null) => void;
  onHoverBuilding: (b: CampusBuildingData | null) => void;
  onBearingChange: (deg: number) => void;
}

export function CampusScene({
  buildings,
  environment,
  sampleTerrain,
  visibleBuildingIds,
  selectedBuilding,
  hoveredBuilding,
  showLabels,
  showAllLabels,
  useGlbModels,
  lightingMode = 'day',
  shadowsEnabled = true,
  qualityPreset = 'high',
  exploreMode = 'orbit',
  dronePlaying = true,
  droneJump = null,
  onDroneWaypointChange,
  onExploreSpeedChange,
  activeRoute,
  campusBoundaryPoints = [],
  cameraCommand,
  onSelectBuilding,
  onHoverBuilding,
  onBearingChange,
}: CampusSceneProps) {
  const isEvening = lightingMode === 'evening';
  const shadowSize = qualityPreset === 'high' ? 2048 : 1024;
  const terrainBounds = useMemo(
    () => computeTerrainBoundsXZ(environment.terrain),
    [environment.terrain]
  );
  const inBoundsBuildings = useMemo(
    () =>
      buildings.filter((b) =>
        isPointInBoundsXZ(b.threePosition[0], b.threePosition[2], terrainBounds)
      ),
    [buildings, terrainBounds]
  );

  return (
    <Canvas
      shadows={shadowsEnabled ? 'soft' : false}
      dpr={qualityPreset === 'high' ? [1, 2] : [1, 1.5]}
      camera={{
        position: INITIAL_CAMERA_POSITION,
        fov: 40,
        near: 2,
        far: 4500,
      }}
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: isEvening ? 0.92 : 1.05,
        powerPreference: 'high-performance',
      }}
      onPointerMissed={() => onSelectBuilding(null)}
      className="h-full w-full"
    >
      <color attach="background" args={[isEvening ? '#101216' : '#e6e8e3']} />
      <fog attach="fog" args={[isEvening ? '#101216' : '#e6e8e3', 950, 2600]} />

      {/* Architectural daylighting or evening dusk lighting */}
      <ambientLight intensity={isEvening ? 0.25 : 0.42} color={isEvening ? '#94a3b8' : '#f5f3ef'} />
      <hemisphereLight
        args={[isEvening ? '#64748b' : '#dce8f2', isEvening ? '#334155' : '#c8bfa8', isEvening ? 0.4 : 0.62]}
      />
      <directionalLight
        position={isEvening ? [-480, 210, 320] : [-380, 520, 340]}
        intensity={isEvening ? 1.15 : 1.55}
        color={isEvening ? '#ffb870' : '#fff6e8'}
        castShadow={shadowsEnabled}
        shadow-mapSize-width={shadowSize}
        shadow-mapSize-height={shadowSize}
        shadow-radius={4.5}
        shadow-camera-near={50}
        shadow-camera-far={2200}
        shadow-camera-left={-600}
        shadow-camera-right={600}
        shadow-camera-top={750}
        shadow-camera-bottom={-750}
        shadow-bias={-0.00035}
        shadow-normalBias={0.035}
      />
      {/* Subtle cool fill light from opposite side for soft shadow diffusion */}
      <directionalLight position={[420, 240, -320]} intensity={isEvening ? 0.2 : 0.38} color="#cbdcf0" />

      {/* Offline procedural sky/ground IBL for crisp architectural glass & metal reflections */}
      <Environment resolution={128} frames={1} environmentIntensity={0.35}>
        <Lightformer
          form="rect"
          intensity={2.2}
          color="#fff7ea"
          scale={[400, 180, 1]}
          position={[-250, 300, 250]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="ring"
          intensity={1.1}
          color="#cfe4f7"
          scale={[500, 500, 1]}
          position={[0, 400, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.7}
          color="#d2ceb8"
          scale={[600, 600, 1]}
          position={[0, -120, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </Environment>

      <Suspense fallback={null}>
        <TerrainMesh terrain={environment.terrain} grounds={environment.grounds} />
        {campusBoundaryPoints.length >= 2 && (
          <CampusBoundaryWall
            campusBoundaryPoints={campusBoundaryPoints}
            terrainBounds={terrainBounds}
            sampleTerrain={sampleTerrain}
          />
        )}

        <EnvironmentLayer
          environment={environment}
          buildings={inBoundsBuildings}
          campusBoundaryPoints={campusBoundaryPoints}
          sampleTerrain={sampleTerrain}
          nightMode={isEvening}
        />

        <InstancedCampusDetails
          buildings={inBoundsBuildings}
          roads={environment.roads}
          terrainBounds={terrainBounds}
          sampleTerrain={sampleTerrain}
        />

        <group name="campus-buildings">
          {inBoundsBuildings.map((b) => (
            <BuildingMesh
              key={b.id}
              building={b}
              isSelected={selectedBuilding?.id === b.id}
              isHovered={hoveredBuilding?.id === b.id}
              isDimmed={!visibleBuildingIds.has(b.id)}
              useGlbModels={useGlbModels}
              onSelect={(bld) => onSelectBuilding(bld)}
              onHover={onHoverBuilding}
            />
          ))}
        </group>

        <CampusLabels
          buildings={buildings}
          selectedId={selectedBuilding?.id ?? null}
          hoveredId={hoveredBuilding?.id ?? null}
          visibleIds={visibleBuildingIds}
          showLabels={showLabels}
          showAllLabels={showAllLabels}
          onSelect={(bld) => onSelectBuilding(bld)}
        />

        <RouteVisualizer route={activeRoute} />
      </Suspense>

      <CameraRig
        command={cameraCommand}
        enabled={exploreMode === 'orbit'}
        sampleTerrain={sampleTerrain}
        onBearingChange={onBearingChange}
      />

      <ExploreController
        mode={exploreMode}
        sampleTerrain={sampleTerrain}
        buildings={buildings}
        roads={environment.roads}
        campusBoundaryPoints={campusBoundaryPoints}
        nightMode={isEvening}
        dronePlaying={dronePlaying}
        droneJump={droneJump}
        onDroneWaypointChange={onDroneWaypointChange}
        onSpeedChange={onExploreSpeedChange}
      />
    </Canvas>
  );
}
