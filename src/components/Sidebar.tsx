import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Building2,
  CheckCircle2,
  ChevronLeft,
  Footprints,
  ListChecks,
  MapPin,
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

const SEARCH_SUGGESTIONS = [
  { label: 'LHC', query: 'Lecture Hall Complex' },
  { label: 'Library', query: 'Central Library' },
  { label: 'Infinity', query: 'Academic Building 01' },
  { label: 'Elements', query: 'Academic Building 02' },
  { label: "Visitors' Hostel", query: "Visitors' Hostel" },
  { label: 'Hostel 4', query: 'Brain Space' },
];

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
  onSwapRouteEndpoints: () => void;
  pickRouteRole: 'start' | 'end' | null;
  onRequestPickFromMap: (role: 'start' | 'end' | null) => void;
  onCalculateRoute: () => void;
  onClearRoute: () => void;
  activeRoute: RouteResult | null;
  routeError: string | null;
}

function formatBuildingLabel(b: CampusBuildingData): string {
  return b.officialCode ? `${b.officialCode} · ${b.name}` : b.name;
}

function matchesBuildingQuery(b: CampusBuildingData, q: string): boolean {
  if (!q) return true;
  return (
    b.name.toLowerCase().includes(q) ||
    (b.officialCode?.toLowerCase().includes(q) ?? false) ||
    (b.aliases?.toLowerCase().includes(q) ?? false) ||
    (b.osmName?.toLowerCase().includes(q) ?? false) ||
    b.category.toLowerCase().includes(q)
  );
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
  onSwapRouteEndpoints,
  pickRouteRole,
  onRequestPickFromMap,
  onCalculateRoute,
  onClearRoute,
  activeRoute,
  routeError,
}: SidebarProps) {
  const q = searchQuery.trim().toLowerCase();

  // Deduplicate multi-part buildings by officialCode (keeping largest footprint)
  const primaryBuildings = useMemo(() => {
    const byCode = new Map<string, CampusBuildingData>();
    const uncoded: CampusBuildingData[] = [];
    for (const b of buildings) {
      if (b.verificationStatus === 'unresolved' || b.name.startsWith('Unnamed Structure')) continue;
      if (!b.officialCode) {
        uncoded.push(b);
        continue;
      }
      const existing = byCode.get(b.officialCode);
      if (!existing || b.areaM2 > existing.areaM2) {
        byCode.set(b.officialCode, b);
      }
    }
    return [...byCode.values(), ...uncoded].sort((a, b) => {
      const ca = a.officialCode ?? 'ZZZ';
      const cb = b.officialCode ?? 'ZZZ';
      return ca.localeCompare(cb) || a.name.localeCompare(b.name);
    });
  }, [buildings]);

  const filteredBuildings = useMemo(() => {
    return primaryBuildings
      .filter((b) => activeCategories.has(b.category))
      .filter((b) => matchesBuildingQuery(b, q));
  }, [primaryBuildings, activeCategories, q]);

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

  // Searchable Origin / Destination state
  const [startQuery, setStartQuery] = useState('');
  const [endQuery, setEndQuery] = useState('');
  const [startFocused, setStartFocused] = useState(false);
  const [endFocused, setEndFocused] = useState(false);

  useEffect(() => {
    const b = buildings.find((item) => item.id === routeStartId);
    if (b) setStartQuery(formatBuildingLabel(b));
    else if (!routeStartId) setStartQuery('');
  }, [routeStartId, buildings]);

  useEffect(() => {
    const b = buildings.find((item) => item.id === routeEndId);
    if (b) setEndQuery(formatBuildingLabel(b));
    else if (!routeEndId) setEndQuery('');
  }, [routeEndId, buildings]);

  const startSuggestions = useMemo(() => {
    const sq = startQuery.trim().toLowerCase();
    return primaryBuildings
      .filter((b) => !sq || matchesBuildingQuery(b, sq) || formatBuildingLabel(b).toLowerCase().includes(sq))
      .slice(0, 8);
  }, [primaryBuildings, startQuery]);

  const endSuggestions = useMemo(() => {
    const eq = endQuery.trim().toLowerCase();
    return primaryBuildings
      .filter((b) => !eq || matchesBuildingQuery(b, eq) || formatBuildingLabel(b).toLowerCase().includes(eq))
      .slice(0, 8);
  }, [primaryBuildings, endQuery]);

  if (!isOpen) return null;

  return (
    <aside
      aria-label="Campus explorer sidebar"
      className="fixed bottom-2.5 left-2.5 right-2.5 top-[62px] z-20 flex flex-col overflow-hidden rounded-2xl border border-[#e3e6eb] bg-white/94 shadow-xl backdrop-blur-md sm:bottom-11 sm:left-4 sm:right-auto sm:top-16 sm:w-[340px]"
    >
      {/* Tabs + Collapse */}
      <div className="flex items-center justify-between border-b border-slate-200/70 px-2.5 pt-2.5 pb-2">
        <div className="flex flex-1 gap-1 rounded-xl bg-slate-100/90 p-1">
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
                className={`flex min-h-[38px] sm:min-h-[32px] flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition cursor-pointer ${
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
          className="ml-1.5 flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      {/* Category Filter Pills & Quick Search Suggestions */}
      {activeTab !== 'route' && (
        <div className="border-b border-slate-200/60 px-3 py-2 space-y-2">
          {!q && activeTab === 'buildings' && (
            <div>
              <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Quick Jump
              </span>
              <div className="flex flex-wrap gap-1">
                {SEARCH_SUGGESTIONS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => onSearchChange(s.query)}
                    className="rounded-full border border-[#e3e6eb] bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 hover:border-[#0f4a7e]/40 hover:bg-[#e8f0f8] hover:text-[#0f4a7e] cursor-pointer"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Categories
              </span>
              {activeCategories.size < FILTERABLE_CATEGORIES.length && (
                <button
                  type="button"
                  onClick={onSelectAllCategories}
                  className="text-[11px] font-medium text-[#0f4a7e] hover:underline cursor-pointer"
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
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-medium transition cursor-pointer ${
                      active
                        ? 'border-slate-300/90 bg-white text-slate-800 shadow-2xs'
                        : 'border-transparent bg-slate-100/80 text-slate-500 hover:text-slate-700'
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
        </div>
      )}

      {/* Main Scrollable Content */}
      <div className="campus-scroll flex-1 overflow-y-auto px-2.5 py-2">
        {activeTab === 'buildings' && (
          <div className="space-y-1">
            <div className="px-1 pb-1 text-[11px] font-medium text-slate-500">
              {filteredBuildings.length} of {primaryBuildings.length} campus buildings
            </div>
            {filteredBuildings.map((b) => {
              const meta = CATEGORY_META[b.category];
              const isSelected = selectedBuilding?.id === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectBuilding(b)}
                  className={`flex w-full min-h-[44px] items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#0f4a7e] !text-white shadow-xs'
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
                          className={`font-mono-num text-[11px] font-semibold ${
                            isSelected ? 'text-sky-200' : 'text-slate-500'
                          }`}
                        >
                          {b.officialCode}
                        </span>
                      )}
                      <span className="truncate text-xs font-medium">{b.name}</span>
                    </div>
                    <p
                      className={`mt-0.5 truncate pl-3.5 text-[11px] ${
                        isSelected ? 'text-sky-100/90' : 'text-slate-500'
                      }`}
                    >
                      {meta.shortLabel}
                      {b.aliases ? ` · ${b.aliases}` : ` · ${b.heightMeters.toFixed(1)} m`}
                    </p>
                  </div>
                </button>
              );
            })}
            {filteredBuildings.length === 0 && (
              <div className="py-8 px-3 text-center space-y-2">
                <p className="text-xs font-medium text-slate-600">
                  No campus buildings match "{searchQuery}".
                </p>
                <p className="text-[11px] text-slate-500">
                  Try searching by building name (e.g. Library, Hawk), code (A-01, B-04), or alias (Lumen, LHC).
                </p>
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    className="rounded-xl border border-[#e3e6eb] bg-white px-3 py-1.5 text-xs font-medium text-[#0f4a7e] hover:bg-slate-50 cursor-pointer"
                  >
                    Clear search
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'directory' && (
          <div className="space-y-1">
            <div className="px-1 pb-1 text-[11px] font-medium text-slate-500">
              Official IISERB Campus Directory ({filteredPlaces.length} entries)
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
                  className={`flex w-full min-h-[44px] items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition ${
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
                      <span className="font-mono-num text-[11px] font-semibold text-slate-500">
                        {p.code}
                      </span>
                      <span className="truncate text-xs font-medium">{p.name}</span>
                    </div>
                    <p className="mt-0.5 truncate pl-3.5 text-[11px] text-slate-500">
                      {p.officialCategory}
                    </p>
                  </div>
                  {p.positionVerified ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <MapPinOff
                      className="h-4 w-4 shrink-0 text-slate-400"
                      aria-label="Position unverified in OSM"
                    />
                  )}
                </button>
              );
            })}
            {filteredPlaces.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-500">
                No directory entries match "{searchQuery}".
              </div>
            )}
          </div>
        )}

        {activeTab === 'route' && (
          <div className="space-y-3 p-1">
            <div className="rounded-xl bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-600">
              Shortest-path walking route over verified OpenStreetMap paths & roads.
              Routes snap to the nearest verified footpath/road node (exact door-to-door entrances are not verified for all buildings).
            </div>

            {/* Searchable Origin */}
            <div className="space-y-2">
              <div className="relative">
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="route-origin-input" className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    From (Origin)
                  </label>
                  <button
                    type="button"
                    onClick={() => onRequestPickFromMap(pickRouteRole === 'start' ? null : 'start')}
                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium cursor-pointer ${
                      pickRouteRole === 'start'
                        ? 'bg-[#0f4a7e] text-white'
                        : 'text-[#0f4a7e] hover:bg-[#e8f0f8]'
                    }`}
                  >
                    <MapPin className="h-3 w-3" />
                    {pickRouteRole === 'start' ? 'Click building in 3D...' : 'Pick on map'}
                  </button>
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    id="route-origin-input"
                    type="text"
                    value={startQuery}
                    onFocus={() => setStartFocused(true)}
                    onBlur={() => setTimeout(() => setStartFocused(false), 160)}
                    onChange={(e) => {
                      setStartQuery(e.target.value);
                      if (routeStartId) onRouteStartChange('');
                    }}
                    placeholder="Type building name, code, or alias..."
                    className="h-10 w-full rounded-xl border border-[#e3e6eb] bg-white pl-8 pr-8 text-xs text-slate-800 outline-none focus:border-[#0f4a7e]"
                  />
                  {startQuery && (
                    <button
                      type="button"
                      aria-label="Clear origin"
                      onClick={() => {
                        setStartQuery('');
                        onRouteStartChange('');
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {startFocused && startSuggestions.length > 0 && (
                  <div className="campus-scroll absolute z-20 mt-1 max-h-44 w-full overflow-y-auto rounded-xl border border-[#e3e6eb] bg-white p-1 shadow-lg">
                    {startSuggestions.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          onRouteStartChange(b.id);
                          setStartQuery(formatBuildingLabel(b));
                          setStartFocused(false);
                        }}
                        className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs text-slate-800 hover:bg-slate-100 cursor-pointer"
                      >
                        <span className="truncate font-medium">{formatBuildingLabel(b)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Swap Origin / Destination */}
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={onSwapRouteEndpoints}
                  disabled={!routeStartId && !routeEndId}
                  aria-label="Swap origin and destination"
                  title="Swap origin and destination"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#e3e6eb] bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ArrowUpDown className="h-3.5 w-3.5" />
                  <span>Swap</span>
                </button>
              </div>

              {/* Searchable Destination */}
              <div className="relative">
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="route-dest-input" className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    To (Destination)
                  </label>
                  <button
                    type="button"
                    onClick={() => onRequestPickFromMap(pickRouteRole === 'end' ? null : 'end')}
                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium cursor-pointer ${
                      pickRouteRole === 'end'
                        ? 'bg-[#0f4a7e] text-white'
                        : 'text-[#0f4a7e] hover:bg-[#e8f0f8]'
                    }`}
                  >
                    <MapPin className="h-3 w-3" />
                    {pickRouteRole === 'end' ? 'Click building in 3D...' : 'Pick on map'}
                  </button>
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    id="route-dest-input"
                    type="text"
                    value={endQuery}
                    onFocus={() => setEndFocused(true)}
                    onBlur={() => setTimeout(() => setEndFocused(false), 160)}
                    onChange={(e) => {
                      setEndQuery(e.target.value);
                      if (routeEndId) onRouteEndChange('');
                    }}
                    placeholder="Type building name, code, or alias..."
                    className="h-10 w-full rounded-xl border border-[#e3e6eb] bg-white pl-8 pr-8 text-xs text-slate-800 outline-none focus:border-[#0f4a7e]"
                  />
                  {endQuery && (
                    <button
                      type="button"
                      aria-label="Clear destination"
                      onClick={() => {
                        setEndQuery('');
                        onRouteEndChange('');
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {endFocused && endSuggestions.length > 0 && (
                  <div className="campus-scroll absolute z-20 mt-1 max-h-44 w-full overflow-y-auto rounded-xl border border-[#e3e6eb] bg-white p-1 shadow-lg">
                    {endSuggestions.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          onRouteEndChange(b.id);
                          setEndQuery(formatBuildingLabel(b));
                          setEndFocused(false);
                        }}
                        className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs text-slate-800 hover:bg-slate-100 cursor-pointer"
                      >
                        <span className="truncate font-medium">{formatBuildingLabel(b)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onCalculateRoute}
                disabled={!routeStartId || !routeEndId}
                className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0f4a7e] px-3 py-2 text-xs font-medium text-white transition hover:bg-[#0d3e6a] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                <Footprints className="h-3.5 w-3.5" />
                Find Walk Route
              </button>
              {activeRoute && (
                <button
                  type="button"
                  onClick={onClearRoute}
                  className="min-h-[42px] rounded-xl border border-[#e3e6eb] bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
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
                  <span className="font-mono-num text-[#0f4a7e]">
                    {activeRoute.distanceMeters} m · ~{activeRoute.estimatedWalkMinutes} min
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-700">
                  {activeRoute.fromLabel} → {activeRoute.toLabel}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {activeRoute.segmentsCount} footpath/road segments (nearest path node)
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
