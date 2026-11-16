import os
from pathlib import Path
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")


def _list(name: str, default: str = "") -> list[str]:
    return [x.strip() for x in os.getenv(name, default).split(",") if x.strip()]


class Settings:
    supabase_url = os.getenv("SUPABASE_URL", "").rstrip("/")
    supabase_service_key = os.getenv("SUPABASE_SERVICE_KEY", "")
    supabase_anon_key = os.getenv("SUPABASE_ANON_KEY", "")
    bucket = os.getenv("SUPABASE_BUCKET", "flood-photos")
    admin_emails = [e.lower() for e in _list("ADMIN_EMAILS")]
    # Local demo mode (used only when Supabase is not configured)
    local_admin_email = os.getenv("LOCAL_ADMIN_EMAIL", "admin@floodguard.local").lower()
    local_admin_password = os.getenv("LOCAL_ADMIN_PASSWORD", "floodguard-demo")
    secret_key = os.getenv("SECRET_KEY", "dev-only-secret-change-me")
    cors_origins = _list("CORS_ORIGINS", "http://localhost:5173")
    ttl_hours = float(os.getenv("INCIDENT_TTL_HOURS", "6"))
    center = (float(os.getenv("MAP_CENTER_LAT", "12.9716")), float(os.getenv("MAP_CENTER_LNG", "77.5946")))
    osrm_url = os.getenv("OSRM_URL", "https://router.project-osrm.org").rstrip("/")
    data_dir = Path(os.getenv("DATA_DIR", ROOT / "data"))
    frontend_dist = Path(os.getenv("FRONTEND_DIST", ROOT.parent / "frontend" / "dist"))
    seed_demo = os.getenv("SEED_DEMO_REPORTS", "false").lower() in ("1", "true", "yes")

    @property
    def use_supabase(self) -> bool:
        return bool(self.supabase_url and self.supabase_service_key)


settings = Settings()
