import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalisePollutantKey, parseReading, stationAqi } from "./naqi.js";

const RESOURCE_ID = "3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69";
const DATA_GOV_BASE = `https://api.data.gov.in/resource/${RESOURCE_ID}`;
// More rows than the feed has (3,969 on 2026-12-08), so it comes in one request. data.gov.in does not
// keep one row order between requests: pages of 1,000 lost 10 to 36 rows a run.
const FEED_LIMIT = 10000;
const MAX_RETRIES = 4;
const RETRY_DELAY_MS = 5000; // grows: 5s, 10s, 15s

/** Collapses repeated whitespace and trims edges for station/city/state names. */
export function normaliseName(value) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/\s+/g, " ");
}

/** Deterministic station primary-key slug from state, city, and station name. */
export function makeStationId(state, city, station) {
  const combined = `${normaliseName(state)} ${normaliseName(city)} ${normaliseName(station)}`.toLowerCase();
  return combined
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Parses CPCB DD-MM-YYYY HH:MM:SS IST timestamp and truncates to the hour (ISO UTC). */
export function parseIstHour(lastUpdate) {
  const raw = normaliseName(lastUpdate);
  const m = raw.match(/^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/);
  if (!m) return null;
  const [, dd, mm, yyyy, hh] = m;
  const dt = new Date(`${yyyy}-${mm}-${dd}T${hh}:00:00+05:30`);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toISOString();
}

/** Groups raw data.gov.in rows into normalised station records with computed NAQI. */
export function normaliseFeedRows(rows) {
  const grouped = new Map();

  for (const row of rows || []) {
    const state = normaliseName(row.state);
    const city = normaliseName(row.city);
    const name = normaliseName(row.station);
    if (!state || !city || !name) continue;

    const id = makeStationId(state, city, name);
    let entry = grouped.get(id);
    if (!entry) {
      const lat = parseReading(row.latitude);
      const lon = parseReading(row.longitude);
      entry = {
        id,
        name,
        city,
        state,
        lat: lat !== null ? lat : (Number.isFinite(Number(row.latitude)) ? Number(row.latitude) : null),
        lon: lon !== null ? lon : (Number.isFinite(Number(row.longitude)) ? Number(row.longitude) : null),
        hour: parseIstHour(row.last_update),
        lastUpdateRaw: normaliseName(row.last_update),
        readings: {},
      };
      grouped.set(id, entry);
    }

    const pKey = normalisePollutantKey(row.pollutant_id);
    const avgVal = parseReading(row.avg_value);
    if (pKey && avgVal !== null) {
      entry.readings[pKey] = avgVal;
    }
    const rowHour = parseIstHour(row.last_update);
    if (rowHour && (!entry.hour || rowHour > entry.hour)) {
      entry.hour = rowHour;
      entry.lastUpdateRaw = normaliseName(row.last_update);
    }
  }

  const stations = [];
  for (const entry of grouped.values()) {
    const computed = stationAqi(entry.readings, { mode: "subindex" });
    stations.push({
      id: entry.id,
      name: entry.name,
      city: entry.city,
      state: entry.state,
      lat: entry.lat,
      lon: entry.lon,
      hour: entry.hour,
      lastUpdateRaw: entry.lastUpdateRaw,
      aqi: computed.aqi,
      category: computed.category,
      dominant: computed.dominant,
      valid: computed.valid,
      pm25: computed.subIndices.pm25 ?? null,
      pm10: computed.subIndices.pm10 ?? null,
      no2: computed.subIndices.no2 ?? null,
      so2: computed.subIndices.so2 ?? null,
      co: computed.subIndices.co ?? null,
      o3: computed.subIndices.o3 ?? null,
      nh3: computed.subIndices.nh3 ?? null,
    });
  }

  return stations;
}

function loadLocalEnv(repoRoot) {
  const envPath = path.join(repoRoot, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+?)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
    }
  }
}

async function fetchPageWithRetry(url, fetchImpl) {
  let lastErr;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await fetchImpl(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      if (attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, RETRY_DELAY_MS * attempt));
      }
    }
  }
  throw lastErr;
}

/** Fetches the whole feed from data.gov.in (or optional relay URL) in one request. */
export async function fetchAllFeedRows({
  apiKey = process.env.DATA_GOV_API_KEY,
  relayUrl = process.env.DATA_GOV_RELAY_URL,
  relaySecret = process.env.INGEST_RELAY_SECRET,
  fetchImpl = fetch,
} = {}) {
  if (!apiKey) {
    throw new Error("DATA_GOV_API_KEY is required");
  }

  const target = relayUrl
    ? `${relayUrl}?resource=${RESOURCE_ID}&offset=0&limit=${FEED_LIMIT}`
    : `${DATA_GOV_BASE}?api-key=${encodeURIComponent(apiKey)}&format=json&limit=${FEED_LIMIT}&offset=0`;
  const headers = relayUrl
    ? {
        "x-data-gov-api-key": apiKey,
        ...(relaySecret ? { authorization: `Bearer ${relaySecret}` } : {}),
      }
    : undefined;
  const data = await fetchPageWithRetry(target, (u) =>
    fetchImpl(u, { headers, signal: AbortSignal.timeout(35000) })
  );
  const rows = Array.isArray(data.records) ? data.records : [];
  if (!(rows.length >= Number(data.total))) {
    throw new Error(`Incomplete data.gov.in feed: ${rows.length} of ${data.total} rows`);
  }

  return { rows, updatedDate: data.updated_date || null };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  loadLocalEnv(repoRoot);
  const dryRun = process.argv.includes("--dry-run");
  const writeSnapshot = process.argv.includes("--write-snapshot");

  const { rows, updatedDate } = await fetchAllFeedRows();
  const stations = normaliseFeedRows(rows);
  const validStations = stations.filter((s) => s.valid);
  const cities = new Set(stations.map((s) => `${s.state}|${s.city}`));
  const states = new Set(stations.map((s) => s.state));

  if (writeSnapshot) {
    const outDir = path.join(repoRoot, "data");
    fs.mkdirSync(outDir, { recursive: true });
    const fetchedAt = new Date().toISOString();
    fs.writeFileSync(
      path.join(outDir, "snapshot.json"),
      JSON.stringify({ fetchedAt, sourceUpdatedDate: updatedDate, stations }, null, 2) + "\n",
      "utf8"
    );
  }

  if (dryRun || writeSnapshot) {
    console.log(
      `rows=${rows.length} stations=${stations.length} valid_stations=${validStations.length} cities=${cities.size} states=${states.size}`
    );
  }
}
