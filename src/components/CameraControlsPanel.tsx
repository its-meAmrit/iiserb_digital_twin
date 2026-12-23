import {
  Compass,
  Eye,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
  SunDim,
  Tag,
} from 'lucide-react';
import type { CameraViewMode } from '../types/campus';

interface CameraControlsPanelProps {
  bearingDeg: number;
  viewMode: CameraViewMode;
  showLabels: boolean;
  lightingMode: 'day' | 'evening';
  shadowsEnabled: boolean;
  qualityPreset: 'standard' | 'high';
  isFullscreen: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  onAlignNorth: () => void;
  onViewModeChange: (mode: CameraViewMode) => void;
  onToggleLabels: () => void;
  onToggleLighting: () => void;
  onToggleShadows: () => void;
  onToggleQuality: () => void;
  onToggleFullscreen: () => void;
}

export function CameraControlsPanel({
  bearingDeg,
  viewMode,
  showLabels,
  lightingMode,
  shadowsEnabled,
  qualityPreset,
  isFullscreen,
  onZoomIn,
  onZoomOut,
  onReset,
  onAlignNorth,
  onViewModeChange,
  onToggleLabels,
  onToggleLighting,
  onToggleShadows,
  onToggleQuality,
  onToggleFullscreen,
}: CameraControlsPanelProps) {
  return (
    <div
      aria-label="Camera and view controls"
      className="flex flex-wrap items-center gap-1.5"
    >
      {/* Compass & North Alignment */}
      <button
        type="button"
        onClick={onAlignNorth}
        title={`Align North (current bearing: ${bearingDeg}°)`}
        className="flex h-8 items-center gap-1 rounded-xl border border-slate-200/80 bg-white/85 px-2 shadow-sm backdrop-blur-md transition hover:bg-white cursor-pointer"
      >
        <div
          className="transition-transform duration-150"
          style={{ transform: `rotate(${-bearingDeg}deg)` }}
        >
          <Compass className="h-3.5 w-3.5 text-rose-600" />
        </div>
        <span className="font-mono-num text-[10px] font-semibold text-slate-600">N</span>
      </button>

      {/* Zoom & Reset */}
      <div className="flex items-center overflow-hidden rounded-xl border border-slate-200/80 bg-white/85 shadow-sm backdrop-blur-md">
        <button
          type="button"
          onClick={onZoomIn}
          title="Zoom in"
          className="flex h-8 w-8 items-center justify-center border-r border-slate-200/60 text-slate-700 transition hover:bg-slate-100/80 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onZoomOut}
          title="Zoom out"
          className="flex h-8 w-8 items-center justify-center border-r border-slate-200/60 text-slate-700 transition hover:bg-slate-100/80 cursor-pointer"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onReset}
          title="Reset camera view (R)"
          className="flex h-8 w-8 items-center justify-center text-slate-700 transition hover:bg-slate-100/80 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* View Mode Switcher */}
      <div className="flex items-center overflow-hidden rounded-xl border border-slate-200/80 bg-white/85 p-0.5 shadow-sm backdrop-blur-md">
        {(
          [
            { id: 'isometric', label: 'Iso', icon: Layers, title: 'Isometric 3D perspective' },
            { id: 'topdown', label: 'Top', icon: Eye, title: 'Top-down map view' },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = viewMode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onViewModeChange(item.id)}
              title={item.title}
              className={`flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium transition cursor-pointer ${
                active
                  ? 'bg-[#0f4a7e] text-white'
                  : 'text-[#0f1722] hover:bg-[#e8f0f8] hover:text-[#0f4a7e]'
              }`}
            >
              <Icon className="h-3 w-3" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Labels + Visual Settings */}
      <div className="flex items-center overflow-hidden rounded-xl border border-slate-200/80 bg-white/85 shadow-sm backdrop-blur-md">
        <button
          type="button"
          onClick={onToggleLabels}
          title={showLabels ? 'Hide 3D landmark labels (L)' : 'Show 3D landmark labels (L)'}
          className={`flex h-8 w-8 items-center justify-center border-r border-slate-200/60 transition cursor-pointer ${
            showLabels
              ? 'bg-[#d71a2b] text-white'
              : 'text-[#0f1722] hover:bg-[#fdecee] hover:text-[#c21628]'
          }`}
        >
          <Tag className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleLighting}
          title={lightingMode === 'day' ? 'Switch to evening lighting' : 'Switch to daytime lighting'}
          className="flex h-8 w-8 items-center justify-center border-r border-slate-200/60 text-slate-700 transition hover:bg-slate-100/80 cursor-pointer"
        >
          {lightingMode === 'day' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5 text-amber-500" />}
        </button>
        <button
          type="button"
          onClick={onToggleShadows}
          title={shadowsEnabled ? 'Disable shadows' : 'Enable shadows'}
          className={`flex h-8 w-8 items-center justify-center border-r border-slate-200/60 transition cursor-pointer ${
            shadowsEnabled ? 'text-slate-800 hover:bg-slate-100/80' : 'text-slate-400 hover:bg-slate-100/80'
          }`}
        >
          <SunDim className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleQuality}
          title={`Render quality: ${qualityPreset}`}
          className="flex h-8 items-center gap-0.5 border-r border-slate-200/60 px-2 text-[10px] font-semibold uppercase text-slate-700 transition hover:bg-slate-100/80 cursor-pointer"
        >
          <Sparkles className="h-3 w-3" />
          <span>{qualityPreset === 'high' ? 'HI' : 'STD'}</span>
        </button>
        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)'}
          className="flex h-8 w-8 items-center justify-center text-slate-700 transition hover:bg-slate-100/80 cursor-pointer"
        >
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );
}
