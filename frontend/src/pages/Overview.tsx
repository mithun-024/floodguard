import { MapContainer } from "react-leaflet";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { Basemap, IncidentMarkers, ZoneLayer } from "../components/MapParts";
import { DataTag, Empty, ErrorState, Loading, PageHeader, SevChip, Stat } from "../components/ui";
import { api, onReportsChanged, useAsync } from "../lib/api";
import { CENTER, CITY, ago, getPosition, when } from "../lib/util";

export default function Overview() {
  const nav = useNavigate();
  const reports = useAsync(api.reports, []);
  const an = useAsync(api.analytics, []);
  const wx = useAsync(() => api.weather(), []);
  const zones = useAsync(api.zones, []);
  const [geoErr, setGeoErr] = useState<string | null>(null);

  useEffect(() => {
    return onReportsChanged(() => {
      reports.reload();
      an.reload();
      zones.reload();
    });
  }, [reports, an, zones]);

  const latest = (reports.data?.reports ?? []).slice(0, 6);
  const t = an.data?.totals;

  return (
    <>
      <PageHeader kicker={`Overview · ${CITY}`} title="Where the water is, and how to get around it">
        FloodGuard AI combines terrain, rainfall, historical flood sites and citizen reports into one map, then plans routes that avoid reported flooding.
      </PageHeader>
      <div className="grid gap-10 lg:grid-cols-[1fr_440px]">
        <div>
          <div className="grid grid-cols-2 gap-x-6 divide-charcoal/15 border-y border-charcoal/15 md:grid-cols-4 md:divide-x">
            <Stat value={t ? t.active : "—"} label="Active incidents" note={t ? `${t.verified} verified` : undefined} />
            <div className="md:pl-5"><Stat value={t ? t.pending : "—"} label="Awaiting review" /></div>
            <div className="md:pl-5"><Stat value={t ? t.high_risk_locations : "—"} label="High-risk locations" note="calculated" /></div>
            <div className="md:pl-5"><Stat value={wx.data ? <>{wx.data.current.precipitation.toFixed(1)}<span className="text-sm"> mm/h</span></> : "—"} label="Rainfall now" note={wx.data ? wx.data.current.intensity : wx.error ? "unavailable" : undefined} /></div>
          </div>
          {(an.error || wx.error) && <p className="mt-2 text-xs text-terracotta">{an.error ?? `Rainfall: ${wx.error}`}</p>}
          {wx.data && <p className="mt-2 text-xs text-stone">Rainfall from Open-Meteo, observation time {wx.data.observation_time.replace("T", " ")}.</p>}

          <div className="mt-8 flex items-baseline justify-between"><h2>Latest reports</h2><Link to="/map" className="text-[13px]">Open live map →</Link></div>
          {reports.loading && <Loading />}
          {reports.error && <ErrorState message={reports.error} onRetry={reports.reload} />}
          {reports.data && latest.length === 0 && <Empty title="No active incidents">Nothing is currently reported. If you see flooding, please report it.</Empty>}
          {latest.length > 0 && (
            <ul className="mt-2 divide-y divide-charcoal/10 border-y border-charcoal/10">
              {latest.map((r) => (
                <li key={r.id}><Link to={`/map?focus=${r.id}`} className="flex items-center justify-between gap-3 py-2.5 no-underline hover:bg-white">
                  <span><span className="font-medium">{r.category}</span> <span className="text-stone">· {r.location_label ?? "unnamed location"}</span></span>
                  <span className="flex shrink-0 items-center gap-3 text-xs"><SevChip s={r.severity} /><span className="w-16 text-right text-stone">{ago(r.reported_at)}</span></span>
                </Link></li>
              ))}
            </ul>
          )}

          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            <Link to="/report" className="btn btn-primary no-underline">Report a flood</Link>
            <Link to="/route" className="btn no-underline">Find a safer route</Link>
            <button className="btn" onClick={async () => { setGeoErr(null); try { const p = await getPosition(); nav(`/map?lat=${p.lat}&lng=${p.lng}&assess=1`); } catch (e) { setGeoErr((e as Error).message); } }}>Risk at my location</button>
          </div>
          {geoErr && <p className="mt-2 text-xs text-terracotta">{geoErr}</p>}
        </div>

        <div>
          <div className="relative h-[420px] border border-charcoal/25">
            <MapContainer center={CENTER} zoom={11} className="h-full w-full" scrollWheelZoom={false}>
              <Basemap kind="plan" />
              {zones.data && <ZoneLayer zones={zones.data.zones} />}
              <IncidentMarkers reports={reports.data?.reports ?? []} />
            </MapContainer>
          </div>
          <p className="mt-2 text-xs text-stone">Preview. {reports.data ? `Updated ${when(reports.data.fetched_at)}.` : ""} <Link to="/map">Open the full map</Link> for layers, rainfall and assessments.</p>
        </div>
      </div>

      <section className="mt-12 border-t border-charcoal/15 pt-6">
        <h2 className="mb-1">About the data on this site</h2>
        <p className="mb-4 max-w-3xl text-[13px] text-charcoal/80">Every figure is labelled by origin. The risk score is a transparent weighted rule set (elevation 30%, rainfall 30%, history 20%, active incidents 20%), not a trained predictive model.</p>
        <div className="grid gap-6 text-[13px] md:grid-cols-4">
          <div><DataTag t="external" /><p className="mt-1.5">SRTM elevation and Open-Meteo rainfall, fetched live from public services.</p></div>
          <div><DataTag t="calculated" /><p className="mt-1.5">Risk zones, scores and route exposure derived by FloodGuard’s own rules.</p></div>
          <div><DataTag t="citizen" /><p className="mt-1.5">Reports submitted by the public. Unverified until a moderator reviews them.</p></div>
          <div><DataTag t="demonstration" /><p className="mt-1.5">Sample historical sites and incidents{t ? ` (${t.demo_reports} reports)` : ""} used where no official dataset is available.</p></div>
        </div>
      </section>
    </>
  );
}
