import { useEffect, useMemo, useState } from "react";
import { Circle, MapContainer, Tooltip } from "react-leaflet";
import { Link, useSearchParams } from "react-router-dom";
import { Basemap, Base, ClickHandler, FlyTo, HistoryLayer, IncidentMarkers, UserMarker, ZoneLayer } from "../components/MapParts";
import { IncidentPanel, RiskPanel } from "../components/Panels";
import { ErrorState } from "../components/ui";
import { api, useAsync } from "../lib/api";
import type { Report, RiskResult, Severity } from "../lib/types";
import { CENTER, SEVERITIES, SEV_COLOR, cap, getPosition, when } from "../lib/util";

const RAIN = "#4F7083";

export default function LiveMap() {
  const [sp] = useSearchParams();
  const reports = useAsync(api.reports, []);
  const zones = useAsync(api.zones, []);
  const hist = useAsync(api.historical, []);
  const [layers, setLayers] = useState({ incidents: true, zones: true, history: true, rain: false, demo: true });
  const [sevOn, setSevOn] = useState<Record<Severity, boolean>>({ low: true, moderate: true, high: true, critical: true });
  const [base, setBase] = useState<Base>("osm");
  const [open, setOpen] = useState(typeof window !== "undefined" && window.innerWidth >= 768);
  const [sel, setSel] = useState<Report | null>(null);
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(null);
  const [risk, setRisk] = useState<{ data: RiskResult | null; loading: boolean; error: string | null }>({ data: null, loading: false, error: null });
  const [me, setMe] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [fly, setFly] = useState<[number, number] | null>(sp.get("lat") ? [Number(sp.get("lat")), Number(sp.get("lng"))] : null);
  const [geoErr, setGeoErr] = useState<string | null>(null);
  const rain = useAsync(() => (layers.rain ? api.rainGrid() : Promise.resolve(null)), [layers.rain]);

  const assess = (lat: number, lng: number) => {
    setSel(null); setPoint({ lat, lng }); setRisk({ data: null, loading: true, error: null });
    api.risk(lat, lng).then((d) => setRisk({ data: d, loading: false, error: null }), (e) => setRisk({ data: null, loading: false, error: e.message }));
  };
  useEffect(() => { if (sp.get("assess") && sp.get("lat")) assess(Number(sp.get("lat")), Number(sp.get("lng"))); }, []); // eslint-disable-line
  useEffect(() => {
    const f = sp.get("focus");
    if (f && reports.data) { const r = reports.data.reports.find((x) => x.id === f); if (r) { setSel(r); setFly([r.lat, r.lng]); } }
  }, [reports.data]); // eslint-disable-line

  const visible = useMemo(() => (reports.data?.reports ?? []).filter((r) => sevOn[r.severity] && (layers.demo || !r.is_demo)), [reports.data, sevOn, layers.demo]);
  const locate = async () => {
    setGeoErr(null);
    try { const p = await getPosition(); setMe(p); setFly([p.lat, p.lng]); } catch (e) { setGeoErr((e as Error).message); }
  };
  const tog = (k: keyof typeof layers) => setLayers((l) => ({ ...l, [k]: !l[k] }));
  const side = sel || point;

  return (
    <div className="relative h-full min-h-[480px]">
      <MapContainer center={CENTER} zoom={12} className="h-full w-full" zoomControl={true}>
        <Basemap kind={base} />
        <FlyTo to={fly} />
        <ClickHandler onClick={assess} />
        {layers.zones && zones.data && <ZoneLayer zones={zones.data.zones} />}
        {layers.rain && rain.data?.points.map((p, i) => (
          <Circle key={i} center={[p.lat, p.lng]} radius={rain.data!.radius_m} pathOptions={{ className: "rain-pulse-cell", stroke: false, fillColor: RAIN, fillOpacity: Math.min(0.65, 0.08 + p.precipitation / 10) }}>
            <Tooltip sticky>{p.precipitation.toFixed(1)} mm/h · Open-Meteo</Tooltip>
          </Circle>
        ))}
        {layers.history && hist.data && <HistoryLayer sites={hist.data.sites} />}
        {layers.incidents && <IncidentMarkers reports={visible} selectedId={sel?.id} onSelect={(r) => { setPoint(null); setSel(r); }} />}
        <UserMarker pos={me} />
        {point && <Circle center={[point.lat, point.lng]} radius={60} pathOptions={{ color: "#202722", weight: 2, fillOpacity: 0.15 }} />}
      </MapContainer>

      {/* Layer panel */}
      <div className="absolute left-3 top-3 z-[500] w-[250px] max-w-[calc(100%-1.5rem)]">
        <button className="btn btn-sm mb-2 bg-ivory md:hidden" onClick={() => setOpen(!open)}>{open ? "Hide layers" : "Layers & legend"}</button>
        <div className={`panel max-h-[calc(100vh-9rem)] overflow-auto p-4 ${open ? "" : "hidden md:block"}`}>
          <div className="label mb-2">Layers</div>
          {([["incidents", "Incident reports"], ["zones", "Flood-risk zones"], ["history", "Historical flood sites"], ["rain", "Rainfall (Open-Meteo)"], ["demo", "Demonstration data"]] as const).map(([k, l]) => (
            <label key={k} className="flex cursor-pointer items-center gap-2 py-1 text-[13px]">
              <input type="checkbox" className="accent-[#193D2D]" checked={layers[k]} onChange={() => tog(k)} />{l}
            </label>
          ))}
          <div className="rule my-3" />
          <div className="label mb-2">Severity filter</div>
          <div className="flex flex-wrap gap-1.5">
            {SEVERITIES.map((s) => (
              <button key={s} aria-pressed={sevOn[s]} onClick={() => setSevOn((o) => ({ ...o, [s]: !o[s] }))}
                className={`border px-2 py-1 text-xs ${sevOn[s] ? "border-charcoal bg-white" : "border-charcoal/20 text-stone line-through"}`}>
                <span className="mr-1 inline-block h-2 w-2" style={{ background: SEV_COLOR[s] }} />{cap(s)}
              </button>
            ))}
          </div>
          <div className="rule my-3" />
          <div className="label mb-2">Basemap</div>
          <div className="grid grid-cols-2 gap-1.5">
            {([
              ["osm", "Street (OSM)"],
              ["hot", "Humanitarian"],
              ["topo", "Terrain (Esri)"],
              ["satellite", "Satellite"],
            ] as const).map(([b, label]) => {
              const active = base === b || (base === "plan" && b === "osm") || (base === "terrain" && b === "topo");
              return (
                <button
                  key={b}
                  onClick={() => setBase(b)}
                  aria-pressed={active}
                  className={`border border-forest px-2 py-1.5 text-xs text-center transition-colors ${
                    active ? "bg-forest text-ivory font-medium" : "bg-white text-forest hover:bg-forest/10"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <button className="btn btn-sm mt-3 w-full" onClick={locate}>Show my location</button>
          {geoErr && <p className="mt-2 text-xs text-terracotta">{geoErr}</p>}
          <div className="rule my-3" />
          <div className="label mb-2">Legend</div>
          <ul className="space-y-1 text-xs">
            {SEVERITIES.map((s) => <li key={s} className="flex items-center gap-2"><span className="h-3 w-3 rounded-full border border-white" style={{ background: SEV_COLOR[s] }} />{cap(s)} severity / risk zone</li>)}
            <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-full border-2 border-charcoal bg-stone" />Verified incident (solid)</li>
            <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-full border-2 border-white bg-stone/60" />Unverified incident (paler)</li>
            <li className="flex items-center gap-2"><span className="ml-0.5 h-2.5 w-2.5 rotate-45 border-[1.5px] border-charcoal bg-ivory" />Historical flood site</li>
            <li className="flex items-center gap-2"><span className="h-3 w-3" style={{ background: RAIN, opacity: 0.6 }} />Rainfall intensity</li>
            <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-full border-2 border-white bg-forest" />Your location</li>
          </ul>
          <p className="mt-3 text-[11px] leading-snug text-stone">Zones are calculated estimates from historical sites and active incidents. Click anywhere on the map for a full assessment.</p>
        </div>
      </div>

      {/* Status strip */}
      <div className="absolute bottom-6 left-3 z-[400] hidden max-w-[60%] border border-charcoal/20 bg-ivory/95 px-3 py-1.5 text-xs md:block">
        {reports.loading ? "Loading incidents…" : reports.error ? <span className="text-terracotta">{reports.error}</span> :
          <>{visible.length} incident{visible.length === 1 ? "" : "s"} shown · updated {when(reports.data!.fetched_at)} · <button className="underline" onClick={reports.reload}>refresh</button></>}
        {layers.rain && rain.error && <span className="ml-2 text-terracotta">Rainfall: {rain.error}</span>}
        {layers.rain && rain.data && <span className="ml-2 text-stone">Rainfall {when(rain.data.fetched_at)}</span>}
      </div>

      {/* Detail panel */}
      {side && (
        <div className="absolute inset-x-0 bottom-0 z-[600] max-h-[60%] md:inset-x-auto md:bottom-auto md:right-3 md:top-3 md:max-h-[calc(100%-1.5rem)] md:w-[360px]">
          {sel ? <IncidentPanel r={sel} onClose={() => setSel(null)} onAssess={() => assess(sel.lat, sel.lng)} />
            : <RiskPanel point={point!} risk={risk.data} loading={risk.loading} error={risk.error} onClose={() => setPoint(null)} />}
        </div>
      )}
      {!side && (
        <div className="absolute bottom-6 right-3 z-[400] hidden border border-charcoal/20 bg-ivory/95 px-3 py-2 text-xs md:block">
          Click an incident for details, or anywhere for a risk assessment. <Link to="/report">Report a flood</Link>
        </div>
      )}
      {reports.error && <div className="absolute left-1/2 top-3 z-[700] w-[min(480px,90%)] -translate-x-1/2"><ErrorState message={reports.error} onRetry={reports.reload} /></div>}
    </div>
  );
}
