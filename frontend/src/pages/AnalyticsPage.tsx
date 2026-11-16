import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ErrorState, Loading, PageHeader, SevChip, Stat } from "../components/ui";
import { api, onReportsChanged, useAsync } from "../lib/api";
import { SEVERITIES, SEV_COLOR, cap, when } from "../lib/util";

export default function AnalyticsPage() {
  const a = useAsync(api.analytics, []);

  useEffect(() => {
    return onReportsChanged(() => {
      a.reload();
    });
  }, [a]);

  if (a.loading) return <Loading />;
  if (a.error || !a.data) return <ErrorState message={a.error ?? "No data"} onRetry={a.reload} />;
  const d = a.data, t = d.totals;
  const maxSev = Math.max(1, ...SEVERITIES.map((s) => d.severity_all[s]));
  const maxDay = Math.max(1, ...d.daily.map((x) => x.count));
  const maxYr = Math.max(1, ...d.historical_by_year.map(([, n]) => n));
  return (
    <>
      <PageHeader kicker="06 · Analytics" title="Flood reports in numbers">Figures include {t.demo_reports} demonstration reports and {t.citizen_reports} citizen submission{t.citizen_reports === 1 ? "" : "s"}. Rejected reports are excluded from hotspots.</PageHeader>
      <div className="grid grid-cols-2 gap-x-6 divide-charcoal/15 border-y border-charcoal/15 md:grid-cols-5 md:divide-x">
        <Stat value={t.total} label="Total reports" />
        <div className="md:pl-5"><Stat value={t.active} label="Active incidents" /></div>
        <div className="md:pl-5"><Stat value={t.verified} label="Verified" /></div>
        <div className="md:pl-5"><Stat value={t.high_risk_locations} label="High-risk locations" note="score ≥ 50" /></div>
        <div className="md:pl-5"><Stat value={t.resolved + t.expired} label="Resolved or expired" /></div>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-2">
        <section>
          <h2 className="mb-3">Severity distribution</h2>
          <p className="mb-3 text-xs text-stone">All reports ({d.severity_active.low + d.severity_active.moderate + d.severity_active.high + d.severity_active.critical} currently active)</p>
          {SEVERITIES.map((s) => (
            <div key={s} className="mb-2 grid grid-cols-[80px_1fr_70px] items-center gap-3 text-[13px]">
              <SevChip s={s} />
              <div className="h-4 bg-charcoal/8"><div className="h-full" style={{ width: `${(d.severity_all[s] / maxSev) * 100}%`, background: SEV_COLOR[s] }} /></div>
              <span className="num text-right">{d.severity_all[s]} <span className="text-stone">({d.severity_active[s]} active)</span></span>
            </div>
          ))}
        </section>
        <section>
          <h2 className="mb-3">Reports per day, last 14 days</h2>
          <svg viewBox="0 0 420 140" className="w-full" role="img" aria-label="Reports per day">
            {d.daily.map((x, i) => (
              <g key={x.date}>
                <rect x={i * 30 + 3} width="24" y={110 - (x.count / maxDay) * 100} height={(x.count / maxDay) * 100} fill="#193D2D"><title>{x.date}: {x.count}</title></rect>
                {x.count > 0 && <text x={i * 30 + 15} y={106 - (x.count / maxDay) * 100} fontSize="10" textAnchor="middle" fill="#202722">{x.count}</text>}
                {i % 2 === 0 && <text x={i * 30 + 15} y="126" fontSize="9" textAnchor="middle" fill="#85857B">{x.date.slice(8)}/{x.date.slice(5, 7)}</text>}
              </g>
            ))}
            <line x1="0" x2="420" y1="110" y2="110" stroke="#202722" strokeOpacity=".3" />
          </svg>
        </section>
        <section>
          <h2 className="mb-3">Historical flood sites by year</h2>
          <p className="mb-3 text-xs text-stone">Demonstration dataset — approximate, compiled from press coverage.</p>
          {d.historical_by_year.map(([y, n]) => (
            <div key={y} className="mb-1.5 grid grid-cols-[48px_1fr_28px] items-center gap-3 text-[13px]"><span className="num">{y}</span>
              <div className="h-3 bg-charcoal/8"><div className="h-full bg-stone" style={{ width: `${(n / maxYr) * 100}%` }} /></div><span className="num text-right">{n}</span></div>
          ))}
        </section>
        <section>
          <h2 className="mb-3">Highest-risk locations</h2>
          <p className="mb-2 text-xs text-stone">Calculated: historical susceptibility plus active incidents nearby.</p>
          <ul className="divide-y divide-charcoal/10 border-y border-charcoal/10 text-[13px]">
            {d.high_risk.length === 0 && <li className="py-3 text-stone">No location currently scores 50 or above.</li>}
            {d.high_risk.map((h) => (
              <li key={h.name} className="flex items-center justify-between py-2"><Link to={`/map?lat=${h.lat}&lng=${h.lng}&assess=1`}>{h.name}</Link>
                <span className="flex items-center gap-3"><SevChip s={h.level} /><span className="num w-8 text-right">{Math.round(h.score)}</span></span></li>))}
          </ul>
        </section>
      </div>

      <section className="mt-10">
        <h2 className="mb-2">Geographic flood hotspots</h2>
        <p className="mb-2 text-xs text-stone">Reports grouped into ~1 km grid cells.</p>
        <table className="w-full text-left text-[13px]"><thead className="label"><tr><th className="py-2 font-medium">Nearest known site</th><th className="font-medium">Cell centre</th><th className="text-right font-medium">Reports</th><th className="font-medium pl-6">Worst severity</th><th /></tr></thead>
          <tbody>{d.hotspots.map((h, i) => (
            <tr key={i} className="border-t border-charcoal/10"><td className="py-2">{h.nearest_site ?? "—"}</td><td className="num text-stone">{h.lat.toFixed(2)}, {h.lng.toFixed(2)}</td><td className="num text-right">{h.count}</td>
              <td className="pl-6">{cap(h.max_severity)}</td><td className="text-right"><Link to={`/map?lat=${h.lat}&lng=${h.lng}`}>View map</Link></td></tr>))}</tbody></table>
      </section>
      <p className="mt-8 border-t border-charcoal/15 pt-3 text-xs text-stone">Generated {when(d.generated_at)}.</p>
    </>
  );
}
