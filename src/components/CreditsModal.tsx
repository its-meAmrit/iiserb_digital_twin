import { X } from 'lucide-react';

interface CreditsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CreditsModal({ isOpen, onClose }: CreditsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="credits-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 id="credits-modal-title" className="text-base font-semibold text-slate-900">
              Data Sources, Licenses &amp; Accuracy Credits
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              IISERB Digital Twin · Target Campus Representation: 22 December 2026
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close credits"
            className="rounded-xl p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-600">
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="font-semibold text-slate-800">OpenStreetMap (ODbL 1.0)</div>
            <p className="mt-0.5">
              Building footprints, campus boundary (<code>relation/6279670</code>), roads, pedestrian
              walkways, sports grounds, and <em>Niralaya</em> pond.{' '}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-slate-900 underline"
              >
                © OpenStreetMap contributors
              </a>
              .
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 p-3">
            <div className="font-semibold text-slate-800">Copernicus DEM GLO-90 (CC BY 4.0)</div>
            <p className="mt-0.5">
              21 × 21 elevation grid (514 m – 559 m MSL) sampled via Open-Meteo Elevation API.
              Coarse ~90 m posting captures regional slope and eastern hilltop ridge; not a
              centimetre-level survey.
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 p-3">
            <div className="font-semibold text-slate-800">
              IISER Bhopal Official Portals &amp; Public Records
            </div>
            <p className="mt-0.5">
              Building codes, names, statuses, and architectural references verified against{' '}
              <a
                href="https://www.iiserb.ac.in/"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-slate-900 underline"
              >
                iiserb.ac.in
              </a>
              , DoSA Hostels, Central Library, IWD, and Convocation Director&apos;s Reports. No
              proprietary Google Maps or Google Earth imagery was scraped or traced.
            </p>
          </div>

          <p className="text-[11px] text-slate-500">
            Unverified footprints and approximate landscaping (trees, benches) are visually
            separated from verified structures. Heights marked <em>estimated</em> or{' '}
            <em>provisional</em> await as-built architectural drawings.
          </p>
        </div>
      </div>
    </div>
  );
}
