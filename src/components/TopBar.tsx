import {
  Box,
  Car,
  Footprints,
  Globe,
  Info,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sun,
  SunDim,
  Tag,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ExploreMode } from '../controls/ExploreController';
import { CreditsModal } from './CreditsModal';

interface TopBarProps {
  onOpenSearchMenu: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  useGlbModels: boolean;
  onToggleGlbModels: () => void;
  workspaceMode: '3d' | 'gis';
  onChangeWorkspaceMode: (mode: '3d' | 'gis') => void;
  mapMode: 'all' | 'existing' | 'construction';
  onChangeMapMode: (mode: 'all' | 'existing' | 'construction') => void;
  exploreMode: ExploreMode;
  onChangeExploreMode: (mode: ExploreMode) => void;
  showLabels: boolean;
  onToggleLabels: () => void;
  lightingMode: 'day' | 'evening';
  onToggleLighting: () => void;
  shadowsEnabled: boolean;
  onToggleShadows: () => void;
  qualityPreset: 'standard' | 'high';
  onToggleQuality: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  cameraControls?: ReactNode;
}

export function TopBar({
  onOpenSearchMenu,
  searchQuery,
  onSearchChange,
  useGlbModels,
  onToggleGlbModels,
  workspaceMode,
  onChangeWorkspaceMode,
  mapMode,
  onChangeMapMode,
  exploreMode,
  onChangeExploreMode,
  showLabels,
  onToggleLabels,
  lightingMode,
  onToggleLighting,
  shadowsEnabled,
  onToggleShadows,
  qualityPreset,
  onToggleQuality,
  isFullscreen,
  onToggleFullscreen,
  cameraControls,
}: TopBarProps) {
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!settingsOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [settingsOpen]);

  return (
    <>
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-2.5 pt-2 sm:px-4 sm:py-2.5">
        {/* Primary Left: Brand + Search + Explore Mode */}
        <div className="pointer-events-auto flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
          {/* Public Brand Pill (xl+) */}
          <div className="hidden xl:flex shrink-0 items-center gap-2 rounded-xl border border-[#e3e6eb] bg-white/92 px-3 h-9 shadow-sm backdrop-blur-md">
            <span className="h-2.5 w-2.5 rounded-full bg-[#d71a2b]" />
            <span className="text-xs font-semibold tracking-tight text-[#0f1722]">
              IISER Bhopal — 3D Campus Explorer
            </span>
          </div>

          {/* Search Input (opens sidebar) */}
          {workspaceMode === '3d' ? (
            <div className="relative min-w-0 flex-1 md:w-52 md:flex-initial lg:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onFocus={onOpenSearchMenu}
                onClick={onOpenSearchMenu}
                onChange={(e) => {
                  onOpenSearchMenu();
                  onSearchChange(e.target.value);
                }}
                aria-label="Search campus buildings, codes, or aliases"
                placeholder="Search campus..."
                className="h-11 md:h-9 w-full rounded-xl border border-[#e3e6eb] bg-white/92 pl-8 pr-8 text-xs text-slate-800 placeholder-slate-400 shadow-sm backdrop-blur-md outline-none transition focus:border-[#0f4a7e] focus:bg-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-[#e3e6eb] bg-white/92 px-3 h-11 md:h-9 shadow-sm backdrop-blur-md">
              <MapIcon className="h-3.5 w-3.5 text-[#d71a2b]" />
              <span className="text-xs font-semibold text-[#0f1722]">2D GIS Editor</span>
              <button
                type="button"
                onClick={() => onChangeWorkspaceMode('3d')}
                className="ml-2 min-h-[36px] md:min-h-[28px] rounded-lg bg-[#0f4a7e] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#0d3e6a] cursor-pointer"
              >
                Back to 3D
              </button>
            </div>
          )}

          {/* Orbit / Walk / Drive Primary Switcher */}
          {workspaceMode === '3d' && (
            <div
              role="group"
              aria-label="Navigation mode"
              className="flex shrink-0 items-center rounded-xl border border-[#e3e6eb] bg-white/92 p-0.5 text-[11px] font-medium shadow-sm backdrop-blur-md"
            >
              {(
                [
                  ['orbit', 'Orbit', Globe],
                  ['walk', 'Walk', Footprints],
                  ['drive', 'Drive', Car],
                ] as const
              ).map(([m, lbl, Icon]) => {
                const active = exploreMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChangeExploreMode(m)}
                    aria-label={`${lbl} mode`}
                    aria-pressed={active}
                    title={`${lbl} mode`}
                    className={`flex h-11 min-w-[44px] md:h-8 md:min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 transition cursor-pointer ${
                      active
                        ? 'bg-[#0f4a7e] text-white'
                        : 'text-[#0f1722] hover:bg-[#e8f0f8] hover:text-[#0f4a7e]'
                    }`}
                  >
                    <Icon className="h-4 w-4 md:h-3.5 md:w-3.5" />
                    <span className="hidden sm:inline">{lbl}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Primary Right: Camera Controls (md+) + Single Settings Button */}
        <div ref={menuRef} className="pointer-events-auto relative flex shrink-0 items-center gap-1.5">
          {workspaceMode === '3d' && (
            <div className="hidden md:flex items-center">{cameraControls}</div>
          )}

          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-label="Open view, layers, and settings menu"
            aria-expanded={settingsOpen}
            aria-haspopup="menu"
            className={`flex h-11 min-w-[44px] md:h-9 md:min-w-0 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium shadow-sm backdrop-blur-md transition cursor-pointer ${
              settingsOpen
                ? 'border-[#0f4a7e] bg-[#0f4a7e] text-white'
                : 'border-[#e3e6eb] bg-white/92 text-[#0f1722] hover:bg-white'
            }`}
          >
            <Settings className="h-4 w-4 md:h-3.5 md:w-3.5" />
            <span className="hidden sm:inline">Settings</span>
          </button>

          {/* Unified Secondary Settings Menu (Consistent across all viewports) */}
          {settingsOpen && (
            <div
              role="menu"
              aria-label="Campus view and layer settings"
              className="campus-scroll absolute right-0 top-full mt-2 w-[min(92vw,320px)] max-h-[78dvh] overflow-y-auto rounded-2xl border border-[#e3e6eb] bg-white/96 p-3 shadow-xl backdrop-blur-md space-y-3"
            >
              {/* Mobile Camera Controls (shown on < md) */}
              {workspaceMode === '3d' && cameraControls && (
                <div className="md:hidden border-b border-slate-200/70 pb-2.5">
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Camera & View
                  </p>
                  {cameraControls}
                </div>
              )}

              {/* Construction / Map Layers */}
              {workspaceMode === '3d' && (
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Campus Layer Filter
                  </p>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
                    {(
                      [
                        ['all', 'All'],
                        ['existing', 'Existing'],
                        ['construction', 'Construction'],
                      ] as const
                    ).map(([m, lbl]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onChangeMapMode(m)}
                        aria-pressed={mapMode === m}
                        className={`min-h-[36px] rounded-lg px-2 py-1 text-[11px] font-medium transition cursor-pointer ${
                          mapMode === m
                            ? 'bg-[#0f4a7e] text-white shadow-xs'
                            : 'text-slate-700 hover:bg-white/70'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Rendering & Visual Options */}
              {workspaceMode === '3d' && (
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Display & Rendering
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={onToggleLighting}
                      className="flex min-h-[40px] items-center gap-2 rounded-xl border border-[#e3e6eb] bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {lightingMode === 'day' ? (
                        <Sun className="h-3.5 w-3.5 text-amber-500" />
                      ) : (
                        <Moon className="h-3.5 w-3.5 text-[#1f74bf]" />
                      )}
                      <span>{lightingMode === 'day' ? 'Daylight' : 'Night UI'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleLabels}
                      className={`flex min-h-[40px] items-center gap-2 rounded-xl border px-2.5 py-1.5 font-medium cursor-pointer ${
                        showLabels
                          ? 'border-[#0f4a7e]/40 bg-[#e8f0f8] text-[#0f4a7e]'
                          : 'border-[#e3e6eb] bg-white text-slate-600'
                      }`}
                    >
                      <Tag className="h-3.5 w-3.5" />
                      <span>Labels: {showLabels ? 'On' : 'Off'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleShadows}
                      className={`flex min-h-[40px] items-center gap-2 rounded-xl border px-2.5 py-1.5 font-medium cursor-pointer ${
                        shadowsEnabled
                          ? 'border-[#0f4a7e]/40 bg-[#e8f0f8] text-[#0f4a7e]'
                          : 'border-[#e3e6eb] bg-white text-slate-600'
                      }`}
                    >
                      <SunDim className="h-3.5 w-3.5" />
                      <span>Shadows: {shadowsEnabled ? 'On' : 'Off'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleQuality}
                      className="flex min-h-[40px] items-center gap-2 rounded-xl border border-[#e3e6eb] bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                      <span>Quality: {qualityPreset === 'high' ? 'High' : 'Standard'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleGlbModels}
                      className={`flex min-h-[40px] items-center gap-2 rounded-xl border px-2.5 py-1.5 font-medium cursor-pointer ${
                        useGlbModels
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-[#e3e6eb] bg-white text-slate-700'
                      }`}
                    >
                      <Box className="h-3.5 w-3.5" />
                      <span>{useGlbModels ? 'Blender GLB' : 'Massing'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleFullscreen}
                      className="flex min-h-[40px] items-center gap-2 rounded-xl border border-[#e3e6eb] bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {isFullscreen ? (
                        <Minimize2 className="h-3.5 w-3.5" />
                      ) : (
                        <Maximize2 className="h-3.5 w-3.5" />
                      )}
                      <span>{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Workspace & Provenance */}
              <div className="flex items-center gap-1.5 border-t border-slate-200/70 pt-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onChangeWorkspaceMode(workspaceMode === '3d' ? 'gis' : '3d');
                    setSettingsOpen(false);
                  }}
                  className="flex flex-1 min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#e3e6eb] bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
                >
                  <MapIcon className="h-3.5 w-3.5 text-[#d71a2b]" />
                  <span>{workspaceMode === '3d' ? '2D GIS Editor' : '3D Campus'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    setCreditsOpen(true);
                  }}
                  className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#e3e6eb] bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <Info className="h-3.5 w-3.5" />
                  <span>Credits</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </header>
      <CreditsModal isOpen={creditsOpen} onClose={() => setCreditsOpen(false)} />
    </>
  );
}
