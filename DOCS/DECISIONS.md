# Decisions Log — India Air Quality API

Append-only record of design, architecture, build, and quality-gate decisions.

## 2026-12-03 — Data Verification (Task 1.2) & Design Decisions (Task 1.3)

- **Issue 1 — CPCB `3b01bcb8` `avg_value` Semantics:** Live feed verification (`3,941` rows, `563` stations, `288` cities, `30` states at `03-12-2026 10:00:00`) + `data.gov.in` catalog `data_aqi_cpcb.xml` (`<Pollutant_Index>`) + side-by-side comparison with `airquality.cpcb.gov.in` (`Delhi=310`, `Bengaluru=76`, `Amaravati=72`, `Anantapur=72`) proved `avg_value` is already CPCB's computed pollutant sub-index (`0-500` integer), not raw physical concentrations. `ingest/naqi.js` implements both CPCB's `subIndex(pollutant, concentration)` breakpoint helper (per `About_AQI.pdf`) and `stationAqi(readings)` over CPCB sub-indices (`max` of valid sub-indices requiring `>=3` pollutants including `PM2.5` or `PM10`). API sets `aqi_basis: "CPCB NAQI (aggregated from CPCB pollutant sub-indices)"` and documents pollutant values as `CPCB sub-index (0-500)`.
- **Licence Confirmed:** Resource page `https://data.gov.in/resource/real-time-air-quality-index-various-locations` inspected on `2026-12-03` confirms Government Open Data License - India (GODL).
- **Stack & Hosting (D4, CONVENTIONS.md):** Node.js >=22 + Express 5 (`"type": "module"`), `cors`, `express-rate-limit` (100 req / 15 min / IP), React 18 + Vite 5 + `react-router-dom@^6.28.0` with static SSG prerendering (`scripts/prerender.mjs`), deployed target Vercel `bom1` (`https://india-air-quality-api.vercel.app`) with `/v1/*` routed to `/api/index.js`.
- **Storage & Cron (D2, Task 1.5):** Postgres (`pg` Pool via `DATABASE_URL`) with exact `stations` and `station_hours` schema, `(station_id, hour)` upsert where `hour` is `last_update` parsed in IST (`+05:30`) truncated to the hour, 180-day retention cleanup in the same run, and GitHub Actions hourly cron at `'23 * * * *'` (`concurrency: ingest`, `timeout-minutes: 10`). When `DATABASE_URL` is absent in local standalone mode (no Docker/Postgres on build machine), backend reads a committed real-data snapshot (`data/snapshot.json`) built from the live CPCB fetch so local verification and browser checks run against real data while Postgres tests run via an in-memory SQL adapter.
- **Visual Identity (Task 1.3):** "Atmospheric Observatory" telemetry palette — overcast slate canvas (`#F5F7F8`), crisp instrument cards (`#FFFFFF`), recessed readout wells (`#E9EEF1`), deep slate ink (`#14212B`), secondary telemetry slate (`#435563`), hairline borders (`#C8D4DC`), and `IBM Plex Sans` + `IBM Plex Mono`. CPCB's 6 AQI category colours are tuned for WCAG AA (`>= 5.18:1` contrast with `#FFFFFF` text): Good `#146C43`, Satisfactory `#3D6B12`, Moderately polluted `#9A5B00`, Poor `#C2410C`, Very poor `#B91C1C`, Severe `#6B1229`. Distinct from `aqicn.org` (dense neon map pins) and `IQAir` (sky-blue consumer wellness UI).
- **Endpoints (`/v1`):** `GET /`, `GET /health`, `GET /v1/stations`, `GET /v1/aqi/latest`, `GET /v1/aqi/history` (required `station`; `from`/`to` capped at 31 days), `GET /v1/cities`. Every response includes `meta.source` and `meta.source_url` (`https://data.gov.in/resource/real-time-air-quality-index-various-locations`), `meta.latest_fetched_at`, and `meta.aqi_basis`.

## 2026-12-03 — Plan & Build Skill Choice (Task 1.4)

- **Build Skill:** Using `executing-plans` with `test-driven-development` (in-session sequential execution, tests written before implementation, small commits on `main`).
- **CPCB Minimum Pollutant Rule Confirmed:** Official CPCB `About_AQI.pdf` and CPCB live portal behaviour (verified on Bengaluru's 9 stations) confirm `valid` requires `>= 3` valid pollutants AND at least one of `PM2.5` or `PM10`.

## 2026-12-03 — Task 1.5 Storage & Cron

- **Postgres Live Run Pending Owner Input 1:** `db/schema.sql`, `ingest/store.js`, `ingest/run.js`, `.github/workflows/ingest.yml` (`cron: '23 * * * *'`), and `test/upsert.test.js` implemented and verified against the in-memory SQL adapter (no local Docker/Postgres on build host). Live `node ingest/run.js` against Supabase/Neon Postgres awaits Owner input 1 (`DATABASE_URL`).

## 2026-12-03 — Quality Gates & Verification Audit (Task 1.7)

- **no-ai-slop attempt 1:** STARTED
- **no-ai-slop-writing attempt 1:** STARTED
- **security-review attempt 1:** STARTED
- **prod-bug-auditor attempt 1:** STARTED
