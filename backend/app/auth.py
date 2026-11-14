import base64
import hashlib
import hmac
import json
import time

import httpx
from fastapi import Header, HTTPException

from .config import settings

_cache: dict[str, tuple[float, str]] = {}


def _sign(payload: bytes) -> str:
    return hmac.new(settings.secret_key.encode(), payload, hashlib.sha256).hexdigest()


def _local_token(email: str) -> str:
    p = base64.urlsafe_b64encode(json.dumps({"email": email, "exp": time.time() + 8 * 3600}).encode())
    return f"{p.decode()}.{_sign(p)}"


def _verify_local(token: str) -> str | None:
    try:
        p, sig = token.split(".")
        if not hmac.compare_digest(sig, _sign(p.encode())):
            return None
        d = json.loads(base64.urlsafe_b64decode(p))
        return d["email"] if d["exp"] > time.time() else None
    except Exception:
        return None


async def login(email: str, password: str) -> str:
    email = email.strip().lower()
    if not settings.use_supabase:
        if hmac.compare_digest(email, settings.local_admin_email) and hmac.compare_digest(password, settings.local_admin_password):
            return _local_token(email)
        raise HTTPException(401, "Invalid credentials")
    if email not in settings.admin_emails:
        raise HTTPException(403, "This account is not authorised as an administrator")
    async with httpx.AsyncClient(timeout=15) as c:
        r = await c.post(f"{settings.supabase_url}/auth/v1/token?grant_type=password",
                         headers={"apikey": settings.supabase_anon_key}, json={"email": email, "password": password})
    if r.status_code != 200:
        raise HTTPException(401, "Invalid credentials")
    return r.json()["access_token"]


async def require_admin(authorization: str | None = Header(default=None)) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Authentication required")
    token = authorization[7:]
    if not settings.use_supabase:
        email = _verify_local(token)
        if not email:
            raise HTTPException(401, "Session expired")
        return email
    hit = _cache.get(token)
    if hit and hit[0] > time.time():
        return hit[1]
    async with httpx.AsyncClient(timeout=15) as c:
        r = await c.get(f"{settings.supabase_url}/auth/v1/user",
                        headers={"apikey": settings.supabase_anon_key, "Authorization": f"Bearer {token}"})
    if r.status_code != 200:
        raise HTTPException(401, "Session expired")
    email = (r.json().get("email") or "").lower()
    if email not in settings.admin_emails:
        raise HTTPException(403, "Not an administrator")
    _cache[token] = (time.time() + 60, email)
    return email
