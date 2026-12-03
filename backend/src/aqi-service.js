import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { NAQI_CATEGORIES } from "../../ingest/naqi.js";
import { createMemoryStore, createPostgresStore } from "../../ingest/store.js";

const MAX_HISTORY_DAYS = 31;
const MS_PER_DAY = 86_400_000;
const VALID_CATEGORIES = NAQI_CATEGORIES.map((c) => c.name);

export const SOURCE_NAME =
  "Central Pollution Control Board (CPCB), MoEFCC via Open Government Data (OGD) Platform India (data.gov.in)";
export const SOURCE_URL =
  "https://data.gov.in/resource/real-time-air-quality-index-various-locations";
export const AQI_BASIS = "CPCB NAQI (aggregated from CPCB pollutant sub-indices)";

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function loadSnapshot() {
  const snapshotPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "..",
    "data",
    "snapshot.json"
  );
  if (!fs.existsSync(snapshotPath)) return { fetchedAt: null, stations: [] };
  return JSON.parse(fs.readFileSync(snapshotPath, "utf8"));
}

function parseLimit(raw, defaultLimit = 100, maxLimit = 1000) {
  if (raw === undefined || raw === "") return defaultLimit;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > maxLimit) {
    throw new ApiError(400, "INVALID_PARAM", `limit must be an integer between 1 and ${maxLimit}`);
  }
  return n;
}

function formatReading(row) {
  return {
    station_id: row.id ?? row.station_id,
    name: row.name,
    city: row.city,
    state: row.state,
    lat: row.lat,
    lon: row.lon,
    hour: row.hour,
    aqi: row.aqi,
    category: row.category,
    dominant: row.dominant,
    valid: row.aqi !== null && row.aqi !== undefined,
    pollutant_unit: "CPCB sub-index (0-500)",
    pollutants: {
      pm25: row.pm25,
      pm10: row.pm10,
      no2: row.no2,
      so2: row.so2,
      co: row.co,
      o3: row.o3,
      nh3: row.nh3,
    },
  };
}

export function createAqiService(options = {}) {
  let store = options.store;
  let fetchedAt = options.fetchedAt ?? null;

  if (!store) {
    if (process.env.DATABASE_URL) {
      const pool = new pg.Pool({
        connectionString: process.env.DATABASE_URL,
        ssl:
          process.env.DATABASE_URL.includes("localhost") ||
          process.env.DATABASE_URL.includes("127.0.0.1")
            ? false
            : { rejectUnauthorized: false },
      });
      store = createPostgresStore(pool);
    } else {
      const snap = loadSnapshot();
      fetchedAt = fetchedAt ?? snap.fetchedAt;
      store = createMemoryStore(snap.stations);
    }
  }

  async function assertValidFilters({ state, city, category }) {
    if (category) {
      const match = VALID_CATEGORIES.find((c) => c.toLowerCase() === category.trim().toLowerCase());
      if (!match) {
        throw new ApiError(
          404,
          "NOT_FOUND",
          `Unknown category '${category}'. Valid categories: ${VALID_CATEGORIES.join(", ")}`
        );
      }
    }
    if (state || city) {
      const { states, cities } = await store.listStatesAndCities();
      if (state && !states.some((s) => s.toLowerCase() === state.trim().toLowerCase())) {
        throw new ApiError(
          404,
          "NOT_FOUND",
          `Unknown state '${state}'. Valid states: ${states.join(", ")}`
        );
      }
      if (city && !cities.some((c) => c.toLowerCase() === city.trim().toLowerCase())) {
        const preview = cities.slice(0, 40).join(", ");
        throw new ApiError(
          404,
          "NOT_FOUND",
          `Unknown city '${city}'. Valid cities include: ${preview}${cities.length > 40 ? ` (and ${cities.length - 40} more)` : ""}`
        );
      }
    }
  }

  return {
    async getMeta() {
      const meta = await store.getMeta();
      return {
        stationCount: meta.stationCount,
        latestHour: meta.latestHour,
        latestFetchedAt: fetchedAt || meta.latestHour,
        storageMode: store.mode,
      };
    },

    async getStations(query = {}) {
      const state = query.state?.trim() || undefined;
      const city = query.city?.trim() || undefined;
      const q = query.q?.trim() || undefined;
      const limit = parseLimit(query.limit, 100, 1000);
      await assertValidFilters({ state, city });

      const rows = await store.queryStations({ state, city, q });
      return {
        items: rows.slice(0, limit),
        totalMatched: rows.length,
        filters: {
          ...(state ? { state } : {}),
          ...(city ? { city } : {}),
          ...(q ? { q } : {}),
          limit,
        },
      };
    },

    async getLatestAqi(query = {}) {
      const station = query.station?.trim() || undefined;
      const state = query.state?.trim() || undefined;
      const city = query.city?.trim() || undefined;
      const category = query.category?.trim() || undefined;
      const limit = parseLimit(query.limit, 100, 1000);
      await assertValidFilters({ state, city, category });

      if (station) {
        const found = await store.findStation(station);
        if (!found) {
          const sample = (await store.queryStations()).slice(0, 10).map((s) => s.id);
          throw new ApiError(
            404,
            "NOT_FOUND",
            `Unknown station '${station}'. Example valid station IDs: ${sample.join(", ")}`
          );
        }
      }

      const rows = await store.queryLatestAqi({ station, state, city, category });
      return {
        items: rows.slice(0, limit).map(formatReading),
        totalMatched: rows.length,
        filters: {
          ...(station ? { station } : {}),
          ...(state ? { state } : {}),
          ...(city ? { city } : {}),
          ...(category ? { category } : {}),
          limit,
        },
      };
    },

    async getHistory(query = {}) {
      const stationRef = query.station?.trim();
      if (!stationRef) {
        throw new ApiError(
          400,
          "MISSING_PARAM",
          "Query parameter 'station' (station id or exact name) is required"
        );
      }

      const found = await store.findStation(stationRef);
      if (!found) {
        const sample = (await store.queryStations()).slice(0, 10).map((s) => s.id);
        throw new ApiError(
          404,
          "NOT_FOUND",
          `Unknown station '${stationRef}'. Example valid station IDs: ${sample.join(", ")}`
        );
      }

      const now = new Date();
      const toDate = query.to ? new Date(query.to) : now;
      const fromDate = query.from
        ? new Date(query.from)
        : new Date(toDate.getTime() - 7 * MS_PER_DAY);

      if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
        throw new ApiError(400, "INVALID_RANGE", "'from' and 'to' must be valid ISO-8601 dates");
      }
      if (fromDate.getTime() > toDate.getTime()) {
        throw new ApiError(400, "INVALID_RANGE", "'from' must be earlier than or equal to 'to'");
      }
      if (toDate.getTime() - fromDate.getTime() > MAX_HISTORY_DAYS * MS_PER_DAY) {
        throw new ApiError(
          400,
          "INVALID_RANGE",
          `History range cannot exceed ${MAX_HISTORY_DAYS} days`
        );
      }

      const hours = await store.queryHistory({
        stationId: found.id,
        from: fromDate.toISOString(),
        to: toDate.toISOString(),
      });

      return {
        station: found,
        hours: hours.map((h) => ({
          hour: h.hour,
          aqi: h.aqi,
          category: h.category,
          dominant: h.dominant,
          valid: h.aqi !== null && h.aqi !== undefined,
          pollutant_unit: "CPCB sub-index (0-500)",
          pollutants: {
            pm25: h.pm25,
            pm10: h.pm10,
            no2: h.no2,
            so2: h.so2,
            co: h.co,
            o3: h.o3,
            nh3: h.nh3,
          },
        })),
        filters: {
          station: found.id,
          from: fromDate.toISOString(),
          to: toDate.toISOString(),
        },
      };
    },

    async getCities(query = {}) {
      const state = query.state?.trim() || undefined;
      const q = query.q?.trim() || undefined;
      const limit = parseLimit(query.limit, 100, 1000);
      await assertValidFilters({ state });

      const rows = await store.queryCities({ state, q });
      return {
        items: rows.slice(0, limit),
        totalMatched: rows.length,
        filters: {
          ...(state ? { state } : {}),
          ...(q ? { q } : {}),
          limit,
        },
      };
    },
  };
}
