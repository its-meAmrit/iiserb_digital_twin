import { Crosshair, ExternalLink, Navigation, Ruler, Tag, X } from 'lucide-react';
import { CATEGORY_META } from '../data/campusConstants';
import type { CampusBuildingData } from '../types/campus';

interface BuildingDetailCardProps {
  building: CampusBuildingData;
  canRoute: boolean;
  onFocus: (b: CampusBuildingData) => void;
  onRouteTo: (b: CampusBuildingData) => void;
  onClose: () => void;
}

export function BuildingDetailCard({
  building,
  canRoute,
  onFocus,
  onRouteTo,
  onClose,
}: BuildingDetailCardProps) {
  const meta = CATEGORY_META[building.category];
  const interestingTags = Object.entries(building.osmTags).filter(
    ([k]) => !['building', 'name', 'nohousenumber'].includes(k)
  );

  return (
    <section
      aria-label="Selected building details"
      className="campus-scroll fixed bottom-2.5 inset-x-2.5 z-30 max-h-[54dvh] overflow-y-auto rounded-2xl border border-slate-200/85 bg-white/92 p-3.5 shadow-lg backdrop-blur-md sm:inset-x-auto sm:bottom-11 sm:right-4 sm:max-h-none sm:w-[calc(100vw-2rem)] sm:max-w-sm sm:p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
              style={{ backgroundColor: meta.badgeBg, color: meta.badgeText }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: meta.color }}
              />
              {meta.shortLabel}
            </span>
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                building.verificationStatus === 'verified'
                  ? 'bg-emerald-50 text-emerald-700'
                  : building.verificationStatus === 'needs_review'
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-rose-50 text-rose-700'
              }`}
            >
              {building.verificationStatus ?? 'verified'}
            </span>
            {building.status && (
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                {building.status}
              </span>
            )}
          </div>
          <h2 className="mt-1.5 truncate text-base font-semibold tracking-tight text-slate-900">
            {building.name}
          </h2>
          {building.aliases && (
            <p className="truncate text-[11px] text-slate-500">
              Also known as: {building.aliases}
            </p>
          )}
          <p className="text-[11px] text-slate-500">
            ID: <span className="font-mono">{building.id}</span>
            {building.positionConfidence && ` · Pos: ${building.positionConfidence}`}
            {building.identityConfidence && ` · Id: ${building.identityConfidence}`}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close building details"
          className="rounded-xl p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Metrics grid */}
      <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50/90 p-2.5 text-xs">
        <div>
          <span className="block text-[10px] uppercase tracking-wider text-slate-400">
            Height
          </span>
          <span className="font-mono-num font-semibold text-slate-800">
            {building.heightMeters.toFixed(1)} m
          </span>
        </div>
        <div>
          <span className="block text-[10px] uppercase tracking-wider text-slate-400">
            Footprint
          </span>
          <span className="font-mono-num font-semibold text-slate-800">
            {Math.round(building.areaM2)} m²
          </span>
        </div>
        <div>
          <span className="block text-[10px] uppercase tracking-wider text-slate-400">
            Elev (MSL)
          </span>
          <span className="font-mono-num font-semibold text-slate-800">
            {building.absoluteElevationMeters.toFixed(0)} m
          </span>
        </div>
      </div>

      {/* Height transparency note */}
      <div className="mt-2.5 flex items-start gap-2 text-[11px] text-slate-600">
        <Ruler className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
        <span>
          {building.heightNote}
          {building.isEstimated && (
            <span className="ml-1 text-amber-700">(estimated)</span>
          )}
        </span>
      </div>

      {building.notes && (
        <p className="mt-2 text-xs leading-relaxed text-slate-600">{building.notes}</p>
      )}

      {building.subItems && building.subItems.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1">
          {building.subItems.slice(0, 6).map((item) => (
            <span
              key={item}
              className="rounded-md border border-slate-200/80 bg-white px-1.5 py-0.5 text-[10px] text-slate-600"
            >
              {item}
            </span>
          ))}
        </div>
      )}

      {/* Coordinates, OSM tags & Official Sources */}
      <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/70 pt-2 text-[11px] text-slate-500">
        <span className="font-mono-num">
          {building.centroidWGS84[1].toFixed(5)}°N, {building.centroidWGS84[0].toFixed(5)}°E
        </span>
        <div className="flex items-center gap-2">
          {building.osmId && (
            <a
              href={`https://www.openstreetmap.org/${building.osmId}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 font-mono-num text-[10px] text-slate-600 hover:text-slate-900 hover:underline"
            >
              {building.osmId}
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
          )}
          <a
            href="https://www.iiserb.ac.in/tour"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-0.5 text-[10px] font-medium text-slate-600 hover:text-slate-900 hover:underline"
          >
            IISERB
            <ExternalLink className="h-2.5 w-2.5" />
          </a>
        </div>
      </div>

      {interestingTags.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <Tag className="h-3 w-3 text-slate-400" />
          {interestingTags.slice(0, 4).map(([k, v]) => (
            <span
              key={k}
              className="rounded bg-slate-100 px-1.5 py-0.5 font-mono-num text-[10px] text-slate-600"
            >
              {k}={String(v)}
            </span>
          ))}
        </div>
      )}

      {/* Actions */}
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onFocus(building)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 cursor-pointer"
        >
          <Crosshair className="h-3.5 w-3.5" />
          Center View
        </button>
        <button
          type="button"
          disabled={!canRoute}
          onClick={() => onRouteTo(building)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <Navigation className="h-3.5 w-3.5" />
          Walk Here
        </button>
      </div>
    </section>
  );
}
