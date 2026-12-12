# India Air Quality API

Free, keyless REST API for CPCB/SPCB continuous air quality stations in India with computed National AQI, city roll-ups, and 180-day hourly history.

Status: prod-audit-passed (awaiting owner deploy)

## Endpoints

- `GET /` — API metadata and endpoint index
- `GET /health` — Service health, station count, and latest snapshot timestamp
- `GET /v1/stations?state=&city=&q=&limit=` — Station directory with coordinates
- `GET /v1/aqi/latest?station=&city=&state=&category=&limit=` — Latest hourly readings, computed NAQI, dominant pollutant, and CPCB sub-indices (0–500)
- `GET /v1/aqi/history?station=&from=&to=` — Hourly history for one station (required `station`, max 31-day range)
- `GET /v1/cities?state=&q=&limit=` — City roll-ups (mean and worst valid station AQI)

## Setup and Verification

```bash
cp .env.example .env
npm install
npm run verify
```

Hourly ingestion (`ingest/run.js`) reads `DATA_GOV_API_KEY` and `DATABASE_URL` via GitHub Actions (`.github/workflows/ingest.yml`, `cron: '23 * * * *'`), applies `db/schema.sql`, upserts `(station_id, hour)`, and deletes `station_hours` older than 180 days.

## Licence

- Code: [MIT](LICENSE)
- Data: Central Pollution Control Board (CPCB), MoEFCC via [data.gov.in](https://data.gov.in/resource/real-time-air-quality-index-various-locations) under the Government Open Data License - India (GODL).

<!-- identity:start -->
## Built by

Built and maintained by [Shrinivas Nemagoudar](https://www.shrinivasn.com/) ([GitHub](https://github.com/shrinivas-sn)). Why this API exists, and how to report a bug, a data error or a feature request: [About page](https://india-air-quality-api.vercel.app/about).
More free India data APIs by Shrinivas Nemagoudar: [23 more on the About page](https://india-air-quality-api.vercel.app/about#more-apis).
<!-- identity:end -->
