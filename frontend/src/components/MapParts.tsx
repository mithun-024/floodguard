import L from "leaflet";
import { useEffect } from "react";
import { Circle, CircleMarker, Marker, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { Report, Site, Zone } from "../lib/types";
import { SEV_COLOR, ago, cap } from "../lib/util";

export type Base = "plan" | "terrain";

export function Basemap({ kind }: { kind: Base }) {
  return kind === "plan" ? (
    <TileLayer key="plan" className="tiles-plan" subdomains="abcd" maxZoom={19}
      url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>' />
  ) : (
    <TileLayer key="terrain" subdomains="abc" maxZoom={17}
      url="https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"
      attribution='Map data &copy; OpenStreetMap contributors, SRTM | Style &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)' />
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

export function IncidentMarkers({ reports, selectedId, onSelect }: { reports: Report[]; selectedId?: string | null; onSelect?: (r: Report) => void }) {
  return (
    <>
      {reports.map((r) => {
        const sel = r.id === selectedId, ver = r.status === "verified";
        return (
          <CircleMarker key={r.id + sel} center={[r.lat, r.lng]} radius={sel ? 12 : r.severity === "critical" ? 9 : 7} bubblingMouseEvents={false}
            pathOptions={{ fillColor: SEV_COLOR[r.severity], fillOpacity: ver ? 0.95 : 0.55, color: sel ? "#202722" : ver ? "#202722" : "#FFFFFF", weight: sel ? 3 : 2 }}
            eventHandlers={{ click: () => onSelect?.(r) }}>
            <Tooltip direction="top" offset={[0, -6]}>
              <strong>{r.category}</strong><br />{cap(r.severity)} · {ago(r.reported_at)}{r.is_demo ? " · demo" : ""}
            </Tooltip>
          </CircleMarker>
        );
      })}
    </>
  );
}

export function ZoneLayer({ zones }: { zones: Zone[] }) {
  return (
    <>
      {zones.map((z) => (
        <Circle key={z.id} center={[z.lat, z.lng]} radius={z.radius_m}
          pathOptions={{ color: SEV_COLOR[z.level], weight: 1.2, dashArray: "4 3", fillColor: SEV_COLOR[z.level], fillOpacity: 0.2 }}>
          <Tooltip sticky>{z.name}<br />{cap(z.level)} susceptibility · {Math.round(z.score)}/100 (calculated{z.is_demo ? ", demo data" : ""})</Tooltip>
        </Circle>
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
      {pos.accuracy ? <Circle center={[pos.lat, pos.lng]} radius={Math.min(pos.accuracy, 1500)} pathOptions={{ color: "#193D2D", weight: 1, fillOpacity: 0.08 }} /> : null}
      <CircleMarker center={[pos.lat, pos.lng]} radius={7} pathOptions={{ color: "#FFFFFF", weight: 3, fillColor: "#193D2D", fillOpacity: 1 }}>
        <Tooltip>Your location</Tooltip>
      </CircleMarker>
    </>
  );
}
