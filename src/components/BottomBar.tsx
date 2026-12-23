export function BottomBar({ hidden = false }: { hidden?: boolean }) {
  if (hidden) return null;
  return (
    <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-center justify-end gap-2 px-3 py-2 sm:px-4">
      <div className="pointer-events-auto ml-auto hidden items-center gap-2 rounded-full border border-[#e3e6eb] bg-white/88 px-3 py-1 text-[11px] text-slate-600 shadow-xs backdrop-blur-md md:flex">
        <span>Drag: Orbit</span>
        <span className="text-slate-300">·</span>
        <span>Right-drag: Pan</span>
        <span className="text-slate-300">·</span>
        <span>Scroll: Zoom</span>
        <span className="text-slate-300">·</span>
        <span>Click building: Inspect</span>
      </div>
    </footer>
  );
}
