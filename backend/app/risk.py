"""Transparent, rule-based flood-risk scoring. This is NOT a trained predictive model."""
import math

from .external import WMO, intensity
from .geo import haversine_km
from .store import is_active

WEIGHTS = {"elevation": 0.30, "rainfall": 0.30, "history": 0.20, "incidents": 0.20}
SEV_W = {"low": 25, "moderate": 50, "high": 75, "critical": 100}
DISCLAIMER = ("Rule-based estimate combining terrain, rainfall, historical records and citizen reports. "
              "It is not a trained predictive model and is not an official warning.")


def level(score: float) -> str:
    return "low" if score < 25 else "moderate" if score < 50 else "high" if score < 75 else "critical"


def clamp(x, lo=0.0, hi=100.0):
    return max(lo, min(hi, x))


def elevation_factor(el: dict | None) -> dict:
    f = {"key": "elevation", "label": "Terrain elevation", "weight": WEIGHTS["elevation"], "source_type": "external",
         "source": el["dataset"] if el else "SRTM 30 m"}
    if not el:
        return {**f, "available": False, "score": None, "detail": "Elevation service did not respond."}
    mean = sum(el["ring"]) / len(el["ring"])
    rel = mean - el["centre"]  # positive: location sits below its surroundings
    score = clamp(50 + rel * 4)
    pos = "below" if rel > 0.5 else "above" if rel < -0.5 else "level with"
    return {**f, "available": True, "score": round(score, 1), "raw": {"elevation_m": el["centre"], "surroundings_mean_m": round(mean, 1)},
            "detail": (f"Ground is {el['centre']:.0f} m; the mean within {el['ring_m']:.0f} m is {mean:.0f} m, so the point sits "
                       f"{abs(rel):.1f} m {pos} its surroundings. Local depressions collect runoff (score = 50 + 4 × depth, capped 0–100).")}


def rainfall_factor(w: dict | None) -> dict:
    f = {"key": "rainfall", "label": "Rainfall", "weight": WEIGHTS["rainfall"], "source_type": "external", "source": "Open-Meteo"}
    if not w:
        return {**f, "available": False, "score": None, "detail": "Weather service did not respond."}
    cur = w["current"]["precipitation"] or 0.0
    h = w["hourly"]["precipitation"]
    i = w["_idx"]
    past6 = [x or 0 for x in h[max(0, i - 6):i]] or [0]
    next3 = [x or 0 for x in h[i + 1:i + 4]] or [0]
    eff = cur + 0.5 * sum(next3) / len(next3) + 0.5 * sum(past6) / len(past6)
    score = clamp(eff / 12 * 100)
    return {**f, "available": True, "score": round(score, 1),
            "raw": {"current_mm_h": cur, "past6h_mean_mm_h": round(sum(past6) / len(past6), 2), "next3h_mean_mm_h": round(sum(next3) / len(next3), 2)},
            "detail": (f"Now {cur:.1f} mm/h ({intensity(cur).lower()}); past 6 h average {sum(past6) / len(past6):.1f} mm/h; next 3 h average "
                       f"{sum(next3) / len(next3):.1f} mm/h. Effective intensity {eff:.1f} mm/h, where 12 mm/h scores 100.")}


def history_factor(lat, lng, hist: list[dict]) -> dict:
    f = {"key": "history", "label": "Historical flood susceptibility", "weight": WEIGHTS["history"]}
    near = []
    for s in hist:
        d = haversine_km(lat, lng, s["lat"], s["lng"])
        c = SEV_W[s["severity"]] * math.exp(-d / 0.7)
        if c >= 1:
            near.append((c, d, s))
    near.sort(key=lambda x: -x[0])
    score = clamp(sum(c for c, _, _ in near))
    demo = all(s.get("is_demo") for _, _, s in near) if near else True
    f.update(source_type="demonstration" if demo else "external", source=near[0][2].get("source", "Historical records") if near else "Historical records")
    if not near:
        return {**f, "available": True, "score": 0.0, "raw": {}, "detail": "No recorded flood location within about 2 km."}
    top = ", ".join(f"{s['name']} ({s['year']}, {s['severity']}, {d * 1000:.0f} m)" for _, d, s in near[:3])
    return {**f, "available": True, "score": round(score, 1), "raw": {"sites_nearby": len(near)},
            "detail": f"Nearest recorded flood sites: {top}. Influence decays with distance (scale 700 m)."}


def incident_factor(lat, lng, reports: list[dict]) -> dict:
    f = {"key": "incidents", "label": "Active citizen incidents", "weight": WEIGHTS["incidents"]}
    near = []
    for r in reports:
        if not is_active(r):
            continue
        d = haversine_km(lat, lng, r["lat"], r["lng"])
        c = SEV_W[r["severity"]] * math.exp(-d / 0.5) * (1.0 if r["status"] == "verified" else 0.6)
        if c >= 1:
            near.append((c, d, r))
    near.sort(key=lambda x: -x[0])
    score = clamp(sum(c for c, _, _ in near))
    demo = bool(near) and all(r["is_demo"] for _, _, r in near)
    f.update(source_type="demonstration" if demo else "citizen", source="Demonstration reports" if demo else "Citizen reports")
    if not near:
        return {**f, "available": True, "score": 0.0, "raw": {"incidents": 0}, "detail": "No active reports within about 1.5 km."}
    top = "; ".join(f"{r['category'].lower()} at {r.get('location_label') or 'unnamed spot'} ({r['severity']}, {r['status']}, {d * 1000:.0f} m)" for _, d, r in near[:3])
    return {**f, "available": True, "score": round(score, 1), "raw": {"incidents": len(near)},
            "detail": f"{len(near)} active report(s) nearby: {top}. Unverified reports count at 60%; influence decays with distance (scale 500 m)."}


def assess(lat, lng, el, weather, hist, reports) -> dict:
    factors = [elevation_factor(el), rainfall_factor(weather), history_factor(lat, lng, hist), incident_factor(lat, lng, reports)]
    avail = [f for f in factors if f["available"]]
    total_w = sum(f["weight"] for f in avail) or 1
    for f in factors:
        f["effective_weight"] = round(f["weight"] / total_w, 3) if f["available"] else 0
        f["contribution"] = round(f["score"] * f["weight"] / total_w, 1) if f["available"] else None
    score = round(sum(f["contribution"] for f in avail), 1)
    drivers = sorted(avail, key=lambda f: -f["contribution"])[:2]
    why = f"Score {score:.0f}/100 ({level(score)}). Largest contributors: " + " and ".join(
        f"{f['label'].lower()} ({f['contribution']:.0f} pts)" for f in drivers) + "."
    missing = [f["label"] for f in factors if not f["available"]]
    if missing:
        why += f" {', '.join(missing)} unavailable, so the remaining weights were rescaled to sum to 100%."
    return {"lat": lat, "lng": lng, "score": score, "level": level(score), "explanation": why, "factors": factors,
            "disclaimer": DISCLAIMER}


def zone_score(site: dict, reports: list[dict]) -> float:
    base = SEV_W[site["severity"]]
    inc = incident_factor(site["lat"], site["lng"], reports)["score"] or 0
    return clamp(base * 0.8 + inc * 0.5)


def condition(code) -> str:
    return WMO.get(code, "Unknown")
