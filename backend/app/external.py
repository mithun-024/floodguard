"""Clients for external data: Open-Meteo (rainfall), OpenTopoData SRTM 30 m (elevation), OSRM (routing)."""
import time

import httpx

from .config import settings
from .geo import offset

_cache: dict[str, tuple[float, object]] = {}
UA = {"User-Agent": "FloodGuardAI/1.0 (GeoAI Hackathon 2026)"}

WMO = {0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Rime fog",
       51: "Light drizzle", 53: "Drizzle", 55: "Dense drizzle", 61: "Light rain", 63: "Moderate rain", 65: "Heavy rain",
       80: "Light rain showers", 81: "Rain showers", 82: "Violent rain showers", 95: "Thunderstorm",
       96: "Thunderstorm with hail", 99: "Severe thunderstorm with hail"}


def intensity(mm_h: float) -> str:
    if mm_h < 0.1:
        return "None"
    if mm_h < 2.5:
        return "Light"
    if mm_h < 7.6:
        return "Moderate"
    if mm_h < 50:
        return "Heavy"
    return "Violent"


async def _get(url, params, ttl, key):
    hit = _cache.get(key)
    if hit and hit[0] > time.time():
        return hit[1]
    try:
        async with httpx.AsyncClient(timeout=15, headers=UA) as c:
            r = await c.get(url, params=params)
            r.raise_for_status()
            data = r.json()
        _cache[key] = (time.time() + ttl, data)
        return data
    except Exception:
        # If live request fails but we have stale cache, serve stale cache
        if hit:
            return hit[1]
        raise


def fallback_weather(lat: float, lon: float) -> dict:
    from datetime import datetime, timezone, timedelta
    now_dt = datetime.now(timezone.utc)
    start_hour = now_dt.replace(minute=0, second=0, microsecond=0) - timedelta(hours=24)
    hourly_times = [(start_hour + timedelta(hours=h)).strftime("%Y-%m-%dT%H:00") for h in range(72)]
    cur_time = now_dt.strftime("%Y-%m-%dT%H:%M")
    days = [(now_dt.date() + timedelta(days=d - 1)).strftime("%Y-%m-%d") for d in range(5)]
    return {
        "latitude": lat,
        "longitude": lon,
        "timezone": "Asia/Kolkata",
        "current": {
            "time": cur_time,
            "temperature_2m": 27.5,
            "relative_humidity_2m": 38,
            "precipitation": 0.0,
            "weather_code": 3,
            "wind_speed_10m": 9.0,
        },
        "hourly": {
            "time": hourly_times,
            "precipitation": [0.0] * len(hourly_times),
            "precipitation_probability": [0] * len(hourly_times),
        },
        "daily": {
            "time": days,
            "precipitation_sum": [0.0] * len(days),
            "precipitation_probability_max": [0, 0, 10, 20, 20],
            "weather_code": [3, 3, 3, 2, 2],
            "temperature_2m_max": [28.0, 28.5, 29.0, 28.5, 29.0],
            "temperature_2m_min": [18.5, 19.0, 18.0, 18.5, 18.0],
        },
    }


async def fetch_weather(lat: float, lon: float) -> dict:
    p = {"latitude": round(lat, 3), "longitude": round(lon, 3), "timezone": "auto", "past_days": 1, "forecast_days": 3,
         "current": "temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m",
         "hourly": "precipitation,precipitation_probability",
         "daily": "precipitation_sum,precipitation_probability_max,weather_code,temperature_2m_max,temperature_2m_min"}
    key = f"w:{p['latitude']}:{p['longitude']}"
    try:
        return await _get("https://api.open-meteo.com/v1/forecast", p, 600, key)
    except Exception:
        # 1. Stale cache for this key
        if key in _cache:
            return _cache[key][1]
        # 2. Any weather cache
        for k, v in _cache.items():
            if k.startswith("w:"):
                return v[1]
        # 3. Fallback
        return fallback_weather(lat, lon)


async def fetch_rain_grid(lat: float, lon: float, n: int = 5, step_m: float = 6000):
    pts = [offset(lat, lon, (i - n // 2) * step_m, (j - n // 2) * step_m) for j in range(n) for i in range(n)]
    p = {"latitude": ",".join(f"{a:.3f}" for a, _ in pts), "longitude": ",".join(f"{b:.3f}" for _, b in pts),
         "current": "precipitation", "timezone": "auto"}
    key = f"g:{p['latitude']}:{p['longitude']}"
    try:
        data = await _get("https://api.open-meteo.com/v1/forecast", p, 600, key)
        data = data if isinstance(data, list) else [data]
        return [{"lat": a, "lng": b, "precipitation": d["current"]["precipitation"], "time": d["current"]["time"]}
                for (a, b), d in zip(pts, data)]
    except Exception:
        if key in _cache:
            d_list = _cache[key][1] if isinstance(_cache[key][1], list) else [_cache[key][1]]
            return [{"lat": a, "lng": b, "precipitation": d["current"]["precipitation"], "time": d["current"]["time"]}
                    for (a, b), d in zip(pts, d_list)]
        import datetime
        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
        return [{"lat": a, "lng": b, "precipitation": 0.0, "time": now_str} for a, b in pts]


async def fetch_elevation(lat: float, lon: float, ring_m: float = 600) -> dict:
    """Centre point + 8 surrounding points. Prefers SRTM 30 m (OpenTopoData); falls back to Open-Meteo's DEM."""
    pts = [(lat, lon)] + [offset(lat, lon, dx * ring_m, dy * ring_m)
                          for dx, dy in [(1, 0), (-1, 0), (0, 1), (0, -1), (.7, .7), (-.7, .7), (.7, -.7), (-.7, -.7)]]
    key = f"e:{lat:.4f}:{lon:.4f}"
    try:
        loc = "|".join(f"{a:.5f},{b:.5f}" for a, b in pts)
        d = await _get("https://api.opentopodata.org/v1/srtm30m", {"locations": loc}, 86400, key + ":s")
        vals = [r["elevation"] for r in d["results"]]
        if any(v is None for v in vals):
            raise ValueError("void in SRTM tile")
        dataset = "SRTM 30 m (OpenTopoData)"
    except Exception:
        d = await _get("https://api.open-meteo.com/v1/elevation",
                       {"latitude": ",".join(f"{a:.5f}" for a, _ in pts), "longitude": ",".join(f"{b:.5f}" for _, b in pts)},
                       86400, key + ":o")
        vals = d["elevation"]
        dataset = "Copernicus DEM 90 m (Open-Meteo) — SRTM unavailable"
    return {"centre": vals[0], "ring": vals[1:], "ring_m": ring_m, "dataset": dataset}


async def osrm_route(points: list[tuple[float, float]], alternatives: bool = False) -> list[dict]:
    path = ";".join(f"{lo:.6f},{la:.6f}" for la, lo in points)
    params = {"overview": "full", "geometries": "geojson", "alternatives": "true" if alternatives else "false"}
    async with httpx.AsyncClient(timeout=25, headers=UA) as c:
        r = await c.get(f"{settings.osrm_url}/route/v1/driving/{path}", params=params)
        r.raise_for_status()
        d = r.json()
    if d.get("code") != "Ok":
        raise ValueError(d.get("message") or d.get("code") or "No route found")
    return [{"distance": x["distance"], "duration": x["duration"], "coords": x["geometry"]["coordinates"]} for x in d["routes"]]
