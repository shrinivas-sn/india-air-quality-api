export const PAGE_META = {
  '/': {
    title: 'Free AQI API for India — CPCB Air Quality, No Key',
    description:
      'Free air quality index (AQI) API for India with no API key: live CPCB station readings, National AQI, city averages and hourly history as JSON.',
  },
  '/aqi-by-city': {
    title: 'AQI by City in India — Hourly CPCB Readings',
    description:
      'Hourly air quality index (AQI) for Indian cities from CPCB and state board stations: average and worst station per city. Free.',
  },
  '/docs': {
    title: 'API Docs — India Air Quality API (/v1)',
    description:
      'Endpoint reference, query filters, CPCB sub-index fields, error envelopes, and curl examples for the India Air Quality REST API.',
  },
  '/playground': {
    title: 'API Playground — India Air Quality API',
    description:
      'Run live queries against /v1/aqi/latest, /v1/cities, /v1/stations, and /v1/aqi/history in the browser with no API key.',
  },
  '/guides': {
    title: 'Guides — India Air Quality API',
    description:
      'Technical guides explaining how CPCB National AQI is computed from data.gov.in sub-indices and how to query hourly history.',
  },
  '/status': {
    title: 'Status & Coverage — India Air Quality API',
    description:
      'Station coverage, hourly ingest schedule, Postgres retention policy, and live endpoint health for India Air Quality API.',
  },
};

export const NOT_FOUND_META = {
  title: 'Page Not Found — India Air Quality API',
  description: 'The requested page does not exist on the India Air Quality API portal.',
};
