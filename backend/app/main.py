import asyncio
import time
from collections import Counter, defaultdict
from datetime import timedelta

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import auth, external, risk, routing
from .config import settings
from .data import CATEGORIES, SEVERITIES
from .geo import haversine_km
from .store import effective_status, is_active, now, parse, public_view, store
import uuid

app = FastAPI(title="FloodGuard AI API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["*"], allow_headers=["*"])


@app.middleware("http")
async def add_no_cache_headers(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate, max-age=0"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
    return response


if store.mode == "local":
    app.mount("/uploads", StaticFiles(directory=settings.data_dir / "uploads"), name="uploads")

_hits: dict[str, list[float]] = defaultdict(list)


def upstream(e: Exception, what: str) -> HTTPException:
    return HTTPException(503, f"{what} is temporarily unavailable ({type(e).__name__}). Please try again shortly.")


def prep_weather(raw: dict) -> dict:
    times = raw["hourly"]["time"]
    key = raw["current"]["time"][:13] + ":00"
    raw["_idx"] = times.index(key) if key in times else 24
    return raw


@app.get("/api/health")
async def health():
    return {"status": "ok", "storage": store.mode, "time": now().isoformat(), "ttl_hours": settings.ttl_hours,
            "map_center": settings.center, "categories": CATEGORIES}


# ---------- reports ----------
@app.get("/api/reports")
async def reports():
    return {"reports": [public_view(r) for r in await store.list_reports() if is_active(r)], "fetched_at": now().isoformat()}


@app.post("/api/reports", status_code=201)
async def create_report(request: Request, category: str = Form(...), severity: str = Form(...), lat: float = Form(...),
                        lng: float = Form(...), description: str = Form(""), location_label: str = Form(""),
                        observed_minutes_ago: int = Form(0), photo: UploadFile | None = File(None)):
    ip = request.client.host if request.client else "?"
    _hits[ip] = [t for t in _hits[ip] if t > time.time() - 3600]
    if len(_hits[ip]) >= 8:
        raise HTTPException(429, "Too many reports from this connection. Please try again later.")
    if category not in CATEGORIES or severity not in SEVERITIES:
        raise HTTPException(422, "Invalid category or severity")
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        raise HTTPException(422, "Invalid coordinates")
    if not 0 <= observed_minutes_ago <= 360:
        raise HTTPException(422, "Observation time must be within the last 6 hours")
    photo_url = None
    if photo and photo.filename:
        if photo.content_type not in ("image/jpeg", "image/png", "image/webp"):
            raise HTTPException(422, "Photograph must be JPEG, PNG or WebP")
        data = await photo.read()
        if len(data) > 6 * 1024 * 1024:
            raise HTTPException(413, "Photograph must be under 6 MB")
        magic_ok = data[:3] == b"\xff\xd8\xff" or data[:8] == b"\x89PNG\r\n\x1a\n" or (data[:4] == b"RIFF" and data[8:12] == b"WEBP")
        if not magic_ok:
            raise HTTPException(422, "File does not look like a valid image")
        try:
            photo_url = await store.save_photo(data, photo.content_type)
        except Exception as e:
            raise upstream(e, "Photo storage")
    t = now() - timedelta(minutes=observed_minutes_ago)
    row = {"id": str(uuid.uuid4()), "category": category, "severity": severity, "description": description.strip()[:500],
           "lat": lat, "lng": lng, "location_label": location_label.strip()[:120] or None, "photo_url": photo_url,
           "status": "pending", "is_demo": False, "reported_at": t.isoformat(),
           "expires_at": (now() + timedelta(hours=settings.ttl_hours)).isoformat(), "reviewed_at": None}
    try:
        saved = await store.create_report(row)
    except Exception as e:
        raise upstream(e, "Report storage")
    _hits[ip].append(time.time())
    return public_view(saved)


@app.get("/api/historical")
async def historical():
    return {"sites": await store.list_historical()}


# ---------- risk ----------
async def _gather_inputs(lat, lng):
    el, w = await asyncio.gather(external.fetch_elevation(lat, lng), external.fetch_weather(lat, lng), return_exceptions=True)
    return (None if isinstance(el, Exception) else el), (None if isinstance(w, Exception) else prep_weather(w))


@app.get("/api/risk")
async def risk_at(lat: float, lon: float):
    el, w = await _gather_inputs(lat, lon)
    out = risk.assess(lat, lon, el, w, await store.list_historical(), await store.list_reports())
    out["assessed_at"] = now().isoformat()
    return out


@app.get("/api/zones")
async def zones():
    hist, reps = await store.list_historical(), await store.list_reports()
    out = []
    for s in hist:
        sc = risk.zone_score(s, reps)
        out.append({"id": s["id"], "name": s["name"], "lat": s["lat"], "lng": s["lng"], "score": round(sc, 1),
                    "level": risk.level(sc), "radius_m": 450 + 120 * risk.SEV_W[s["severity"]] // 25, "is_demo": s.get("is_demo", False)})
    return {"zones": out, "basis": "Calculated estimate: historical susceptibility (80%) plus active incidents nearby (50% of their score), capped at 100. "
            "Does not include live rainfall; use a location assessment for the full score."}


# ---------- weather ----------
@app.get("/api/weather")
async def weather(lat: float | None = None, lon: float | None = None):
    lat, lon = lat if lat is not None else settings.center[0], lon if lon is not None else settings.center[1]
    try:
        raw = prep_weather(await external.fetch_weather(lat, lon))
    except Exception:
        raw = prep_weather(external.fallback_weather(lat, lon))
    i, h, c = raw["_idx"], raw["hourly"], raw["current"]
    hourly = [{"time": h["time"][k], "precipitation": h["precipitation"][k] or 0, "probability": h["precipitation_probability"][k]}
              for k in range(max(0, i - 12), min(len(h["time"]), i + 37))]
    past24 = sum((x or 0) for x in h["precipitation"][max(0, i - 24):i + 1])
    nxt = [(x or 0) for x in h["precipitation"][i + 1:i + 25]]
    peak_k = max(range(len(nxt)), key=lambda k: nxt[k]) if nxt else 0
    p6, n6 = [(x or 0) for x in h["precipitation"][max(0, i - 6):i]], nxt[:6]
    pm, nm = sum(p6) / max(1, len(p6)), sum(n6) / max(1, len(n6))
    trend = "Increasing" if nm > pm + 0.3 else "Easing" if nm < pm - 0.3 else "Steady"
    d = raw["daily"]
    return {"location": {"lat": lat, "lng": lon}, "source": "Open-Meteo", "observation_time": c["time"], "timezone": raw.get("timezone"),
            "fetched_at": now().isoformat(),
            "current": {"temperature": c["temperature_2m"], "humidity": c["relative_humidity_2m"], "wind": c["wind_speed_10m"],
                        "precipitation": c["precipitation"], "intensity": external.intensity(c["precipitation"] or 0),
                        "condition": risk.condition(c["weather_code"])},
            "hourly": hourly, "now_index": min(12, i),
            "daily": [{"date": d["time"][k], "precipitation_sum": d["precipitation_sum"][k], "probability": d["precipitation_probability_max"][k],
                       "tmax": d["temperature_2m_max"][k], "tmin": d["temperature_2m_min"][k], "condition": risk.condition(d["weather_code"][k])}
                      for k in range(len(d["time"]))],
            "stats": {"past24h_mm": round(past24, 1), "next24h_mm": round(sum(nxt), 1), "peak_next24h_mm_h": round(nxt[peak_k], 1) if nxt else 0,
                      "peak_time": h["time"][i + 1 + peak_k] if nxt else None, "trend": trend}}


@app.get("/api/weather/grid")
async def weather_grid(lat: float | None = None, lon: float | None = None):
    try:
        pts = await external.fetch_rain_grid(lat if lat is not None else settings.center[0], lon if lon is not None else settings.center[1])
    except Exception as e:
        raise upstream(e, "Open-Meteo")
    return {"points": pts, "source": "Open-Meteo (current precipitation, ~6 km grid)", "fetched_at": now().isoformat(), "radius_m": 3400}


# ---------- routing ----------
class Pt(BaseModel):
    lat: float
    lng: float


class SimFlood(BaseModel):
    lat: float
    lng: float
    severity: str = "critical"
    category: str = "Waterlogged road"
    label: str | None = "Simulated flood zone"


class RouteReq(BaseModel):
    origin: Pt
    destination: Pt
    simulated_floods: list[SimFlood] = []


@app.post("/api/route")
async def route(body: RouteReq):
    try:
        active_reports = [r for r in await store.list_reports() if is_active(r)]
        if body.simulated_floods:
            for i, sf in enumerate(body.simulated_floods):
                active_reports.append({
                    "id": f"sim-{i}-{int(time.time())}",
                    "lat": sf.lat,
                    "lng": sf.lng,
                    "severity": sf.severity if sf.severity in SEVERITIES else "critical",
                    "category": sf.category or "Waterlogged road",
                    "description": "Simulated flood scenario for routing demonstration",
                    "location_label": sf.label or f"Simulated flood #{i+1}",
                    "status": "verified",
                    "is_demo": True,
                    "reported_at": now().isoformat(),
                    "expires_at": (now() + timedelta(hours=12)).isoformat(),
                    "reviewed_at": now().isoformat(),
                })
        out = await routing.plan((body.origin.lat, body.origin.lng), (body.destination.lat, body.destination.lng), active_reports)
    except ValueError as e:
        raise HTTPException(422, str(e))
    except Exception as e:
        raise upstream(e, "Routing service (OSRM)")
    out["computed_at"] = now().isoformat()
    return out


# ---------- analytics ----------
@app.get("/api/analytics")
async def analytics():
    reps, hist = await store.list_reports(), await store.list_historical()
    st = Counter(effective_status(r) for r in reps)
    active = [r for r in reps if is_active(r)]
    zs = [risk.zone_score(s, reps) for s in hist]
    today = now().date()
    days = {(today - timedelta(days=k)).isoformat(): 0 for k in range(13, -1, -1)}
    for r in reps:
        k = parse(r["reported_at"]).date().isoformat()
        if k in days:
            days[k] += 1
    cells: dict = defaultdict(list)
    for r in reps:
        if r["status"] != "rejected":
            cells[(round(r["lat"], 2), round(r["lng"], 2))].append(r)
    hot = []
    for (la, lo), rs in cells.items():
        near = min(hist, key=lambda s: haversine_km(la, lo, s["lat"], s["lng"]), default=None)
        hot.append({"lat": la, "lng": lo, "count": len(rs), "max_severity": max((r["severity"] for r in rs), key=SEVERITIES.index),
                    "nearest_site": near["name"] if near and haversine_km(la, lo, near["lat"], near["lng"]) < 3 else None})
    hot.sort(key=lambda h: (-h["count"], -SEVERITIES.index(h["max_severity"])))
    return {"generated_at": now().isoformat(),
            "totals": {"total": len(reps), "active": len(active), "verified": st["verified"], "pending": st["pending"],
                       "rejected": st["rejected"], "resolved": st["resolved"], "expired": st["expired"],
                       "high_risk_locations": sum(1 for z in zs if z >= 50), "demo_reports": sum(1 for r in reps if r["is_demo"]),
                       "citizen_reports": sum(1 for r in reps if not r["is_demo"])},
            "severity_active": {s: sum(1 for r in active if r["severity"] == s) for s in SEVERITIES},
            "severity_all": {s: sum(1 for r in reps if r["severity"] == s) for s in SEVERITIES},
            "daily": [{"date": k, "count": v} for k, v in days.items()],
            "historical_by_year": sorted(Counter(s["year"] for s in hist).items()),
            "hotspots": hot[:8],
            "high_risk": sorted([{"name": s["name"], "score": round(z, 1), "level": risk.level(z), "lat": s["lat"], "lng": s["lng"]}
                                 for s, z in zip(hist, zs) if z >= 50], key=lambda x: -x["score"])}


# ---------- admin ----------
class Login(BaseModel):
    email: str
    password: str


@app.post("/api/auth/login")
async def login(b: Login):
    return {"token": await auth.login(b.email, b.password)}


class Patch(BaseModel):
    status: str | None = None
    severity: str | None = None


@app.get("/api/admin/reports")
async def admin_reports(_: str = Depends(auth.require_admin)):
    return {"reports": [public_view(r) for r in await store.list_reports()]}


@app.patch("/api/admin/reports/{rid}")
async def admin_update(rid: str, b: Patch, admin: str = Depends(auth.require_admin)):
    patch: dict = {}
    if b.status:
        if b.status not in ("pending", "verified", "rejected", "resolved"):
            raise HTTPException(422, "Invalid status")
        patch["status"] = b.status
    if b.severity:
        if b.severity not in SEVERITIES:
            raise HTTPException(422, "Invalid severity")
        patch["severity"] = b.severity
    if not patch:
        raise HTTPException(422, "Nothing to update")
    patch["reviewed_at"] = now().isoformat()
    try:
        row = await store.update_report(rid, patch)
    except Exception as e:
        raise upstream(e, "Report storage")
    if not row:
        raise HTTPException(404, "Report not found")
    return public_view(row)


@app.post("/api/admin/reports/seed-demo")
async def admin_seed_demo(_: str = Depends(auth.require_admin)):
    await store.seed_demo_reports()
    return {"status": "ok", "message": "Demo reports loaded"}


@app.post("/api/admin/reports/clear-all")
async def admin_clear_all(_: str = Depends(auth.require_admin)):
    await store.clear_reports()
    return {"status": "ok", "message": "All reports cleared"}


@app.post("/api/demo/seed")
async def demo_seed():
    await store.seed_demo_reports()
    return {"status": "ok", "message": "Demo reports loaded"}


@app.post("/api/demo/clear")
async def demo_clear():
    await store.clear_reports()
    return {"status": "ok", "message": "All reports cleared"}


# ---------- serve built frontend (single-service deployment) ----------
dist = settings.frontend_dist
if (dist / "index.html").exists():
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    async def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(404, "Not found")
        f = (dist / path).resolve()
        return FileResponse(f if f.is_file() and dist in f.parents else dist / "index.html")
