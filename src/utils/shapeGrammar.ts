import type { BuildingCategory, CampusBuildingData } from '../types/campus';

export interface ShapeGrammarSpec {
  plinthHeight: number;
  parapetHeight: number;
  floors: number;
  floorBandHeights: number[];
  hasRoofCore: boolean;
  roofCoreDims: [number, number, number]; // [width, height, depth]
  materialKind: 'brick' | 'concrete';
}

const BRICK_CATEGORIES = new Set<BuildingCategory>(['academic', 'hostel']);

/**
 * Deterministic architectural shape grammar (Plinth -> Floor Rhythm -> Parapet -> Roof Core)
 * derived from verified GIS footprint & height/level metadata.
 */
export function deriveBuildingGrammar(building: CampusBuildingData): ShapeGrammarSpec {
  const h = Math.max(3.0, building.heightMeters);
  const plinthHeight = h >= 6.0 ? 0.55 : 0.35;
  const parapetHeight = h >= 6.0 ? 0.5 : 0.3;
  const bodyTop = Math.max(2.5, h - parapetHeight);

  const floors =
    building.levels && building.levels > 0
      ? building.levels
      : Math.max(1, Math.round((bodyTop - plinthHeight) / 3.3));

  const floorBandHeights: number[] = [];
  if (floors > 1) {
    const span = bodyTop - plinthHeight;
    for (let i = 1; i < floors; i++) {
      floorBandHeights.push(plinthHeight + (span * i) / floors);
    }
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of building.footprintLocalRel) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const spanX = Number.isFinite(minX) ? Math.max(4, maxX - minX) : 12;
  const spanY = Number.isFinite(minY) ? Math.max(4, maxY - minY) : 12;

  const hasRoofCore =
    h >= 8.0 &&
    building.areaM2 >= 260 &&
    building.verificationStatus !== 'unresolved' &&
    building.status !== 'under_construction';

  const roofCoreDims: [number, number, number] = [
    Math.min(6.0, spanX * 0.22),
    1.6,
    Math.min(5.0, spanY * 0.22),
  ];

  return {
    plinthHeight,
    parapetHeight,
    floors,
    floorBandHeights,
    hasRoofCore,
    roofCoreDims,
    materialKind: BRICK_CATEGORIES.has(building.category) ? 'brick' : 'concrete',
  };
}
