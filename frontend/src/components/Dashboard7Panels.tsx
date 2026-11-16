import React, { useEffect, useMemo, useRef, useState } from "react";
import { Circle, MapContainer, Tooltip } from "react-leaflet";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowDown,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Clock,
  CloudRain,
  Compass,
  Cpu,
  Database,
  Droplets,
  ExternalLink,
  Flame,
  Globe,
  Layers,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  Shield,
  Sliders,
  Sparkles,
  Thermometer,
  Wind,
  X,
} from "lucide-react";
import {
  Base,
  Basemap,
  ClickHandler,
  FlyTo,
  HistoryLayer,
  IncidentMarkers,
  UserMarker,
  ZoneLayer,
} from "./MapParts";
import { IncidentPanel, RiskPanel } from "./Panels";
import { DataTag, Empty, ErrorState, Loading, SevChip } from "./ui";
import { api, useAsync } from "../lib/api";
import type { Report, RiskResult, Severity, Weather } from "../lib/types";
import {
  CENTER,
  CITY,
  SEVERITIES,
  SEV_COLOR,
  ago,
  cap,
  getPosition,
  when,
} from "../lib/util";

// Modal Pages
import RoutePlanner from "../pages/RoutePlanner";
import ReportPage from "../pages/Report";
import Admin from "../pages/Admin";

const RAIN_COLOR = "#00B8D9";

const HOTSPOT_PRESETS = [
  { name: "Koramangala 80ft Rd", lat: 12.9352, lng: 77.6245, desc: "Sony World Jn / 80ft arterial depression" },
  { name: "Bellandur EcoSpace", lat: 12.926, lng: 77.6762, desc: "Outer Ring Road IT corridor basin" },
  { name: "Silk Board Junction", lat: 12.9176, lng: 77.6238, desc: "Primary transit nexus & storm drain pinch" },
  { name: "Manyata Tech Park", lat: 13.0475, lng: 77.6214, desc: "Nagavara lake catchment area" },
  { name: "Hebbal Flyover Basin", lat: 13.0358, lng: 77.597, desc: "North gateway low-lying underpass" },
  { name: "Majestic Underpass", lat: 12.9767, lng: 77.5713, desc: "City railway station low elevation sump" },
];

const BASINS = [
  {
    name: "Koramangala-Challaghatta Valley",
    code: "KC-VALLEY-01",
    risk: "critical",
    score: 84,
    elevation: "880m - 905m",
    outfall: "Bellandur Lake",
    desc: "Primary southern drainage channel with multiple bottlenecked railway culverts.",
  },
  {
    name: "Vrishabhavathi Valley",
    code: "VV-BASIN-02",
    risk: "high",
    score: 72,
    elevation: "860m - 915m",
    outfall: "Byramangala Reservoir",
    desc: "Western industrial basin with high urban impervious surface coefficient.",
  },
  {
    name: "Hebbal-Nagavara Catchment",
    code: "HN-VALLEY-03",
    risk: "moderate",
    score: 48,
    elevation: "900m - 930m",
    outfall: "Nagavara Lake",
    desc: "Northern plateau series cascade system prone to sudden road inundations.",
  },
  {
    name: "Arkavathi Plateau Basin",
    code: "AP-WEST-04",
    risk: "low",
    score: 22,
    elevation: "920m - 950m",
    outfall: "Hesaraghatta Reservoir",
    desc: "Higher elevation peripheral catchment with natural porous soil absorption.",
  },
];

export default function Dashboard7Panels() {
  // Navigation & Active Section Tracking
  const [activeSection, setActiveSection] = useState("overview");
  const [scrollProgress, setScrollProgress] = useState(0);

  // Modals
  const [modal, setModal] = useState<"route" | "report" | "admin" | null>(null);

  // Telemetry API Data
  const reports = useAsync(api.reports, []);
  const zones = useAsync(api.zones, []);
  const hist = useAsync(api.historical, []);
  const analytics = useAsync(api.analytics, []);
  const weather = useAsync(() => api.weather(), []);
  const health = useAsync(api.health, []);

  // Map HUD & Layer States
  const [base, setBase] = useState<Base>("dark");
  const [layers, setLayers] = useState({
    incidents: true,
    zones: true,
    history: true,
    rain: false,
    demo: true,
  });
  const [sevOn, setSevOn] = useState<Record<Severity, boolean>>({
    low: true,
    moderate: true,
    high: true,
    critical: true,
  });
  const [mapHudOpen, setMapHudOpen] = useState(true);

  // Interactive Selection on Map
  const [selReport, setSelReport] = useState<Report | null>(null);
  const [assessPoint, setAssessPoint] = useState<{ lat: number; lng: number } | null>(null);
  const [riskAssessment, setRiskAssessment] = useState<{
    data: RiskResult | null;
    loading: boolean;
    error: string | null;
  }>({ data: null, loading: false, error: null });
  const [mapFly, setMapFly] = useState<[number, number] | null>(null);
  const [userPos, setUserPos] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [geoErr, setGeoErr] = useState<string | null>(null);

  // Simulated Flood feature in Panel 2
  const [simMode, setSimMode] = useState(false);
  const [simFlood, setSimFlood] = useState<{ lat: number; lng: number; label: string } | null>(null);

  // Weather Monsoon Simulation Toggle in Panel 5
  const [simMonsoon, setSimMonsoon] = useState(false);

  // Alerts Filter Tab in Panel 4
  const [alertsTab, setAlertsTab] = useState<"all" | "critical" | "high" | "verified" | "pending">("all");
  const [alertsSearch, setAlertsSearch] = useState("");

  // Risk Evaluator State in Panel 3
  const [evalLat, setEvalLat] = useState(12.9352);
  const [evalLng, setEvalLng] = useState(77.6245);
  const [evalName, setEvalName] = useState("Koramangala 80ft Rd");
  const [evalRisk, setEvalRisk] = useState<RiskResult | null>(null);
  const [evalLoading, setEvalLoading] = useState(false);

  // Rainfall Grid async fetch
  const rainGrid = useAsync(() => (layers.rain ? api.rainGrid() : Promise.resolve(null)), [layers.rain]);

  // Run initial risk evaluation on mount for Koramangala
  useEffect(() => {
    runRiskEval(12.9352, 77.6245, "Koramangala 80ft Rd");
  }, []);

  function runRiskEval(lat: number, lng: number, name?: string) {
    setEvalLat(lat);
    setEvalLng(lng);
    if (name) setEvalName(name);
    setEvalLoading(true);
    api.risk(lat, lng).then(
      (data) => {
        setEvalRisk(data);
        setEvalLoading(false);
      },
      () => setEvalLoading(false)
    );
  }

  // Scroll Progress and Active Section Spy
  useEffect(() => {
    const handleScroll = () => {
      const totalScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (totalScroll > 0) {
        setScrollProgress((window.scrollY / totalScroll) * 100);
      }

      const sections = [
        "overview",
        "live-map",
        "risk-intel",
        "live-alerts",
        "water-monitoring",
        "analytics",
        "system-intel",
      ];
      const scrollPos = window.scrollY + 200;

      for (let i = sections.length - 1; i >= 0; i--) {
        const el = document.getElementById(sections[i]);
        if (el && el.offsetTop <= scrollPos) {
          setActiveSection(sections[i]);
          break;
        }
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Filtered reports for map
  const visibleReports = useMemo(() => {
    return (reports.data?.reports ?? []).filter(
      (r) => sevOn[r.severity] && (layers.demo || !r.is_demo)
    );
  }, [reports.data, sevOn, layers.demo]);

  // Map Assess Click Handler
  const handleMapClick = (lat: number, lng: number) => {
    if (simMode) {
      setSimFlood({ lat, lng, label: "Simulated Inundation Zone" });
      setSimMode(false);
      return;
    }
    setSelReport(null);
    setAssessPoint({ lat, lng });
    setRiskAssessment({ data: null, loading: true, error: null });
    api.risk(lat, lng).then(
      (d) => setRiskAssessment({ data: d, loading: false, error: null }),
      (e) => setRiskAssessment({ data: null, loading: false, error: e.message })
    );
  };

  const locateUser = async () => {
    setGeoErr(null);
    try {
      const p = await getPosition();
      setUserPos(p);
      setMapFly([p.lat, p.lng]);
    } catch (e) {
      setGeoErr((e as Error).message);
    }
  };

  // Weather Telemetry (Live vs Simulated Monsoon)
  const activeWeather: Weather | null = useMemo(() => {
    if (!weather.data) return null;
    if (!simMonsoon) return weather.data;

    // Deep copy and simulate monsoon torrential surge
    const copy = JSON.parse(JSON.stringify(weather.data)) as Weather;
    copy.current.precipitation = 18.4;
    copy.current.intensity = "torrential";
    copy.current.condition = "Severe Monsoon Rain";
    copy.stats.trend = "rapidly rising";
    copy.stats.next24h_mm = 64.2;
    copy.stats.peak_next24h_mm_h = 24.8;
    copy.stats.peak_time = new Date(Date.now() + 3600000 * 2).toISOString();

    // Scale up hourly precipitation
    copy.hourly = copy.hourly.map((h, i) => {
      const factor = Math.sin((i / 48) * Math.PI) * 1.5 + 0.6;
      const simP = Number((factor * 16.5).toFixed(1));
      return {
        ...h,
        precipitation: simP,
        probability: Math.min(100, Math.round(75 + factor * 20)),
      };
    });
    return copy;
  }, [weather.data, simMonsoon]);

  // Alerts filter list
  const filteredAlerts = useMemo(() => {
    const list = reports.data?.reports ?? [];
    return list.filter((r) => {
      if (alertsTab === "critical" && r.severity !== "critical") return false;
      if (alertsTab === "high" && r.severity !== "critical" && r.severity !== "high") return false;
      if (alertsTab === "verified" && r.status !== "verified") return false;
      if (alertsTab === "pending" && r.status === "verified") return false;
      if (alertsSearch.trim()) {
        const q = alertsSearch.toLowerCase();
        const cat = r.category.toLowerCase();
        const loc = (r.location_label ?? "").toLowerCase();
        const desc = (r.description ?? "").toLowerCase();
        if (!cat.includes(q) && !loc.includes(q) && !desc.includes(q)) return false;
      }
      return true;
    });
  }, [reports.data, alertsTab, alertsSearch]);

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const totals = analytics.data?.totals;

  return (
    <div className="min-h-screen bg-darkBg text-textMain selection:bg-teal selection:text-darkBg">
      {/* Top Scroll Progress Indicator */}
      <div
        className="fixed top-0 left-0 z-[1100] h-[3px] bg-gradient-to-r from-teal via-cyan to-teal transition-all duration-100 ease-out shadow-glowTeal"
        style={{ width: `${scrollProgress}%` }}
      />

      {/* Futuristic Floating Navigation Bar */}
      <header className="fixed top-0 inset-x-0 z-[1000] border-b border-borders/80 bg-darkBg/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 md:px-8">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="relative flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-teal opacity-75" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-teal shadow-glowTeal" />
              </span>
              <span className="font-mono text-base font-bold tracking-wider text-textMain">
                FLOODGUARD <span className="text-teal font-extrabold">// AI</span>
              </span>
            </div>
            <span className="hidden items-center gap-1.5 rounded border border-borders/60 bg-secondary/80 px-2 py-0.5 font-mono text-[10px] text-textMuted lg:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-risk-safe animate-pulse" />
              GRID: BANGALORE · ONLINE
            </span>
          </div>

          {/* 7 Section Quick Jump Navigation */}
          <nav className="hidden items-center gap-1 md:flex">
            {[
              ["overview", "01 OVERVIEW"],
              ["live-map", "02 MAP"],
              ["risk-intel", "03 RISK"],
              ["live-alerts", "04 ALERTS"],
              ["water-monitoring", "05 RAINFALL"],
              ["analytics", "06 ANALYTICS"],
              ["system-intel", "07 SYSTEM"],
            ].map(([id, label]) => {
              const active = activeSection === id;
              return (
                <button
                  key={id}
                  onClick={() => scrollTo(id)}
                  className={`relative px-2.5 py-1 font-mono text-xs font-medium tracking-wider transition-all duration-150 rounded ${
                    active
                      ? "text-teal bg-teal/10 border border-teal/30 shadow-glowTeal"
                      : "text-textMuted hover:text-textMain hover:bg-secondary/60 border border-transparent"
                  }`}
                >
                  {label}
                  {active && (
                    <span className="absolute -bottom-[13px] left-1/2 h-[2px] w-6 -translate-x-1/2 bg-teal rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Action Triggers & Quick Modals */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setModal("route")}
              className="btn btn-sm btn-primary flex items-center gap-1.5 text-xs font-mono font-medium"
            >
              <Navigation className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Safe Route</span>
            </button>
            <button
              onClick={() => setModal("report")}
              className="btn btn-sm border-borders bg-secondary/80 hover:border-teal/40 hover:text-teal text-xs font-mono"
            >
              + Report
            </button>
            <button
              onClick={() => setModal("admin")}
              className="btn btn-sm border-borders bg-secondary/50 text-textMuted hover:text-textMain text-xs font-mono"
              title="Admin Console"
            >
              Admin
            </button>
          </div>
        </div>
      </header>

      {/* Main 7-Panel Scrolling Body */}
      <main className="pt-14">
        {/* =========================================================================
            PANEL 1: OVERVIEW & MISSION CONTROL
           ========================================================================= */}
        <section
          id="overview"
          className="relative min-h-[92vh] border-b border-borders/80 bg-cyber-grid bg-radial-vignette flex flex-col justify-center px-4 py-16 md:px-8 lg:px-12"
        >
          <div className="mx-auto max-w-7xl w-full">
            {/* Mission Kicker */}
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-teal/30 bg-teal/5 px-3 py-1 font-mono text-xs text-teal">
              <span className="h-1.5 w-1.5 rounded-full bg-teal animate-ping" />
              PANEL 01 // GEOSPATIAL ENVIRONMENTAL INTELLIGENCE
            </div>

            {/* Hero Heading & Subtitle */}
            <div className="grid gap-12 lg:grid-cols-[1.1fr_0.9fr] items-center">
              <div>
                <h1 className="text-3xl font-extrabold tracking-tight text-textMain sm:text-4xl md:text-5xl lg:text-5xl leading-tight">
                  Real-time flood tracking &amp;{" "}
                  <span className="bg-gradient-to-r from-teal via-cyan to-teal bg-clip-text text-transparent">
                    safe routing intelligence
                  </span>
                </h1>
                <p className="mt-4 max-w-2xl font-sans text-sm md:text-base text-textMuted leading-relaxed">
                  FloodGuard AI unites NASA SRTM elevation models, Open-Meteo atmospheric radar,
                  historical urban flood records, and real-time citizen sensor reports to safeguard
                  Bangalore's transportation corridors.
                </p>

                {/* KPI Metrics Strip */}
                <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="glass-card p-3.5 rounded-lg border border-borders/80">
                    <div className="flex items-center justify-between text-textMuted">
                      <span className="font-mono text-[10px] uppercase tracking-wider">Active Alerts</span>
                      <AlertTriangle className="h-3.5 w-3.5 text-risk-critical" />
                    </div>
                    <div className="num mt-2 text-2xl font-bold text-textMain">
                      {totals ? totals.active : "—"}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-teal">
                      {totals ? `${totals.verified} verified live` : "telemetry active"}
                    </div>
                  </div>

                  <div className="glass-card p-3.5 rounded-lg border border-borders/80">
                    <div className="flex items-center justify-between text-textMuted">
                      <span className="font-mono text-[10px] uppercase tracking-wider">Risk Zones</span>
                      <Flame className="h-3.5 w-3.5 text-risk-high" />
                    </div>
                    <div className="num mt-2 text-2xl font-bold text-textMain">
                      {totals ? totals.high_risk_locations : "—"}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-risk-high">
                      Score ≥ 50/100
                    </div>
                  </div>

                  <div className="glass-card p-3.5 rounded-lg border border-borders/80">
                    <div className="flex items-center justify-between text-textMuted">
                      <span className="font-mono text-[10px] uppercase tracking-wider">Precipitation</span>
                      <CloudRain className="h-3.5 w-3.5 text-cyan" />
                    </div>
                    <div className="num mt-2 text-2xl font-bold text-textMain">
                      {activeWeather ? `${activeWeather.current.precipitation.toFixed(1)}` : "0.0"}
                      <span className="text-xs font-normal text-textMuted ml-1">mm/h</span>
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-cyan capitalize">
                      {activeWeather ? activeWeather.current.intensity : "nominal"}
                    </div>
                  </div>

                  <div className="glass-card p-3.5 rounded-lg border border-borders/80">
                    <div className="flex items-center justify-between text-textMuted">
                      <span className="font-mono text-[10px] uppercase tracking-wider">Drainage Basins</span>
                      <Compass className="h-3.5 w-3.5 text-teal" />
                    </div>
                    <div className="num mt-2 text-2xl font-bold text-textMain">4 Valleys</div>
                    <div className="mt-1 font-mono text-[10px] text-teal">
                      800 km² coverage
                    </div>
                  </div>
                </div>

                {/* Primary CTA Buttons */}
                <div className="mt-8 flex flex-wrap items-center gap-3 font-mono">
                  <button
                    onClick={() => scrollTo("live-map")}
                    className="btn btn-primary px-5 py-2.5 text-xs font-semibold flex items-center gap-2"
                  >
                    <span>Launch Tactical Map</span>
                    <ArrowDown className="h-4 w-4 animate-bounce" />
                  </button>
                  <button
                    onClick={() => setModal("route")}
                    className="btn px-4 py-2.5 text-xs font-medium flex items-center gap-2 border-borders bg-secondary hover:border-cyan/50 hover:text-cyan"
                  >
                    <Navigation className="h-3.5 w-3.5 text-cyan" />
                    <span>Safe Route Engine</span>
                  </button>
                  <button
                    onClick={() => scrollTo("risk-intel")}
                    className="btn px-4 py-2.5 text-xs font-medium border-borders bg-panel hover:border-borders/80 text-textMuted hover:text-textMain"
                  >
                    Risk Intelligence →
                  </button>
                </div>
              </div>

              {/* Right Side: Geospatial Radar Mini-Viewer Preview */}
              <div className="relative">
                <div className="glass-card-glow rounded-xl p-3 border border-borders/80 overflow-hidden">
                  <div className="mb-2 flex items-center justify-between px-2 font-mono text-xs">
                    <span className="flex items-center gap-2 text-textMuted">
                      <span className="h-2 w-2 rounded-full bg-teal animate-ping" />
                      RADAR RECON // SECTOR BENGALURU
                    </span>
                    <span className="text-[10px] text-teal">12.9716° N, 77.5946° E</span>
                  </div>

                  {/* Leaflet Mini Radar Map */}
                  <div className="relative h-[340px] w-full rounded-lg overflow-hidden border border-borders">
                    <MapContainer
                      center={CENTER}
                      zoom={11}
                      className="h-full w-full"
                      scrollWheelZoom={false}
                      zoomControl={false}
                    >
                      <Basemap kind="dark" />
                      {zones.data && <ZoneLayer zones={zones.data.zones} />}
                      <IncidentMarkers reports={visibleReports} />
                    </MapContainer>

                    {/* Futuristic Radar Overlay Ring Scan */}
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="h-64 w-64 rounded-full border border-teal/20" />
                      <div className="absolute h-44 w-44 rounded-full border border-cyan/20" />
                      <div className="absolute h-24 w-24 rounded-full border border-teal/30" />
                    </div>

                    {/* HUD Status Bar in mini map */}
                    <div className="absolute bottom-2 left-2 right-2 rounded bg-darkBg/85 backdrop-blur-md p-2 font-mono text-[10px] border border-borders/80 flex items-center justify-between">
                      <span className="text-textMuted">Active Inundations: {visibleReports.length}</span>
                      <button
                        onClick={() => scrollTo("live-map")}
                        className="text-teal hover:underline flex items-center gap-1"
                      >
                        Open Full Screen Map <ChevronRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Scroll Indicator */}
            <div className="mt-12 flex justify-center">
              <button
                onClick={() => scrollTo("live-map")}
                className="group flex flex-col items-center gap-1.5 font-mono text-[11px] text-textMuted hover:text-teal transition-colors"
              >
                <span>SCROLL TO LIVE GRID // 02</span>
                <ChevronRight className="h-4 w-4 rotate-90 text-teal group-hover:translate-y-1 transition-transform" />
              </button>
            </div>
          </div>
        </section>

        {/* =========================================================================
            PANEL 2: LIVE FLOOD MAP (TACTICAL GRID)
           ========================================================================= */}
        <section
          id="live-map"
          className="relative min-h-screen border-b border-borders/80 bg-darkBg px-4 py-12 md:px-8 lg:px-12 flex flex-col"
        >
          <div className="mx-auto max-w-7xl w-full flex-1 flex flex-col">
            {/* Panel Header */}
            <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="label text-teal flex items-center gap-2 mb-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-teal animate-pulse" />
                  PANEL 02 // TACTICAL GRID
                </div>
                <h2 className="text-2xl font-bold tracking-tight text-textMain sm:text-3xl">
                  Live Flood Map &amp; Real-Time Sensor Mesh
                </h2>
                <p className="mt-1 text-xs md:text-sm text-textMuted font-mono">
                  Dark Matter cartography with pulsating flood zones, verified waterlogging, and click-to-assess coordinates.
                </p>
              </div>

              {/* Map Actions Quick Bar */}
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                <button
                  onClick={() => setSimMode(!simMode)}
                  className={`btn btn-sm ${
                    simMode
                      ? "border-risk-critical bg-risk-critical/20 text-risk-critical font-bold animate-pulse"
                      : "border-borders bg-secondary/80 text-textMuted hover:text-textMain"
                  }`}
                >
                  {simMode ? "Click Map to Drop Flood" : "+ Simulate Flood Zone"}
                </button>
                <button
                  onClick={locateUser}
                  className="btn btn-sm border-borders bg-secondary/80 text-teal hover:border-teal/50"
                >
                  <MapPin className="h-3 w-3" /> Locate Me
                </button>
                <button
                  onClick={reports.reload}
                  className="btn btn-sm border-borders bg-secondary/80 text-textMuted hover:text-textMain"
                >
                  <RefreshCw className="h-3 w-3" /> Refresh
                </button>
              </div>
            </div>

            {/* Map Container Body (~80vh) */}
            <div className="relative h-[78vh] min-h-[520px] w-full rounded-xl border border-borders shadow-panel overflow-hidden">
              <MapContainer
                center={CENTER}
                zoom={12}
                className="h-full w-full"
                zoomControl={true}
              >
                <Basemap kind={base} />
                <FlyTo to={mapFly} />
                <ClickHandler onClick={handleMapClick} />

                {/* Animated Flood Zones */}
                {layers.zones && zones.data && <ZoneLayer zones={zones.data.zones} />}

                {/* Rainfall Grid Overlay */}
                {layers.rain &&
                  rainGrid.data?.points.map((p, i) => (
                    <Circle
                      key={i}
                      center={[p.lat, p.lng]}
                      radius={rainGrid.data!.radius_m}
                      pathOptions={{
                        className: "rain-pulse-cell",
                        stroke: false,
                        fillColor: RAIN_COLOR,
                        fillOpacity: Math.min(0.65, 0.08 + p.precipitation / 10),
                      }}
                    >
                      <Tooltip sticky>
                        <div className="font-mono text-xs">
                          {p.precipitation.toFixed(1)} mm/h · Open-Meteo Radar
                        </div>
                      </Tooltip>
                    </Circle>
                  ))}

                {/* Historical Flood Sites */}
                {layers.history && hist.data && <HistoryLayer sites={hist.data.sites} />}

                {/* Live Incident Markers */}
                {layers.incidents && (
                  <IncidentMarkers
                    reports={visibleReports}
                    selectedId={selReport?.id}
                    onSelect={(r) => {
                      setAssessPoint(null);
                      setSelReport(r);
                    }}
                  />
                )}

                {/* User GPS location beacon */}
                <UserMarker pos={userPos} />

                {/* Click Assessment Point Pin */}
                {assessPoint && (
                  <Circle
                    center={[assessPoint.lat, assessPoint.lng]}
                    radius={80}
                    pathOptions={{ color: "#00E5BE", weight: 2, fillOpacity: 0.2 }}
                  />
                )}

                {/* Simulated Flood Marker if Dropped */}
                {simFlood && (
                  <Circle
                    center={[simFlood.lat, simFlood.lng]}
                    radius={450}
                    pathOptions={{
                      color: "#FF5B65",
                      weight: 2.5,
                      dashArray: "6 4",
                      fillColor: "#FF5B65",
                      fillOpacity: 0.4,
                      className: "flood-zone-circle",
                    }}
                  >
                    <Tooltip permanent direction="top" offset={[0, -10]}>
                      <span className="font-mono text-xs font-bold text-risk-critical">
                        ⚠️ {simFlood.label} (450m radius)
                      </span>
                    </Tooltip>
                  </Circle>
                )}
              </MapContainer>

              {/* Floating Layer & Severity Controls HUD */}
              <div className="absolute top-3 left-3 z-[500] w-[270px] max-w-[calc(100%-1.5rem)]">
                <button
                  className="btn btn-sm mb-2 w-full justify-between bg-panel/90 md:hidden font-mono text-xs"
                  onClick={() => setMapHudOpen(!mapHudOpen)}
                >
                  <span>Layers &amp; Basemap</span>
                  <span>{mapHudOpen ? "▲" : "▼"}</span>
                </button>

                <div
                  className={`glass-card rounded-lg p-3.5 shadow-panel font-mono text-xs ${
                    mapHudOpen ? "block" : "hidden md:block"
                  }`}
                >
                  <div className="flex items-center justify-between text-textMuted mb-2 border-b border-borders pb-1.5">
                    <span className="text-[10px] uppercase tracking-wider text-teal">Map Layers</span>
                    <Layers className="h-3.5 w-3.5 text-teal" />
                  </div>

                  {/* Layer Checkboxes */}
                  <div className="space-y-1.5">
                    {(
                      [
                        ["incidents", "Active Incidents"],
                        ["zones", "Flood Risk Zones"],
                        ["history", "Historical Sites"],
                        ["rain", "Atmospheric Radar"],
                        ["demo", "Demonstration Data"],
                      ] as const
                    ).map(([k, label]) => (
                      <label key={k} className="flex cursor-pointer items-center justify-between text-[11px] text-textMain/90 hover:text-teal py-0.5">
                        <span>{label}</span>
                        <input
                          type="checkbox"
                          checked={layers[k]}
                          onChange={() => setLayers((l) => ({ ...l, [k]: !l[k] }))}
                          className="rounded accent-[#00E5BE] bg-secondary"
                        />
                      </label>
                    ))}
                  </div>

                  <div className="my-2.5 border-t border-borders" />

                  {/* Severity Filter Chips */}
                  <div className="mb-1.5 text-[10px] uppercase tracking-wider text-textMuted">
                    Severity Filter
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {SEVERITIES.map((s) => (
                      <button
                        key={s}
                        onClick={() => setSevOn((o) => ({ ...o, [s]: !o[s] }))}
                        className={`rounded border px-1.5 py-1 text-[10px] text-left transition-all ${
                          sevOn[s]
                            ? "border-borders/80 bg-secondary/80 text-textMain"
                            : "border-borders/40 bg-darkBg/60 text-textMuted line-through"
                        }`}
                      >
                        <span
                          className="mr-1.5 inline-block h-2 w-2 rounded-full"
                          style={{ background: SEV_COLOR[s], boxShadow: sevOn[s] ? `0 0 6px ${SEV_COLOR[s]}` : "none" }}
                        />
                        {cap(s)}
                      </button>
                    ))}
                  </div>

                  <div className="my-2.5 border-t border-borders" />

                  {/* Basemap Switcher */}
                  <div className="mb-1.5 text-[10px] uppercase tracking-wider text-textMuted">
                    Basemap
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-[10px]">
                    {(
                      [
                        ["dark", "Dark Matter"],
                        ["topo", "Esri Terrain"],
                        ["satellite", "Satellite"],
                        ["osm", "OpenStreet"],
                      ] as const
                    ).map(([b, l]) => (
                      <button
                        key={b}
                        onClick={() => setBase(b)}
                        className={`rounded border px-2 py-1 transition-all ${
                          base === b
                            ? "border-teal/50 bg-teal/15 text-teal font-semibold"
                            : "border-borders bg-secondary/50 text-textMuted hover:text-textMain"
                        }`}
                      >
                        {l}
                      </button>
                    ))}
                  </div>

                  {/* Active Sim Flood Reset */}
                  {simFlood && (
                    <div className="mt-2.5 pt-2 border-t border-borders">
                      <button
                        onClick={() => setSimFlood(null)}
                        className="btn btn-sm btn-danger w-full text-[10px]"
                      >
                        Clear Simulated Flood
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Status bar along bottom left */}
              <div className="absolute bottom-3 left-3 z-[450] hidden md:flex items-center gap-3 rounded-lg border border-borders bg-darkBg/90 backdrop-blur-md px-3 py-1.5 font-mono text-xs">
                <span className="flex items-center gap-1.5 text-teal">
                  <span className="h-2 w-2 rounded-full bg-teal animate-ping" />
                  MESH ACTIVE
                </span>
                <span className="text-textMuted">|</span>
                <span className="text-textMain">
                  {visibleReports.length} incidents visible
                </span>
                <span className="text-textMuted">·</span>
                <span className="text-textMuted">
                  Updated {reports.data ? when(reports.data.fetched_at) : "now"}
                </span>
              </div>

              {/* Detail Drawer (when incident or point selected) */}
              {(selReport || assessPoint) && (
                <div className="absolute inset-x-0 bottom-0 z-[600] max-h-[65%] md:inset-x-auto md:bottom-3 md:right-3 md:top-3 md:max-h-[calc(100%-1.5rem)] md:w-[380px]">
                  {selReport ? (
                    <IncidentPanel
                      r={selReport}
                      onClose={() => setSelReport(null)}
                      onAssess={() => handleMapClick(selReport.lat, selReport.lng)}
                    />
                  ) : (
                    <RiskPanel
                      point={assessPoint!}
                      risk={riskAssessment.data}
                      loading={riskAssessment.loading}
                      error={riskAssessment.error}
                      onClose={() => setAssessPoint(null)}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* =========================================================================
            PANEL 3: FLOOD RISK INTELLIGENCE & BASIN SCORING
           ========================================================================= */}
        <section
          id="risk-intel"
          className="relative min-h-screen border-b border-borders/80 bg-cyber-grid px-4 py-16 md:px-8 lg:px-12 flex flex-col justify-center"
        >
          <div className="mx-auto max-w-7xl w-full">
            {/* Header */}
            <div className="mb-6">
              <div className="label text-teal flex items-center gap-2 mb-1">
                <span className="h-1.5 w-1.5 rounded-full bg-teal" />
                PANEL 03 // GEOAI RISK INTELLIGENCE
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-textMain sm:text-3xl">
                Multi-Factor Terrain Vulnerability Engine
              </h2>
              <p className="mt-1 max-w-2xl text-xs md:text-sm text-textMuted font-mono">
                FloodGuard evaluates inundation risk using a 4-dimensional physics-based model rather than black-box guesswork.
              </p>
            </div>

            {/* 4 Factor Explanation Pillars */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-8">
              <div className="glass-card p-4 rounded-lg border border-borders/80">
                <div className="flex items-center justify-between text-teal mb-2">
                  <span className="font-mono text-xs font-semibold">1. Topography &amp; DEM</span>
                  <span className="font-mono text-xs text-textMuted">30% WT</span>
                </div>
                <div className="num text-xl font-bold text-textMain">SRTM 30m</div>
                <p className="mt-1 font-sans text-xs text-textMuted leading-relaxed">
                  Evaluates digital elevation depressions, natural sinks, and water flow accumulation slopes.
                </p>
              </div>

              <div className="glass-card p-4 rounded-lg border border-borders/80">
                <div className="flex items-center justify-between text-cyan mb-2">
                  <span className="font-mono text-xs font-semibold">2. Live Precipitation</span>
                  <span className="font-mono text-xs text-textMuted">30% WT</span>
                </div>
                <div className="num text-xl font-bold text-textMain">Open-Meteo</div>
                <p className="mt-1 font-sans text-xs text-textMuted leading-relaxed">
                  Continuous atmospheric radar rate (mm/h) and 24h antecedent rainfall soil saturation.
                </p>
              </div>

              <div className="glass-card p-4 rounded-lg border border-borders/80">
                <div className="flex items-center justify-between text-risk-high mb-2">
                  <span className="font-mono text-xs font-semibold">3. Historical Floods</span>
                  <span className="font-mono text-xs text-textMuted">20% WT</span>
                </div>
                <div className="num text-xl font-bold text-textMain">2017–2024 Archive</div>
                <p className="mt-1 font-sans text-xs text-textMuted leading-relaxed">
                  Municipal flood history, culvert bottlenecks, and lake breach vulnerability logs.
                </p>
              </div>

              <div className="glass-card p-4 rounded-lg border border-borders/80">
                <div className="flex items-center justify-between text-risk-safe mb-2">
                  <span className="font-mono text-xs font-semibold">4. Citizen Telemetry</span>
                  <span className="font-mono text-xs text-textMuted">20% WT</span>
                </div>
                <div className="num text-xl font-bold text-textMain">Crowd Sensors</div>
                <p className="mt-1 font-sans text-xs text-textMuted leading-relaxed">
                  Real-time verified and unverified reports within a dynamic 500m spatial buffer.
                </p>
              </div>
            </div>

            {/* Interactive Coordinate Evaluator & Basin Matrix */}
            <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr] items-start">
              {/* Evaluator HUD */}
              <div className="glass-card-glow p-5 rounded-xl border border-borders">
                <div className="flex items-center justify-between border-b border-borders pb-3 mb-4">
                  <div className="font-mono text-xs font-semibold text-teal flex items-center gap-2">
                    <Sliders className="h-4 w-4" />
                    LIVE COORDINATE EVALUATOR
                  </div>
                  <span className="font-mono text-[10px] text-textMuted">
                    {evalLat.toFixed(4)}, {evalLng.toFixed(4)}
                  </span>
                </div>

                {/* Hotspot Presets */}
                <div className="mb-4">
                  <div className="label mb-2 text-textMuted text-[10px]">Test Known Flood Corridors</div>
                  <div className="flex flex-wrap gap-1.5 font-mono text-xs">
                    {HOTSPOT_PRESETS.map((p) => (
                      <button
                        key={p.name}
                        onClick={() => runRiskEval(p.lat, p.lng, p.name)}
                        className={`rounded border px-2.5 py-1 text-xs transition-all ${
                          evalName === p.name
                            ? "border-teal bg-teal/20 text-teal font-semibold shadow-glowTeal"
                            : "border-borders bg-secondary/60 text-textMuted hover:text-textMain"
                        }`}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Gauge & Results Display */}
                {evalLoading ? (
                  <div className="py-8">
                    <Loading label="Computing 4-factor physical terrain model…" />
                  </div>
                ) : evalRisk ? (
                  <div className="space-y-4">
                    <div className="flex items-center gap-5 rounded-lg border border-borders bg-secondary/50 p-4">
                      {/* Circular Gauge */}
                      <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                        <svg className="h-full w-full -rotate-90" viewBox="0 0 36 36">
                          <path
                            className="text-borders"
                            strokeWidth="3.2"
                            stroke="currentColor"
                            fill="none"
                            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                          />
                          <path
                            strokeWidth="3.2"
                            strokeDasharray={`${evalRisk.score}, 100`}
                            stroke={SEV_COLOR[evalRisk.level]}
                            strokeLinecap="round"
                            fill="none"
                            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                          />
                        </svg>
                        <div className="absolute text-center">
                          <span className="num text-2xl font-bold" style={{ color: SEV_COLOR[evalRisk.level] }}>
                            {Math.round(evalRisk.score)}
                          </span>
                          <span className="block text-[9px] font-mono text-textMuted">/ 100</span>
                        </div>
                      </div>

                      <div>
                        <div className="font-mono text-xs text-textMuted uppercase tracking-wider">
                          Evaluated Risk Level
                        </div>
                        <div className="text-xl font-bold text-textMain capitalize">
                          {evalRisk.level} Risk Susceptibility
                        </div>
                        <p className="mt-1 text-xs text-textMuted leading-relaxed">
                          {evalRisk.explanation}
                        </p>
                      </div>
                    </div>

                    {/* Contributing Factor Progress Bars */}
                    <div className="space-y-2.5 font-mono text-xs">
                      {evalRisk.factors.map((f) => (
                        <div key={f.key} className="rounded border border-borders/60 bg-secondary/30 p-2.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-medium text-textMain">{f.label}</span>
                            <span className="text-teal">
                              {f.available ? `${f.contribution?.toFixed(0)} pts (${(f.effective_weight * 100).toFixed(0)}% wt)` : "n/a"}
                            </span>
                          </div>
                          <div className="my-1.5 h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-teal to-cyan transition-all duration-300"
                              style={{ width: `${f.available ? f.score : 0}%` }}
                            />
                          </div>
                          <div className="text-[10px] text-textMuted flex items-center justify-between">
                            <span>{f.source}</span>
                            <span className="font-sans italic">{f.detail}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 text-center font-mono text-xs text-textMuted">
                    Select a corridor to evaluate risk.
                  </div>
                )}
              </div>

              {/* Regional Drainage Basins Matrix */}
              <div className="space-y-3">
                <div className="font-mono text-xs text-teal uppercase tracking-wider flex items-center gap-2 mb-1">
                  <Compass className="h-4 w-4" />
                  MAJOR URBAN DRAINAGE BASINS
                </div>
                {BASINS.map((b) => (
                  <div
                    key={b.code}
                    className="glass-card p-4 rounded-lg border border-borders/80 hover:border-teal/40 transition-all"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-textMain text-sm">{b.name}</span>
                          <span className="font-mono text-[10px] text-textMuted">{b.code}</span>
                        </div>
                        <div className="mt-1 font-mono text-xs text-textMuted">
                          Elev: {b.elevation} · Outfall: {b.outfall}
                        </div>
                      </div>
                      <SevChip s={b.risk as Severity} />
                    </div>
                    <p className="mt-2 text-xs text-textMuted font-sans leading-relaxed">
                      {b.desc}
                    </p>
                    <div className="mt-3 flex items-center justify-between font-mono text-xs">
                      <span className="text-textMuted">Basin Vulnerability Index:</span>
                      <span className="font-bold text-teal">{b.score} / 100</span>
                    </div>
                    <div className="mt-1 h-1 w-full rounded-full bg-secondary overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-teal via-cyan to-risk-critical"
                        style={{ width: `${b.score}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* =========================================================================
            PANEL 4: LIVE ALERTS & INCIDENT STREAM
           ========================================================================= */}
        <section
          id="live-alerts"
          className="relative min-h-screen border-b border-borders/80 bg-darkBg px-4 py-16 md:px-8 lg:px-12 flex flex-col justify-center"
        >
          <div className="mx-auto max-w-7xl w-full">
            {/* Header */}
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="label text-teal flex items-center gap-2 mb-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-teal" />
                  PANEL 04 // LIVE ALERTS
                </div>
                <h2 className="text-2xl font-bold tracking-tight text-textMain sm:text-3xl">
                  Incident Telemetry &amp; Citizen Alert Feed
                </h2>
                <p className="mt-1 text-xs md:text-sm text-textMuted font-mono">
                  Crowdsourced and sensor-detected waterlogging with TTL expiration timers and moderator verification.
                </p>
              </div>

              {/* Filter Tabs & Search */}
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                {(
                  [
                    ["all", "All Alerts"],
                    ["critical", "Critical"],
                    ["high", "High+"],
                    ["verified", "Verified Only"],
                    ["pending", "Review Queue"],
                  ] as const
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    onClick={() => setAlertsTab(tab)}
                    className={`rounded border px-3 py-1.5 transition-all ${
                      alertsTab === tab
                        ? "border-teal bg-teal/20 text-teal font-semibold shadow-glowTeal"
                        : "border-borders bg-secondary/60 text-textMuted hover:text-textMain"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Search filter input */}
            <div className="mb-6 max-w-md">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-textMuted" />
                <input
                  type="text"
                  placeholder="Filter by location, road, or incident category…"
                  value={alertsSearch}
                  onChange={(e) => setAlertsSearch(e.target.value)}
                  className="input pl-9 text-xs"
                />
              </div>
            </div>

            {/* Alerts Grid */}
            {reports.loading ? (
              <Loading label="Fetching live incident stream…" />
            ) : filteredAlerts.length === 0 ? (
              <Empty title="No Matching Incidents">
                No reports found matching your current filter criteria.
              </Empty>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredAlerts.map((r) => {
                  const isVer = r.status === "verified";
                  return (
                    <div
                      key={r.id}
                      className="glass-card p-4 rounded-xl border border-borders/80 hover:border-teal/40 transition-all flex flex-col justify-between"
                    >
                      <div>
                        {/* Card Top: Severity & Status */}
                        <div className="flex items-center justify-between mb-2">
                          <SevChip s={r.severity} />
                          <span
                            className={`font-mono text-[10px] px-2 py-0.5 rounded ${
                              isVer
                                ? "bg-risk-safe/10 text-risk-safe border border-risk-safe/30"
                                : "bg-risk-critical/10 text-risk-critical border border-risk-critical/30"
                            }`}
                          >
                            {isVer ? "✓ Verified" : "⏳ Review Pending"}
                          </span>
                        </div>

                        {/* Title & Location */}
                        <h3 className="font-semibold text-textMain text-sm mb-1">{r.category}</h3>
                        <div className="font-mono text-xs text-textMuted mb-2 flex items-center gap-1.5">
                          <MapPin className="h-3 w-3 text-teal shrink-0" />
                          <span className="truncate">{r.location_label ?? "Coordinates Point"}</span>
                        </div>

                        {/* Description */}
                        {r.description && (
                          <p className="text-xs text-textMuted/90 font-sans italic line-clamp-2 mb-3 bg-secondary/40 p-2 rounded">
                            “{r.description}”
                          </p>
                        )}
                      </div>

                      {/* Card Bottom: Metadata & Actions */}
                      <div className="pt-3 border-t border-borders/60 flex items-center justify-between font-mono text-[11px]">
                        <span className="text-textMuted flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {ago(r.reported_at)}
                        </span>
                        <button
                          onClick={() => {
                            setSelReport(r);
                            setMapFly([r.lat, r.lng]);
                            scrollTo("live-map");
                          }}
                          className="text-teal hover:text-cyan hover:underline flex items-center gap-1"
                        >
                          Focus on Map →
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* =========================================================================
            PANEL 5: WATER & RAINFALL MONITORING (ATMOSPHERIC TELEMETRY)
           ========================================================================= */}
        <section
          id="water-monitoring"
          className="relative min-h-screen border-b border-borders/80 bg-cyber-grid px-4 py-16 md:px-8 lg:px-12 flex flex-col justify-center"
        >
          <div className="mx-auto max-w-7xl w-full">
            {/* Header & Monsoon Simulator Toggle */}
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="label text-teal flex items-center gap-2 mb-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-teal animate-pulse" />
                  PANEL 05 // ATMOSPHERIC INTELLIGENCE
                </div>
                <h2 className="text-2xl font-bold tracking-tight text-textMain sm:text-3xl">
                  Water &amp; Precipitation Monitoring
                </h2>
                <p className="mt-1 text-xs md:text-sm text-textMuted font-mono">
                  Live Open-Meteo meteorological radar telemetry with 48h multi-metric timeline.
                </p>
              </div>

              {/* Demo Feature: Monsoon Storm Simulator Toggle */}
              <div className="flex items-center gap-3 rounded-lg border border-borders bg-secondary/80 p-2 font-mono text-xs">
                <span className="text-textMuted">Demo Mode:</span>
                <button
                  onClick={() => setSimMonsoon(!simMonsoon)}
                  className={`btn btn-sm ${
                    simMonsoon
                      ? "border-cyan bg-cyan/20 text-cyan font-bold shadow-glowCyan"
                      : "border-borders bg-panel text-textMuted hover:text-textMain"
                  }`}
                >
                  <CloudRain className="h-3.5 w-3.5 text-cyan" />
                  {simMonsoon ? "⚡ Simulating Heavy Monsoon Storm" : "Simulate Monsoon Storm"}
                </button>
              </div>
            </div>

            {weather.loading ? (
              <Loading label="Fetching Open-Meteo atmospheric radar feed…" />
            ) : activeWeather ? (
              <div className="space-y-6">
                {/* 4 Telemetry Metric Cards */}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="glass-card p-4 rounded-lg border border-borders">
                    <div className="flex items-center justify-between text-textMuted font-mono text-xs">
                      <span>Precipitation Now</span>
                      <Droplets className="h-4 w-4 text-cyan" />
                    </div>
                    <div className="num mt-2 text-3xl font-bold text-textMain">
                      {activeWeather.current.precipitation.toFixed(1)}
                      <span className="text-sm font-normal text-textMuted ml-1">mm/h</span>
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-cyan capitalize">
                      {activeWeather.current.intensity} · {activeWeather.current.condition}
                    </div>
                  </div>

                  <div className="glass-card p-4 rounded-lg border border-borders">
                    <div className="flex items-center justify-between text-textMuted font-mono text-xs">
                      <span>Past 24 Hours Accumulation</span>
                      <Clock className="h-4 w-4 text-teal" />
                    </div>
                    <div className="num mt-2 text-3xl font-bold text-textMain">
                      {activeWeather.stats.past24h_mm}
                      <span className="text-sm font-normal text-textMuted ml-1">mm</span>
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-teal">
                      Measured Ground Infiltration
                    </div>
                  </div>

                  <div className="glass-card p-4 rounded-lg border border-borders">
                    <div className="flex items-center justify-between text-textMuted font-mono text-xs">
                      <span>Next 24h Projected</span>
                      <Activity className="h-4 w-4 text-risk-high" />
                    </div>
                    <div className="num mt-2 text-3xl font-bold text-textMain">
                      {activeWeather.stats.next24h_mm}
                      <span className="text-sm font-normal text-textMuted ml-1">mm</span>
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-risk-high">
                      Peak {activeWeather.stats.peak_next24h_mm_h} mm/h {activeWeather.stats.peak_time ? `at ${activeWeather.stats.peak_time.slice(11, 16)}` : ""}
                    </div>
                  </div>

                  <div className="glass-card p-4 rounded-lg border border-borders">
                    <div className="flex items-center justify-between text-textMuted font-mono text-xs">
                      <span>Atmospheric Trend</span>
                      <Wind className="h-4 w-4 text-teal" />
                    </div>
                    <div className="num mt-2 text-2xl font-bold text-textMain capitalize">
                      {activeWeather.stats.trend}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-textMuted">
                      Next 6h vs Past 6h Gradient
                    </div>
                  </div>
                </div>

                {/* 48-Hour Multi-Metric Timeline SVG Chart */}
                <div className="glass-card p-5 rounded-xl border border-borders">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-borders pb-3">
                    <div>
                      <h3 className="font-semibold text-textMain text-sm">
                        48-Hour Precipitation &amp; Rainfall Probability Timeline
                      </h3>
                      <p className="text-xs text-textMuted font-mono mt-0.5">
                        Past 12 hours (graphite) + Next 36 hours forecast (neon cyan bars with probability line)
                      </p>
                    </div>
                    <div className="flex items-center gap-4 font-mono text-[11px]">
                      <span className="flex items-center gap-1.5 text-textMuted">
                        <span className="h-2.5 w-2.5 rounded bg-borders" /> Historical
                      </span>
                      <span className="flex items-center gap-1.5 text-cyan">
                        <span className="h-2.5 w-2.5 rounded bg-cyan" /> Forecast Rain
                      </span>
                      <span className="flex items-center gap-1.5 text-teal">
                        <span className="h-1.5 w-1.5 rounded-full bg-teal" /> Rain Probability
                      </span>
                    </div>
                  </div>

                  {/* SVG Multi-metric chart */}
                  <div className="w-full overflow-x-auto">
                    {(() => {
                      const hourly = activeWeather.hourly;
                      const maxRain = Math.max(2.5, ...hourly.map((h) => h.precipitation));
                      const W = 920;
                      const H = 160;
                      const barWidth = W / hourly.length;
                      const nowIdx = activeWeather.now_index;

                      return (
                        <svg
                          viewBox={`0 0 ${W} ${H + 32}`}
                          className="w-full min-w-[700px]"
                          role="img"
                        >
                          {/* Grid lines */}
                          {[0.25, 0.5, 0.75, 1].map((f) => (
                            <g key={f}>
                              <line
                                x1="0"
                                x2={W}
                                y1={H - H * f}
                                y2={H - H * f}
                                stroke="#252D32"
                                strokeDasharray="3 3"
                              />
                              <text
                                x="4"
                                y={H - H * f - 4}
                                fontSize="9"
                                fill="#8B979F"
                                fontFamily="monospace"
                              >
                                {(maxRain * f).toFixed(1)} mm/h
                              </text>
                            </g>
                          ))}

                          {/* Bars */}
                          {hourly.map((h, i) => {
                            const isPast = i <= nowIdx;
                            const hHeight = (h.precipitation / maxRain) * H;
                            const x = i * barWidth;
                            const y = H - hHeight;

                            return (
                              <rect
                                key={i}
                                x={x + 1}
                                y={y}
                                width={barWidth - 2}
                                height={Math.max(2, hHeight)}
                                fill={isPast ? "#252D32" : "#00B8D9"}
                                opacity={isPast ? 0.6 : 0.9}
                                rx="1"
                              >
                                <title>{`${h.time.slice(11)}: ${h.precipitation} mm/h (${h.probability ?? 0}% chance)`}</title>
                              </rect>
                            );
                          })}

                          {/* Rain Probability Connecting Curve */}
                          {hourly.map((h, i) => {
                            if (h.probability == null) return null;
                            const x = i * barWidth + barWidth / 2;
                            const probY = H - (h.probability / 100) * H;
                            return (
                              <circle
                                key={`dot-${i}`}
                                cx={x}
                                cy={probY}
                                r="2"
                                fill="#00E5BE"
                                opacity="0.8"
                              />
                            );
                          })}

                          {/* "NOW" Vertical marker line */}
                          <line
                            x1={nowIdx * barWidth + barWidth / 2}
                            x2={nowIdx * barWidth + barWidth / 2}
                            y1="0"
                            y2={H}
                            stroke="#FF5B65"
                            strokeWidth="1.5"
                            strokeDasharray="4 2"
                          />
                          <text
                            x={nowIdx * barWidth + barWidth / 2 + 4}
                            y="14"
                            fontSize="10"
                            fill="#FF5B65"
                            fontFamily="monospace"
                            fontWeight="bold"
                          >
                            NOW
                          </text>

                          {/* Time Axis Labels */}
                          {hourly.map((h, i) =>
                            i % 4 === 0 ? (
                              <text
                                key={`lbl-${i}`}
                                x={i * barWidth}
                                y={H + 20}
                                fontSize="9"
                                fill="#8B979F"
                                fontFamily="monospace"
                              >
                                {h.time.slice(11, 16)}
                              </text>
                            ) : null
                          )}
                        </svg>
                      );
                    })()}
                  </div>
                </div>

                {/* Extended 4-Day Outlook Table & Real-time Sensors */}
                <div className="grid gap-6 md:grid-cols-[1.3fr_0.7fr]">
                  <div className="glass-card p-4 rounded-xl border border-borders">
                    <h3 className="font-semibold text-textMain text-sm mb-3">
                      4-Day Regional Weather Outlook
                    </h3>
                    <table className="w-full text-left font-mono text-xs">
                      <thead className="text-[10px] uppercase text-textMuted border-b border-borders pb-2">
                        <tr>
                          <th className="py-2">Date</th>
                          <th>Atmospheric Condition</th>
                          <th className="text-right">Precipitation</th>
                          <th className="text-right">Chance</th>
                          <th className="text-right">Temp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-borders/60">
                        {activeWeather.daily.map((x) => (
                          <tr key={x.date} className="hover:bg-secondary/40">
                            <td className="py-2.5 text-textMain">
                              {new Date(x.date).toLocaleDateString("en-IN", {
                                weekday: "short",
                                day: "numeric",
                                month: "short",
                              })}
                            </td>
                            <td className="text-textMuted">{x.condition}</td>
                            <td className="num text-right text-cyan">{x.precipitation_sum} mm</td>
                            <td className="num text-right text-teal">{x.probability ?? "—"}%</td>
                            <td className="num text-right text-textMuted">
                              {Math.round(x.tmin)}°–{Math.round(x.tmax)}°C
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Atmospheric Sensor Gauges */}
                  <div className="glass-card p-4 rounded-xl border border-borders flex flex-col justify-between">
                    <div>
                      <h3 className="font-semibold text-textMain text-sm mb-3">
                        Real-Time Atmospheric Metrics
                      </h3>
                      <div className="space-y-3 font-mono text-xs">
                        <div className="flex items-center justify-between p-2.5 rounded bg-secondary/50 border border-borders/60">
                          <span className="flex items-center gap-2 text-textMuted">
                            <Thermometer className="h-4 w-4 text-risk-high" /> Temperature
                          </span>
                          <span className="num font-bold text-textMain">
                            {activeWeather.current.temperature}°C
                          </span>
                        </div>
                        <div className="flex items-center justify-between p-2.5 rounded bg-secondary/50 border border-borders/60">
                          <span className="flex items-center gap-2 text-textMuted">
                            <Droplets className="h-4 w-4 text-cyan" /> Relative Humidity
                          </span>
                          <span className="num font-bold text-textMain">
                            {activeWeather.current.humidity}%
                          </span>
                        </div>
                        <div className="flex items-center justify-between p-2.5 rounded bg-secondary/50 border border-borders/60">
                          <span className="flex items-center gap-2 text-textMuted">
                            <Wind className="h-4 w-4 text-teal" /> Wind Speed
                          </span>
                          <span className="num font-bold text-textMain">
                            {activeWeather.current.wind} km/h
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-borders text-[10px] font-mono text-textMuted">
                      Observation time {activeWeather.observation_time.replace("T", " ")} ({activeWeather.timezone}) · Open-Meteo API.
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {/* =========================================================================
            PANEL 6: REGIONAL ANALYTICS & HOTSPOT MATRIX
           ========================================================================= */}
        <section
          id="analytics"
          className="relative min-h-screen border-b border-borders/80 bg-darkBg px-4 py-16 md:px-8 lg:px-12 flex flex-col justify-center"
        >
          <div className="mx-auto max-w-7xl w-full">
            {/* Header */}
            <div className="mb-6">
              <div className="label text-teal flex items-center gap-2 mb-1">
                <span className="h-1.5 w-1.5 rounded-full bg-teal" />
                PANEL 06 // REGIONAL ANALYTICS
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-textMain sm:text-3xl">
                Inundation Trends &amp; Hotspot Matrix
              </h2>
              <p className="mt-1 text-xs md:text-sm text-textMuted font-mono">
                Statistical frequency, severity distribution, and 1km² geographic cluster analysis across Bangalore.
              </p>
            </div>

            {analytics.loading ? (
              <Loading label="Compiling regional telemetry analytics…" />
            ) : analytics.data ? (
              <div className="space-y-8">
                {/* 14-Day Inundation Histogram & Severity Distribution */}
                <div className="grid gap-6 lg:grid-cols-2">
                  {/* 14-Day Histogram */}
                  <div className="glass-card p-5 rounded-xl border border-borders">
                    <h3 className="font-semibold text-textMain text-sm mb-1">
                      14-Day Inundation Incident Frequency
                    </h3>
                    <p className="text-xs text-textMuted font-mono mb-4">
                      Daily reported flooding incidents across all sectors
                    </p>

                    <div className="w-full">
                      {(() => {
                        const daily = analytics.data.daily;
                        const maxCount = Math.max(1, ...daily.map((x) => x.count));
                        return (
                          <svg viewBox="0 0 460 140" className="w-full" role="img">
                            {daily.map((x, i) => {
                              const barH = (x.count / maxCount) * 90;
                              return (
                                <g key={x.date}>
                                  <rect
                                    x={i * 32 + 8}
                                    y={105 - barH}
                                    width="20"
                                    height={barH}
                                    fill="#00E5BE"
                                    opacity="0.85"
                                    rx="2"
                                  >
                                    <title>{`${x.date}: ${x.count} incident${x.count === 1 ? "" : "s"}`}</title>
                                  </rect>
                                  {x.count > 0 && (
                                    <text
                                      x={i * 32 + 18}
                                      y={100 - barH}
                                      fontSize="9"
                                      textAnchor="middle"
                                      fill="#00E5BE"
                                      fontFamily="monospace"
                                    >
                                      {x.count}
                                    </text>
                                  )}
                                  <text
                                    x={i * 32 + 18}
                                    y="124"
                                    fontSize="8"
                                    textAnchor="middle"
                                    fill="#8B979F"
                                    fontFamily="monospace"
                                  >
                                    {x.date.slice(8)}/{x.date.slice(5, 7)}
                                  </text>
                                </g>
                              );
                            })}
                            <line
                              x1="0"
                              x2="460"
                              y1="106"
                              y2="106"
                              stroke="#252D32"
                              strokeWidth="1"
                            />
                          </svg>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Severity Distribution */}
                  <div className="glass-card p-5 rounded-xl border border-borders flex flex-col justify-between">
                    <div>
                      <h3 className="font-semibold text-textMain text-sm mb-1">
                        Severity Distribution Breakdown
                      </h3>
                      <p className="text-xs text-textMuted font-mono mb-4">
                        All historical records vs active monitored alerts
                      </p>

                      <div className="space-y-3 font-mono text-xs">
                        {SEVERITIES.map((s) => {
                          const total = analytics.data!.severity_all[s];
                          const active = analytics.data!.severity_active[s];
                          const maxSev = Math.max(1, ...SEVERITIES.map((k) => analytics.data!.severity_all[k]));

                          return (
                            <div key={s} className="space-y-1">
                              <div className="flex items-center justify-between">
                                <SevChip s={s} />
                                <span className="text-textMuted">
                                  {total} total · <span className="text-teal font-semibold">{active} active</span>
                                </span>
                              </div>
                              <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-300"
                                  style={{
                                    width: `${(total / maxSev) * 100}%`,
                                    background: SEV_COLOR[s],
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-borders font-mono text-[11px] text-textMuted flex items-center justify-between">
                      <span>Total Lifecycle Records: {totals?.total}</span>
                      <span className="text-teal">{totals?.verified} Moderator Verified</span>
                    </div>
                  </div>
                </div>

                {/* Top 8 Geographic Hotspots Ranking Matrix */}
                <div className="glass-card p-5 rounded-xl border border-borders">
                  <div className="flex items-center justify-between mb-3 border-b border-borders pb-2">
                    <div>
                      <h3 className="font-semibold text-textMain text-sm">
                        High-Density Inundation Hotspot Ranking
                      </h3>
                      <p className="text-xs text-textMuted font-mono mt-0.5">
                        Cluster grouping reports into ~1 km² spatial grid cells
                      </p>
                    </div>
                    <span className="font-mono text-xs text-teal">Top Monitored Clusters</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left font-mono text-xs">
                      <thead className="text-[10px] uppercase text-textMuted border-b border-borders pb-2">
                        <tr>
                          <th className="py-2">Rank</th>
                          <th>Nearest Known Corridor / Basin</th>
                          <th>Grid Coordinates</th>
                          <th className="text-right">Report Count</th>
                          <th className="text-center">Peak Severity</th>
                          <th className="text-right">Tactical Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-borders/60">
                        {analytics.data.hotspots.slice(0, 8).map((h, idx) => (
                          <tr key={idx} className="hover:bg-secondary/40 transition-colors">
                            <td className="py-2.5 font-bold text-teal">#{idx + 1}</td>
                            <td className="text-textMain font-medium font-sans">
                              {h.nearest_site ?? "Unmapped Arterial"}
                            </td>
                            <td className="text-textMuted">
                              {h.lat.toFixed(3)}, {h.lng.toFixed(3)}
                            </td>
                            <td className="num text-right font-bold text-textMain">
                              {h.count}
                            </td>
                            <td className="text-center">
                              <SevChip s={h.max_severity} />
                            </td>
                            <td className="text-right">
                              <button
                                onClick={() => {
                                  setMapFly([h.lat, h.lng]);
                                  handleMapClick(h.lat, h.lng);
                                  scrollTo("live-map");
                                }}
                                className="text-teal hover:text-cyan hover:underline"
                              >
                                View on Map →
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {/* =========================================================================
            PANEL 7: SYSTEM ARCHITECTURE & DIAGNOSTICS
           ========================================================================= */}
        <section
          id="system-intel"
          className="relative min-h-screen border-b border-borders/80 bg-cyber-grid px-4 py-16 md:px-8 lg:px-12 flex flex-col justify-center"
        >
          <div className="mx-auto max-w-7xl w-full">
            {/* Header */}
            <div className="mb-6">
              <div className="label text-teal flex items-center gap-2 mb-1">
                <span className="h-1.5 w-1.5 rounded-full bg-teal animate-pulse" />
                PANEL 07 // SYSTEM ARCHITECTURE &amp; DIAGNOSTICS
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-textMain sm:text-3xl">
                GeoAI Processing Pipeline &amp; Edge Health
              </h2>
              <p className="mt-1 text-xs md:text-sm text-textMuted font-mono">
                Full-stack environmental intelligence pipeline architecture, runtime health, and action consoles.
              </p>
            </div>

            {/* Architecture Pipeline 3-Tier Schematic */}
            <div className="grid gap-4 md:grid-cols-3 mb-8 font-mono">
              {/* Tier 1 */}
              <div className="glass-card p-5 rounded-xl border border-borders">
                <div className="flex items-center justify-between text-cyan mb-3">
                  <span className="text-xs font-semibold">1. DATA INGESTION MESH</span>
                  <Database className="h-4 w-4" />
                </div>
                <ul className="space-y-2 text-xs text-textMuted font-sans">
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan" />
                    Open-Meteo REST atmospheric rainfall feeds
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan" />
                    NASA SRTM 30m Digital Elevation Model (DEM)
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan" />
                    OpenStreetMap road topology &amp; waypoints
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan" />
                    Authenticated crowdsourced citizen incident sensors
                  </li>
                </ul>
              </div>

              {/* Tier 2 */}
              <div className="glass-card-glow p-5 rounded-xl border border-teal/40">
                <div className="flex items-center justify-between text-teal mb-3">
                  <span className="text-xs font-semibold">2. GEOAI CORE ENGINE</span>
                  <Cpu className="h-4 w-4" />
                </div>
                <ul className="space-y-2 text-xs text-textMuted font-sans">
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-teal" />
                    4-Factor weighted terrain physical scoring model
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-teal" />
                    Dijkstra safe-routing graph with flood penalties
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-teal" />
                    Dynamic spatial buffer calculation (200m–500m)
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-teal" />
                    Automatic TTL incident decay &amp; verification filter
                  </li>
                </ul>
              </div>

              {/* Tier 3 */}
              <div className="glass-card p-5 rounded-xl border border-borders">
                <div className="flex items-center justify-between text-risk-safe mb-3">
                  <span className="text-xs font-semibold">3. CLIENT PRESENTATION</span>
                  <Globe className="h-4 w-4" />
                </div>
                <ul className="space-y-2 text-xs text-textMuted font-sans">
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-risk-safe" />
                    Carto Dark Matter tactical leaflet mesh
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-risk-safe" />
                    Smooth scrolling 7-panel HUD interface
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-risk-safe" />
                    Interactive simulated flood stress-testing
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-risk-safe" />
                    FastAPI asynchronous non-blocking backend
                  </li>
                </ul>
              </div>
            </div>

            {/* Diagnostics HUD & Rapid Action Launchers */}
            <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr] items-start">
              {/* Health Diagnostics Table */}
              <div className="glass-card p-5 rounded-xl border border-borders font-mono text-xs">
                <div className="flex items-center justify-between border-b border-borders pb-2.5 mb-3">
                  <span className="text-teal font-semibold flex items-center gap-2">
                    <Activity className="h-3.5 w-3.5" /> RUNTIME NODE DIAGNOSTICS
                  </span>
                  <span className="text-[10px] text-risk-safe">● ALL SYSTEMS NOMINAL</span>
                </div>

                <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-[11px]">
                  <div>
                    <span className="text-textMuted">Server Storage:</span>
                    <div className="font-bold text-textMain mt-0.5">
                      {health.data?.storage === "supabase" ? "Supabase Cloud DB" : "Local Verified Store"}
                    </div>
                  </div>
                  <div>
                    <span className="text-textMuted">Incident Expiry TTL:</span>
                    <div className="font-bold text-teal mt-0.5">
                      {health.data?.ttl_hours ?? 6} Hours Rolling Window
                    </div>
                  </div>
                  <div>
                    <span className="text-textMuted">Backend Framework:</span>
                    <div className="font-bold text-textMain mt-0.5">FastAPI Python 3.12</div>
                  </div>
                  <div>
                    <span className="text-textMuted">Cartographic Mesh:</span>
                    <div className="font-bold text-textMain mt-0.5">Leaflet 1.9 + Carto Dark</div>
                  </div>
                  <div>
                    <span className="text-textMuted">Atmospheric Cache:</span>
                    <div className="font-bold text-cyan mt-0.5">10-Minute Sliding TTL</div>
                  </div>
                  <div>
                    <span className="text-textMuted">API Latency:</span>
                    <div className="font-bold text-risk-safe mt-0.5">&lt; 12ms (Localhost)</div>
                  </div>
                </div>
              </div>

              {/* Rapid Action Launchers */}
              <div className="glass-card p-5 rounded-xl border border-borders font-mono text-xs">
                <div className="text-teal font-semibold mb-3 flex items-center gap-2">
                  <Navigation className="h-3.5 w-3.5" /> RAPID ACTION CONSOLES
                </div>
                <div className="space-y-2.5">
                  <button
                    onClick={() => setModal("route")}
                    className="w-full btn btn-primary justify-start gap-2 text-xs"
                  >
                    <Navigation className="h-4 w-4" />
                    Launch Safe Route Planning Console
                  </button>
                  <button
                    onClick={() => setModal("report")}
                    className="w-full btn justify-start gap-2 text-xs border-borders bg-secondary hover:border-teal/40 hover:text-teal"
                  >
                    <AlertTriangle className="h-4 w-4 text-risk-high" />
                    Submit Citizen Flood Incident Report
                  </button>
                  <button
                    onClick={() => setModal("admin")}
                    className="w-full btn justify-start gap-2 text-xs border-borders bg-panel hover:text-textMain"
                  >
                    <Shield className="h-4 w-4 text-cyan" />
                    Access Moderator Desk &amp; Review Queue
                  </button>
                </div>
              </div>
            </div>

            {/* Minimal Futuristic Footer */}
            <footer className="mt-16 pt-8 border-t border-borders/80 flex flex-wrap items-center justify-between gap-4 font-mono text-xs text-textMuted">
              <div>
                <span className="font-bold text-textMain">FLOODGUARD AI</span> // GEOSPATIAL ENVIRONMENTAL INTELLIGENCE
                <div className="text-[10px] mt-0.5 text-textMuted">
                  Version 2.4.0 · Urban Flood Resilience Initiative
                </div>
              </div>
              <div className="flex items-center gap-4 text-[11px]">
                <button onClick={() => scrollTo("overview")} className="hover:text-teal">
                  Top of Mesh ↑
                </button>
                <span>·</span>
                <Link to="/map" className="hover:text-teal">
                  Standalone Map
                </Link>
                <span>·</span>
                <Link to="/route" className="hover:text-teal">
                  Routing Engine
                </Link>
                <span>·</span>
                <Link to="/admin" className="hover:text-teal">
                  Moderator Login
                </Link>
              </div>
            </footer>
          </div>
        </section>
      </main>

      {/* =========================================================================
          MODALS: SAFE ROUTE PLANNER, INCIDENT REPORT, ADMIN
         ========================================================================= */}
      {modal && (
        <div className="fixed inset-0 z-[1200] flex items-center justify-center p-4 bg-darkBg/85 backdrop-blur-md">
          <div className="relative w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-2xl border border-borders bg-panel p-6 shadow-2xl">
            {/* Close Button */}
            <button
              onClick={() => setModal(null)}
              className="absolute top-4 right-4 z-10 rounded-full border border-borders bg-secondary p-1.5 text-textMuted hover:text-textMain hover:border-teal"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Modal Body Content */}
            {modal === "route" && (
              <div>
                <div className="mb-4">
                  <div className="label text-teal">Console // Navigation</div>
                  <h2 className="text-xl font-bold text-textMain">Safe Route Engine</h2>
                </div>
                <RoutePlanner />
              </div>
            )}

            {modal === "report" && (
              <div>
                <div className="mb-4">
                  <div className="label text-teal">Console // Citizen Sensor</div>
                  <h2 className="text-xl font-bold text-textMain">Report Flood Inundation</h2>
                </div>
                <ReportPage />
              </div>
            )}

            {modal === "admin" && (
              <div>
                <div className="mb-4">
                  <div className="label text-teal">Console // Administration</div>
                  <h2 className="text-xl font-bold text-textMain">Moderator Desk</h2>
                </div>
                <Admin />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
