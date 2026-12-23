import { Car, Globe, Info, Search, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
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
  cameraControls,
}: TopBarProps) {
  const [creditsOpen, setCreditsOpen] = useState(false);

  return (
    <>
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
        {/* Left: Workspace, Map Mode & Search */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-[#e3e6eb] bg-white/90 p-0.5 text-[11px] font-medium shadow-sm backdrop-blur-md">
            <button
              type="button"
              onClick={() => onChangeWorkspaceMode('3d')}
              className={`whitespace-nowrap rounded-lg px-2.5 py-1 transition cursor-pointer ${
                workspaceMode === '3d'
                  ? 'bg-[#d71a2b] text-white'
                  : 'text-[#0f1722] hover:bg-[#fdecee] hover:text-[#c21628]'
              }`}
            >
              3D Campus
            </button>
            <button
              type="button"
              onClick={() => onChangeWorkspaceMode('gis')}
              className={`whitespace-nowrap rounded-lg px-2.5 py-1 transition cursor-pointer ${
                workspaceMode === 'gis'
                  ? 'bg-[#d71a2b] text-white'
                  : 'text-[#0f1722] hover:bg-[#fdecee] hover:text-[#c21628]'
              }`}
            >
              2D GIS Review
            </button>
          </div>

          {workspaceMode === '3d' && (
            <div className="flex items-center rounded-xl border border-[#e3e6eb] bg-white/90 p-0.5 text-[11px] font-medium shadow-sm backdrop-blur-md">
              {(
                [
                  ['orbit', 'Orbit', Globe],
                  ['drive', 'Drive', Car],
                ] as const
              ).map(([m, lbl, Icon]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onChangeExploreMode(m)}
                  className={`flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 transition cursor-pointer ${
                    exploreMode === m
                      ? 'bg-[#0f4a7e] text-white'
                      : 'text-[#0f1722] hover:bg-[#e8f0f8] hover:text-[#0f4a7e]'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span>{lbl}</span>
                </button>
              ))}
            </div>
          )}

          {workspaceMode === '3d' && (
            <div className="hidden items-center rounded-xl border border-[#e3e6eb] bg-white/90 p-0.5 text-[11px] font-medium shadow-sm backdrop-blur-md xl:flex">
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
                  className={`whitespace-nowrap rounded-lg px-2 py-1 transition cursor-pointer ${
                    mapMode === m
                      ? 'bg-[#0f4a7e] text-white'
                      : 'text-[#0f1722] hover:bg-[#e8f0f8] hover:text-[#0f4a7e]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}

          <div className="relative w-48 sm:w-56 lg:w-64">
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
              placeholder="Search buildings, codes, routes..."
              className="h-8 w-full rounded-xl border border-slate-200/80 bg-white/85 pl-8 pr-7 text-xs text-slate-800 placeholder-slate-400 shadow-sm backdrop-blur-md outline-none transition focus:border-slate-400 focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Right: Camera Controls + Model Mode + Credits */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          {workspaceMode === '3d' && cameraControls}

          <button
            type="button"
            onClick={onToggleGlbModels}
            title="Switch between Blender detailed GLB meshes and clean architectural massing"
            className={`hidden h-8 whitespace-nowrap items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-medium shadow-sm backdrop-blur-md transition sm:flex cursor-pointer ${
              useGlbModels
                ? 'border-emerald-200/90 bg-white/85 text-emerald-800 hover:bg-white'
                : 'border-slate-200/80 bg-white/85 text-slate-600 hover:bg-white'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                useGlbModels ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            {useGlbModels ? 'Blender GLB' : 'Massing View'}
          </button>

          <button
            type="button"
            onClick={() => setCreditsOpen(true)}
            title="Data Sources & Credits"
            className="hidden h-8 items-center gap-1 rounded-xl border border-slate-200/80 bg-white/85 px-2.5 text-[11px] font-medium text-slate-600 shadow-sm backdrop-blur-md transition hover:bg-white hover:text-slate-900 sm:flex cursor-pointer"
          >
            <Info className="h-3.5 w-3.5" />
            <span>Credits</span>
          </button>
        </div>
      </header>
      <CreditsModal isOpen={creditsOpen} onClose={() => setCreditsOpen(false)} />
    </>
  );
}
