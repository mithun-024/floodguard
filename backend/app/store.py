"""Persistence. Supabase (Postgres + Storage) when configured, otherwise a local SQLite file for demos/tests."""
import sqlite3
import uuid
from datetime import datetime, timedelta, timezone

import httpx

from .config import settings
from .data import DEMO_REPORTS, HISTORICAL, SOURCE


def now() -> datetime:
    return datetime.now(timezone.utc)


def parse(ts: str) -> datetime:
    d = datetime.fromisoformat(ts.replace("Z", "+00:00"))
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def effective_status(r: dict) -> str:
    if r["status"] in ("pending", "verified") and r.get("expires_at") and parse(r["expires_at"]) < now():
        return "expired"
    return r["status"]


def is_active(r: dict) -> bool:
    return effective_status(r) in ("pending", "verified")


def public_view(r: dict) -> dict:
    return {**r, "effective_status": effective_status(r)}


def demo_rows() -> list[dict]:
    rows = []
    for cat, sev, desc, lat, lng, label, mins, status in DEMO_REPORTS:
        rows.append({
            "id": str(uuid.uuid4()), "category": cat, "severity": sev, "description": desc, "lat": lat, "lng": lng,
            "location_label": label, "photo_url": None, "status": status, "is_demo": True,
            "reported_at": (now() - timedelta(minutes=mins)).isoformat(), "expires_at": None,
            "reviewed_at": None,
        })
    return rows


def historical_rows() -> list[dict]:
    return [{"id": i + 1, "name": n, "lat": la, "lng": lo, "severity": s, "year": y, "source": SOURCE, "is_demo": True}
            for i, (n, la, lo, s, y) in enumerate(HISTORICAL)]


REPORT_COLS = ["id", "category", "severity", "description", "lat", "lng", "location_label", "photo_url", "status",
               "is_demo", "reported_at", "expires_at", "reviewed_at"]


class LocalStore:
    mode = "local"

    def __init__(self):
        settings.data_dir.mkdir(parents=True, exist_ok=True)
        (settings.data_dir / "uploads").mkdir(exist_ok=True)
        self.path = settings.data_dir / "floodguard.db"
        with self._c() as c:
            c.execute("""CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, category TEXT, severity TEXT,
                description TEXT, lat REAL, lng REAL, location_label TEXT, photo_url TEXT, status TEXT,
                is_demo INTEGER, reported_at TEXT, expires_at TEXT, reviewed_at TEXT)""")
            if settings.seed_demo and c.execute("SELECT COUNT(*) FROM reports").fetchone()[0] == 0:
                for r in demo_rows():
                    c.execute(f"INSERT INTO reports VALUES ({','.join('?' * len(REPORT_COLS))})",
                              [int(r[k]) if k == "is_demo" else r[k] for k in REPORT_COLS])

    def _c(self):
        c = sqlite3.connect(self.path)
        c.row_factory = sqlite3.Row
        return c

    @staticmethod
    def _row(r) -> dict:
        d = dict(r)
        d["is_demo"] = bool(d["is_demo"])
        return d

    async def list_reports(self):
        with self._c() as c:
            return [self._row(r) for r in c.execute("SELECT * FROM reports ORDER BY reported_at DESC")]

    async def create_report(self, r: dict):
        with self._c() as c:
            c.execute(f"INSERT INTO reports VALUES ({','.join('?' * len(REPORT_COLS))})",
                      [int(r[k]) if k == "is_demo" else r.get(k) for k in REPORT_COLS])
        return r

    async def update_report(self, rid: str, patch: dict):
        sets = ", ".join(f"{k}=?" for k in patch)
        with self._c() as c:
            cur = c.execute(f"UPDATE reports SET {sets} WHERE id=?", [*patch.values(), rid])
            if cur.rowcount == 0:
                return None
            return self._row(c.execute("SELECT * FROM reports WHERE id=?", (rid,)).fetchone())

    async def clear_reports(self):
        with self._c() as c:
            c.execute("DELETE FROM reports")

    async def seed_demo_reports(self):
        with self._c() as c:
            for r in demo_rows():
                c.execute(f"INSERT OR REPLACE INTO reports VALUES ({','.join('?' * len(REPORT_COLS))})",
                          [int(r[k]) if k == "is_demo" else r[k] for k in REPORT_COLS])

    async def list_historical(self):
        return historical_rows()

    async def save_photo(self, data: bytes, content_type: str) -> str:
        ext = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}[content_type]
        name = f"{uuid.uuid4().hex}.{ext}"
        (settings.data_dir / "uploads" / name).write_bytes(data)
        return f"/uploads/{name}"


class SupabaseStore:
    mode = "supabase"

    def __init__(self):
        self.h = {"apikey": settings.supabase_service_key, "Authorization": f"Bearer {settings.supabase_service_key}"}
        self.rest = f"{settings.supabase_url}/rest/v1"

    async def _req(self, method, url, **kw):
        async with httpx.AsyncClient(timeout=20) as c:
            r = await c.request(method, url, headers={**self.h, **kw.pop("headers", {})}, **kw)
        if r.status_code >= 400:
            raise RuntimeError(f"Supabase error {r.status_code}: {r.text[:200]}")
        return r

    async def list_reports(self):
        return (await self._req("GET", f"{self.rest}/reports?select=*&order=reported_at.desc&limit=2000")).json()

    async def create_report(self, r: dict):
        res = await self._req("POST", f"{self.rest}/reports", json=r, headers={"Prefer": "return=representation"})
        return res.json()[0]

    async def update_report(self, rid: str, patch: dict):
        res = await self._req("PATCH", f"{self.rest}/reports?id=eq.{rid}", json=patch,
                              headers={"Prefer": "return=representation"})
        rows = res.json()
        return rows[0] if rows else None

    async def clear_reports(self):
        await self._req("DELETE", f"{self.rest}/reports?id=neq.00000000-0000-0000-0000-000000000000")

    async def seed_demo_reports(self):
        for r in demo_rows():
            await self.create_report(r)

    async def list_historical(self):
        return (await self._req("GET", f"{self.rest}/historical_floods?select=*&order=id")).json()

    async def save_photo(self, data: bytes, content_type: str) -> str:
        ext = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}[content_type]
        name = f"{now():%Y/%m}/{uuid.uuid4().hex}.{ext}"
        await self._req("POST", f"{settings.supabase_url}/storage/v1/object/{settings.bucket}/{name}",
                        content=data, headers={"Content-Type": content_type})
        return f"{settings.supabase_url}/storage/v1/object/public/{settings.bucket}/{name}"


store = SupabaseStore() if settings.use_supabase else LocalStore()
