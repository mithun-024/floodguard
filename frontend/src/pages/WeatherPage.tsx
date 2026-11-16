import { useMemo, useState } from "react";
import { ErrorState, Loading, PageHeader, Stat } from "../components/ui";
import { api, useAsync } from "../lib/api";
import type { Weather } from "../lib/types";
import { CENTER, CITY, getPosition, when } from "../lib/util";

function Bars({ w }: { w: Weather }) {
  const max = Math.max(2, ...w.hourly.map((h) => h.precipitation));
  const W = 840, H = 170, bw = W / w.hourly.length;
  const isAllZero = w.hourly.every((h) => h.precipitation === 0);

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H + 28}`} className="w-full" role="img" aria-label="Hourly precipitation, past 12 hours and next 36 hours">
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1="0" x2={W} y1={H - H * f} y2={H - H * f} stroke="#202722" strokeOpacity=".1" />
            <text x="2" y={H - H * f - 3} fontSize="10" fill="#85857B">{(max * f).toFixed(1)} mm/h</text>
          </g>
        ))}

        {/* Rain bars */}
        {w.hourly.map((h, i) => {
          const barH = (h.precipitation / max) * H;
          return (
            <rect
              key={i}
              x={i * bw + 1}
              width={bw - 2}
              y={H - barH}
              height={Math.max(h.precipitation > 0 ? 3 : 0, barH)}
              fill={i <= w.now_index ? "#85857B" : "#193D2D"}
              opacity={i <= w.now_index ? 0.7 : 0.9}
            >
              <title>{h.time.slice(11)} · {h.precipitation.toFixed(1)} mm/h{h.probability != null ? ` · ${h.probability}% chance` : ""}</title>
            </rect>
          );
        })}

        {/* Baseline line */}
        <line x1="0" x2={W} y1={H} y2={H} stroke="#202722" strokeWidth="1.5" strokeOpacity=".3" />

        {/* "now" marker */}
        <line x1={w.now_index * bw + bw / 2} x2={w.now_index * bw + bw / 2} y1="0" y2={H} stroke="#C85C45" strokeWidth="1.5" strokeDasharray="4 3" />
        <text x={w.now_index * bw + bw / 2 + 4} y="12" fontSize="11" fill="#C85C45" fontWeight="bold">now</text>

        {/* Time labels */}
        {w.hourly.map((h, i) => (i % 6 === 0 ? <text key={i} x={i * bw} y={H + 16} fontSize="10" fill="#85857B">{h.time.slice(11, 16)}</text> : null))}
      </svg>

      {isAllZero && (
        <div className="mt-2 text-center text-xs text-stone italic">
          Zero precipitation recorded or forecast in this 48-hour window. The area is experiencing dry conditions.
        </div>
      )}
    </div>
  );
}

export default function WeatherPage() {
  const [loc, setLoc] = useState<{ lat: number; lng: number; name: string }>({ lat: CENTER[0], lng: CENTER[1], name: CITY });
  const [geoErr, setGeoErr] = useState<string | null>(null);
  const [simMonsoon, setSimMonsoon] = useState(false);
  const w = useAsync(() => api.weather(loc.lat, loc.lng), [loc.lat, loc.lng]);

  const liveData = w.data;

  // Active Weather with Monsoon Simulator Support
  const d: Weather | null = useMemo(() => {
    if (!liveData) return null;
    if (!simMonsoon) return liveData;

    const copy = JSON.parse(JSON.stringify(liveData)) as Weather;
    copy.current.precipitation = 18.5;
    copy.current.intensity = "Heavy";
    copy.current.condition = "Severe Monsoon Downpour";
    copy.stats.past24h_mm = 42.6;
    copy.stats.next24h_mm = 68.4;
    copy.stats.peak_next24h_mm_h = 24.8;
    copy.stats.peak_time = new Date(Date.now() + 3600000 * 2).toISOString();
    copy.stats.trend = "Rapidly rising";

    // Inject simulated hourly bell curve
    copy.hourly = copy.hourly.map((h, i) => {
      const curve = Math.sin((i / 48) * Math.PI) * 1.5 + 0.5;
      const simP = Number((curve * 16.5).toFixed(1));
      return {
        ...h,
        precipitation: Math.max(0, simP),
        probability: Math.min(100, Math.round(75 + curve * 20)),
      };
    });
    return copy;
  }, [liveData, simMonsoon]);

  return (
    <>
      <PageHeader kicker="05 · Weather intelligence" title={`Rainfall conditions — ${loc.name}`}>
        Current precipitation, the next 36 hours and daily totals from Open-Meteo. Rainfall is one of four inputs to the flood-risk score.
      </PageHeader>

      {/* Action Controls & Simulation Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-charcoal/15 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn btn-sm" onClick={async () => { setGeoErr(null); try { const p = await getPosition(); setLoc({ lat: p.lat, lng: p.lng, name: "your location" }); } catch (e) { setGeoErr((e as Error).message); } }}>Use my location</button>
          <button className="btn btn-sm" onClick={() => setLoc({ lat: CENTER[0], lng: CENTER[1], name: CITY })}>{CITY} centre</button>
          <button className="btn btn-sm" onClick={() => setLoc({ lat: 25.297, lng: 91.732, name: "Cherrapunji (Rain Capital)" })}>Cherrapunji</button>
          <button className="btn btn-sm" onClick={w.reload}>Refresh</button>
          {geoErr && <span className="text-xs text-terracotta">{geoErr}</span>}
        </div>

        {/* Demo Monsoon Toggle */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSimMonsoon(!simMonsoon)}
            className={`btn btn-sm ${simMonsoon ? "btn-danger font-semibold" : "border-charcoal bg-forest text-ivory"}`}
          >
            {simMonsoon ? "✓ Simulating Monsoon (18.5 mm/h)" : "⚡ Simulate Monsoon Storm (Demo)"}
          </button>
        </div>
      </div>

      {simMonsoon && (
        <div className="mb-6 rounded border border-terracotta/40 bg-terracotta/10 p-3 text-xs text-terracotta">
          <strong>Demo Active:</strong> Simulating Bangalore under a heavy Southwest Monsoon cloudburst (18.5 mm/h). Notice how hourly precipitation, peak forecast, and trend update dynamically.
        </div>
      )}

      {w.loading && <Loading label="Fetching Open-Meteo data…" />}
      {w.error && <ErrorState message={w.error} onRetry={w.reload} />}

      {d && (
        <>
          <div className="grid gap-x-8 divide-y divide-charcoal/15 border-y border-charcoal/15 md:grid-cols-4 md:divide-x md:divide-y-0">
            <Stat value={<>{d.current.precipitation.toFixed(1)}<span className="text-base"> mm/h</span></>} label="Rainfall now" note={`${d.current.intensity} · ${d.current.condition}`} />
            <div className="md:pl-6"><Stat value={<>{d.stats.past24h_mm}<span className="text-base"> mm</span></>} label="Past 24 hours" /></div>
            <div className="md:pl-6"><Stat value={<>{d.stats.next24h_mm}<span className="text-base"> mm</span></>} label="Next 24 hours" note={d.stats.peak_time ? `Peak ${d.stats.peak_next24h_mm_h} mm/h at ${d.stats.peak_time.slice(11, 16)}` : undefined} /></div>
            <div className="md:pl-6"><Stat value={d.stats.trend} label="Rainfall trend" note="Next 6 h vs previous 6 h" /></div>
          </div>

          <section className="mt-8">
            <div className="flex items-baseline justify-between mb-2">
              <h2>Hourly precipitation</h2>
              <span className="text-xs text-stone">Grey: last 12 hours · green: forecast.</span>
            </div>
            <Bars w={d} />
          </section>

          <section className="mt-8 grid gap-8 md:grid-cols-[1fr_280px]">
            <div>
              <h2 className="mb-2">Daily outlook</h2>
              <table className="w-full text-left text-[13px]">
                <thead className="label">
                  <tr>
                    <th className="py-2 font-medium">Date</th>
                    <th className="font-medium">Conditions</th>
                    <th className="text-right font-medium">Rain</th>
                    <th className="text-right font-medium">Chance</th>
                    <th className="text-right font-medium">Temp</th>
                  </tr>
                </thead>
                <tbody>
                  {d.daily.map((x) => (
                    <tr key={x.date} className="border-t border-charcoal/10">
                      <td className="py-2">{new Date(x.date).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</td>
                      <td>{x.condition}</td>
                      <td className="num text-right">{x.precipitation_sum} mm</td>
                      <td className="num text-right">{x.probability ?? "—"}%</td>
                      <td className="num text-right">{Math.round(x.tmin)}–{Math.round(x.tmax)}°C</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="text-[13px]">
              <h2 className="mb-2">Right now</h2>
              <dl className="grid grid-cols-2 gap-y-1.5">
                <dt className="text-stone">Temperature</dt>
                <dd className="num">{d.current.temperature}°C</dd>
                <dt className="text-stone">Humidity</dt>
                <dd className="num">{d.current.humidity}%</dd>
                <dt className="text-stone">Wind</dt>
                <dd className="num">{d.current.wind} km/h</dd>
              </dl>
            </div>
          </section>

          <p className="mt-8 border-t border-charcoal/15 pt-3 text-xs text-stone">
            Source: {d.source}. Observation time {d.current ? d.observation_time.replace("T", " ") : ""} ({d.timezone}); retrieved {when(d.fetched_at)}. Open-Meteo responses are cached for up to 10 minutes. Rainfall intensity classes: light &lt; 2.5, moderate &lt; 7.6, heavy &lt; 50 mm/h.
          </p>
        </>
      )}
    </>
  );
}
