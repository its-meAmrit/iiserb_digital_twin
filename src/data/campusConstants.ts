import type { BuildingCategory, CategoryMeta } from '../types/campus';

export const IISERB_ORIGIN = {
  lat: 23.28814,
  lon: 77.27447,
};

// Restrained architectural visualization palette inspired by IISER Bhopal's exposed brick,
// warm limestone, slate roofs, and Madhya Pradesh landscape greens.
export const CATEGORY_META: Record<BuildingCategory, CategoryMeta> = {
  academic: {
    id: 'academic',
    label: 'Academic & Research',
    shortLabel: 'Academic',
    color: '#A6543E', // Exposed terracotta brick
    accentColor: '#3B5978',
    badgeBg: 'rgba(166, 84, 62, 0.12)',
    badgeText: '#8A3E2A',
    description: 'Academic blocks (Infinity–Ensemble), Central Library (Lumen), LHC & research facilities',
  },
  hostel: {
    id: 'hostel',
    label: 'Hostels & Dining',
    shortLabel: 'Hostels',
    color: '#C27454', // Warm sandstone/terracotta
    accentColor: '#7A4230',
    badgeBg: 'rgba(194, 116, 84, 0.14)',
    badgeText: '#8C482E',
    description: 'Student hostels (Hawk–Sky Lark) and student dining messes',
  },
  amenity: {
    id: 'amenity',
    label: 'Campus Amenities',
    shortLabel: 'Amenities',
    color: '#467461', // Architectural sage
    accentColor: '#2E5244',
    badgeBg: 'rgba(70, 116, 97, 0.13)',
    badgeText: '#2E5746',
    description: 'Shopping Centre, Health Centre, Visitors’ Hostel, cafes, and community spaces',
  },
  sports: {
    id: 'sports',
    label: 'Sports & Recreation',
    shortLabel: 'Sports',
    color: '#B8893D', // Ochre clay/pavilion
    accentColor: '#856022',
    badgeBg: 'rgba(184, 137, 61, 0.15)',
    badgeText: '#7D5A1C',
    description: 'Cricket ground, athletic track, sports complex, courts, and open stage',
  },
  residential: {
    id: 'residential',
    label: 'Faculty & Staff Housing',
    shortLabel: 'Residential',
    color: '#8E8479', // Warm limestone
    accentColor: '#615950',
    badgeBg: 'rgba(142, 132, 121, 0.16)',
    badgeText: '#575049',
    description: 'Apartment towers, duplex houses, and Director’s residence',
  },
  service: {
    id: 'service',
    label: 'Services & Utilities',
    shortLabel: 'Services',
    color: '#64748B', // Architectural slate
    accentColor: '#475569',
    badgeBg: 'rgba(100, 116, 139, 0.14)',
    badgeText: '#475569',
    description: 'Electrical substations, water tanks, Works Dept., and Main Gate security',
  },
  other: {
    id: 'other',
    label: 'Other Structures',
    shortLabel: 'Other',
    color: '#94A3B8',
    accentColor: '#64748B',
    badgeBg: 'rgba(148, 163, 184, 0.18)',
    badgeText: '#475569',
    description: 'Auxiliary campus structures in OpenStreetMap',
  },
};

export const FILTERABLE_CATEGORIES: BuildingCategory[] = [
  'academic',
  'hostel',
  'amenity',
  'sports',
  'residential',
  'service',
  'other',
];

export const INITIAL_CAMERA_POSITION: [number, number, number] = [-740, 580, 760];
export const INITIAL_CAMERA_TARGET: [number, number, number] = [-80, 8, -20];
