import math

R = 6371.0088


def haversine_km(lat1, lon1, lat2, lon2) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


def offset(lat, lng, dx_m, dy_m):
    """Move a point by metres east (dx) / north (dy)."""
    return (lat + dy_m / 111_320.0, lng + dx_m / (111_320.0 * math.cos(math.radians(lat))))


def _to_xy(lat, lng, lat0):
    return (lng * 111_320.0 * math.cos(math.radians(lat0)), lat * 111_320.0)


def dist_to_polyline_m(lat, lng, coords):
    """coords: [[lon, lat], ...]. Returns (min distance in metres, index of nearest vertex)."""
    px, py = _to_xy(lat, lng, lat)
    best, best_i = float("inf"), 0
    prev = None
    for i, (lo, la) in enumerate(coords):
        x, y = _to_xy(la, lo, lat)
        if prev is None:
            d = math.hypot(px - x, py - y)
        else:
            ax, ay = prev
            dx, dy = x - ax, y - ay
            seg = dx * dx + dy * dy
            t = 0 if seg == 0 else max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / seg))
            d = math.hypot(px - (ax + t * dx), py - (ay + t * dy))
        if d < best:
            best, best_i = d, i
        prev = (x, y)
    return best, best_i
