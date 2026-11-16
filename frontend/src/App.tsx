import { useState } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { api, useAsync } from "./lib/api";
import Dashboard7Panels from "./components/Dashboard7Panels";
import Overview from "./pages/Overview";
import LiveMap from "./pages/LiveMap";
import ReportPage from "./pages/Report";
import RoutePlanner from "./pages/RoutePlanner";
import WeatherPage from "./pages/WeatherPage";
import AnalyticsPage from "./pages/AnalyticsPage";
import Admin from "./pages/Admin";
import { Compass, Navigation, AlertTriangle, Shield, BarChart3, CloudRain } from "lucide-react";

const STANDALONE_NAV = [
  ["/", "7-Panel Dashboard"],
  ["/map", "Live Flood Map"],
  ["/report", "Report an Incident"],
  ["/route", "Safe Route Planner"],
  ["/weather", "Weather Intelligence"],
  ["/analytics", "Analytics"],
  ["/admin", "Admin Panel"],
] as const;

export default function App() {
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const health = useAsync(api.health, []);

  // Main page is the premium 7-panel scrolling dashboard
  if (loc.pathname === "/") {
    return <Dashboard7Panels />;
  }

  const isFullMap = loc.pathname === "/map" || loc.pathname === "/route";

  return (
    <div className="flex h-screen flex-col bg-darkBg text-textMain selection:bg-teal selection:text-darkBg">
      {/* Top Header for Standalone Pages */}
      <header className="border-b border-borders/80 bg-panel/90 backdrop-blur-md px-4 py-3 flex items-center justify-between shrink-0 z-50">
        <div className="flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2 no-underline">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-teal opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-teal shadow-glowTeal" />
            </span>
            <span className="font-mono text-sm font-bold tracking-wider text-textMain">
              FLOODGUARD <span className="text-teal font-extrabold">// AI</span>
            </span>
          </Link>
          <span className="hidden sm:inline-block font-mono text-[11px] text-textMuted border-l border-borders pl-3">
            Standalone Console
          </span>
        </div>

        {/* Quick Nav Links */}
        <nav className="hidden lg:flex items-center gap-1 font-mono text-xs">
          {STANDALONE_NAV.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `px-2.5 py-1 rounded transition-colors ${
                  isActive
                    ? "bg-teal/15 text-teal border border-teal/40 font-medium"
                    : "text-textMuted hover:text-textMain hover:bg-secondary/60"
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link to="/" className="btn btn-sm btn-primary text-xs font-mono">
            ← 7-Panel Dashboard
          </Link>
          <button
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="btn btn-sm border-borders bg-secondary lg:hidden font-mono text-xs"
          >
            {open ? "Close" : "Menu"}
          </button>
        </div>
      </header>

      {/* Mobile Menu Dropdown */}
      {open && (
        <div className="bg-panel border-b border-borders p-4 space-y-2 lg:hidden font-mono text-xs z-40">
          {STANDALONE_NAV.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `block px-3 py-2 rounded ${
                  isActive ? "bg-teal/20 text-teal font-bold" : "text-textMuted hover:text-textMain"
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </div>
      )}

      {/* Main Content Area for Standalone Route */}
      <main className={`min-h-0 flex-1 ${isFullMap ? "overflow-hidden" : "overflow-y-auto"}`}>
        <Routes>
          <Route path="/overview" element={<Page><Overview /></Page>} />
          <Route path="/map" element={<LiveMap />} />
          <Route path="/report" element={<Page><ReportPage /></Page>} />
          <Route path="/route" element={<RoutePlanner />} />
          <Route path="/weather" element={<Page><WeatherPage /></Page>} />
          <Route path="/analytics" element={<Page><AnalyticsPage /></Page>} />
          <Route path="/admin" element={<Page><Admin /></Page>} />
          <Route
            path="*"
            element={
              <Page>
                <div className="text-center py-16">
                  <h1 className="text-2xl font-bold font-mono text-risk-critical">404 // NOT FOUND</h1>
                  <p className="mt-2 text-textMuted font-mono text-xs">The requested telemetry corridor does not exist.</p>
                  <Link to="/" className="btn btn-primary mt-4 font-mono text-xs">
                    Return to Mission Control
                  </Link>
                </div>
              </Page>
            }
          />
        </Routes>
      </main>
    </div>
  );
}

const Page = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto max-w-6xl px-4 py-8 md:px-8 md:py-10">{children}</div>
);
