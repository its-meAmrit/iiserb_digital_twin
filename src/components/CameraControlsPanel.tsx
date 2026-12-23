import {
  Compass,
  Eye,
  Layers,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react';
import type { CameraViewMode } from '../types/campus';

interface CameraControlsPanelProps {
  bearingDeg: number;
  viewMode: CameraViewMode;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  onAlignNorth: () => void;
  onViewModeChange: (mode: CameraViewMode) => void;
}

export function CameraControlsPanel({
  bearingDeg,
  viewMode,
  onZoomIn,
  onZoomOut,
  onReset,
  onAlignNorth,
  onViewModeChange,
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
        aria-label={`Align North (current bearing ${bearingDeg} degrees)`}
        title={`Align North (current bearing: ${bearingDeg}°)`}
        className="flex min-h-[44px] md:min-h-0 md:h-9 items-center gap-1 rounded-xl border border-[#e3e6eb] bg-white/92 px-2.5 shadow-sm backdrop-blur-md transition hover:bg-white cursor-pointer"
      >
        <div
          className="transition-transform duration-150"
          style={{ transform: `rotate(${-bearingDeg}deg)` }}
        >
          <Compass className="h-3.5 w-3.5 text-[#d71a2b]" />
        </div>
        <span className="font-mono-num text-[11px] font-semibold text-slate-700">N</span>
      </button>

      {/* Zoom & Reset */}
      <div className="flex items-center overflow-hidden rounded-xl border border-[#e3e6eb] bg-white/92 shadow-sm backdrop-blur-md">
        <button
          type="button"
          onClick={onZoomIn}
          aria-label="Zoom in"
          title="Zoom in"
          className="flex h-11 w-11 md:h-9 md:w-9 items-center justify-center border-r border-slate-200/70 text-slate-700 transition hover:bg-slate-100/80 cursor-pointer"
        >
          <Plus className="h-4 w-4 md:h-3.5 md:w-3.5" />
        </button>
        <button
          type="button"
          onClick={onZoomOut}
          aria-label="Zoom out"
          title="Zoom out"
          className="flex h-11 w-11 md:h-9 md:w-9 items-center justify-center border-r border-slate-200/70 text-slate-700 transition hover:bg-slate-100/80 cursor-pointer"
        >
          <Minus className="h-4 w-4 md:h-3.5 md:w-3.5" />
        </button>
        <button
          type="button"
          onClick={onReset}
          aria-label="Reset camera view"
          title="Reset camera view (R)"
          className="flex h-11 w-11 md:h-9 md:w-9 items-center justify-center text-slate-700 transition hover:bg-slate-100/80 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4 md:h-3.5 md:w-3.5" />
        </button>
      </div>

      {/* View Mode Switcher */}
      <div className="flex items-center overflow-hidden rounded-xl border border-[#e3e6eb] bg-white/92 p-0.5 shadow-sm backdrop-blur-md">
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
              aria-label={item.title}
              aria-pressed={active}
              title={item.title}
              className={`flex h-10 md:h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-medium transition cursor-pointer ${
                active
                  ? 'bg-[#0f4a7e] text-white'
                  : 'text-[#0f1722] hover:bg-[#e8f0f8] hover:text-[#0f4a7e]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 md:h-3 md:w-3" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
