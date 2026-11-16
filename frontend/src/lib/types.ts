export type Severity = "low" | "moderate" | "high" | "critical";
export type Status = "pending" | "verified" | "rejected" | "resolved";
export interface Report {
  id: string; category: string; severity: Severity; description: string; lat: number; lng: number;
  location_label: string | null; photo_url: string | null; status: Status; effective_status: Status | "expired";
  is_demo: boolean; reported_at: string; expires_at: string | null; reviewed_at?: string | null;
}
export interface Zone { id: number; name: string; lat: number; lng: number; score: number; level: Severity; radius_m: number; is_demo: boolean }
export interface Site { id: number; name: string; lat: number; lng: number; severity: Severity; year: number; source: string; is_demo: boolean }
export interface Factor {
  key: string; label: string; weight: number; effective_weight: number; available: boolean; score: number | null;
  contribution: number | null; detail: string; source_type: "external" | "calculated" | "demonstration" | "citizen"; source: string;
}
export interface RiskResult { lat: number; lng: number; score: number; level: Severity; explanation: string; factors: Factor[]; disclaimer: string; assessed_at: string }
export interface RainPoint { lat: number; lng: number; precipitation: number; time: string }
export interface SimulatedFlood {
  id: string;
  lat: number;
  lng: number;
  severity: Severity;
  label: string;
  category?: string;
  radius_m?: number;
}
export interface RouteIncident { id: string; category: string; severity: Severity; status: string; label: string | null; lat: number; lng: number; distance_m: number; relation: string; is_demo: boolean }
export interface RouteOption { id: "shortest" | "safer"; distance_km: number; duration_min: number; exposure: number; exposure_level: string; incidents: RouteIncident[]; geometry: [number, number][] }
export interface RouteResult { shortest: RouteOption; safer: RouteOption | null; reasons: string[]; incidents_considered: number; computed_at: string }
export interface Weather {
  location: { lat: number; lng: number }; source: string; observation_time: string; fetched_at: string; timezone: string;
  current: { temperature: number; humidity: number; wind: number; precipitation: number; intensity: string; condition: string };
  hourly: { time: string; precipitation: number; probability: number | null; temperature?: number; humidity?: number }[]; now_index: number;
  daily: { date: string; precipitation_sum: number; probability: number | null; tmax: number; tmin: number; condition: string }[];
  stats: { past24h_mm: number; next24h_mm: number; peak_next24h_mm_h: number; peak_time: string | null; trend: string };
}
export interface Analytics {
  generated_at: string;
  totals: { total: number; active: number; verified: number; pending: number; rejected: number; resolved: number; expired: number; high_risk_locations: number; demo_reports: number; citizen_reports: number };
  severity_active: Record<Severity, number>; severity_all: Record<Severity, number>;
  daily: { date: string; count: number }[]; historical_by_year: [number, number][];
  hotspots: { lat: number; lng: number; count: number; max_severity: Severity; nearest_site: string | null }[];
  high_risk: { name: string; score: number; level: Severity; lat: number; lng: number }[];
}
