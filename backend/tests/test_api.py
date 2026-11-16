"""Backend workflow tests with external services mocked (no network needed)."""
import os, tempfile
os.environ["DATA_DIR"] = tempfile.mkdtemp()
os.environ["FRONTEND_DIST"] = "/nonexistent"
os.environ["SEED_DEMO_REPORTS"] = "true"

import pytest
from fastapi.testclient import TestClient
from app import external
from app.main import app

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 64


def wx():
    times = [f"2026-11-14T{h:02d}:00" for h in range(24)] + [f"2026-11-15T{h:02d}:00" for h in range(24)] + [f"2026-11-16T{h:02d}:00" for h in range(24)] + [f"2026-11-17T{h:02d}:00" for h in range(24)]
    return {"timezone": "Asia/Kolkata", "current": {"time": "2026-11-14T10:15", "temperature_2m": 24, "relative_humidity_2m": 88, "precipitation": 4.2, "weather_code": 63, "wind_speed_10m": 12},
            "hourly": {"time": times, "precipitation": [3.0] * len(times), "precipitation_probability": [70] * len(times)},
            "daily": {"time": ["2026-11-13", "2026-11-14", "2026-11-15", "2026-11-16"], "precipitation_sum": [5, 20, 8, 1], "precipitation_probability_max": [60, 90, 70, 20],
                      "weather_code": [61, 63, 61, 3], "temperature_2m_max": [28] * 4, "temperature_2m_min": [20] * 4}}


@pytest.fixture()
def c(monkeypatch):
    async def weather(lat, lon): return wx()
    async def elev(lat, lon): return {"centre": 880.0, "ring": [888.0] * 8, "ring_m": 600, "dataset": "SRTM 30 m (OpenTopoData)"}
    async def grid(lat, lon): return [{"lat": lat, "lng": lon, "precipitation": 1.0, "time": "t"}]
    async def osrm(points, alternatives=False):
        (a, b), (c_, d) = points[0], points[-1]
        mid = [points[1]] if len(points) == 3 else []
        line = [[b, a]] + [[p[1], p[0]] for p in mid] + [[d, c_]]
        if len(points) == 2:  # straight line through KR Circle area for the "fast" route
            line = [[b, a], [77.5872, 12.9763], [d, c_]]
        return [{"distance": 9000 + 1500 * len(mid), "duration": 1500 + 400 * len(mid), "coords": line}]
    monkeypatch.setattr(external, "fetch_weather", weather)
    monkeypatch.setattr(external, "fetch_elevation", elev)
    monkeypatch.setattr(external, "fetch_rain_grid", grid)
    monkeypatch.setattr(external, "osrm_route", osrm)
    return TestClient(app)


def test_health_and_reports(c):
    assert c.get("/api/health").json()["storage"] == "local"
    r = c.get("/api/reports").json()["reports"]
    assert r and all(x["effective_status"] in ("pending", "verified") for x in r)


def test_submit_report_with_photo_appears_on_map(c):
    r = c.post("/api/reports", data={"category": "Waterlogged road", "severity": "high", "lat": 12.95, "lng": 77.6, "description": "test", "observed_minutes_ago": 10},
               files={"photo": ("a.png", PNG, "image/png")})
    assert r.status_code == 201 and r.json()["photo_url"].startswith("/uploads/") and r.json()["status"] == "pending"
    assert any(x["id"] == r.json()["id"] for x in c.get("/api/reports").json()["reports"])
    assert c.get(r.json()["photo_url"]).status_code == 200


def test_report_validation(c):
    assert c.post("/api/reports", data={"category": "x", "severity": "high", "lat": 1, "lng": 1}).status_code == 422
    assert c.post("/api/reports", data={"category": "Other", "severity": "low", "lat": 1, "lng": 1}, files={"photo": ("a.png", b"notimage", "image/png")}).status_code == 422


def test_risk_explains_factors(c):
    d = c.get("/api/risk", params={"lat": 12.9176, "lon": 77.6233}).json()
    assert [f["key"] for f in d["factors"]] == ["elevation", "rainfall", "history", "incidents"]
    assert abs(sum(f["contribution"] for f in d["factors"]) - d["score"]) < 0.3 and d["level"] in ("high", "critical")
    assert {f["source_type"] for f in d["factors"]} >= {"external", "demonstration"} and "not a trained" in d["disclaimer"]


def test_risk_degrades_when_services_down(c, monkeypatch):
    async def boom(*a, **k): raise RuntimeError("down")
    monkeypatch.setattr(external, "fetch_weather", boom)
    d = c.get("/api/risk", params={"lat": 12.9, "lon": 77.6}).json()
    assert [f["available"] for f in d["factors"]][1] is False and "rescaled" in d["explanation"]


def test_weather_and_grid(c):
    d = c.get("/api/weather").json()
    assert d["current"]["intensity"] == "Moderate" and d["stats"]["trend"] and d["fetched_at"]
    assert c.get("/api/weather/grid").json()["points"]


def test_route_finds_lower_exposure_alternative(c):
    d = c.post("/api/route", json={"origin": {"lat": 12.95, "lng": 77.55}, "destination": {"lat": 13.0, "lng": 77.62}}).json()
    assert d["shortest"]["exposure"] > 0 and d["shortest"]["incidents"]
    assert d["safer"] is None or d["safer"]["exposure"] < d["shortest"]["exposure"]
    assert any("guaranteed" in x for x in d["reasons"])


def test_route_with_simulated_flood(c):
    d = c.post("/api/route", json={
        "origin": {"lat": 12.95, "lng": 77.55},
        "destination": {"lat": 13.0, "lng": 77.62},
        "simulated_floods": [{"lat": 12.9763, "lng": 77.5872, "severity": "critical", "label": "Simulated flooded road"}]
    }).json()
    assert d["shortest"]["incidents"]
    assert any("Simulated" in i["category"] or "Simulated" in (i["label"] or "") for i in d["shortest"]["incidents"])


def test_admin_authorisation_and_workflow(c):
    assert c.get("/api/admin/reports").status_code == 401
    assert c.patch("/api/admin/reports/x", json={"status": "verified"}).status_code == 401
    assert c.post("/api/auth/login", json={"email": "admin@floodguard.local", "password": "wrong"}).status_code == 401
    tok = c.post("/api/auth/login", json={"email": "admin@floodguard.local", "password": "floodguard-demo"}).json()["token"]
    h = {"Authorization": f"Bearer {tok}"}
    rows = c.get("/api/admin/reports", headers=h).json()["reports"]
    pend = next(r for r in rows if r["status"] == "pending")
    assert c.patch(f"/api/admin/reports/{pend['id']}", json={"status": "verified", "severity": "critical"}, headers=h).json()["severity"] == "critical"
    assert c.patch(f"/api/admin/reports/{pend['id']}", json={"status": "resolved"}, headers=h).status_code == 200
    assert pend["id"] not in [r["id"] for r in c.get("/api/reports").json()["reports"]]
    assert c.patch(f"/api/admin/reports/{pend['id']}", json={"status": "bogus"}, headers=h).status_code == 422


def test_analytics(c):
    d = c.get("/api/analytics").json()
    assert d["totals"]["total"] >= 14 and len(d["daily"]) == 14 and d["hotspots"]


def test_clear_add_and_resolve_flow(c):
    tok = c.post("/api/auth/login", json={"email": "admin@floodguard.local", "password": "floodguard-demo"}).json()["token"]
    h = {"Authorization": f"Bearer {tok}"}
    
    # 1. Clear all reports
    res = c.post("/api/admin/reports/clear-all", headers=h)
    assert res.status_code == 200
    assert c.get("/api/reports").json()["reports"] == []
    assert c.get("/api/analytics").json()["totals"]["active"] == 0
    
    # 2. Add citizen report
    rep = c.post("/api/reports", data={"category": "Flooded underpass", "severity": "critical", "lat": 12.9716, "lng": 77.5946, "description": "Demonstration flood", "observed_minutes_ago": 5}).json()
    assert rep["status"] == "pending"
    reps = c.get("/api/reports").json()["reports"]
    assert len(reps) == 1 and reps[0]["id"] == rep["id"]
    assert c.get("/api/analytics").json()["totals"]["active"] == 1
    
    # 3. Resolve report in admin
    up = c.patch(f"/api/admin/reports/{rep['id']}", json={"status": "resolved"}, headers=h)
    assert up.status_code == 200 and up.json()["effective_status"] == "resolved"
    
    # 4. Verify it no longer appears in active reports or overview active count
    reps_after = c.get("/api/reports").json()["reports"]
    assert len(reps_after) == 0
    an_after = c.get("/api/analytics").json()
    assert an_after["totals"]["active"] == 0
    assert an_after["totals"]["resolved"] == 1
