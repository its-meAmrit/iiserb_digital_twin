import { useMemo } from 'react';
import { Html } from '@react-three/drei';
import { CATEGORY_META } from '../data/campusConstants';
import type { CampusBuildingData } from '../types/campus';

interface CampusLabelsProps {
  buildings: CampusBuildingData[];
  selectedId: string | null;
  hoveredId: string | null;
  visibleIds: Set<string>;
  showLabels: boolean;
  showAllLabels: boolean;
  onSelect: (b: CampusBuildingData) => void;
}

export function CampusLabels({
  buildings,
  selectedId,
  hoveredId,
  visibleIds,
  showLabels,
  showAllLabels,
  onSelect,
}: CampusLabelsProps) {
  // Keep a stable list of primary label anchors so Drei <Html> portals never unmount/remount on search/filter
  const primaryBuildings = useMemo(() => {
    const seenCodes = new Set<string>();
    const list: CampusBuildingData[] = [];
    for (const b of buildings) {
      if (b.officialCode) {
        if (seenCodes.has(b.officialCode)) continue;
        seenCodes.add(b.officialCode);
      }
      list.push(b);
    }
    return list;
  }, [buildings]);

  return (
    <group name="campus-labels">
      {primaryBuildings.map((b) => {
        const isSelected = b.id === selectedId;
        const isHovered = b.id === hoveredId;
        const isFocused = isSelected || isHovered;
        const isVisible =
          showLabels &&
          visibleIds.has(b.id) &&
          (isFocused || showAllLabels || b.isLandmark);

        const meta = CATEGORY_META[b.category];
        const yPos = b.threePosition[1] + b.heightMeters + (isSelected ? 7.5 : 4.5);

        return (
          <Html
            key={b.id}
            position={[b.threePosition[0], yPos, b.threePosition[2]]}
            center
            distanceFactor={260}
            zIndexRange={[10, 0]}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelect(b);
              }}
              style={{ display: isVisible ? 'flex' : 'none' }}
              className={`group items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium shadow-sm transition-all select-none cursor-pointer ${
                isSelected
                  ? 'border-amber-500 bg-slate-900 text-white scale-105 shadow-md'
                  : isHovered
                  ? 'border-sky-500 bg-white/95 text-slate-900 scale-105 shadow-md'
                  : 'border-slate-300/80 bg-white/85 text-slate-800 backdrop-blur-xs hover:bg-white'
              }`}
            >
              <span
                className="inline-block h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: meta.color }}
              />
              <span>{b.name}</span>
            </button>
          </Html>
        );
      })}
    </group>
  );
}
