import { FormEvent, useEffect, useRef, useState } from "react";
import { CircleMarker, MapContainer } from "react-leaflet";
import { Link, useSearchParams } from "react-router-dom";
import { Basemap, ClickHandler, FlyTo } from "../components/MapParts";
import { ErrorState, PageHeader } from "../components/ui";
import { api, notifyReportsChanged, useAsync } from "../lib/api";
import type { Report, Severity } from "../lib/types";
import { CENTER, SEVERITIES, SEV_COLOR, cap, downscale, getPosition } from "../lib/util";

const HINT: Record<Severity, string> = { low: "Wet road, passable", moderate: "Ankle-deep, slowing traffic", high: "Knee-deep, small vehicles stall", critical: "Impassable or dangerous" };
const WHEN = [[0, "Just now"], [15, "15 minutes ago"], [30, "30 minutes ago"], [60, "1 hour ago"], [120, "2 hours ago"]] as const;

export default function ReportPage() {
  const [sp] = useSearchParams();
  const health = useAsync(api.health, []);
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [fly, setFly] = useState<[number, number] | null>(null);
  const [cat, setCat] = useState("Waterlogged road");
  const [sev, setSev] = useState<Severity>("moderate");
  const [desc, setDesc] = useState("");
  const [label, setLabel] = useState("");
  const [mins, setMins] = useState(0);
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<Report | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const lat = sp.get("lat");
    const lng = sp.get("lng");
    if (lat && lng && !isNaN(Number(lat)) && !isNaN(Number(lng))) {
      const p = { lat: Number(lat), lng: Number(lng) };
      setPos(p);
      setFly([p.lat, p.lng]);
    }
    const lbl = sp.get("label");
    if (lbl) setLabel(lbl);
    const s = sp.get("severity");
    if (s && SEVERITIES.includes(s as Severity)) setSev(s as Severity);
  }, [sp]);

  const gps = async () => {
    setErr(null);
    try { const p = await getPosition(); setPos(p); setFly([p.lat, p.lng]); } catch (e) { setErr((e as Error).message); }
  };
  const pick = async (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { setErr("Please choose a JPEG, PNG or WebP photograph."); return; }
    const small = await downscale(f);
    setErr(null); setPhoto(small); setPreview(URL.createObjectURL(small));
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pos) { setErr("Choose the flood location first: use GPS or tap the map."); return; }
    setBusy(true); setErr(null);
    const fd = new FormData();
    fd.append("category", cat); fd.append("severity", sev); fd.append("lat", String(pos.lat)); fd.append("lng", String(pos.lng));
    fd.append("description", desc); fd.append("location_label", label); fd.append("observed_minutes_ago", String(mins));
    if (photo) fd.append("photo", photo);
    try {
      const res = await api.submit(fd);
      notifyReportsChanged();
      setDone(res);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (done) return (
    <div className="max-w-xl">
      <PageHeader kicker="Report received" title="Thank you. Your report is on the map." />
      <p>It appears as an <strong>unverified</strong> incident until a moderator reviews it, and expires automatically after {health.data?.ttl_hours ?? 6} hours.</p>
      <div className="mt-6 flex gap-3">
        <Link to={`/map?focus=${done.id}`} className="btn btn-primary">View on the live map</Link>
        <button className="btn" onClick={() => { setDone(null); setPhoto(null); setPreview(null); setDesc(""); setLabel(""); }}>Submit another</button>
      </div>
    </div>
  );

  return (
    <>
      <PageHeader kicker="03 · Citizen reporting" title="Report an incident">Mark the spot, choose how serious it is and add a photograph if you safely can. It takes under a minute. Never enter floodwater to take a photograph.</PageHeader>
      <form onSubmit={submit} className="grid gap-8 lg:grid-cols-2">
        <div>
          <div className="label mb-2">1 · Location</div>
          <div className="h-72 border border-charcoal/25">
            <MapContainer center={CENTER} zoom={12} className="h-full w-full">
              <Basemap kind="plan" /><FlyTo to={fly} zoom={16} />
              <ClickHandler onClick={(lat, lng) => setPos({ lat, lng })} />
              {pos && <CircleMarker center={[pos.lat, pos.lng]} radius={9} pathOptions={{ color: "#FFF", weight: 3, fillColor: SEV_COLOR[sev], fillOpacity: 1 }} />}
            </MapContainer>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-sm" onClick={gps}>Use my GPS location</button>
            <span className="num text-xs text-stone">{pos ? `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}` : "or tap the map to place the pin"}</span>
          </div>
          <label className="mt-4 block"><span className="label">Place name (optional)</span>
            <input className="input mt-1" maxLength={120} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Underpass near the bus stand" /></label>
        </div>

        <div className="space-y-5">
          <fieldset>
            <legend className="label mb-2">2 · Severity</legend>
            <div className="grid grid-cols-2 gap-2">
              {SEVERITIES.map((s) => (
                <label key={s} className={`cursor-pointer border p-2.5 ${sev === s ? "border-charcoal bg-white" : "border-charcoal/20"}`}>
                  <input type="radio" name="sev" className="sr-only" checked={sev === s} onChange={() => setSev(s)} />
                  <span className="flex items-center gap-2 font-medium"><span className="h-3 w-3" style={{ background: SEV_COLOR[s] }} />{cap(s)}</span>
                  <span className="text-xs text-stone">{HINT[s]}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className="label">3 · Category</span>
              <select className="input mt-1" value={cat} onChange={(e) => setCat(e.target.value)}>{(health.data?.categories ?? [cat]).map((c) => <option key={c}>{c}</option>)}</select></label>
            <label><span className="label">Observed</span>
              <select className="input mt-1" value={mins} onChange={(e) => setMins(Number(e.target.value))}>{WHEN.map(([m, l]) => <option key={m} value={m}>{l}</option>)}</select></label>
          </div>
          <label className="block"><span className="label">4 · Description</span>
            <textarea className="input mt-1 h-24 resize-none" maxLength={500} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Depth, direction of traffic, anything others should know" /></label>
          <div>
            <span className="label">5 · Photograph</span>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
            <div className="mt-1 flex items-center gap-3">
              <button type="button" className="btn btn-sm" onClick={() => fileRef.current?.click()}>{photo ? "Change photograph" : "Take or choose photograph"}</button>
              {preview && <img src={preview} alt="Selected photograph preview" className="h-14 w-14 border border-charcoal/20 object-cover" />}
              {photo && <button type="button" className="text-xs underline" onClick={() => { setPhoto(null); setPreview(null); }}>Remove</button>}
            </div>
          </div>
          {err && <ErrorState message={err} />}
          <button className="btn btn-primary w-full py-2.5" disabled={busy}>{busy ? "Submitting…" : "Submit report"}</button>
          <p className="text-xs text-stone">Reports are stored with the coordinates and photo you provide and shown publicly on the map. In an emergency call 112.</p>
        </div>
      </form>
    </>
  );
}
