import type { Report, RiskResult } from "../lib/types";
import { assetUrl } from "../lib/api";
import { ago, cap, when } from "../lib/util";
import { DataTag, ErrorState, Loading, SevChip } from "./ui";
import { SEV_COLOR } from "../lib/util";

export function IncidentPanel({ r, onClose, onAssess }: { r: Report; onClose: () => void; onAssess: () => void }) {
  const ver = r.status === "verified";
  return (
    <div className="panel flex max-h-full flex-col overflow-auto border border-borders bg-panel/95 backdrop-blur-lg shadow-panel">
      <div className="flex items-start justify-between border-b border-borders p-4">
        <div>
          <div className="label text-teal">Telemetry Incident</div>
          <h2 className="mt-1 text-base font-semibold text-textMain">{r.category}</h2>
        </div>
        <button aria-label="Close" onClick={onClose} className="rounded px-2 py-1 text-sm text-textMuted hover:bg-secondary hover:text-white">✕</button>
      </div>
      {r.photo_url ? (
        <img src={assetUrl(r.photo_url)!} alt={`Photograph submitted for ${r.category}`} className="h-44 w-full object-cover border-b border-borders" loading="lazy" />
      ) : (
        <div className="flex h-20 items-center justify-center border-b border-borders bg-secondary/50 font-mono text-xs text-textMuted">No photograph supplied</div>
      )}
      <dl className="grid grid-cols-[92px_1fr] gap-x-3 gap-y-2.5 p-4 text-[13px]">
        <dt className="label pt-0.5">Severity</dt><dd><SevChip s={r.severity} /></dd>
        <dt className="label pt-0.5">Location</dt>
        <dd><span className="text-textMain font-medium">{r.location_label ?? "Unnamed location"}</span><div className="num text-xs text-textMuted">{r.lat.toFixed(5)}, {r.lng.toFixed(5)}</div></dd>
        <dt className="label pt-0.5">Reported</dt><dd className="text-textMain">{when(r.reported_at)} <span className="text-textMuted text-xs">({ago(r.reported_at)})</span></dd>
        <dt className="label pt-0.5">Status</dt>
        <dd>{ver ? <span className="font-medium text-risk-safe flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-risk-safe" />Verified by moderator</span> : <span className="text-risk-critical flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-risk-critical animate-pulse" />Unverified — awaiting review</span>}</dd>
        <dt className="label pt-0.5">Expires</dt><dd className="text-textMuted text-xs font-mono">{r.expires_at ? when(r.expires_at) : "Does not expire (demo data)"}</dd>
        <dt className="label pt-0.5">Origin</dt><dd>{r.is_demo ? <DataTag t="demonstration" /> : <DataTag t="citizen" />}</dd>
      </dl>
      {r.description && <p className="border-t border-borders px-4 py-3 text-xs italic text-textMuted bg-secondary/30">“{r.description}”</p>}
      <div className="border-t border-borders p-3"><button className="btn btn-sm btn-primary w-full" onClick={onAssess}>Assess flood risk here</button></div>
    </div>
  );
}

export function RiskPanel({ risk, loading, error, onClose, point }: { risk: RiskResult | null; loading: boolean; error: string | null; onClose?: () => void; point?: { lat: number; lng: number } }) {
  return (
    <div className="panel flex max-h-full flex-col overflow-auto border border-borders bg-panel/95 backdrop-blur-lg shadow-panel">
      <div className="flex items-start justify-between border-b border-borders p-4">
        <div>
          <div className="label text-teal">Location assessment</div>
          <div className="num mt-1 font-mono text-xs text-cyan">{(risk?.lat ?? point?.lat)?.toFixed(5)}, {(risk?.lng ?? point?.lng)?.toFixed(5)}</div>
        </div>
        {onClose && <button aria-label="Close" onClick={onClose} className="rounded px-2 py-1 text-sm text-textMuted hover:bg-secondary hover:text-white">✕</button>}
      </div>
      {loading && <div className="p-4"><Loading label="Combining elevation, rainfall, history and reports…" /></div>}
      {error && <div className="p-4"><ErrorState message={error} /></div>}
      {risk && (
        <div className="p-4">
          <div className="flex items-end gap-3 rounded-lg border border-borders bg-secondary/50 p-3">
            <div className="num text-5xl font-bold leading-none tracking-tight" style={{ color: SEV_COLOR[risk.level], textShadow: `0 0 16px ${SEV_COLOR[risk.level]}44` }}>{Math.round(risk.score)}</div>
            <div className="pb-1">
              <div className="font-mono text-[10px] uppercase tracking-wider text-textMuted">Risk Score / 100</div>
              <div className="font-semibold text-textMain capitalize">{risk.level} Risk Level</div>
            </div>
          </div>
          <p className="mt-3 text-[13px] text-textMuted leading-relaxed">{risk.explanation}</p>
          <div className="label mt-5 mb-2 text-textMuted">Contributing factors</div>
          <ul className="divide-y divide-borders border-y border-borders font-mono text-xs">
            {risk.factors.map((f) => (
              <li key={f.key} className="py-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium text-textMain">{f.label}</span>
                  <span className="text-textMuted">{f.available ? `${f.contribution!.toFixed(0)} pts · ${(f.effective_weight * 100).toFixed(0)}% wt` : "n/a"}</span>
                </div>
                <div className="my-1.5 h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-to-r from-teal to-cyan transition-all duration-300" style={{ width: `${f.available ? f.score : 0}%` }} />
                </div>
                <div className="mb-1 flex items-center gap-2"><DataTag t={f.source_type} /><span className="text-[11px] text-textMuted">{f.source}</span></div>
                <p className="font-sans text-xs text-textMuted/80">{f.detail}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] leading-snug text-textMuted/70 font-mono">{risk.disclaimer} Assessed {when(risk.assessed_at)}.</p>
        </div>
      )}
    </div>
  );
}
