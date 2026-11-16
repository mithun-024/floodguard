import L from "leaflet";
import { Fragment, useEffect } from "react";
import { Circle, CircleMarker, Marker, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { Report, Site, Zone } from "../lib/types";
import { SEV_COLOR, ago, cap } from "../lib/util";

export type Base = "dark" | "osm" | "hot" | "topo" | "satellite" | "plan" | "terrain";

export function Basemap({ kind = "dark" }: { kind?: Base }) {
  if (kind === "dark") {
    return (
      <TileLayer
        key="dark"
        subdomains="abcd"
        maxZoom={20}
        url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>'
      />
    );
  }
  if (kind === "hot") {
    return (
      <TileLayer
        key="hot"
        subdomains="abc"
        maxZoom={19}
        url="https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors, Tiles style by <a href="https://www.hotosm.org/" target="_blank" rel="noopener">HOT</a>'
      />
    );
  }
  if (kind === "topo" || kind === "terrain") {
    return (
      <TileLayer
        key="topo"
        maxZoom={19}
        url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}"
        attribution='Tiles &copy; <a href="https://www.esri.com" target="_blank" rel="noopener">Esri</a> &mdash; Esri, DeLorme, NAVTEQ, TomTom, Intermap, USGS'
      />
    );
  }
  if (kind === "satellite") {
    return (
      <TileLayer
        key="satellite"
        maxZoom={19}
        url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
        attribution='Tiles &copy; <a href="https://www.esri.com" target="_blank" rel="noopener">Esri</a> &mdash; Source: Esri, Maxar, Earthstar Geographics'
      />
    );
  }
  // Standard OSM
  return (
    <TileLayer
      key="osm"
      subdomains="abc"
      maxZoom={19}
      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
    />
  );
}

export function FlyTo({ to, zoom }: { to: [number, number] | null; zoom?: number }) {
  const map = useMap();
  useEffect(() => { if (to) map.flyTo(to, zoom ?? Math.max(map.getZoom(), 14), { duration: 0.8 }); }, [to?.[0], to?.[1]]); // eslint-disable-line
  return null;
}

export function Fit({ points }: { points: [number, number][] }) {
  const map = useMap();
  const key = points.map((p) => p.join(",")).join("|");
  useEffect(() => { if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [50, 50] }); }, [key]); // eslint-disable-line
  return null;
}

export function ClickHandler({ onClick }: { onClick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onClick(e.latlng.lat, e.latlng.lng) });
  return null;
}

const incidentPulseCache: Record<string, L.DivIcon> = {};
function getIncidentPulseIcon(color: string) {
  if (!incidentPulseCache[color]) {
    incidentPulseCache[color] = L.divIcon({
      className: "incident-pulse-marker-wrap",
      html: `<div class="incident-pulse-beacon" style="--beacon-color: ${color};"><span class="incident-ping-ring"></span></div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
  }
  return incidentPulseCache[color];
}

export function IncidentMarkers({ reports, selectedId, onSelect }: { reports: Report[]; selectedId?: string | null; onSelect?: (r: Report) => void }) {
  return (
    <>
      {reports.map((r) => {
        const sel = r.id === selectedId, ver = r.status === "verified";
        const isUrgent = r.severity === "critical" || r.severity === "high" || sel;
        return (
          <Fragment key={r.id}>
            {isUrgent && (
              <Marker position={[r.lat, r.lng]} icon={getIncidentPulseIcon(SEV_COLOR[r.severity])} interactive={false} />
            )}
            <CircleMarker center={[r.lat, r.lng]} radius={sel ? 12 : r.severity === "critical" ? 9 : 7} bubblingMouseEvents={false}
              pathOptions={{ fillColor: SEV_COLOR[r.severity], fillOpacity: ver ? 0.95 : 0.55, color: sel ? "#202722" : ver ? "#202722" : "#FFFFFF", weight: sel ? 3 : 2 }}
              eventHandlers={{ click: () => onSelect?.(r) }}>
              <Tooltip direction="top" offset={[0, -6]}>
                <strong>{r.category}</strong><br />{cap(r.severity)} · {ago(r.reported_at)}{r.is_demo ? " · demo" : ""}
              </Tooltip>
            </CircleMarker>
          </Fragment>
        );
      })}
    </>
  );
}

const waterPulseCache: Record<string, L.DivIcon> = {};
function getWaterPulseIcon(color: string) {
  if (!waterPulseCache[color]) {
    waterPulseCache[color] = L.divIcon({
      className: "flood-pulse-marker-wrap",
      html: `<div class="flood-pulse-beacon" style="--beacon-color: ${color};">
               <span class="ping-ring ring-1"></span>
               <span class="ping-ring ring-2"></span>
               <span class="ping-dot"></span>
             </div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
  }
  return waterPulseCache[color];
}

export function ZoneLayer({ zones }: { zones: Zone[] }) {
  return (
    <>
      {zones.map((z) => (
        <Fragment key={z.id}>
          {/* Animated expanding outer wave ring */}
          <Circle
            center={[z.lat, z.lng]}
            radius={z.radius_m * 1.12}
            pathOptions={{
              className: "flood-zone-ripple",
              color: SEV_COLOR[z.level],
              weight: 1.5,
              fillColor: SEV_COLOR[z.level],
              fillOpacity: 0.12,
            }}
            interactive={false}
          />
          {/* Core animated flood zone circle with flowing dashed border & breathing fill */}
          <Circle
            center={[z.lat, z.lng]}
            radius={z.radius_m}
            pathOptions={{
              className: "flood-zone-circle",
              color: SEV_COLOR[z.level],
              weight: 2,
              dashArray: "6 4",
              fillColor: SEV_COLOR[z.level],
              fillOpacity: 0.3,
            }}
          >
            <Tooltip sticky>
              <strong>{z.name}</strong><br />
              {cap(z.level)} susceptibility · {Math.round(z.score)}/100 (calculated{z.is_demo ? ", demo data" : ""})
            </Tooltip>
          </Circle>
          {/* Sonar beacon sending out water waves from the epicenter */}
          <Marker
            position={[z.lat, z.lng]}
            icon={getWaterPulseIcon(SEV_COLOR[z.level])}
            interactive={false}
          />
        </Fragment>
      ))}
    </>
  );
}

const diamond = L.divIcon({ className: "", html: '<div class="hist-diamond"></div>', iconSize: [14, 14], iconAnchor: [7, 7] });

export function HistoryLayer({ sites }: { sites: Site[] }) {
  return (
    <>
      {sites.map((s) => (
        <Marker key={s.id} position={[s.lat, s.lng]} icon={diamond} bubblingMouseEvents={false}>
          <Tooltip direction="top" offset={[0, -6]}>
            <strong>{s.name}</strong><br />Historical flooding · {s.year} · {cap(s.severity)}{s.is_demo ? <><br />Demonstration data</> : null}
          </Tooltip>
        </Marker>
      ))}
    </>
  );
}

export function UserMarker({ pos }: { pos: { lat: number; lng: number; accuracy?: number } | null }) {
  if (!pos) return null;
  return (
    <>
      {pos.accuracy ? <Circle center={[pos.lat, pos.lng]} radius={Math.min(pos.accuracy, 1500)} pathOptions={{ color: "#00E5BE", weight: 1, fillColor: "#00E5BE", fillOpacity: 0.08 }} /> : null}
      <CircleMarker center={[pos.lat, pos.lng]} radius={7} pathOptions={{ color: "#FFFFFF", weight: 2.5, fillColor: "#00E5BE", fillOpacity: 1 }}>
        <Tooltip direction="top" offset={[0, -8]}>Active Telemetry Location</Tooltip>
      </CircleMarker>
    </>
  );
}
