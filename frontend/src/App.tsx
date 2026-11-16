import { useState } from "react";
import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import { api, useAsync } from "./lib/api";
import Overview from "./pages/Overview";
import LiveMap from "./pages/LiveMap";
import ReportPage from "./pages/Report";
import RoutePlanner from "./pages/RoutePlanner";
import WeatherPage from "./pages/WeatherPage";
import AnalyticsPage from "./pages/AnalyticsPage";
import Admin from "./pages/Admin";

const NAV = [
  ["/", "Overview"], ["/map", "Live Flood Map"], ["/report", "Report an Incident"], ["/route", "Safe Route Planner"],
  ["/weather", "Weather Intelligence"], ["/analytics", "Analytics"], ["/admin", "Admin Panel"],
] as const;

export default function App() {
  const [open, setOpen] = useState(false);
  const health = useAsync(api.health, []);
  const loc = useLocation();
  const full = loc.pathname === "/map" || loc.pathname === "/route";
  const nav = (
    <nav aria-label="Primary" className="mt-8 flex-1 space-y-0.5">
      {NAV.map(([to, label], i) => (
        <NavLink key={to} to={to} end={to === "/"} onClick={() => setOpen(false)}
          className={({ isActive }) => `flex items-baseline gap-3 border-l-2 py-2.5 pl-4 pr-3 no-underline transition-all duration-200 rounded-r ${isActive ? "border-terracotta bg-white/10 text-ivory font-medium translate-x-1 shadow-sm" : "border-transparent text-ivory/70 hover:text-ivory hover:bg-white/5"}`}>
          <span className="num text-[11px] text-sage font-medium">{String(i + 1).padStart(2, "0")}</span>
          <span className="text-[14px]">{label}</span>
        </NavLink>
      ))}
    </nav>
  );
  return (
    <div className="flex h-full flex-col md:flex-row">
      <aside className="hidden w-60 shrink-0 flex-col bg-forest p-5 text-ivory md:flex">
        <Brand />{nav}
        <div className="border-t border-ivory/15 pt-3 text-[11px] text-sage">
          {health.data ? <>Storage: {health.data.storage === "supabase" ? "Supabase" : "local demo store"}<br />Incidents expire after {health.data.ttl_hours} h</> : health.error ? "Server unreachable" : "Connecting…"}
        </div>
      </aside>
      <header className="flex items-center justify-between bg-forest px-4 py-3 text-ivory md:hidden">
        <Brand compact />
        <button onClick={() => setOpen(!open)} aria-expanded={open} className="border border-ivory/40 px-3 py-1 text-xs uppercase tracking-wider">{open ? "Close" : "Menu"}</button>
      </header>
      {open && <div className="bg-forest px-4 pb-4 text-ivory md:hidden">{nav}</div>}
      <main className={`min-h-0 flex-1 ${full ? "overflow-hidden" : "overflow-y-auto"}`}>
        <div key={loc.pathname} className="panel-transition h-full">
          <Routes>
            <Route path="/" element={<Page><Overview /></Page>} />
            <Route path="/map" element={<LiveMap />} />
            <Route path="/report" element={<Page><ReportPage /></Page>} />
            <Route path="/route" element={<RoutePlanner />} />
            <Route path="/weather" element={<Page><WeatherPage /></Page>} />
            <Route path="/analytics" element={<Page><AnalyticsPage /></Page>} />
            <Route path="/admin" element={<Page><Admin /></Page>} />
            <Route path="*" element={<Page><h1>Page not found</h1></Page>} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

const Page = ({ children }: { children: React.ReactNode }) => <div className="mx-auto max-w-6xl px-5 py-8 md:px-10 md:py-10">{children}</div>;

function Brand({ compact }: { compact?: boolean }) {
  return (
    <div>
      <div className="font-serif text-2xl leading-none text-ivory">FloodGuard <span className="italic text-sage">AI</span></div>
      {!compact && <div className="mt-2 text-[11px] uppercase tracking-[0.16em] text-sage">Flood intelligence &amp; safer routes</div>}
    </div>
  );
}
