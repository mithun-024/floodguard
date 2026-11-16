import { useCallback, useEffect, useState } from "react";
import type { Analytics, RainPoint, Report, RiskResult, RouteResult, Site, Weather, Zone } from "./types";

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "";
export const assetUrl = (u: string | null) => (u && u.startsWith("/") ? BASE + u : u);

export class ApiError extends Error { constructor(msg: string, public status: number) { super(msg); } }

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try { r = await fetch(BASE + path, init); } catch { throw new ApiError("Cannot reach the FloodGuard server. Check your connection.", 0); }
  if (!r.ok) {
    let msg = r.statusText;
    try { const j = await r.json(); msg = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail); } catch { /* ignore */ }
    throw new ApiError(msg, r.status);
  }
  return r.json();
}
const json = (method: string, body: unknown, token?: string): RequestInit => ({
  method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body),
});
const auth = (token: string): RequestInit => ({ headers: { Authorization: `Bearer ${token}` } });

export const api = {
  health: () => req<{ storage: string; ttl_hours: number; categories: string[] }>("/api/health"),
  reports: () => req<{ reports: Report[]; fetched_at: string }>("/api/reports"),
  submit: (fd: FormData) => req<Report>("/api/reports", { method: "POST", body: fd }),
  historical: () => req<{ sites: Site[] }>("/api/historical"),
  zones: () => req<{ zones: Zone[]; basis: string }>("/api/zones"),
  risk: (lat: number, lon: number) => req<RiskResult>(`/api/risk?lat=${lat}&lon=${lon}`),
  weather: (lat?: number, lon?: number) => req<Weather>(lat != null && lon != null ? `/api/weather?lat=${lat}&lon=${lon}` : "/api/weather"),
  rainGrid: () => req<{ points: RainPoint[]; source: string; fetched_at: string; radius_m: number }>("/api/weather/grid"),
  route: (o: { lat: number; lng: number }, d: { lat: number; lng: number }, simulatedFloods?: Array<{ lat: number; lng: number; severity: string; label?: string; category?: string }>) =>
    req<RouteResult>("/api/route", json("POST", { origin: o, destination: d, simulated_floods: simulatedFloods || [] })),
  analytics: () => req<Analytics>("/api/analytics"),
  login: (email: string, password: string) => req<{ token: string }>("/api/auth/login", json("POST", { email, password })),
  adminReports: (t: string) => req<{ reports: Report[] }>("/api/admin/reports", auth(t)),
  adminUpdate: (t: string, id: string, patch: { status?: string; severity?: string }) => req<Report>(`/api/admin/reports/${id}`, json("PATCH", patch, t)),
};

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [s, set] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    set((p) => ({ ...p, loading: true, error: null }));
    fn().then((d) => live && set({ data: d, error: null, loading: false }), (e) => live && set({ data: null, error: e.message, loading: false }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...s, reload };
}
