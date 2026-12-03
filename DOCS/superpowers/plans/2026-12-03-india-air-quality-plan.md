# India Air Quality API — Implementation Plan

**Goal:** Build the `india-air-quality-api` ingestion pipeline, Postgres schema & hourly GitHub Actions cron, Express `/v1` API, and prerendered React/Vite portal to `prod-audit-passed`.

**Architecture:** Node.js >=22 ESM (`"type": "module"`), `pg` Postgres store (`stations` + `station_hours`, 180-day retention) with a committed real-data snapshot fallback (`data/snapshot.json`) when `DATABASE_URL` is absent locally, Express 5 `/v1` API with CORS `*` and `express-rate-limit`, and React 18 + Vite 5 SSG portal.

## Tasks

1. **Real-data ingest (`ingest/fetch.js`, `ingest/naqi.js`, `test/naqi.test.js`)**
   - Write `test/naqi.test.js` first covering all 7 pollutants' CPCB breakpoint edges (`subIndex`), `"NA"` handling, `>=3` pollutants + `PM2.5`/`PM10` requirement (`valid: false` on PM2.5 + SO2 only), and real CPCB sub-index aggregation (`stationAqi`).
   - Implement `ingest/naqi.js` and `ingest/fetch.js` (paginated `3b01bcb8` fetch, name normalization, `"NA"` -> `null`, `--dry-run` summary, and `data/snapshot.json` writer).
   - Verify `npm test` (`# fail 0`) and `node ingest/fetch.js --dry-run` (station count within ±5% of `563`).

2. **Storage and hourly cron (`db/schema.sql`, `ingest/store.js`, `ingest/run.js`, `.github/workflows/ingest.yml`, `test/upsert.test.js`)**
   - Write `test/upsert.test.js` first testing idempotent upsert on `(station_id, hour)` and 180-day retention deletion.
   - Implement exact Postgres schema (`stations`, `station_hours`, `station_hours_hour_idx`), IST hour truncation, `ingest/store.js` (Postgres `pg` + in-memory adapter for unit tests), `ingest/run.js`, and `.github/workflows/ingest.yml` (`cron: '23 * * * *'`).

3. **Backend `/v1` API (`backend/src/*`, `api/index.js`, `backend/openapi.v1.json`, `backend/test/api.test.js`)**
   - Write `backend/test/api.test.js` first covering `/health`, `/`, `/v1/stations`, `/v1/aqi/latest`, `/v1/aqi/history` (400 missing `station`, 400 >31d range), `/v1/cities`, 404 valid-value lists, envelope shape, and CORS `*`.
   - Implement Express app, validation, store queries, OpenAPI spec, and Vercel serverless entry `api/index.js`.

4. **Frontend Portal, SEO, GEO & Creator Identity (`frontend/*`, `vercel.json`)**
   - Build Atmospheric Observatory theme, pages (`/`, `/playground`, `/docs`, `/guides`, `/guides/:slug`, `/status`, `/about`, `404.html`), reusable `JsonViewer`, `CodeSnippet`, `StatusBadge`, `CustomSelect`, `about.json`, `sync-identity.js`, `prerender.mjs` (HTML SSG, `sitemap.xml`, `robots.txt`, `llms.txt`, `llms-full.txt`, `openapi.json`), and `verify-seo.mjs`.
   - Run `npm run verify` -> exit 0.

5. **Quality Gates & Verification**
   - Run `real-data-gate.js`, `manifest.js validate`, `no-ai-slop`, `no-ai-slop-writing`, `security-review`, `prod-bug-auditor`, live browser check, `curl` protocol check, and 3 non-first station raw-feed parity verification.
