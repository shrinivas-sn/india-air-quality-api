# Candidate: India Air Quality (CPCB AQI) Station & History API

Researched 2026-12-03 by `api-idea-scout` (discovery mode). Area: environment and air quality (0 rows in the log before this one).

## Idea

A keyless API for Indian air quality. It covers every CPCB/SPCB continuous monitoring station (CAAQMS), giving the latest pollutant readings, a computed National AQI with sub-indices and the dominant pollutant, roll-ups by city and state, and stored hourly history. Today there is no keyless way to get this: CPCB's own portal is a dashboard, data.gov.in needs a registered key, and OpenAQ and WAQI both need keys.

**Named user:** a developer building a city air-quality widget, a school or office "is it safe to go outside" bot, a Home Assistant integration, or a news chart of Delhi winter smog. They want `GET /v1/aqi?city=Delhi` with no signup. CEEW reports that the CPCB portal needs "a minimum of eight filters for each query" for one location's history ([CEEW blog](https://www.ceew.in/blogs/india%E2%80%99s-air-pollution-democratising-air-quality-data)), and that friction is what this removes.

## Data source

- **Ingestion path:** data.gov.in resource `3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69`, "Real time Air Quality Index from various locations". Publisher: CPCB, MoEFCC. Read through `https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69` with a server-side key. mandi-api already holds a `DATA_GOV_API_KEY`, and this uses the same pattern.
- **Fields:** country, state, city, station, last_update, latitude, longitude, pollutant_id (PM2.5, PM10, NO2, SO2, CO, OZONE, NH3), min_value, max_value, avg_value. There is one row per station per pollutant.
- **Metadata (fetched 2026-12-03):** `created_date 2016-04-08`, `updated_date 2026-12-02T13:04:25Z`, `active 1`.

### Three real records (fetched 2026-12-03, `limit=3`)

| station | last_update | pollutant | min | max | avg |
|---|---|---|---|---|---|
| Secretariat, Amaravati - APPCB (Andhra Pradesh) | 03-12-2026 10:00:00 | SO2 | 0 | 7 | 2 |
| Secretariat, Amaravati - APPCB | 03-12-2026 10:00:00 | PM2.5 | 15 | 51 | 30 |
| Secretariat, Amaravati - APPCB | 03-12-2026 10:00:00 | PM10 | 53 | 108 | 72 |

Format: JSON API. The public sample key caps results (`total` 6–15). The full feed needs the registered key, so the build's first task must confirm the full station count with it.

## License findings

- data.gov.in content is published under the Government Open Data License – India (GODL). That licence grants a worldwide, royalty-free, non-exclusive licence to use, adapt, publish and build products on the data, with attribution. The pipeline already relies on this for `mandi-api`, `india-census-2011-api` and others (see `research/mandi`-era notes and `research/census-demographics.md`).
- Caveat: a fetch of the dataset's HTML page returned 403 to the helper, so the per-resource licence label was not read on the page itself. The API metadata names `source: data.gov.in`. Build task 1 must record the licence line shown on the resource page in a browser.

## Duplication check

- **public-apis Environment section:** AirNow (apiKey), IQAir (apiKey), OpenAQ (apiKey), PM25.in (apiKey), Luchtmeetnet (No, Netherlands only), sensor.community (User-Agent; citizen sensors, not CPCB).
- **OpenAQ:** "The OpenAQ API uses API keys to authenticate requests" ([docs](https://docs.openaq.org/using-the-api/api-key)).
- **WAQI/aqicn:** "A valid key must be used for accessing the API" ([aqicn.org/api](https://aqicn.org/api/)).
- **Keyless hosted India AQI API:** none found.
- **GitHub:** these are scrapers and libraries, not hosted APIs: `bhanu13/cpcb_air_quality` ("unofficial CPCB API"), `Vonter/india-cpcb-aqi` (DataMeet thread), `saketlab/vayuayan` (a Python package).
- **Result:** not well served for a keyless REST consumer → pass.

## Update cadence

Observed hourly. Records fetched at about 10:20 IST on 2026-12-03 carry `last_update 03-12-2026 10:00:00`, and the resource `updated_date` changes daily. Plan for an hourly cron (GitHub Actions at an off-peak minute, using the same lessons as mandi-api), plus a Vercel bom1 relay if data.gov.in throttles US runners (the mandi-api precedent).

## Scope sketch (v1)

1. `GET /v1/stations?state=&city=`: the station directory with coordinates.
2. `GET /v1/aqi/latest?station=|city=|state=`: pollutant values plus computed NAQI, sub-indices, dominant pollutant and category.
3. `GET /v1/aqi/history?station=&from=&to=`: hourly history.
4. `GET /v1/cities`: city roll-up (worst and mean station AQI).
5. `GET /health`.

The value beyond the raw file is that the feed gives pollutant averages but no AQI number. The API computes CPCB's National AQI breakpoints per pollutant, normalises station and city names, and keeps history the feed throws away.

Storage: Supabase or Postgres, storing one row per station-hour (computed AQI plus pollutant columns): about 500 stations × 24 hours ≈ 12k rows a day. With 180-day retention that stays inside the free tier. Size is comparable to mandi-api.

## Scorecard

| # | Criterion | Result |
|---|---|---|
| 1 | Source exists & redistributable | pass (GODL via data.gov.in; resource-page licence line to record at build) |
| 2 | Not already well served | pass (every alternative needs a key) |
| 3 | Sane cadence | pass (observed hourly) |
| 4 | Buildable v1 | pass (5 endpoints, retention cap) |
| 5 | Awesome-list fit | pass (key stays server-side) |
| 6 | Demand (proposal) | partial: CEEW friction note, 3+ scraper repos, every competitor gated |
| 7 | Value over file | pass: computed NAQI and history |

## Verdict: go

## Build-time data verification addendum (2026-12-03)

- Full feed fetch (`offset=0..3000`, `limit=1000`) on 2026-12-03T10:47 IST returned `3,941` rows across `563` distinct stations, `288` distinct cities, and `30` distinct states/UTs (`newest last_update: 03-12-2026 10:00:00`).
- Inspection of `data.gov.in` catalog metadata (`datafile`: `data_aqi_cpcb.xml`, `<Pollutant_Index>`), live value distributions (`CO` p50=43, max=177, all integers), and side-by-side comparison with `airquality.cpcb.gov.in` at `03Dec2026, 10:00 AM` (`Delhi=310`, `Bengaluru=76`, `Amaravati=72`, `Anantapur=72`) confirms `3b01bcb8` publishes CPCB's per-pollutant **AQI sub-indices** (0–500), not raw physical concentrations. Station AQI is `max(sub_index)` over valid pollutants (`>=3` pollutants including `PM2.5` or `PM10`).
