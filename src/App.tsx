import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { BottomBar } from './components/BottomBar';
import { BuildingDetailCard } from './components/BuildingDetailCard';
import { CameraControlsPanel } from './components/CameraControlsPanel';
import { GisReviewPanel } from './components/GisReviewPanel';
import { Sidebar, type SidebarTab } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import type { CameraCommand } from './controls/CameraRig';
import { DRONE_WAYPOINTS, driveTouchState, type ExploreMode } from './controls/ExploreController';
import { FILTERABLE_CATEGORIES } from './data/campusConstants';
import { useCampusData } from './hooks/useCampusData';
import { CampusScene } from './scene/CampusScene';
import type {
  BuildingCategory,
  CameraViewMode,
  CampusBuildingData,
  PlaceEntry,
  RouteResult,
} from './types/campus';
import { localToThreeJs } from './utils/coordinates';
import { findShortestWalkRoute } from './utils/routing';

export function App() {
  const {
    loading,
    error,
    buildings,
    environment,
    places,
    walkGraphIndex,
    campusBoundaryPoints,
    sampleTerrain,
    reload,
  } = useCampusData();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('buildings');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategories, setActiveCategories] = useState<Set<BuildingCategory>>(
    () => new Set(FILTERABLE_CATEGORIES)
  );
  const [selectedBuilding, setSelectedBuilding] = useState<CampusBuildingData | null>(null);
  const [hoveredBuilding, setHoveredBuilding] = useState<CampusBuildingData | null>(null);

  const [viewMode, setViewMode] = useState<CameraViewMode>('isometric');
  const [bearingDeg, setBearingDeg] = useState(0);
  const [showLabels, setShowLabels] = useState(true);
  const [useGlbModels, setUseGlbModels] = useState(true);
  const [workspaceMode, setWorkspaceMode] = useState<'3d' | 'gis'>('3d');
  const [mapMode, setMapMode] = useState<'all' | 'existing' | 'construction'>('all');
  const [lightingMode, setLightingMode] = useState<'day' | 'evening'>('day');
  const [shadowsEnabled, setShadowsEnabled] = useState(true);
  const [qualityPreset, setQualityPreset] = useState<'standard' | 'high'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'standard' : 'high'
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [exploreMode, setExploreMode] = useState<ExploreMode>('orbit');
  const [driveSpeedKmh, setDriveSpeedKmh] = useState(0);
  const [dronePlaying, setDronePlaying] = useState(true);
  const [droneWaypoint, setDroneWaypoint] = useState<{ index: number; label: string }>({
    index: 0,
    label: DRONE_WAYPOINTS[0].label,
  });
  const [droneJump, setDroneJump] = useState<{ index: number; seq: number } | null>(null);
  const [cameraCommand, setCameraCommand] = useState<CameraCommand | null>(null);

  const [routeStartId, setRouteStartId] = useState('');
  const [routeEndId, setRouteEndId] = useState('');
  const [pickRouteRole, setPickRouteRole] = useState<'start' | 'end' | null>(null);
  const [activeRoute, setActiveRoute] = useState<RouteResult | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);

  const issueCameraCommand = useCallback(
    (cmd: Omit<CameraCommand, 'seq'>) => {
      setCameraCommand((prev) => ({
        ...cmd,
        seq: (prev?.seq ?? 0) + 1,
      }));
    },
    []
  );

  const handleToggleCategory = useCallback((category: BuildingCategory) => {
    setActiveCategories((prev) => {
      const next = new Set(prev);
      if (next.has(category)) {
        if (next.size === 1) return prev;
        next.delete(category);
      } else {
        next.add(category);
      }
      return next;
    });
  }, []);

  const handleSelectAllCategories = useCallback(() => {
    setActiveCategories(new Set(FILTERABLE_CATEGORIES));
  }, []);

  const visibleBuildingIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const set = new Set<string>();
    for (const b of buildings) {
      if (mapMode === 'existing' && b.status && b.status !== 'existing') continue;
      if (mapMode === 'construction' && b.status !== 'under_construction') continue;
      if (!activeCategories.has(b.category)) continue;
      if (q) {
        const match =
          b.name.toLowerCase().includes(q) ||
          (b.officialCode?.toLowerCase().includes(q) ?? false) ||
          (b.aliases?.toLowerCase().includes(q) ?? false) ||
          (b.osmName?.toLowerCase().includes(q) ?? false);
        if (!match) continue;
      }
      set.add(b.id);
    }
    return set;
  }, [buildings, activeCategories, searchQuery, mapMode]);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'Escape') {
        setSelectedBuilding(null);
        setSidebarOpen(false);
        setExploreMode('orbit');
      } else if (e.key === 'r' || e.key === 'R') {
        setViewMode('isometric');
        issueCameraCommand({ type: 'reset' });
      } else if (e.key === 'l' || e.key === 'L') {
        setShowLabels((v) => !v);
      } else if (e.key === 'f' || e.key === 'F') {
        handleToggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [issueCameraCommand, handleToggleFullscreen]);

  const handleDroneWaypointChange = useCallback((index: number, label: string) => {
    setDroneWaypoint({ index, label });
  }, []);

  const handleSelectBuilding = useCallback(
    (building: CampusBuildingData | null) => {
      if (building && pickRouteRole) {
        if (pickRouteRole === 'start') setRouteStartId(building.id);
        else setRouteEndId(building.id);
        setPickRouteRole(null);
        setSidebarTab('route');
        setSidebarOpen(true);
        return;
      }
      setSelectedBuilding(building);
      if (building) {
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
          setSidebarOpen(false);
        }
        issueCameraCommand({
          type: 'focus',
          target: building.threePosition,
        });
      }
    },
    [issueCameraCommand, pickRouteRole]
  );

  const handleFocusGroundPlace = useCallback(
    (place: PlaceEntry) => {
      if (!place.localMetric) return;
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
      const [east, north] = place.localMetric;
      const [tx, , tz] = localToThreeJs(east, north, 0);
      const ty = sampleTerrain(tx, tz);
      issueCameraCommand({
        type: 'focus',
        target: [tx, ty, tz],
      });
    },
    [issueCameraCommand, sampleTerrain]
  );

  const handleCalculateRoute = useCallback(() => {
    setRouteError(null);
    const start = buildings.find((b) => b.id === routeStartId);
    const end = buildings.find((b) => b.id === routeEndId);
    if (!start || !end) {
      setRouteError('Choose both an origin and a destination building.');
      return;
    }
    const result = findShortestWalkRoute(walkGraphIndex, start, end);
    if (!result) {
      setRouteError('No connected pedestrian route exists between these two buildings in the OSM graph.');
      setActiveRoute(null);
      return;
    }
    setActiveRoute(result);
    if (result.pointsThree.length > 0) {
      const mid = result.pointsThree[Math.floor(result.pointsThree.length / 2)];
      issueCameraCommand({
        type: 'focus',
        target: mid,
        position: [mid[0] - 180, mid[1] + 190, mid[2] + 220],
      });
    }
  }, [buildings, routeStartId, routeEndId, walkGraphIndex, issueCameraCommand]);

  return (
    <main className={`relative h-dvh w-full max-w-full overflow-hidden ${lightingMode === 'evening' ? 'night-ui bg-[#101216]' : 'bg-[#e6e8e3]'}`}>
      {/* Top Bar (with integrated camera & view controls) */}
      <TopBar
        onOpenSearchMenu={() => {
          setSidebarOpen(true);
          if (typeof window !== 'undefined' && window.innerWidth < 1024) {
            setSelectedBuilding(null);
          }
        }}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        useGlbModels={useGlbModels}
        onToggleGlbModels={() => setUseGlbModels((v) => !v)}
        workspaceMode={workspaceMode}
        onChangeWorkspaceMode={setWorkspaceMode}
        mapMode={mapMode}
        onChangeMapMode={setMapMode}
        exploreMode={exploreMode}
        onChangeExploreMode={(m) => {
          setExploreMode(m);
          if (m === 'drone') {
            setDronePlaying(true);
          }
          if (m !== 'orbit' && typeof window !== 'undefined' && window.innerWidth < 768) {
            setSelectedBuilding(null);
            setSidebarOpen(false);
          }
        }}
        showLabels={showLabels}
        onToggleLabels={() => setShowLabels((v) => !v)}
        lightingMode={lightingMode}
        onToggleLighting={() => setLightingMode((m) => (m === 'day' ? 'evening' : 'day'))}
        shadowsEnabled={shadowsEnabled}
        onToggleShadows={() => setShadowsEnabled((s) => !s)}
        qualityPreset={qualityPreset}
        onToggleQuality={() => setQualityPreset((q) => (q === 'high' ? 'standard' : 'high'))}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        cameraControls={
          <CameraControlsPanel
            bearingDeg={bearingDeg}
            viewMode={viewMode}
            onZoomIn={() => issueCameraCommand({ type: 'zoom', zoomDelta: 0.72 })}
            onZoomOut={() => issueCameraCommand({ type: 'zoom', zoomDelta: 1.38 })}
            onReset={() => {
              setViewMode('isometric');
              issueCameraCommand({ type: 'reset' });
            }}
            onAlignNorth={() => issueCameraCommand({ type: 'north' })}
            onViewModeChange={(mode) => {
              setViewMode(mode);
              issueCameraCommand({ type: 'viewMode', viewMode: mode });
            }}
          />
        }
      />

      {workspaceMode === 'gis' && (
        <div className="absolute inset-0 z-20">
          <GisReviewPanel />
        </div>
      )}

      <div className={workspaceMode === 'gis' ? 'hidden' : 'contents'}>
        {/* Full-Viewport 3D Campus */}
      {environment && (
        <CampusScene
          buildings={buildings}
          environment={environment}
          sampleTerrain={sampleTerrain}
          visibleBuildingIds={visibleBuildingIds}
          selectedBuilding={selectedBuilding}
          hoveredBuilding={hoveredBuilding}
          showLabels={showLabels}
          showAllLabels={searchQuery.trim().length > 0}
          useGlbModels={useGlbModels}
          lightingMode={lightingMode}
          shadowsEnabled={shadowsEnabled}
          qualityPreset={qualityPreset}
          exploreMode={exploreMode}
          dronePlaying={dronePlaying}
          droneJump={droneJump}
          onDroneWaypointChange={handleDroneWaypointChange}
          onExploreSpeedChange={setDriveSpeedKmh}
          activeRoute={activeRoute}
          campusBoundaryPoints={campusBoundaryPoints}
          cameraCommand={cameraCommand}
          onSelectBuilding={handleSelectBuilding}
          onHoverBuilding={setHoveredBuilding}
          onBearingChange={setBearingDeg}
        />
      )}

      {/* Loading / Error State */}
      {loading && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[#e6e8e3]/75 backdrop-blur-xs">
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-center shadow-md">
            <p className="text-sm font-semibold text-slate-900">Loading IISER Bhopal 3D Campus</p>
            <p className="mt-1 text-xs text-slate-500">
              Projecting OpenStreetMap footprints, terrain DEM & 3D assets...
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/20 p-4 backdrop-blur-xs">
          <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-5 shadow-lg">
            <h2 className="text-sm font-semibold text-rose-800">Campus Data Load Error</h2>
            <p className="mt-1.5 text-xs text-slate-600">{error}</p>
            <button
              type="button"
              onClick={reload}
              className="mt-3 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Hover Tooltip (positioned cleanly below 1-row TopBar) */}
      {hoveredBuilding &&
        hoveredBuilding.id !== selectedBuilding?.id &&
        !pickRouteRole &&
        !(activeRoute && !sidebarOpen && exploreMode === 'orbit') && (
        <div className="pointer-events-none fixed left-1/2 top-[62px] z-20 max-w-[88vw] -translate-x-1/2 truncate rounded-full border border-[#e3e6eb] bg-white/94 px-3 py-1 text-xs font-medium text-slate-800 shadow-sm backdrop-blur-md sm:top-16">
          <span>{hoveredBuilding.name}</span>
          <span className="ml-2 text-[11px] text-slate-500">
            {hoveredBuilding.heightMeters.toFixed(1)} m
          </span>
        </div>
      )}

      {/* Map-Pick Route Banner */}
      {pickRouteRole && (
        <div className="fixed left-1/2 top-[62px] z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#0f4a7e] bg-[#0f4a7e] px-3.5 py-1.5 text-xs font-medium text-white shadow-lg sm:top-16">
          <span>
            Click any building in 3D to set {pickRouteRole === 'start' ? 'Origin' : 'Destination'}
          </span>
          <button
            type="button"
            onClick={() => setPickRouteRole(null)}
            className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] hover:bg-white/30 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Compact Persistent Route Summary Pill (when sidebar is collapsed) */}
      {activeRoute && !sidebarOpen && exploreMode === 'orbit' && (
        <div className="fixed left-2.5 right-2.5 top-[62px] z-20 flex items-center justify-between gap-2 rounded-xl border border-[#e3e6eb] bg-white/95 px-3 py-1.5 text-xs shadow-md backdrop-blur-md sm:left-4 sm:right-auto sm:top-16 sm:max-w-md">
          <button
            type="button"
            onClick={() => {
              setSidebarTab('route');
              setSidebarOpen(true);
            }}
            className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden text-left cursor-pointer"
          >
            <span className="shrink-0 whitespace-nowrap font-semibold text-[#0f4a7e]">
              {activeRoute.distanceMeters} m · ~{activeRoute.estimatedWalkMinutes} min
            </span>
            <span className="min-w-0 flex-1 truncate text-[11px] text-slate-600">
              {activeRoute.fromLabel} → {activeRoute.toLabel}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveRoute(null);
              setRouteError(null);
            }}
            aria-label="Clear active route"
            className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}

      {/* Left Sidebar */}
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeTab={sidebarTab}
        onTabChange={setSidebarTab}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        activeCategories={activeCategories}
        onToggleCategory={handleToggleCategory}
        onSelectAllCategories={handleSelectAllCategories}
        buildings={buildings}
        places={places}
        selectedBuilding={selectedBuilding}
        onSelectBuilding={handleSelectBuilding}
        onFocusGroundPlace={handleFocusGroundPlace}
        routeStartId={routeStartId}
        routeEndId={routeEndId}
        onRouteStartChange={setRouteStartId}
        onRouteEndChange={setRouteEndId}
        onSwapRouteEndpoints={() => {
          setRouteStartId(routeEndId);
          setRouteEndId(routeStartId);
        }}
        pickRouteRole={pickRouteRole}
        onRequestPickFromMap={(role) => {
          setPickRouteRole(role);
          if (role && typeof window !== 'undefined' && window.innerWidth < 768) {
            setSidebarOpen(false);
          }
        }}
        onCalculateRoute={handleCalculateRoute}
        onClearRoute={() => {
          setActiveRoute(null);
          setRouteError(null);
        }}
        activeRoute={activeRoute}
        routeError={routeError}
      />

      {/* Selected Building Inspector */}
      {selectedBuilding && (
        <BuildingDetailCard
          building={selectedBuilding}
          canRoute={Boolean(walkGraphIndex)}
          onFocus={(b) =>
            issueCameraCommand({ type: 'focus', target: b.threePosition })
          }
          onSetOrigin={(b) => {
            setRouteStartId(b.id);
            setSidebarTab('route');
            setSidebarOpen(true);
            if (typeof window !== 'undefined' && window.innerWidth < 1024) {
              setSelectedBuilding(null);
            }
          }}
          onRouteTo={(b) => {
            setRouteEndId(b.id);
            setSidebarTab('route');
            setSidebarOpen(true);
            if (typeof window !== 'undefined' && window.innerWidth < 1024) {
              setSelectedBuilding(null);
            }
          }}
          onClose={() => setSelectedBuilding(null)}
        />
      )}

      {/* Drone Walkthrough HUD */}
      {exploreMode === 'drone' && (
        <div className="fixed left-2.5 right-2.5 top-[62px] z-30 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e3e6eb] bg-white/95 px-3 py-2 text-xs text-slate-800 shadow-lg backdrop-blur-md sm:right-auto sm:max-w-xl md:top-auto md:bottom-11 md:left-4">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 rounded-md bg-[#fdecee] px-2 py-0.5 font-mono-num text-[11px] font-semibold text-[#c21628]">
              Drone {droneWaypoint.index + 1}/{DRONE_WAYPOINTS.length}
            </span>
            <span className="truncate font-medium text-slate-800">
              {droneWaypoint.label}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous drone stop"
              onClick={() =>
                setDroneJump((prev) => ({
                  index: droneWaypoint.index - 1,
                  seq: (prev?.seq ?? 0) + 1,
                }))
              }
              className="flex h-9 w-9 md:h-7 md:w-7 items-center justify-center rounded-lg border border-[#e3e6eb] bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label={dronePlaying ? 'Pause drone walkthrough' : 'Resume drone walkthrough'}
              onClick={() => setDronePlaying((p) => !p)}
              className="flex h-9 md:h-7 items-center gap-1 rounded-lg bg-[#0f4a7e] px-2.5 text-[11px] font-medium text-white hover:bg-[#0d3e6a] cursor-pointer"
            >
              {dronePlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{dronePlaying ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              aria-label="Next drone stop"
              onClick={() =>
                setDroneJump((prev) => ({
                  index: droneWaypoint.index + 1,
                  seq: (prev?.seq ?? 0) + 1,
                }))
              }
              className="flex h-9 w-9 md:h-7 md:w-7 items-center justify-center rounded-lg border border-[#e3e6eb] bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setExploreMode('orbit')}
              className="ml-1 min-h-[36px] md:min-h-[28px] rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              Exit
            </button>
          </div>
        </div>
      )}

      {/* Virtual Drive HUD + Mobile Touch Pad */}
      {exploreMode === 'drive' && (
        <>
          <div className="fixed left-2.5 top-[62px] z-30 flex items-center gap-2.5 rounded-2xl border border-[#e3e6eb] bg-white/94 px-3 py-1.5 text-xs text-slate-800 shadow-lg backdrop-blur-md md:top-auto md:bottom-11 md:left-4 md:gap-3 md:px-3.5 md:py-2">
            <span className="font-semibold text-[#0f4a7e]">
              Drive · {driveSpeedKmh} km/h
            </span>
            <span className="hidden text-[11px] text-slate-500 md:inline">
              WASD / Arrows: Drive · Shift: Boost · Space: Brake · Drag: Look
            </span>
            <button
              type="button"
              onClick={() => {
                driveTouchState.forward = 0;
                driveTouchState.turn = 0;
                driveTouchState.brake = false;
                driveTouchState.boost = false;
                setExploreMode('orbit');
              }}
              className="min-h-[44px] md:min-h-0 rounded-lg bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              Exit
            </button>
          </div>

          {/* Mobile Touch Controls for Virtual Drive & Walk (44x44px touch targets; hidden if BuildingDetailCard is open on mobile) */}
          <div className={selectedBuilding ? 'hidden' : 'fixed bottom-3 right-2.5 z-30 flex items-end gap-2 select-none md:hidden'}>
            <div className="grid grid-cols-3 gap-1 rounded-2xl border border-[#e3e6eb] bg-white/94 p-1.5 shadow-lg backdrop-blur-md">
              <div />
              <button
                type="button"
                aria-label="Move forward"
                onPointerDown={() => { driveTouchState.forward = 1; }}
                onPointerUp={() => { driveTouchState.forward = 0; }}
                onPointerLeave={() => { driveTouchState.forward = 0; }}
                onPointerCancel={() => { driveTouchState.forward = 0; }}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-sm font-bold text-slate-800 active:bg-[#0f4a7e] active:text-white"
              >
                ▲
              </button>
              <div />
              <button
                type="button"
                aria-label="Turn left"
                onPointerDown={() => { driveTouchState.turn = 1; }}
                onPointerUp={() => { driveTouchState.turn = 0; }}
                onPointerLeave={() => { driveTouchState.turn = 0; }}
                onPointerCancel={() => { driveTouchState.turn = 0; }}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-sm font-bold text-slate-800 active:bg-[#0f4a7e] active:text-white"
              >
                ◀
              </button>
              <button
                type="button"
                aria-label="Move backward"
                onPointerDown={() => { driveTouchState.forward = -1; }}
                onPointerUp={() => { driveTouchState.forward = 0; }}
                onPointerLeave={() => { driveTouchState.forward = 0; }}
                onPointerCancel={() => { driveTouchState.forward = 0; }}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-sm font-bold text-slate-800 active:bg-[#0f4a7e] active:text-white"
              >
                ▼
              </button>
              <button
                type="button"
                aria-label="Turn right"
                onPointerDown={() => { driveTouchState.turn = -1; }}
                onPointerUp={() => { driveTouchState.turn = 0; }}
                onPointerLeave={() => { driveTouchState.turn = 0; }}
                onPointerCancel={() => { driveTouchState.turn = 0; }}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-sm font-bold text-slate-800 active:bg-[#0f4a7e] active:text-white"
              >
                ▶
              </button>
            </div>
            {exploreMode === 'drive' && (
              <button
                type="button"
                aria-label="Brake"
                onPointerDown={() => { driveTouchState.brake = true; }}
                onPointerUp={() => { driveTouchState.brake = false; }}
                onPointerLeave={() => { driveTouchState.brake = false; }}
                onPointerCancel={() => { driveTouchState.brake = false; }}
                className="flex h-11 min-w-[56px] items-center justify-center rounded-xl border border-[#e3e6eb] bg-white/94 px-3 text-xs font-semibold text-[#d71a2b] shadow-lg backdrop-blur-md active:bg-[#d71a2b] active:text-white"
              >
                Brake
              </button>
            )}
          </div>
        </>
      )}

      {/* Bottom Attribution & Help */}
      <BottomBar hidden={exploreMode !== 'orbit'} />
      </div>
    </main>
  );
}

export default App;
