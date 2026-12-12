import snapshot from '../generated/snapshot.json';

export const GUIDES = [
  {
    id: 'cpcb-naqi-subindex-aggregation',
    title: 'How CPCB National AQI is Computed from the Feed',
    seoTitle: 'How CPCB NAQI Is Computed — India Air Quality API',
    summary:
      'How data.gov.in resource 3b01bcb8 reports CPCB sub-indices, why stations need three pollutants including PM2.5 or PM10, and how city means work.',
    date: '2026-12-03',
    readTime: '4 min read',
    sections: [
      {
        heading: 'What data.gov.in resource 3b01bcb8 returns',
        paragraphs: [
          'The CPCB continuous monitoring feed on data.gov.in returns one row per station per pollutant every hour. Each row carries min_value, max_value, and avg_value as integer CPCB AQI sub-indices on a 0-500 scale rather than raw physical concentrations.',
          'For example, on 2026-12-03 at 10:00 IST, Secretariat, Amaravati - APPCB returned CO=26, NH3=4, PM10=72, SO2=2, PM2.5=30, NO2=25, and OZONE=36. Taking the maximum sub-index (72 from PM10) matches CPCB\'s published Amaravati AQI of 72.',
        ],
      },
      {
        heading: 'The three-pollutant and particulate rule',
        paragraphs: [
          'Under CPCB\'s National Air Quality Index rules, a station reports a valid aggregate AQI only when at least three pollutants have non-NA readings and at least one of them is PM2.5 or PM10.',
          'In the 2026-12-03 10:00 IST snapshot, Bengaluru had 9 stations, but Bapuji Nagar - KSPCB reported 5 gases (CO=26, NH3=2, SO2=23, NO2=27, OZONE=32) with PM2.5 and PM10 both NA. Our API marks that station valid: false and excludes it from Bengaluru\'s city mean, yielding 76 across the 8 valid stations, matching CPCB\'s official city bulletin.',
        ],
      },
      {
        heading: 'Sample live response from /v1/aqi/latest',
        paragraphs: [
          'Querying GET /v1/aqi/latest?city=Bengaluru returns all 9 stations with their individual sub-indices, computed aqi, dominant pollutant, category, and source attribution.',
        ],
        code: `curl -s "https://india-air-quality-api.vercel.app/v1/aqi/latest?city=Bengaluru&limit=1"`,
        responseSnippet: `{
  "success": true,
  "data": [
    {
      "station_id": "karnataka-bengaluru-bapuji-nagar-bengaluru-kspcb",
      "name": "Bapuji Nagar, Bengaluru - KSPCB",
      "city": "Bengaluru",
      "state": "Karnataka",
      "hour": "2026-12-03T04:30:00.000Z",
      "aqi": null,
      "category": null,
      "dominant": null,
      "valid": false,
      "pollutant_unit": "CPCB sub-index (0-500)",
      "pollutants": { "pm25": null, "pm10": null, "no2": 27, "so2": 23, "co": 26, "o3": 32, "nh3": 2 }
    }
  ],
  "meta": {
    "count": 1,
    "total_matched": 9,
    "city": "Bengaluru",
    "aqi_basis": "CPCB NAQI (aggregated from CPCB pollutant sub-indices)"
  }
}`,
      },
    ],
  },
  {
    id: 'querying-city-rollups-and-station-history',
    title: 'Querying City Roll-Ups and 31-Day Station History',
    seoTitle: 'City Roll-Ups & History Guide — India Air Quality API',
    summary:
      'Step-by-step patterns for building a city air-quality widget with /v1/cities and charting hourly trends with /v1/aqi/history.',
    date: '2026-12-03',
    readTime: '3 min read',
    sections: [
      {
        heading: 'City roll-ups with /v1/cities',
        paragraphs: [
          'Use GET /v1/cities when you need one summary row per city rather than scanning every monitoring station. Each row returns station_count, valid_station_count, aqi_mean, aqi_worst, category, and worst_station.',
          'In the 2026-12-03 10:00 IST snapshot, Delhi averaged 310 (Very poor) across 58 valid stations, while Bengaluru averaged 76 (Satisfactory) across 8 valid stations.',
        ],
        code: `curl -s "https://india-air-quality-api.vercel.app/v1/cities?state=Karnataka"`,
        responseSnippet: `{
  "success": true,
  "data": [
    {
      "city": "Bengaluru",
      "state": "Karnataka",
      "station_count": 9,
      "valid_station_count": 8,
      "aqi_mean": 76,
      "aqi_worst": 108,
      "category": "Satisfactory",
      "worst_station": {
        "id": "karnataka-bengaluru-btm-layout-bengaluru-cpcb",
        "name": "BTM Layout, Bengaluru - CPCB",
        "aqi": 108,
        "dominant": "PM10"
      },
      "hour": "2026-12-03T04:30:00.000Z"
    }
  ]
}`,
      },
      {
        heading: 'Bounded hourly history with /v1/aqi/history',
        paragraphs: [
          'The upstream CPCB feed retains only the latest hour. This API stores hourly snapshots in Postgres for 180 days, queried through GET /v1/aqi/history?station=<id>&from=<iso>&to=<iso>.',
          'To keep queries predictable without pagination tokens, station is required (returning 400 MISSING_PARAM if omitted) and the from/to window is capped at 31 days (returning 400 INVALID_RANGE if wider).',
        ],
        code: `curl -s "https://india-air-quality-api.vercel.app/v1/aqi/history?station=karnataka-bengaluru-btm-layout-bengaluru-cpcb"`,
      },
    ],
  },
  {
    id: 'filtering-stations-by-state-and-aqi-category',
    title: 'Filtering Monitoring Stations by State, City, and Category',
    seoTitle: 'Station Filter & Category Guide — India Air Quality API',
    summary:
      'Use /v1/stations and /v1/aqi/latest category filters to find worst-hit CAAQMS monitors across 30 Indian states.',
    date: '2026-12-03',
    readTime: '3 min read',
    sections: [
      {
        heading: 'Listing CAAQMS station metadata',
        paragraphs: [
          'Call GET /v1/stations with state, city, or free-text q parameters to discover station IDs before charting historical series or filtering by NAQI band.',
          'All station coordinates and names originate directly from the official CPCB data.gov.in resource 3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69. This service does not include citizen or private sensor networks outside official CPCB/SPCB CAAQMS stations.',
        ],
        code: `curl -s "https://india-air-quality-api.vercel.app/v1/stations?state=Karnataka&limit=3"`,
      },
      {
        heading: 'Filtering /v1/aqi/latest by NAQI category',
        paragraphs: [
          'Pass category=Good, Satisfactory, Moderate, Poor, Very poor, or Severe to narrow live station readings across cities without post-processing.',
          'Unknown category names return HTTP 404 NOT_FOUND listing every valid category name.',
        ],
        code: `curl -s "https://india-air-quality-api.vercel.app/v1/aqi/latest?category=Very%20poor&limit=3"`,
      },
    ],
  },
  {
    id: 'cpcb-api-key-free-alternative',
    title: 'CPCB API and API Key: Getting India Air Quality Data',
    seoTitle: 'CPCB API Key: How to Get India AQI Data (Free Option)',
    summary: `How the official CPCB data.gov.in feed works, why it asks for an API key, and how to query ${snapshot.meta.station_count} hourly stations across ${snapshot.meta.city_count} cities free with no key.`,
    date: '2026-12-12',
    readTime: '4 min read',
    sections: [
      {
        heading: 'Does CPCB have an official API and API key?',
        paragraphs: [
          'The Central Pollution Control Board (CPCB) publishes hourly CAAQMS monitoring station readings on India\'s Open Government Data portal (https://www.data.gov.in/resource/real-time-air-quality-index-various-locations, checked 12/12/2026) under the dataset "Real time Air Quality Index from various locations" (resource 3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69).',
          'To call api.data.gov.in directly, you must create a data.gov.in account, generate a personal api-key from your profile, and pass ?api-key=YOUR_KEY&format=json on every request. The raw feed returns one row per station per pollutant for the latest available hour, without computed aggregate National AQI, city roll-ups, or multi-month history.',
        ],
        code: `curl -s "https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69?api-key=YOUR_API_KEY&format=json&limit=5"`,
      },
      {
        heading: 'Keyless alternative for hourly CPCB AQI and city roll-ups',
        paragraphs: [
          `This API ingests that same CPCB/SPCB feed every hour across ${snapshot.meta.station_count} stations in ${snapshot.meta.city_count} cities (${snapshot.meta.state_count} states and UTs), checks the CPCB 3-pollutant validity rule (requiring PM2.5 or PM10), computes aggregate National AQI and dominant pollutant, and exposes everything via JSON with no API key.`,
          'Readings are hourly snapshots (not a live second-by-second stream) retained for 180 days in Postgres, with CORS enabled (Access-Control-Allow-Origin: *) and attribution to data.gov.in under GODL.',
        ],
        code: `curl -s "https://india-air-quality-api.vercel.app/v1/aqi/latest?city=Delhi&limit=3"`,
      },
      {
        heading: 'Comparing the raw data.gov.in endpoint vs /v1 routes',
        paragraphs: [
          'Use data.gov.in directly if you specifically need raw per-pollutant rows straight from OGD. Use GET /v1/aqi/latest for station NAQI, GET /v1/cities for city mean and worst station roll-ups, and GET /v1/aqi/history?station=<id> for up to 31 days of hourly history per request.',
        ],
        code: `curl -s "https://india-air-quality-api.vercel.app/v1/cities?state=Karnataka"`,
      },
    ],
  },
];
