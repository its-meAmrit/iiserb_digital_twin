export type BuildingCategory =
  | 'academic'
  | 'hostel'
  | 'amenity'
  | 'sports'
  | 'residential'
  | 'service'
  | 'other';

export interface CategoryMeta {
  id: BuildingCategory;
  label: string;
  shortLabel: string;
  color: string;
  accentColor: string;
  badgeBg: string;
  badgeText: string;
  description: string;
}

export interface CampusBuildingData {
  id: string;
  osmId: string;
  officialCode: string | null;
  name: string;
  osmName?: string | null;
  aliases?: string | null;
  sourceUrls?: string[];
  category: BuildingCategory;
  officialCategory?: string | null;
  centroidWGS84: [number, number];
  centroidLocal: [number, number];
  threePosition: [number, number, number];
  baseElevationMeters: number;
  absoluteElevationMeters: number;
  heightMeters: number;
  levels?: number | null;
  heightSource: 'recorded' | 'osm_levels' | 'architectural_estimate' | 'default_estimated';
  isEstimated: boolean;
  heightNote: string;
  style: string;
  roofStyle: string;
  isLandmark: boolean;
  areaM2: number;
  footprintLocalRel: [number, number][];
  holesLocalRel: [number, number][][];
  footprintLocalAbs: [number, number][];
  modelUrl: string;
  notes?: string | null;
  subItems?: string[] | null;
  osmTags: Record<string, unknown>;
  positionVerified: boolean;
  status?: 'existing' | 'under_construction' | 'proposed' | 'uncertain';
  verificationStatus?: 'verified' | 'needs_review' | 'unresolved';
  positionConfidence?: string;
  identityConfidence?: string;
  geometryConfidence?: string;
  sourceName?: string;
  nearestWalkNodeId?: string;
  entranceThree?: [number, number, number];
  entranceDistanceMeters?: number;
}

export interface CampusBuildingsDataset {
  campusOrigin: {
    lat: number;
    lon: number;
    elevationMeters: number;
  };
  coordinateConvention: {
    localMetric: string;
    threeJs: string;
  };
  count: number;
  buildings: CampusBuildingData[];
}

export interface CampusRoadData {
  osmId: string;
  highway: string;
  name?: string | null;
  widthMeters: number;
  isWalkable: boolean;
  pointsLocal: [number, number, number][];
}

export interface CampusGroundData {
  osmId: string;
  officialCode?: string | null;
  name?: string | null;
  kind: 'water' | 'wetland' | 'sports' | 'meadow' | 'residential_zone';
  sport?: string | null;
  leisure?: string | null;
  landuse?: string | null;
  centroidLocal: [number, number];
  baseElevationMeters: number;
  footprintLocal: [number, number][];
}

export interface CampusEnvironmentDataset {
  campusOrigin: {
    lat: number;
    lon: number;
    elevationMeters: number;
  };
  terrain: {
    source: string;
    rows: number;
    cols: number;
    gridLocal: [number, number, number][][];
  };
  roads: CampusRoadData[];
  grounds: CampusGroundData[];
}

export interface WalkGraphNode {
  id: string;
  local: [number, number, number];
  three: [number, number, number];
}

export interface WalkGraphEdge {
  from: string;
  to: string;
  distanceMeters: number;
  highway: string;
}

export interface WalkGraphDataset {
  nodeCount: number;
  edgeCount: number;
  nodes: Record<string, WalkGraphNode>;
  edges: WalkGraphEdge[];
}

export interface PlaceEntry {
  id: string;
  code: string;
  name: string;
  category: BuildingCategory;
  officialCategory: string;
  position: [number, number] | null;
  positionVerified: boolean;
  osmFeatureId: string | null;
  osmFeatureIds?: string[];
  localMetric?: [number, number];
  notes?: string;
  subItems?: string[];
}

export interface PlacesRegistry {
  campus: {
    name: string;
    shortName: string;
    approximateCenter: [number, number];
    referencePdf: string;
    note: string;
  };
  places: PlaceEntry[];
}

export interface RouteResult {
  fromId: string;
  fromLabel: string;
  toId: string;
  toLabel: string;
  pointsThree: [number, number, number][];
  distanceMeters: number;
  estimatedWalkMinutes: number;
  segmentsCount: number;
}

export type CameraViewMode = 'isometric' | 'topdown' | 'cinematic';
