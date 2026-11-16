"""Flood-aware routing: fetch OSRM candidates, score exposure to active incidents, propose detours."""
import asyncio
import math

from . import external
from .geo import dist_to_polyline_m, haversine_km, offset
from .risk import SEV_W, level
from .store import is_active


def exposure(coords, incidents):
    hits, total = [], 0.0
    for r in incidents:
        d, idx = dist_to_polyline_m(r["lat"], r["lng"], coords)
        if d > 500:
            continue
        factor = 1.0 if d <= 80 else 0.6 if d <= 250 else 0.3 if d <= 500 else 0.15
        total += SEV_W[r["severity"]] * factor * (1.0 if r["status"] == "verified" else 0.7)
        hits.append({"id": r["id"], "category": r["category"], "severity": r["severity"], "status": r["status"],
                     "label": r.get("location_label"), "lat": r["lat"], "lng": r["lng"], "distance_m": round(d),
                     "relation": "on route" if d <= 80 else "adjacent" if d <= 250 else "nearby", "is_demo": r["is_demo"],
                     "_idx": idx})
    hits.sort(key=lambda h: h["distance_m"])
    score = min(100.0, total)
    return round(score, 1), hits


def _describe(r, label, coords, incidents):
    score, hits = exposure(coords, incidents)
    return {"id": label, "distance_km": round(r["distance"] / 1000, 2), "duration_min": round(r["duration"] / 60, 1),
            "exposure": score, "exposure_level": "none" if score == 0 else level(score), "incidents": hits,
            "geometry": coords}


def _detour_points(coords, hits):
    pts = []
    # Consider incidents affecting the route up to 500m
    relevant = sorted([x for x in hits if x["distance_m"] <= 500], key=lambda x: -SEV_W[x["severity"]])[:3]
    for h in relevant:
        i = h["_idx"]
        road_lat, road_lng = coords[i][1], coords[i][0]
        a = coords[max(0, i - 8)]
        b = coords[min(len(coords) - 1, i + 8)]
        dx = (b[0] - a[0]) * 111_320 * math.cos(math.radians(road_lat))
        dy = (b[1] - a[1]) * 111_320
        n = math.hypot(dx, dy) or 1
        px, py = -dy / n, dx / n
        # Branch out through parallel corridors at multiple scales
        for off in (700, 1400, 2200):
            for s in (1, -1):
                pts.append(offset(road_lat, road_lng, px * off * s, py * off * s))
                pts.append(offset(h["lat"], h["lng"], px * off * s, py * off * s))
    return pts[:14]


async def plan(origin, dest, reports):
    if haversine_km(*origin, *dest) > 150:
        raise ValueError("Origin and destination are more than 150 km apart.")
    incidents = [r for r in reports if is_active(r)]
    base = await external.osrm_route([origin, dest], alternatives=True)
    cands = [(r, r["coords"]) for r in base]
    fastest = _describe(base[0], "shortest", base[0]["coords"], incidents)
    if fastest["incidents"] and any(h["distance_m"] <= 500 for h in fastest["incidents"]):
        wps = _detour_points(base[0]["coords"], fastest["incidents"])
        res = await asyncio.gather(*[external.osrm_route([origin, w, dest]) for w in wps], return_exceptions=True)
        for x in res:
            if not isinstance(x, Exception):
                cands += [(r, r["coords"]) for r in x]
    seen, scored = set(), []
    for r, c in cands:
        k = (round(r["distance"] / 60), round(r["duration"] / 40))
        if k in seen:
            continue
        seen.add(k)
        scored.append(_describe(r, "safer", c, incidents))

    # Candidate routes must genuinely reduce exposure compared to the shortest route
    safer_cands = [d for d in scored if d["geometry"] != fastest["geometry"] and d["exposure"] < fastest["exposure"]]
    safer = None
    if safer_cands:
        cost = lambda d: d["duration_min"] + 0.5 * d["exposure"]
        best = min(safer_cands, key=cost)
        if best["exposure"] <= fastest["exposure"] - 5 or best["exposure"] <= fastest["exposure"] * 0.9:
            safer = best

    for d in (fastest, safer):
        if d:
            for h in d["incidents"]:
                h.pop("_idx", None)
    reasons = []
    if not fastest["incidents"]:
        reasons.append("No active reports lie within 500 m of the shortest route, so it is also the recommended route.")
    elif safer:
        extra_km = safer["distance_km"] - fastest["distance_km"]
        extra_min = safer["duration_min"] - fastest["duration_min"]
        on = sum(1 for h in fastest["incidents"] if h["relation"] == "on route")
        reasons.append(f"The shortest route passes {on} reported incident(s) directly and has an exposure score of {fastest['exposure']:.0f}.")
        reasons.append(f"The lower-exposure route scores {safer['exposure']:.0f}, at a cost of {extra_km:+.1f} km and {extra_min:+.0f} min.")
    else:
        reasons.append("Alternatives tested were not meaningfully lower in exposure, or the detour penalty outweighed the benefit. "
                       "Consider delaying the trip or checking local advisories.")
    reasons.append("Exposure counts only reported, unexpired incidents (80 m = on route, 250 m = adjacent, 500 m = nearby). "
                   "Unreported flooding may exist. No route can be guaranteed safe.")
    return {"shortest": fastest, "safer": safer, "reasons": reasons, "routing_engine": "OSRM",
            "incidents_considered": len(incidents)}
