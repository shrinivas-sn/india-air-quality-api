# Data Notes — India Air Quality API

Pinned and verified on **2026-12-03**.

## 1. Live Feed Census (`3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69`)

Fetched all pages (`limit=1000`, `offset=0, 1000, 2000, 3000`) from `https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69` on `2026-12-03` (~10:47 IST) using the registered `DATA_GOV_API_KEY`:

- **Total rows:** `3,941` (`apiMeta.total: 3941`)
- **Distinct stations:** `563`
- **Distinct cities:** `288`
- **Distinct states/UTs:** `30`
- **Pollutants present:** `CO`, `NH3`, `NO2`, `OZONE`, `PM10`, `PM2.5`, `SO2`
- **Newest `last_update`:** `03-12-2026 10:00:00` (IST)
- **Resource `updated_date`:** `2026-12-03T05:06:08Z`

## 2. Licence Verification (2026-12-03)

Fetched `https://data.gov.in/resource/real-time-air-quality-index-various-locations` on `2026-12-03`. Verbatim footer licence notice on the resource page:

> "Content is owned by the respective Ministries/Departments/Organizations and licensed under the Government Open Data License-India. © 2012-2015 GOVERNMENT OF INDIA All rights reserved except published datasets/resources and metadata."

Result: **GODL-India** confirmed on the resource page (`https://data.gov.in/government-open-data-license-india`), permitting free worldwide redistribution and product building with attribution.

## 3. Official CPCB National AQI Breakpoint Table

Source document: Central Pollution Control Board (CPCB), *About National Air Quality Index*, `https://airquality.cpcb.gov.in/ccr_docs/About_AQI.pdf` (downloaded and parsed `2026-12-03`).

| AQI Category | AQI Range | PM10 (24-hr, µg/m³) | PM2.5 (24-hr, µg/m³) | NO2 (24-hr, µg/m³) | O3 (8-hr, µg/m³) | CO (8-hr, mg/m³) | SO2 (24-hr, µg/m³) | NH3 (24-hr, µg/m³) | Pb (24-hr, µg/m³) |
|---|---|---|---|---|---|---|---|---|---|
| Good | 0–50 | 0–50 | 0–30 | 0–40 | 0–50 | 0–1.0 | 0–40 | 0–200 | 0–0.5 |
| Satisfactory | 51–100 | 51–100 | 31–60 | 41–80 | 51–100 | 1.1–2.0 | 41–80 | 201–400 | 0.5–1.0 |
| Moderately polluted | 101–200 | 101–250 | 61–90 | 81–180 | 101–168 | 2.1–10 | 81–380 | 401–800 | 1.1–2.0 |
| Poor | 201–300 | 251–350 | 91–120 | 181–280 | 169–208 | 10–17 | 381–800 | 801–1200 | 2.1–3.0 |
| Very poor | 301–400 | 351–430 | 121–250 | 281–400 | 209–748* | 17–34 | 801–1600 | 1200–1800 | 3.1–3.5 |
| Severe | 401–500 | 430+ | 250+ | 400+ | 748+* | 34+ | 1600+ | 1800+ | 3.5+ |

- **Worked example in CPCB `About_AQI.pdf`:** `PM2.5 = 31 µg/m³ -> 51`, `60 µg/m³ -> 100`, `45 µg/m³ -> 75` (`Math.round((100-51)/(60-31)*(45-31)+51) = 75`).
- **Minimum data requirement:** A station AQI is valid only when **at least 3 pollutants** have valid values and **at least one is PM2.5 or PM10** (CPCB NAQI standard; verified live against Bengaluru's 9 stations where Bapuji Nagar lacked PM2.5/PM10 and was excluded from Bengaluru's official AQI of `76`).

## 4. Nature of `avg_value` in Resource `3b01bcb8` (Issue 1)

- **Finding:** `data.gov.in` resource `3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69` publishes CPCB's **per-pollutant AQI sub-indices (0–500 integers)** rather than raw physical concentrations (`µg/m³` / `mg/m³`).
- **Evidence:**
  1. `data.gov.in` catalog metadata (`https://data.gov.in/backend/dmspublic/v1/resources?filters[uuid]=3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69`) points to `data_aqi_cpcb.xml`, whose XML elements are literally `<Pollutant_Index id="CO" Min="28" Max="79" Avg="44"/>` and `<Air_Quality_Index Value="251" Predominant_Parameter="PM2.5"/>`.
  2. In the `3,941`-row live fetch (`03-12-2026 10:00:00`), every `avg_value` across all 7 pollutants is an integer (`hasDecimal: false`), with `CO` `min=1, p50=43, max=177` (a concentration of `43 mg/m³` across median stations is physically impossible and exceeds CPCB's Severe `>34 mg/m³` threshold, whereas sub-index `43` corresponds to `~0.86 mg/m³`).
  3. Aggregating `max(avg_value)` per valid station (`>=3` pollutants including `PM2.5` or `PM10`) and averaging per city matches CPCB's live official dashboard (`https://airquality.cpcb.gov.in/AQI_India/` at `03Dec2026, 10:00 AM`) **to the exact integer**:
     - **Delhi:** `58/58` valid stations -> mean `310.00` = `310` (CPCB live: `310`)
     - **Bengaluru:** `8/9` valid stations (Bapuji Nagar excluded for lacking PM2.5/PM10) -> mean `76.13` = `76` (CPCB live: `76`)
     - **Amaravati:** `1/1` station (`Secretariat`) -> `72` (CPCB live: `72`)
     - **Anantapur:** `1/1` station (`Gulzarpet`) -> `72` (CPCB live: `72`)
- **Averaging window:** `avg_value` reflects CPCB's pre-computed NAQI sub-indices based on CPCB's standard 24-hour (PM10, PM2.5, NO2, SO2, NH3) and 8-hour (CO, O3) averaging windows per `About_AQI.pdf`. Because the feed supplies CPCB's computed sub-indices directly while omitting the station-level aggregate AQI, category, dominant pollutant, city roll-ups, and hourly history, our API sets `aqi_basis: "CPCB NAQI (aggregated from CPCB pollutant sub-indices)"` and documents pollutant values as `CPCB sub-index (0-500)`.
