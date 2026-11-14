import { FormEvent, useState } from "react";
import { CircleMarker, MapContainer, Polyline, Tooltip } from "react-leaflet";
import { Basemap, ClickHandler, Fit, FlyTo, IncidentMarkers } from "../components/MapParts";
import { ErrorState, Loading, SevChip } from "../components/ui";
import { api, useAsync } from "../lib/api";
import type { RouteOption, RouteResult } from "../lib/types";
import { CENTER, SEV_COLOR, cap, getPosition, when } from "../lib/util";

type P = { lat: number; lng: number; name: string };
const C_SHORT = "#C85C45", C_SAFE = "#193D2D";

function PlaceField({ label, value, onChange, onPick, picking, onLocate }: { label: string; value: P | null; onChange: (p: P) => void; onPick: () => void; picking: boolean; onLocate: () => void }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<P[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const search = async (e: FormEvent) => {
    e.preventDefault();
    if (q.trim().length < 3) return;
    setBusy(true); setMsg(null);
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=in&viewbox=77.2,13.3,78.0,12.6&q=${encodeURIComponent(q)}`);
      const j = await r.json() as { lat: string; lon: string; display_name: string }[];
      setRes(j.map((x) => ({ lat: +x.lat, lng: +x.lon, name: x.display_name.split(",").slice(0, 3).join(",") })));
      if (!j.length) setMsg("No matching places found.");
    } catch { setMsg("Place search is unavailable. Tap the map instead."); } finally { setBusy(false); }
  };
  return (
    <div className="mb-4">
      <div className="label mb-1">{label}</div>
      {value && <div className="mb-1.5 border-l-2 border-forest bg-white px-2 py-1 text-[13px]">{value.name}<div className="num text-[11px] text-stone">{value.lat.toFixed(4)}, {value.lng.toFixed(4)}</div></div>}
      <form onSubmit={search} className="flex gap-1.5">
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a place" aria-label={`Search ${label}`} />
        <button className="btn btn-sm" disabled={busy}>{busy ? "…" : "Find"}</button>
      </form>
      <div className="mt-1.5 flex gap-2">
        <button type="button" className="btn btn-sm" onClick={onLocate}>My location</button>
        <button type="button" className={`btn btn-sm ${picking ? "btn-primary" : ""}`} onClick={onPick}>{picking ? "Tap the map…" : "Pick on map"}</button>
      </div>
      {msg && <p className="mt-1 text-xs text-terracotta">{msg}</p>}
      {res.length > 0 && <ul className="mt-1 border border-charcoal/20 bg-white">{res.map((r, i) => (
        <li key={i}><button type="button" className="block w-full px-2 py-1.5 text-left text-xs hover:bg-sage/30" onClick={() => { onChange(r); setRes([]); }}>{r.name}</button></li>))}</ul>}
    </div>
  );
}

function RouteCard({ r, title, color, note }: { r: RouteOption; title: string; color: string; note: string }) {
  return (
    <div className="border border-charcoal/20 bg-white p-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 font-medium"><span className="inline-block h-1 w-6" style={{ background: color }} />{title}</div>
        <span className="num text-xs text-stone">{r.distance_km.toFixed(1)} km · {Math.round(r.duration_min)} min</span>
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs">
        <span className="label">Exposure</span>
        <div className="h-1.5 flex-1 bg-charcoal/10"><div className="h-full" style={{ width: `${r.exposure}%`, background: r.exposure ? SEV_COLOR[r.exposure_level as keyof typeof SEV_COLOR] : "#7C9A6B" }} /></div>
        <span className="num">{Math.round(r.exposure)}/100</span>
      </div>
      <p className="mt-1.5 text-xs text-stone">{note}</p>
      {r.incidents.length > 0 && (
        <ul className="mt-2 divide-y divide-charcoal/10 border-t border-charcoal/10 text-xs">
          {r.incidents.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-2 py-1.5">
              <span>{i.category}{i.label ? ` · ${i.label}` : ""}{i.is_demo ? " (demo)" : ""}</span>
              <span className="flex shrink-0 items-center gap-2"><SevChip s={i.severity} /><span className="num text-stone">{i.relation}, {i.distance_m} m</span></span>
            </li>))}
        </ul>
      )}
    </div>
  );
}

export default function RoutePlanner() {
  const reports = useAsync(api.reports, []);
  const [o, setO] = useState<P | null>(null);
  const [d, setD] = useState<P | null>(null);
  const [picking, setPicking] = useState<"o" | "d" | null>(null);
  const [res, setRes] = useState<RouteResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fly, setFly] = useState<[number, number] | null>(null);

  const locate = (set: (p: P) => void) => async () => {
    try { const p = await getPosition(); set({ lat: p.lat, lng: p.lng, name: "Current location" }); setFly([p.lat, p.lng]); } catch (e) { setErr((e as Error).message); }
  };
  const onMap = (lat: number, lng: number) => {
    if (!picking) return;
    const p = { lat, lng, name: "Selected on map" };
    if (picking === "o") { setO(p); setPicking(d ? null : "d"); } else { setD(p); setPicking(null); }
  };
  const go = async () => {
    if (!o || !d) return;
    setBusy(true); setErr(null); setRes(null);
    try { setRes(await api.route(o, d)); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const best = res ? (res.safer ?? res.shortest) : null;
  const near = new Set<string>(res ? [...res.shortest.incidents, ...(res.safer?.incidents ?? [])].map((i) => i.id) : []);
  const shown = (reports.data?.reports ?? []).filter((r) => !res || near.has(r.id));

  return (
    <div className="flex h-full flex-col-reverse md:flex-row">
      <section className="w-full shrink-0 overflow-y-auto border-t border-charcoal/20 p-5 md:w-[400px] md:border-r md:border-t-0">
        <div className="label mb-1">04 · Safe route planner</div>
        <h1 className="mb-1 text-[1.6rem]">Plan around flooding</h1>
        <p className="mb-5 text-[13px] text-charcoal/75">Compares the quickest road route with a detour that stays clear of reported, unexpired flood incidents.</p>
        <PlaceField label="From" value={o} onChange={(p) => { setO(p); setFly([p.lat, p.lng]); }} onPick={() => setPicking(picking === "o" ? null : "o")} picking={picking === "o"} onLocate={locate(setO)} />
        <PlaceField label="To" value={d} onChange={(p) => { setD(p); setFly([p.lat, p.lng]); }} onPick={() => setPicking(picking === "d" ? null : "d")} picking={picking === "d"} onLocate={locate(setD)} />
        <button className="btn btn-primary w-full" disabled={!o || !d || busy} onClick={go}>{busy ? "Analysing routes…" : "Find safer route"}</button>
        {busy && <Loading label="Fetching routes and checking incidents…" />}
        {err && <div className="mt-4"><ErrorState message={err} onRetry={o && d ? go : undefined} /></div>}
        {res && best && (
          <div className="mt-6 space-y-3">
            <div className="label">Result</div>
            <div className="border-l-4 border-forest bg-white px-3 py-2 text-[13px]">
              {res.safer ? <><strong>Lower-exposure route found.</strong> Exposure falls from {Math.round(res.shortest.exposure)} to {Math.round(res.safer.exposure)}.</>
                : res.shortest.incidents.length ? <><strong>No clearly better alternative found.</strong></> : <><strong>No reported incidents near the shortest route.</strong></>}
            </div>
            <RouteCard r={res.shortest} title="Shortest route" color={C_SHORT} note={res.shortest.incidents.length ? "Passes within 400 m of reported flooding." : "No active reports within 400 m."} />
            {res.safer && <RouteCard r={res.safer} title="Lower-risk alternative" color={C_SAFE}
              note={`${(res.safer.distance_km - res.shortest.distance_km >= 0 ? "+" : "") + (res.safer.distance_km - res.shortest.distance_km).toFixed(1)} km, ${(res.safer.duration_min - res.shortest.duration_min >= 0 ? "+" : "") + Math.round(res.safer.duration_min - res.shortest.duration_min)} min versus the shortest route.`} />}
            <div className="text-[13px]"><div className="label mb-1">Why</div>
              {res.reasons.map((r, i) => <p key={i} className="mb-1.5 text-charcoal/85">{r}</p>)}</div>
            <p className="text-[11px] text-stone">Routing by OSRM public server · {res.incidents_considered} active incidents considered · computed {when(res.computed_at)}.</p>
          </div>
        )}
      </section>
      <div className="relative min-h-[300px] flex-1" style={{ cursor: picking ? "crosshair" : undefined }}>
        <MapContainer center={CENTER} zoom={12} className="h-full w-full">
          <Basemap kind="plan" /><FlyTo to={fly} />
          <ClickHandler onClick={onMap} />
          {res && <Fit points={res.shortest.geometry.map(([lo, la]) => [la, lo] as [number, number])} />}
          {res && <>
            <Polyline positions={res.shortest.geometry.map(([lo, la]) => [la, lo])} pathOptions={{ color: "#F5F2E9", weight: 9, opacity: 0.9 }} />
            <Polyline positions={res.shortest.geometry.map(([lo, la]) => [la, lo])} pathOptions={{ color: C_SHORT, weight: 5, dashArray: res.safer ? "1 9" : undefined, lineCap: "round" }} />
            {res.safer && <>
              <Polyline positions={res.safer.geometry.map(([lo, la]) => [la, lo])} pathOptions={{ color: "#F5F2E9", weight: 10 }} />
              <Polyline positions={res.safer.geometry.map(([lo, la]) => [la, lo])} pathOptions={{ color: C_SAFE, weight: 5 }} />
            </>}
          </>}
          <IncidentMarkers reports={shown} />
          {o && <CircleMarker center={[o.lat, o.lng]} radius={9} pathOptions={{ color: "#FFF", weight: 3, fillColor: "#193D2D", fillOpacity: 1 }}><Tooltip permanent direction="top">From</Tooltip></CircleMarker>}
          {d && <CircleMarker center={[d.lat, d.lng]} radius={9} pathOptions={{ color: "#FFF", weight: 3, fillColor: "#202722", fillOpacity: 1 }}><Tooltip permanent direction="top">To</Tooltip></CircleMarker>}
        </MapContainer>
        <div className="absolute bottom-6 right-3 z-[400] border border-charcoal/20 bg-ivory/95 p-2 text-xs">
          <div className="flex items-center gap-2"><span className="h-1 w-6" style={{ background: C_SHORT }} />Shortest route</div>
          <div className="flex items-center gap-2"><span className="h-1 w-6" style={{ background: C_SAFE }} />Lower-risk alternative</div>
          <div className="mt-1 text-stone">{picking ? `Tap the map to set ${picking === "o" ? "origin" : "destination"}` : cap("incidents shown near routes")}</div>
        </div>
      </div>
    </div>
  );
}
