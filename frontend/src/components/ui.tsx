import { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Severity } from "../lib/types";
import { SEV_COLOR, cap } from "../lib/util";

export function PageHeader({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) {
  return (
    <header className="mb-6 border-b border-charcoal/15 pb-5">
      <div className="label mb-2">{kicker}</div>
      <h1>{title}</h1>
      {children && <p className="mt-2 max-w-2xl text-[15px] text-charcoal/80">{children}</p>}
    </header>
  );
}

export function SevChip({ s }: { s: Severity }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium">
      <span className="inline-block h-2.5 w-2.5" style={{ background: SEV_COLOR[s] }} />
      {cap(s)}
    </span>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-8 text-stone">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-stone/40 border-t-forest" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="border-l-4 border-terracotta bg-white px-4 py-3">
      <div className="font-medium text-terracotta">Something went wrong</div>
      <p className="text-charcoal/80">{message}</p>
      {onRetry && <button className="btn btn-sm mt-2" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="border border-dashed border-charcoal/25 px-4 py-8 text-center">
      <div className="font-serif text-lg text-forest">{title}</div>
      {children && <p className="mt-1 text-stone">{children}</p>}
    </div>
  );
}

export function DataTag({ t }: { t: "external" | "calculated" | "demonstration" | "citizen" }) {
  const m = { external: ["External data", "bg-forest text-ivory"], calculated: ["Calculated", "bg-sage text-charcoal"],
    demonstration: ["Demonstration", "border border-terracotta text-terracotta"], citizen: ["Citizen reports", "bg-charcoal text-ivory"] }[t];
  return <span className={`inline-block px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider ${m[1]}`}>{m[0]}</span>;
}

export function Stat({ value, label, note }: { value: ReactNode; label: string; note?: string }) {
  return (
    <div className="py-3">
      <div className="num text-3xl font-medium text-forest">{value}</div>
      <div className="label mt-1">{label}</div>
      {note && <div className="mt-0.5 text-xs text-stone">{note}</div>}
    </div>
  );
}

export const MapLink = ({ lat, lng, children }: { lat: number; lng: number; children: ReactNode }) => (
  <Link to={`/map?lat=${lat}&lng=${lng}`}>{children}</Link>
);
