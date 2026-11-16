import { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Severity } from "../lib/types";
import { SEV_COLOR, cap } from "../lib/util";

export function PageHeader({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) {
  return (
    <header className="mb-6 border-b border-borders pb-5">
      <div className="label mb-2 text-teal flex items-center gap-2">
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-teal shadow-glowTeal animate-pulse" />
        {kicker}
      </div>
      <h1 className="text-2xl font-bold tracking-tight text-textMain md:text-3xl">{title}</h1>
      {children && <p className="mt-2 max-w-2xl text-[14px] text-textMuted leading-relaxed">{children}</p>}
    </header>
  );
}

export function SevChip({ s }: { s: Severity }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-borders/80 bg-secondary/80 px-2 py-0.5 text-xs font-mono font-medium text-textMain">
      <span className="inline-block h-2 w-2 rounded-full shadow-sm" style={{ background: SEV_COLOR[s], boxShadow: `0 0 6px ${SEV_COLOR[s]}` }} />
      {cap(s)}
    </span>
  );
}

export function Loading({ label = "Loading telemetry…" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-8 text-textMuted font-mono text-xs">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-borders border-t-teal" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="border-l-4 border-risk-critical bg-panel/90 p-4 rounded-r border border-borders shadow-panel">
      <div className="font-mono text-xs uppercase tracking-wider text-risk-critical font-semibold flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-risk-critical animate-ping" />
        System Alert / Telemetry Exception
      </div>
      <p className="mt-1 text-sm text-textMain/90 font-mono">{message}</p>
      {onRetry && <button className="btn btn-sm btn-danger mt-3" onClick={onRetry}>Retry connection</button>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="border border-dashed border-borders/80 bg-panel/40 p-8 text-center rounded-lg">
      <div className="font-mono text-sm uppercase tracking-wider text-teal">{title}</div>
      {children && <p className="mt-2 text-xs text-textMuted font-mono">{children}</p>}
    </div>
  );
}

export function DataTag({ t }: { t: "external" | "calculated" | "demonstration" | "citizen" }) {
  const m = {
    external: ["External Telemetry", "border border-cyan/40 bg-cyan/10 text-cyan"],
    calculated: ["Calculated GeoAI", "border border-teal/40 bg-teal/10 text-teal"],
    demonstration: ["Demonstration", "border border-risk-high/40 bg-risk-high/10 text-risk-high"],
    citizen: ["Citizen Sensor", "border border-risk-safe/40 bg-risk-safe/10 text-risk-safe"],
  }[t];
  return <span className={`inline-block rounded px-2 py-0.5 text-[10px] font-mono font-medium uppercase tracking-wider ${m[1]}`}>{m[0]}</span>;
}

export function Stat({ value, label, note }: { value: ReactNode; label: string; note?: string }) {
  return (
    <div className="py-3">
      <div className="num text-3xl font-bold tracking-tight text-textMain">{value}</div>
      <div className="label mt-1 text-textMuted">{label}</div>
      {note && <div className="mt-0.5 text-xs text-textMuted/80 font-mono">{note}</div>}
    </div>
  );
}

export const MapLink = ({ lat, lng, children }: { lat: number; lng: number; children: ReactNode }) => (
  <Link to={`/map?lat=${lat}&lng=${lng}`} className="text-teal hover:text-cyan underline decoration-teal/40 underline-offset-2">{children}</Link>
);
