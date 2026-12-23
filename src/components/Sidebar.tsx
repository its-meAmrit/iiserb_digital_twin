import { useMemo } from 'react';
import {
  Building2,
  CheckCircle2,
  ChevronLeft,
  Footprints,
  ListChecks,
  MapPinOff,
  Route,
  Search,
  X,
} from 'lucide-react';
import { CATEGORY_META, FILTERABLE_CATEGORIES } from '../data/campusConstants';
import type {
  BuildingCategory,
  CampusBuildingData,
  PlaceEntry,
  RouteResult,
} from '../types/campus';

export type SidebarTab = 'buildings' | 'directory' | 'route';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  activeCategories: Set<BuildingCategory>;
  onToggleCategory: (cat: BuildingCategory) => void;
  onSelectAllCategories: () => void;
  buildings: CampusBuildingData[];
  places: PlaceEntry[];
  selectedBuilding: CampusBuildingData | null;
  onSelectBuilding: (b: CampusBuildingData) => void;
  onFocusGroundPlace: (place: PlaceEntry) => void;
  routeStartId: string;
  routeEndId: string;
  onRouteStartChange: (id: string) => void;
  onRouteEndChange: (id: string) => void;
  onCalculateRoute: () => void;
  onClearRoute: () => void;
  activeRoute: RouteResult | null;
  routeError: string | null;
}

export function Sidebar({
  isOpen,
  onClose,
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  activeCategories,
  onToggleCategory,
  onSelectAllCategories,
  buildings,
  places,
  selectedBuilding,
  onSelectBuilding,
  onFocusGroundPlace,
  routeStartId,
  routeEndId,
  onRouteStartChange,
  onRouteEndChange,
  onCalculateRoute,
  onClearRoute,
  activeRoute,
  routeError,
}: SidebarProps) {
  const q = searchQuery.trim().toLowerCase();

  const filteredBuildings = useMemo(() => {
    return buildings
      .filter((b) => b.verificationStatus !== 'unresolved' && !b.name.startsWith('Unnamed Structure'))
      .filter((b) => activeCategories.has(b.category))
      .filter((b) => {
        if (!q) return true;
        return (
          b.name.toLowerCase().includes(q) ||
          (b.officialCode?.toLowerCase().includes(q) ?? false) ||
          (b.aliases?.toLowerCase().includes(q) ?? false) ||
          (b.osmName?.toLowerCase().includes(q) ?? false) ||
          b.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const ca = a.officialCode ?? 'ZZZ';
        const cb = b.officialCode ?? 'ZZZ';
        return ca.localeCompare(cb) || a.name.localeCompare(b.name);
      });
  }, [buildings, activeCategories, q]);

  const filteredPlaces = useMemo(() => {
    return places
      .filter((p) => activeCategories.has(p.category))
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.officialCategory.toLowerCase().includes(q)
        );
      });
  }, [places, activeCategories, q]);

  // Unique buildings sorted nicely for route dropdowns
  const routeOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: CampusBuildingData[] = [];
    const sorted = [...buildings]
      .filter((b) => b.verificationStatus !== 'unresolved' && !b.name.startsWith('Unnamed Structure'))
      .sort((a, b) =>
      (a.officialCode ?? 'ZZZ').localeCompare(b.officialCode ?? 'ZZZ') ||
      a.name.localeCompare(b.name)
    );
    for (const b of sorted) {
      const label = b.officialCode ? `${b.officialCode} · ${b.name}` : b.name;
      if (seen.has(label)) continue;
      seen.add(label);
      list.push(b);
    }
    return list;
  }, [buildings]);

  if (!isOpen) return null;

  return (
    <aside
      aria-label="Campus explorer sidebar"
      className="fixed bottom-2.5 left-2.5 right-2.5 top-14 z-20 flex flex-col overflow-hidden rounded-2xl border border-slate-200/85 bg-white/88 shadow-lg backdrop-blur-md sm:bottom-11 sm:left-4 sm:right-auto sm:top-16 sm:w-[330px]"
    >
      {/* Tabs + Mobile collapse */}
      <div className="flex items-center justify-between border-b border-slate-200/70 px-2.5 pt-2.5 pb-2">
        <div className="flex flex-1 gap-1 rounded-xl bg-slate-100/80 p-1">
          {(
            [
              { id: 'buildings', label: 'Buildings', icon: Building2 },
              { id: 'directory', label: 'Directory', icon: ListChecks },
              { id: 'route', label: 'Walk', icon: Route },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTabChange(t.id)}
                className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Collapse sidebar"
          className="ml-1.5 rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      {/* Mobile/Drawer Search Input */}
      <div className="border-b border-slate-200/60 px-3 py-2 md:hidden">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search buildings, codes, hostels..."
            className="w-full rounded-xl border border-slate-200 bg-white/80 py-1.5 pl-8 pr-7 text-xs text-slate-800 placeholder-slate-400 outline-none focus:border-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Pills (shown on Buildings & Directory tabs) */}
      {activeTab !== 'route' && (
        <div className="border-b border-slate-200/60 px-3 py-2">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Categories
            </span>
            {activeCategories.size < FILTERABLE_CATEGORIES.length && (
              <button
                type="button"
                onClick={onSelectAllCategories}
                className="text-[10px] font-medium text-sky-700 hover:underline cursor-pointer"
              >
                Show all
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            {FILTERABLE_CATEGORIES.map((cat) => {
              const meta = CATEGORY_META[cat];
              const active = activeCategories.has(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onToggleCategory(cat)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition cursor-pointer ${
                    active
                      ? 'border-slate-300/90 bg-white text-slate-800 shadow-2xs'
                      : 'border-transparent bg-slate-100/70 text-slate-400 hover:text-slate-600'
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: active ? meta.color : '#cbd5e1' }}
                  />
                  {meta.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Scrollable Content */}
      <div className="campus-scroll flex-1 overflow-y-auto px-2.5 py-2">
        {activeTab === 'buildings' && (
          <div className="space-y-1">
            <div className="px-1 pb-1 text-[10px] font-medium text-slate-400">
              {filteredBuildings.length} of {buildings.length} 3D buildings
            </div>
            {filteredBuildings.map((b) => {
              const meta = CATEGORY_META[b.category];
              const isSelected = selectedBuilding?.id === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectBuilding(b)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'hover:bg-slate-100/80 text-slate-800'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: meta.color }}
                      />
                      {b.officialCode && (
                        <span
                          className={`font-mono-num text-[10px] ${
                            isSelected ? 'text-amber-300' : 'text-slate-500'
                          }`}
                        >
                          {b.officialCode}
                        </span>
                      )}
                      <span className="truncate text-xs font-medium">{b.name}</span>
                    </div>
                    <p
                      className={`mt-0.5 truncate pl-3.5 text-[10px] ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {meta.shortLabel} · {b.heightMeters.toFixed(1)}m · {Math.round(b.areaM2)} m²
                    </p>
                  </div>
                </button>
              );
            })}
            {filteredBuildings.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-400">
                No matching campus buildings.
              </div>
            )}
          </div>
        )}

        {activeTab === 'directory' && (
          <div className="space-y-1">
            <div className="px-1 pb-1 text-[10px] font-medium text-slate-400">
              Official IISERB Campus Layout ({filteredPlaces.length} entries)
            </div>
            {filteredPlaces.map((p) => {
              const meta = CATEGORY_META[p.category];
              const match = buildings.find((b) => b.officialCode === p.code);
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={!p.positionVerified}
                  onClick={() => {
                    if (match) onSelectBuilding(match);
                    else if (p.positionVerified) onFocusGroundPlace(p);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition ${
                    p.positionVerified
                      ? 'hover:bg-slate-100/80 text-slate-800 cursor-pointer'
                      : 'opacity-55 cursor-not-allowed text-slate-500'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: meta.color }}
                      />
                      <span className="font-mono-num text-[10px] font-semibold text-slate-500">
                        {p.code}
                      </span>
                      <span className="truncate text-xs font-medium">{p.name}</span>
                    </div>
                    <p className="mt-0.5 truncate pl-3.5 text-[10px] text-slate-400">
                      {p.officialCategory}
                    </p>
                  </div>
                  {p.positionVerified ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <MapPinOff
                      className="h-3.5 w-3.5 shrink-0 text-slate-400"
                      aria-label="Position unverified in OSM"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {activeTab === 'route' && (
          <div className="space-y-3 p-1">
            <div className="rounded-xl bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-600">
              Shortest-path pedestrian routing over verified OpenStreetMap roads and footpaths.
              Routes never cut straight across buildings.
            </div>

            <div className="space-y-2">
              <label className="block">
                <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  From
                </span>
                <select
                  value={routeStartId}
                  onChange={(e) => onRouteStartChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-slate-400"
                >
                  <option value="">Select origin building...</option>
                  {routeOptions.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.officialCode ? `${b.officialCode} · ${b.name}` : b.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  To
                </span>
                <select
                  value={routeEndId}
                  onChange={(e) => onRouteEndChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-slate-400"
                >
                  <option value="">Select destination building...</option>
                  {routeOptions.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.officialCode ? `${b.officialCode} · ${b.name}` : b.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onCalculateRoute}
                disabled={!routeStartId || !routeEndId}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                <Footprints className="h-3.5 w-3.5" />
                Find Walk Route
              </button>
              {activeRoute && (
                <button
                  type="button"
                  onClick={onClearRoute}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {routeError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {routeError}
              </div>
            )}

            {activeRoute && (
              <div className="rounded-xl border border-sky-200/80 bg-sky-50/70 p-3">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                  <span>Walking Route Active</span>
                  <span className="font-mono-num text-sky-700">
                    {activeRoute.distanceMeters} m · ~{activeRoute.estimatedWalkMinutes} min
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-600">
                  {activeRoute.fromLabel} → {activeRoute.toLabel}
                </p>
                <p className="mt-0.5 text-[10px] text-slate-400">
                  {activeRoute.segmentsCount} footpath/road segments
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
