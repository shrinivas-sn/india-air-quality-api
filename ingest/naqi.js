/**
 * CPCB National Air Quality Index (NAQI) calculation helpers.
 *
 * Breakpoints follow CPCB "About National Air Quality Index" (About_AQI.pdf).
 * data.gov.in resource 3b01bcb8 already reports per-pollutant sub-indices
 * (0-500 integers); stationAqi aggregates those sub-indices directly by
 * default, while subIndex() remains available for raw concentration inputs.
 */

export const NAQI_CATEGORIES = [
  { min: 0, max: 50, name: "Good" },
  { min: 51, max: 100, name: "Satisfactory" },
  { min: 101, max: 200, name: "Moderately polluted" },
  { min: 201, max: 300, name: "Poor" },
  { min: 301, max: 400, name: "Very poor" },
  { min: 401, max: 500, name: "Severe" },
];

export const BREAKPOINTS = {
  pm10: [
    [0, 50, 0, 50],
    [51, 100, 51, 100],
    [101, 250, 101, 200],
    [251, 350, 201, 300],
    [351, 430, 301, 400],
    [431, 510, 401, 500],
  ],
  pm25: [
    [0, 30, 0, 50],
    [31, 60, 51, 100],
    [61, 90, 101, 200],
    [91, 120, 201, 300],
    [121, 250, 301, 400],
    [251, 380, 401, 500],
  ],
  no2: [
    [0, 40, 0, 50],
    [41, 80, 51, 100],
    [81, 180, 101, 200],
    [181, 280, 201, 300],
    [281, 400, 301, 400],
    [401, 520, 401, 500],
  ],
  o3: [
    [0, 50, 0, 50],
    [51, 100, 51, 100],
    [101, 168, 101, 200],
    [169, 208, 201, 300],
    [209, 748, 301, 400],
    [749, 950, 401, 500],
  ],
  co: [
    [0, 1.0, 0, 50],
    [1.1, 2.0, 51, 100],
    [2.1, 10.0, 101, 200],
    [10.1, 17.0, 201, 300],
    [17.1, 34.0, 301, 400],
    [34.1, 46.0, 401, 500],
  ],
  so2: [
    [0, 40, 0, 50],
    [41, 80, 51, 100],
    [81, 380, 101, 200],
    [381, 800, 201, 300],
    [801, 1600, 301, 400],
    [1601, 2400, 401, 500],
  ],
  nh3: [
    [0, 200, 0, 50],
    [201, 400, 51, 100],
    [401, 800, 101, 200],
    [801, 1200, 201, 300],
    [1201, 1800, 301, 400],
    [1801, 2400, 401, 500],
  ],
};

const POLLUTANT_MAP = new Map([
  ["PM2.5", "pm25"],
  ["PM25", "pm25"],
  ["PM10", "pm10"],
  ["NO2", "no2"],
  ["SO2", "so2"],
  ["CO", "co"],
  ["OZONE", "o3"],
  ["O3", "o3"],
  ["NH3", "nh3"],
]);

const CANONICAL_LABELS = {
  pm25: "PM2.5",
  pm10: "PM10",
  no2: "NO2",
  so2: "SO2",
  co: "CO",
  o3: "OZONE",
  nh3: "NH3",
};

/** Maps raw CPCB pollutant_id strings to canonical lowercase keys. */
export function normalisePollutantKey(raw) {
  if (!raw || typeof raw !== "string") return null;
  return POLLUTANT_MAP.get(raw.trim().toUpperCase()) ?? null;
}

/** Parses numeric pollutant readings, returning null for "NA" or invalid values. */
export function parseReading(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string" && value.trim().toUpperCase() === "NA") return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

/** Computes a CPCB integer sub-index (0-500) from a physical pollutant concentration. */
export function subIndex(pollutant, concentration) {
  const key = normalisePollutantKey(pollutant);
  const c = parseReading(concentration);
  if (!key || c === null) return null;
  const bands = BREAKPOINTS[key];
  if (!bands) return null;

  for (let i = 0; i < bands.length; i++) {
    const [bLow, bHigh, iLow, iHigh] = bands[i];
    if (c <= bHigh) {
      if (c < bLow && i > 0) {
        const [, prevBHigh, , prevIHigh] = bands[i - 1];
        const ratio = (c - prevBHigh) / (bLow - prevBHigh);
        return Math.round(ratio * (iLow - prevIHigh) + prevIHigh);
      }
      const ratio = (c - bLow) / (bHigh - bLow);
      return Math.round(ratio * (iHigh - iLow) + iLow);
    }
  }
  return 500;
}

/** Returns the official CPCB NAQI category name for an integer AQI value. */
export function categoryForAqi(aqi) {
  if (aqi === null || aqi === undefined || !Number.isFinite(aqi)) return null;
  const v = Math.round(aqi);
  if (v <= 50) return "Good";
  if (v <= 100) return "Satisfactory";
  if (v <= 200) return "Moderately polluted";
  if (v <= 300) return "Poor";
  if (v <= 400) return "Very poor";
  return "Severe";
}

/**
 * Computes overall station AQI from a map of pollutant readings.
 * Default mode is "subindex" because data.gov.in 3b01bcb8 reports CPCB
 * pollutant sub-indices directly. Requires >=3 valid pollutants and at least
 * one of PM2.5 or PM10 per CPCB NAQI rules.
 */
export function stationAqi(readings, options = {}) {
  const mode = options.mode === "concentration" ? "concentration" : "subindex";
  const subIndices = {};

  for (const [rawKey, rawVal] of Object.entries(readings || {})) {
    const key = normalisePollutantKey(rawKey);
    if (!key) continue;
    const val = mode === "concentration" ? subIndex(key, rawVal) : parseReading(rawVal);
    if (val === null) continue;
    subIndices[key] = Math.round(val);
  }

  const keys = Object.keys(subIndices);
  const hasParticulate = "pm25" in subIndices || "pm10" in subIndices;
  if (keys.length < 3 || !hasParticulate) {
    return {
      aqi: null,
      category: null,
      dominant: null,
      valid: false,
      subIndices,
    };
  }

  let bestKey = keys[0];
  let bestVal = subIndices[bestKey];
  for (const k of keys) {
    if (subIndices[k] > bestVal) {
      bestVal = subIndices[k];
      bestKey = k;
    }
  }

  return {
    aqi: bestVal,
    category: categoryForAqi(bestVal),
    dominant: CANONICAL_LABELS[bestKey] || bestKey.toUpperCase(),
    valid: true,
    subIndices,
  };
}
