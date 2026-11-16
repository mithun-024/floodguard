import type { Report, RiskResult } from "../lib/types";
import { assetUrl } from "../lib/api";
import { ago, cap, when } from "../lib/util";
import { DataTag, ErrorState, Loading, SevChip } from "./ui";
import { SEV_COLOR } from "../lib/util";

export function IncidentPanel({ r, onClose, onAssess }: { r: Report; onClose: () => void; onAssess: () => void }) {
  const ver = r.status === "verified";
  return (
    <div className="panel flex max-h-full flex-col overflow-auto">
      <div className="flex items-start justify-between border-b border-charcoal/15 p-4">
        <div>
          <div className="label">Incident report</div>
          <h2 className="mt-1">{r.category}</h2>
        </div>
        <button aria-label="Close" onClick={onClose} className="px-1 text-xl leading-none text-stone hover:text-charcoal">×</button>
      </div>
      {r.photo_url ? (
        <img src={assetUrl(r.photo_url)!} alt={`Photograph submitted for ${r.category}`} className="h-44 w-full object-cover" loading="lazy" />
      ) : (
        <div className="flex h-24 items-center justify-center bg-sage/25 text-xs text-stone">No photograph supplied</div>
      )}
      <dl className="grid grid-cols-[92px_1fr] gap-x-3 gap-y-2 p-4 text-[13px]">
        <dt className="label pt-0.5">Severity</dt><dd><SevChip s={r.severity} /></dd>
        <dt className="label pt-0.5">Location</dt>
        <dd>{r.location_label ?? "Unnamed location"}<div className="num text-xs text-stone">{r.lat.toFixed(5)}, {r.lng.toFixed(5)}</div></dd>
        <dt className="label pt-0.5">Reported</dt><dd>{when(r.reported_at)} <span className="text-stone">({ago(r.reported_at)})</span></dd>
        <dt className="label pt-0.5">Status</dt>
        <dd>{r.status === "resolved" ? <span className="font-medium text-forest">Resolved & cleared</span> : r.status === "rejected" ? <span className="text-terracotta">Rejected</span> : ver ? <span className="font-medium text-forest">Verified by moderator</span> : <span className="text-terracotta">Unverified — awaiting review</span>}</dd>
        <dt className="label pt-0.5">Expires</dt><dd>{r.expires_at ? when(r.expires_at) : "Does not expire (demonstration data)"}</dd>
        <dt className="label pt-0.5">Origin</dt><dd>{r.is_demo ? <DataTag t="demonstration" /> : <DataTag t="citizen" />}</dd>
      </dl>
      {r.description && <p className="border-t border-charcoal/10 px-4 py-3 text-[13px] italic text-charcoal/80">“{r.description}”</p>}
      <div className="border-t border-charcoal/10 p-3"><button className="btn btn-sm w-full" onClick={onAssess}>Assess flood risk here</button></div>
    </div>
  );
}

export function RiskPanel({ risk, loading, error, onClose, point, onReportHere }: { risk: RiskResult | null; loading: boolean; error: string | null; onClose?: () => void; point?: { lat: number; lng: number }; onReportHere?: (pt: { lat: number; lng: number }) => void }) {
  return (
    <div className="panel flex max-h-full flex-col overflow-auto">
      <div className="flex items-start justify-between border-b border-charcoal/15 p-4">
        <div>
          <div className="label">Location assessment</div>
          <div className="num mt-1 text-xs text-stone">{(risk?.lat ?? point?.lat)?.toFixed(5)}, {(risk?.lng ?? point?.lng)?.toFixed(5)}</div>
        </div>
        {onClose && <button aria-label="Close" onClick={onClose} className="px-1 text-xl leading-none text-stone hover:text-charcoal">×</button>}
      </div>
      {loading && <div className="px-4"><Loading label="Combining elevation, rainfall, history and reports…" /></div>}
      {error && <div className="p-4"><ErrorState message={error} /></div>}
      {risk && (
        <div className="p-4">
          <div className="flex items-end gap-3">
            <div className="num text-5xl font-medium leading-none" style={{ color: SEV_COLOR[risk.level] }}>{Math.round(risk.score)}</div>
            <div className="pb-1"><div className="text-xs text-stone">out of 100</div><div className="font-medium">{cap(risk.level)} risk</div></div>
          </div>
          <p className="mt-3 text-[13px]">{risk.explanation}</p>
          <div className="label mt-5 mb-2">Contributing factors</div>
          <ul className="divide-y divide-charcoal/10 border-y border-charcoal/10">
            {risk.factors.map((f) => (
              <li key={f.key} className="py-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium">{f.label}</span>
                  <span className="num text-xs text-stone">{f.available ? `${f.contribution!.toFixed(0)} pts · ${(f.effective_weight * 100).toFixed(0)}% weight` : "unavailable"}</span>
                </div>
                <div className="my-1.5 h-1.5 bg-charcoal/10"><div className="h-full bg-forest" style={{ width: `${f.available ? f.score : 0}%` }} /></div>
                <div className="mb-1 flex items-center gap-2"><DataTag t={f.source_type} /><span className="text-[11px] text-stone">{f.source}</span></div>
                <p className="text-xs text-charcoal/75">{f.detail}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] leading-snug text-stone">{risk.disclaimer} Assessed {when(risk.assessed_at)}.</p>
        </div>
      )}
      <div className="mt-auto border-t border-charcoal/10 p-3">
        <button
          className="btn btn-sm btn-primary w-full text-center"
          onClick={() => {
            const p = point ?? (risk ? { lat: risk.lat, lng: risk.lng } : null);
            if (p && onReportHere) onReportHere(p);
          }}
        >
          + Report flood incident here
        </button>
      </div>
    </div>
  );
}
