import L from "leaflet";
import { FormEvent, Fragment, useEffect, useState } from "react";
import { Circle, CircleMarker, MapContainer, Marker, Polyline, Tooltip } from "react-leaflet";
import { Basemap, ClickHandler, Fit, FlyTo, IncidentMarkers } from "../components/MapParts";
import { ErrorState, Loading, SevChip } from "../components/ui";
import { api, onReportsChanged, useAsync } from "../lib/api";
import type { RouteOption, RouteResult, Severity, SimulatedFlood } from "../lib/types";
import { CENTER, SEVERITIES, SEV_COLOR, cap, getPosition, when } from "../lib/util";

type P = { lat: number; lng: number; name: string };
const C_SHORT = "#C85C45", C_SAFE = "#193D2D";

interface Scenario {
  name: string;
  from: P;
  to: P;
  flood: SimulatedFlood;
  description: string;
}

const PRESET_SCENARIOS: Scenario[] = [
  {
    name: "Koramangala 80ft Rd Submerged",
    from: { lat: 12.9165, lng: 77.6101, name: "BTM Layout (Udupi Garden)" },
    to: { lat: 12.9784, lng: 77.6408, name: "Indiranagar (100 Ft Rd)" },
    flood: {
      id: "sim-koramangala",
      lat: 12.9352,
      lng: 77.6245,
      severity: "critical",
      label: "Koramangala 80ft Rd Underpass Submerged",
      category: "Flooded underpass",
      radius_m: 400,
    },
    description: "Blocks primary 80ft Road corridor; forces safer detour via Intermediate Ring Road",
  },
  {
    name: "Bellandur EcoSpace ORR Flash Flood",
    from: { lat: 12.9121, lng: 77.6446, name: "HSR Layout Sector 1" },
    to: { lat: 12.9591, lng: 77.6974, name: "Marathahalli Bridge" },
    flood: {
      id: "sim-bellandur",
      lat: 12.9260,
      lng: 77.6762,
      severity: "critical",
      label: "Outer Ring Road (EcoSpace) Flash Flood",
      category: "Waterlogged road",
      radius_m: 450,
    },
    description: "Simulates major Outer Ring Road flooding; finds alternate inland detour",
  },
  {
    name: "Cauvery / Sankey Underpass Flood",
    from: { lat: 12.9740, lng: 77.6080, name: "MG Road Metro" },
    to: { lat: 13.0358, lng: 77.5970, name: "Hebbal Flyover" },
    flood: {
      id: "sim-sankey",
      lat: 12.9980,
      lng: 77.5855,
      severity: "critical",
      label: "Sankey / Cauvery Railway Underpass",
      category: "Flooded underpass",
      radius_m: 350,
    },
    description: "Simulates submerged railway underpass on north arterial corridor",
  },
];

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
              <span>{i.label?.includes("Simulated") ? "⚠️ " : ""}{i.category}{i.label ? ` · ${i.label}` : ""}{i.is_demo ? " (demo)" : ""}</span>
              <span className="flex shrink-0 items-center gap-2"><SevChip s={i.severity} /><span className="num text-stone">{i.relation}, {i.distance_m} m</span></span>
            </li>))}
        </ul>
      )}
    </div>
  );
}

export default function RoutePlanner() {
  const reports = useAsync(api.reports, []);

  useEffect(() => {
    return onReportsChanged(() => {
      reports.reload();
    });
  }, [reports]);

  const [o, setO] = useState<P | null>(null);
  const [d, setD] = useState<P | null>(null);
  const [picking, setPicking] = useState<"o" | "d" | "flood" | null>(null);
  const [simFloods, setSimFloods] = useState<SimulatedFlood[]>([]);
  const [simSeverity, setSimSeverity] = useState<Severity>("critical");
  const [res, setRes] = useState<RouteResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fly, setFly] = useState<[number, number] | null>(null);

  const locate = (set: (p: P) => void) => async () => {
    try { const p = await getPosition(); set({ lat: p.lat, lng: p.lng, name: "Current location" }); setFly([p.lat, p.lng]); } catch (e) { setErr((e as Error).message); }
  };

  const planRoute = async (origin: P, dest: P, floods: SimulatedFlood[]) => {
    setBusy(true); setErr(null); setRes(null);
    try {
      setRes(await api.route(origin, dest, floods));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const go = () => {
    if (!o || !d) return;
    planRoute(o, d, simFloods);
  };

  const onMap = (lat: number, lng: number) => {
    if (!picking) return;
    if (picking === "o") {
      setO({ lat, lng, name: "Selected on map" });
      setPicking(d ? null : "d");
    } else if (picking === "d") {
      setD({ lat, lng, name: "Selected on map" });
      setPicking(null);
    } else if (picking === "flood") {
      let floodLat = lat;
      let floodLng = lng;
      // If a route is active and user clicked within 400m of it, snap directly to the road polyline
      if (res?.shortest?.geometry?.length) {
        let minDist = Infinity;
        let snapPoint: [number, number] | null = null;
        const latRad = (lat * Math.PI) / 180;
        for (const [lo, la] of res.shortest.geometry) {
          const d = Math.hypot((la - lat) * 111320, (lo - lng) * 111320 * Math.cos(latRad));
          if (d < minDist) {
            minDist = d;
            snapPoint = [la, lo];
          }
        }
        if (snapPoint && minDist <= 400) {
          floodLat = snapPoint[0];
          floodLng = snapPoint[1];
        }
      }
      const newFlood: SimulatedFlood = {
        id: `sim-${Date.now()}`,
        lat: floodLat,
        lng: floodLng,
        severity: simSeverity,
        label: `Simulated flood point #${simFloods.length + 1}`,
        category: "Waterlogged road",
        radius_m: simSeverity === "critical" ? 400 : simSeverity === "high" ? 300 : 200,
      };
      const updated = [...simFloods, newFlood];
      setSimFloods(updated);
      setPicking(null);
      if (o && d) planRoute(o, d, updated);
    }
  };

  const loadScenario = (s: Scenario) => {
    setO(s.from);
    setD(s.to);
    const floods = [s.flood];
    setSimFloods(floods);
    setFly([s.flood.lat, s.flood.lng]);
    planRoute(s.from, s.to, floods);
  };

  const floodOnRoute = () => {
    if (!res || !res.shortest.geometry.length) return;
    const geom = res.shortest.geometry;
    const mid = geom[Math.floor(geom.length / 2)];
    const newFlood: SimulatedFlood = {
      id: `sim-${Date.now()}`,
      lat: mid[1],
      lng: mid[0],
      severity: simSeverity,
      label: "Simulated flood on shortest route",
      category: "Flooded underpass",
      radius_m: 400,
    };
    const updated = [...simFloods, newFlood];
    setSimFloods(updated);
    setFly([mid[1], mid[0]]);
    if (o && d) planRoute(o, d, updated);
  };

  const removeFlood = (id: string) => {
    const updated = simFloods.filter((f) => f.id !== id);
    setSimFloods(updated);
    if (o && d) planRoute(o, d, updated);
  };

  const clearFloods = () => {
    setSimFloods([]);
    if (o && d) planRoute(o, d, []);
  };

  const best = res ? (res.safer ?? res.shortest) : null;
  const near = new Set<string>(res ? [...res.shortest.incidents, ...(res.safer?.incidents ?? [])].map((i) => i.id) : []);
  const shown = (reports.data?.reports ?? []).filter((r) => !res || near.has(r.id));

  return (
    <div className="flex h-full flex-col-reverse md:flex-row">
      <section className="w-full shrink-0 overflow-y-auto border-t border-charcoal/20 p-5 md:w-[420px] md:border-r md:border-t-0">
        <div className="label mb-1">04 · Safe route planner</div>
        <h1 className="mb-1 text-[1.6rem]">Plan around flooding</h1>
        <p className="mb-4 text-[13px] text-charcoal/75">Compares the quickest road route with an AI-calculated detour avoiding waterlogged zones and simulated floods.</p>

        {/* Flood Simulation Demonstration Box */}
        <div className="mb-5 rounded border-2 border-terracotta/40 bg-terracotta/5 p-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-medium text-terracotta">
              <span>🌊</span>
              <span className="text-xs uppercase tracking-wider">Flood Simulation Demo</span>
            </div>
            {simFloods.length > 0 && (
              <button onClick={clearFloods} className="text-xs text-stone hover:text-terracotta underline">
                Clear ({simFloods.length})
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-charcoal/80">
            Simulate flash floods on roads to see FloodGuard AI dynamically re-route around water hazards:
          </p>

          {/* Preset 1-Click Demo Scenarios */}
          <div className="mt-2.5 space-y-1.5">
            <div className="text-[11px] font-semibold text-stone uppercase tracking-wider">1-Click Scenarios:</div>
            {PRESET_SCENARIOS.map((s, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => loadScenario(s)}
                className="w-full text-left rounded border border-terracotta/20 bg-white px-2.5 py-1.5 text-xs hover:border-terracotta hover:bg-terracotta/10 transition-colors"
              >
                <div className="font-medium text-forest flex items-center justify-between">
                  <span>{s.name}</span>
                  <span className="text-[10px] text-terracotta font-normal">Run Demo →</span>
                </div>
                <div className="text-[11px] text-stone mt-0.5">{s.description}</div>
              </button>
            ))}
          </div>

          {/* Interactive Simulation Controls */}
          <div className="mt-3 pt-2.5 border-t border-terracotta/20 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPicking(picking === "flood" ? null : "flood")}
              className={`btn btn-sm flex-1 ${picking === "flood" ? "btn-danger" : "bg-white"}`}
            >
              {picking === "flood" ? "Tap map to drop flood…" : "📍 Tap Map to Place Flood"}
            </button>
            {res && (
              <button
                type="button"
                onClick={floodOnRoute}
                className="btn btn-sm bg-white hover:bg-terracotta/10 border-terracotta text-terracotta"
                title="Simulate a flood right in the middle of the current shortest route"
              >
                ⚡ Flood Current Route
              </button>
            )}
          </div>

          {/* Severity Picker for custom flood placement */}
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="text-stone text-[11px]">Severity for next flood:</span>
            <div className="flex gap-1">
              {(["moderate", "high", "critical"] as Severity[]).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSimSeverity(sev)}
                  className={`px-1.5 py-0.5 text-[10px] uppercase font-medium rounded border ${
                    simSeverity === sev ? "border-terracotta bg-terracotta text-white" : "border-charcoal/20 bg-white text-stone"
                  }`}
                >
                  {sev}
                </button>
              ))}
            </div>
          </div>

          {/* Active Simulated Floods List */}
          {simFloods.length > 0 && (
            <div className="mt-2.5 pt-2 border-t border-terracotta/15 space-y-1">
              <div className="text-[11px] text-stone font-medium">Active Simulated Floods ({simFloods.length}):</div>
              {simFloods.map((f) => (
                <div key={f.id} className="flex items-center justify-between text-xs bg-white/80 px-2 py-1 border border-terracotta/20">
                  <div className="truncate pr-1">
                    <span className="font-medium text-terracotta">⚠️ {f.label}</span>
                    <span className="text-[10px] text-stone ml-1">({f.severity})</span>
                  </div>
                  <button onClick={() => removeFlood(f.id)} className="text-terracotta hover:font-bold text-xs">×</button>
                </div>
              ))}
            </div>
          )}
        </div>

        <PlaceField label="From" value={o} onChange={(p) => { setO(p); setFly([p.lat, p.lng]); }} onPick={() => setPicking(picking === "o" ? null : "o")} picking={picking === "o"} onLocate={locate(setO)} />
        <PlaceField label="To" value={d} onChange={(p) => { setD(p); setFly([p.lat, p.lng]); }} onPick={() => setPicking(picking === "d" ? null : "d")} picking={picking === "d"} onLocate={locate(setD)} />
        <button className="btn btn-primary w-full" disabled={!o || !d || busy} onClick={go}>{busy ? "Analysing routes…" : "Find safer route"}</button>
        {busy && <Loading label="Fetching routes and testing detours around floods…" />}
        {err && <div className="mt-4"><ErrorState message={err} onRetry={o && d ? go : undefined} /></div>}
        {res && best && (
          <div className="mt-6 space-y-3">
            <div className="label">Result</div>
            <div className={`border-l-4 p-3 text-[13px] ${res.safer ? "border-forest bg-forest/5" : "border-stone bg-white"}`}>
              {res.safer ? (
                <>
                  <div className="font-semibold text-forest flex items-center gap-1.5">
                    <span>🛡️</span> Lower-exposure safe route found!
                  </div>
                  <div className="mt-1 text-charcoal/85">
                    Exposure drops from <strong className="text-terracotta">{Math.round(res.shortest.exposure)}/100</strong> to <strong className="text-forest">{Math.round(res.safer.exposure)}/100</strong>.
                  </div>
                </>
              ) : res.shortest.incidents.length ? (
                <><strong>No safer alternative detour found.</strong> Exposure score: {Math.round(res.shortest.exposure)}/100.</>
              ) : (
                <><strong>No reported or simulated floods near the shortest route.</strong></>
              )}
            </div>
            <RouteCard r={res.shortest} title="Shortest route" color={C_SHORT} note={res.shortest.incidents.length ? "Passes directly within 400 m of flood incident(s)." : "No active reports within 400 m."} />
            {res.safer && <RouteCard r={res.safer} title="Lower-risk safe alternative" color={C_SAFE}
              note={`${(res.safer.distance_km - res.shortest.distance_km >= 0 ? "+" : "") + (res.safer.distance_km - res.shortest.distance_km).toFixed(1)} km, ${(res.safer.duration_min - res.shortest.duration_min >= 0 ? "+" : "") + Math.round(res.safer.duration_min - res.shortest.duration_min)} min vs flooded route.`} />}
            <div className="text-[13px]"><div className="label mb-1">Why</div>
              {res.reasons.map((r, i) => <p key={i} className="mb-1.5 text-charcoal/85">{r}</p>)}</div>
            <p className="text-[11px] text-stone">Routing by OSRM · {res.incidents_considered} active & simulated hazards considered · computed {when(res.computed_at)}.</p>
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
            <Polyline positions={res.shortest.geometry.map(([lo, la]) => [la, lo])} pathOptions={{ color: C_SHORT, weight: 5, dashArray: res.safer ? "2 8" : undefined, lineCap: "round" }} />
            {res.safer && <>
              <Polyline positions={res.safer.geometry.map(([lo, la]) => [la, lo])} pathOptions={{ color: "#F5F2E9", weight: 10 }} />
              <Polyline positions={res.safer.geometry.map(([lo, la]) => [la, lo])} pathOptions={{ color: C_SAFE, weight: 6 }} />
            </>}
          </>}

          {/* Simulated Flood Hazard Areas */}
          {simFloods.map((f) => (
            <Fragment key={f.id}>
              <Circle
                center={[f.lat, f.lng]}
                radius={(f.radius_m ?? 350) * 1.25}
                pathOptions={{
                  className: "flood-zone-ripple",
                  color: SEV_COLOR[f.severity],
                  weight: 2,
                  fillColor: SEV_COLOR[f.severity],
                  fillOpacity: 0.15,
                }}
                interactive={false}
              />
              <Circle
                center={[f.lat, f.lng]}
                radius={f.radius_m ?? 350}
                pathOptions={{
                  className: "flood-zone-circle",
                  color: SEV_COLOR[f.severity],
                  weight: 2.5,
                  dashArray: "6 4",
                  fillColor: SEV_COLOR[f.severity],
                  fillOpacity: 0.38,
                }}
              >
                <Tooltip sticky>
                  <strong>⚠️ Simulated Flood</strong><br />
                  {f.label}<br />
                  {cap(f.severity)} hazard · click badge to remove
                </Tooltip>
              </Circle>
              <Marker
                position={[f.lat, f.lng]}
                icon={L.divIcon({
                  className: "sim-flood-marker-wrap",
                  html: `<div class="sim-flood-badge-icon"><span>⚠️</span><span>SIMULATED FLOOD</span></div>`,
                  iconSize: [120, 24],
                  iconAnchor: [60, 12],
                })}
                eventHandlers={{ click: () => removeFlood(f.id) }}
              >
                <Tooltip direction="top" offset={[0, -10]}>Click to remove</Tooltip>
              </Marker>
            </Fragment>
          ))}

          <IncidentMarkers reports={shown} />
          {o && <CircleMarker center={[o.lat, o.lng]} radius={9} pathOptions={{ color: "#FFF", weight: 3, fillColor: "#193D2D", fillOpacity: 1 }}><Tooltip permanent direction="top">From</Tooltip></CircleMarker>}
          {d && <CircleMarker center={[d.lat, d.lng]} radius={9} pathOptions={{ color: "#FFF", weight: 3, fillColor: "#202722", fillOpacity: 1 }}><Tooltip permanent direction="top">To</Tooltip></CircleMarker>}
        </MapContainer>
        <div className="absolute bottom-6 right-3 z-[400] border border-charcoal/20 bg-ivory/95 p-2 text-xs shadow-md">
          <div className="flex items-center gap-2"><span className="h-1 w-6" style={{ background: C_SHORT }} />Shortest route {res?.safer ? "(Flooded / Exposed)" : ""}</div>
          {res?.safer && <div className="flex items-center gap-2"><span className="h-1 w-6" style={{ background: C_SAFE }} />Lower-risk safe detour</div>}
          {simFloods.length > 0 && <div className="flex items-center gap-2 text-terracotta font-medium"><span>⚠️</span>{simFloods.length} simulated flood(s) active</div>}
          <div className="mt-1 text-stone">
            {picking === "flood"
              ? "📍 Click anywhere on map to simulate a flood area"
              : picking
              ? `Tap the map to set ${picking === "o" ? "origin" : "destination"}`
              : "Click a simulated flood badge on map to remove"}
          </div>
        </div>
      </div>
    </div>
  );
}
