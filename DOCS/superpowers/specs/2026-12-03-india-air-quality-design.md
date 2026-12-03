# India Air Quality API — Design Specification

Date: 2026-12-03
Slug: `india-air-quality`

## 1. Domain & Problem Statement

The Central Pollution Control Board (CPCB) publishes hourly ambient air quality readings from continuous monitoring stations (CAAQMS) across India via `data.gov.in` resource `3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69` under the Government Open Data License - India (GODL).

Developers face three barriers when consuming the raw source directly:
1. `data.gov.in` requires a registered API key and paginates ~3,941 rows (one row per station per pollutant).
2. The feed reports per-pollutant sub-indices (`avg_value`, `min_value`, `max_value`) without aggregating each station's overall National AQI, dominant pollutant, category, or city roll-ups.
3. Each hourly snapshot overwrites the previous hour, discarding historical trends.

This API provides a keyless, CORS-enabled REST interface over the aggregated station and city AQI plus 180-day hourly history.

## 2. Data Model & Storage Justification

- **Volume & Cadence:** ~563 stations across ~288 cities and ~30 states/UTs updated hourly (~13.5k station-hour rows/day, ~2.4M rows max over 180 days, well within free-tier Postgres limits). Hourly time-series queries (`station_hours` filtered by `station_id` and `[from, to]` time ranges) require indexed relational storage rather than static flat files.
- **Postgres Schema (`db/schema.sql`):**
  - `stations(id text primary key, name text not null, city text not null, state text not null, lat double precision, lon double precision)` where `id` is a deterministic kebab-case slug of `state + city + station`.
  - `station_hours(station_id text references stations(id), hour timestamptz not null, aqi integer, category text, dominant text, pm25 real, pm10 real, no2 real, so2 real, co real, o3 real, nh3 real, primary key(station_id, hour))`.
  - Index `station_hours_hour_idx on station_hours(hour)`.
- **Ingest & Retention (`ingest/run.js`, `.github/workflows/ingest.yml`):**
  - Cron: `'23 * * * *'` (off-peak minute `:23` per D2, avoiding `:00` GitHub Actions queue delays), `concurrency: ingest`, `timeout-minutes: 10`, secrets `DATA_GOV_API_KEY` and `DATABASE_URL`.
  - `last_update` (`DD-MM-YYYY HH:MM:SS` IST) is parsed as `+05:30` and truncated to the top of the hour (`timestamptz`).
  - Upserts on `(station_id, hour)` and deletes `station_hours` rows older than 180 days in the same run.
  - Note on `avg_value` (Plan Issue #1): `3b01bcb8` publishes CPCB's computed pollutant sub-indices (`0-500`), verified against `data_aqi_cpcb.xml` (`<Pollutant_Index>`) and live `airquality.cpcb.gov.in` city AQIs (`Delhi=310`, `Bengaluru=76`, `Amaravati=72`, `Anantapur=72` on 2026-12-03 10:00 IST). `ingest/naqi.js` keeps and tests CPCB's `About_AQI.pdf` concentration breakpoint `subIndex()` helper and aggregates station AQI from the CPCB sub-indices (`max` over valid pollutants, requiring `>=3` pollutants including `PM2.5` or `PM10`).

## 3. API Surface (`/v1`)

All routes use `cors()` (`*`), `express-rate-limit` (100 requests / 15 minutes / IP), and standard `CONVENTIONS.md` success/error envelopes. Every response `meta` includes `source`, `source_url` (`https://data.gov.in/resource/real-time-air-quality-index-various-locations`), `latest_fetched_at`, and `aqi_basis` (`"CPCB NAQI (aggregated from CPCB pollutant sub-indices)"`).

1. `GET /` — 200 JSON API directory, version, source attribution, and endpoint links.
2. `GET /health` — 200 health check with store readiness, station count, and `latest_fetched_at` (`Cache-Control: no-store`).
3. `GET /v1/stations?state=&city=&q=&limit=` — Station directory with `id`, `name`, `city`, `state`, `lat`, `lon`. Unknown `state`/`city` returns `404` listing valid values.
4. `GET /v1/aqi/latest?station=&city=&state=&category=&limit=` — Latest hourly snapshot per matching station with `aqi`, `category`, `dominant`, `valid`, `hour`, and `pollutants` (`pm25`, `pm10`, `no2`, `so2`, `co`, `o3`, `nh3` as CPCB sub-indices 0–500). Unknown `station`/`city`/`state`/`category` returns `404` listing valid values.
5. `GET /v1/aqi/history?station=<id_or_name>&from=&to=` — Hourly history for one station. `station` is required (`400 MISSING_PARAM` if omitted). `from` and `to` default to the last 7 days and are capped at a 31-day span (`400 INVALID_RANGE` if exceeded or inverted). Unknown `station` returns `404`.
6. `GET /v1/cities?state=&q=&limit=` — City roll-up computed from valid stations (`valid: true`), returning `city`, `state`, `station_count`, `valid_station_count`, `aqi_mean`, `aqi_worst`, `category` (of `aqi_mean`), `worst_station`, and `hour`. Unknown `state` returns `404`.

## 4. Visual Identity & Accessibility

- **Aesthetic Direction ("Atmospheric Observatory"):** Clean daytime telemetry paper (`#F5F7F8` canvas, `#FFFFFF` instrument cards, `#E9EEF1` readout wells, `#14212B` deep slate ink, `#435563` secondary slate, `#C8D4DC` 1px borders). Typography: `IBM Plex Sans` for UI/prose and `IBM Plex Mono` for AQI figures, timestamps, and coordinates.
- **Competitor Differentiation:** Distinct from `aqicn.org` (dense neon map pins with dark grey top chrome) and `IQAir` (sky-blue consumer wellness cards), and distinct from sibling APIs (`mandi-api` warm harvest, `india-criminal-law-crosswalk-api` archival parchment).
- **CPCB Category Semantic Scale (WCAG AA >= 4.5:1 verified with `#FFFFFF` text):**
  - Good (`0-50`): `#146C43` (6.45:1)
  - Satisfactory (`51-100`): `#3D6B12` (6.34:1)
  - Moderately polluted (`101-200`): `#9A5B00` (5.43:1)
  - Poor (`201-300`): `#C2410C` (5.18:1)
  - Very poor (`301-400`): `#B91C1C` (6.47:1)
  - Severe (`401-500`): `#6B1229` (12.04:1)

## 5. Portal, SEO & GEO

- Routes (`react-router-dom`): `/`, `/playground`, `/docs`, `/guides`, `/guides/:slug` (2 guides written from live responses), `/status`, `/about`, and `dist/404.html`.
- Prerendered static HTML via `frontend/scripts/prerender.mjs` with `WebAPI` and `TechArticle` JSON-LD, `Person` creator identity via `sync-identity.js`, `sitemap.xml`, `robots.txt`, `llms.txt`, `llms-full.txt`, and `openapi.json`.
- `vercel.json`: `"framework": "vite"`, explicit rewrites per page + `/v1/(.*)` -> `/api/index.js`, zero catch-all page wildcards.
