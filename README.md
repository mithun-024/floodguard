# FloodGuard AI

GeoAI-powered flood intelligence and safer navigation. **Team SG Palya Hackers**, GEOAI Hackathon 2026
(Challenge 05: *Flood Alert and Mapping System*).

A live map of flood-prone zones where citizens report waterlogging, with a flood-aware route planner.

## Pages

| Page | What it does |
|---|---|
| Overview | Live counts, latest reports, map preview, data-origin legend |
| Live Flood Map | Leaflet map: incident markers (severity, verified/unverified), risk zones, historical sites, Open-Meteo rainfall layer, user location, severity filters, Plan/Terrain basemaps. Click an incident for details; click anywhere for a full risk assessment |
| Report an Incident | GPS or map-tap location, severity, category, observed time, description, photo upload (Supabase Storage) |
| Safe Route Planner | OSRM shortest route vs a lower-exposure detour: distance, time, nearby incidents, exposure score, explanation |
| Weather Intelligence | Open-Meteo current rainfall, 48 h chart, daily outlook, trend, timestamp |
| Analytics | Totals, severity distribution, 14-day trend, historical sites by year, hotspots, highest-risk locations |
| Admin Panel | Server-authorised moderation: verify, reject, change severity, resolve, reopen, browse all records |

Incidents **auto-expire** after `INCIDENT_TTL_HOURS` (default 6 h) unless resolved or rejected earlier.

## Risk score (rule-based, not a trained model)

`score = 0.30·elevation + 0.30·rainfall + 0.20·history + 0.20·incidents`, each factor scored 0–100.

* **Elevation**: SRTM 30 m via OpenTopoData (falls back to Open-Meteo's Copernicus DEM and says so). Scores how far the point sits below the mean of 8 surrounding points (600 m ring).
* **Rainfall**: Open-Meteo. Current + 0.5 × next-3 h mean + 0.5 × past-6 h mean; 12 mm/h = 100.
* **History**: distance-decayed (700 m) severity of known flood sites.
* **Incidents**: distance-decayed (500 m) severity of active reports; unverified count 60%.

If a source is down, its factor is marked unavailable and the remaining weights are rescaled (the UI says so). Every factor is tagged External data, Calculated, Citizen reports or Demonstration.

## Flood-aware routing

OSRM returns the fastest route plus alternatives. Each is scored for exposure to active incidents (≤60 m on route, ≤200 m adjacent, ≤400 m nearby, weighted by severity). If the fastest route is exposed, detour via-points are generated perpendicular to it around the worst incidents and re-routed. The route minimising `minutes + 0.4 × exposure` is offered when it cuts exposure by ≥10 points. Routes are never described as guaranteed safe.

## Demonstration data (labelled in the UI)

* `historical_floods`: 15 approximate Bengaluru flood-prone locations compiled from press coverage. **Not an official dataset.** Replace with municipal/KSNDMC records when available.
* Seed incident reports (`is_demo = true`) so the map is populated for judging; they never auto-expire. Toggle them off in the map's layer panel.

## Run locally

```bash
# Backend (local SQLite demo mode, no Supabase needed)
cd backend
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000

# Frontend
cd frontend
npm install
npm run dev        # http://localhost:5173 (proxies /api to :8000)
```

Local-mode admin login: `admin@floodguard.local` / `floodguard-demo` (change in `.env`).

## Supabase setup

1. Create a project. In the SQL editor run `supabase/schema.sql`, then optionally `supabase/seed.sql`.
2. Create admin user(s) under Authentication → Users.
3. In `backend/.env` set `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `SUPABASE_ANON_KEY`, `ADMIN_EMAILS`.
4. Restart the backend; the sidebar footer should read "Storage: Supabase".

RLS is enabled with no public policies: the browser never talks to Supabase directly, and the service-role key stays on the server. Admin endpoints verify the bearer token with Supabase Auth and check `ADMIN_EMAILS` on every request.

## Deploy (single service)

The `Dockerfile` builds the React app and serves it plus the API from FastAPI (Render, Railway, Fly.io, Cloud Run). Set the env vars above on the host with a strong `SECRET_KEY`.

## Tests

```bash
cd backend && python -m pytest -q   # 9 workflow tests, external services mocked
cd frontend && npm run build  .      # type-check + production build
```

## Known limitations

* OSRM's public demo server and OpenTopoData's free tier are rate-limited; self-host for heavy use.
* The rainfall layer is a ~6 km grid: broad patterns, not street-level rain.
* Scores are a decision aid, not an official warning. Predictive ML, Sentinel-1 water extent and IoT sensors are future scope.
* Spam control is a per-IP rate limit plus moderation; add CAPTCHA for production.

## Stack
React 18 · Vite · TypeScript · Tailwind · Leaflet · FastAPI · Supabase · Open-Meteo · OpenTopoData · OSRM
