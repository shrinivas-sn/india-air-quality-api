import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { categoryForAqi } from "./naqi.js";

const RETENTION_DAYS = 180;
const MS_PER_DAY = 86_400_000;

const SCHEMA_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "db",
  "schema.sql"
);

function sameReading(a, b) {
  return (
    a.aqi === b.aqi &&
    a.category === b.category &&
    a.dominant === b.dominant &&
    a.pm25 === b.pm25 &&
    a.pm10 === b.pm10 &&
    a.no2 === b.no2 &&
    a.so2 === b.so2 &&
    a.co === b.co &&
    a.o3 === b.o3 &&
    a.nh3 === b.nh3
  );
}

function buildCityRollups(latestRows) {
  const groups = new Map();
  for (const row of latestRows) {
    const key = `${row.state}|${row.city}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        city: row.city,
        state: row.state,
        station_count: 0,
        valid_station_count: 0,
        aqis: [],
        worst_station: null,
        worst_aqi: -1,
        hour: row.hour,
      };
      groups.set(key, g);
    }
    g.station_count += 1;
    if (row.hour && (!g.hour || row.hour > g.hour)) g.hour = row.hour;
    if (row.aqi !== null && row.aqi !== undefined) {
      g.valid_station_count += 1;
      g.aqis.push(row.aqi);
      if (row.aqi > g.worst_aqi) {
        g.worst_aqi = row.aqi;
        g.worst_station = { id: row.station_id, name: row.name, aqi: row.aqi, dominant: row.dominant };
      }
    }
  }

  return [...groups.values()]
    .map((g) => {
      const aqiMean = g.aqis.length
        ? Math.round(g.aqis.reduce((sum, v) => sum + v, 0) / g.aqis.length)
        : null;
      return {
        city: g.city,
        state: g.state,
        station_count: g.station_count,
        valid_station_count: g.valid_station_count,
        aqi_mean: aqiMean,
        aqi_worst: g.worst_aqi >= 0 ? g.worst_aqi : null,
        category: categoryForAqi(aqiMean),
        worst_station: g.worst_station,
        hour: g.hour,
      };
    })
    .sort((a, b) => a.state.localeCompare(b.state) || a.city.localeCompare(b.city));
}

/** In-memory adapter matching the Postgres schema and query contract. */
export function createMemoryStore(initialStations = []) {
  const stationsMap = new Map();
  const hoursMap = new Map(); // `${station_id}::${hour}` -> row

  function seed(items) {
    for (const s of items) {
      stationsMap.set(s.id, {
        id: s.id,
        name: s.name,
        city: s.city,
        state: s.state,
        lat: s.lat ?? null,
        lon: s.lon ?? null,
      });
      if (s.hour) {
        const key = `${s.id}::${s.hour}`;
        hoursMap.set(key, {
          station_id: s.id,
          hour: s.hour,
          aqi: s.aqi ?? null,
          category: s.category ?? null,
          dominant: s.dominant ?? null,
          pm25: s.pm25 ?? null,
          pm10: s.pm10 ?? null,
          no2: s.no2 ?? null,
          so2: s.so2 ?? null,
          co: s.co ?? null,
          o3: s.o3 ?? null,
          nh3: s.nh3 ?? null,
        });
      }
    }
  }

  if (initialStations.length) seed(initialStations);

  return {
    mode: "memory",
    async ensureSchema() {},
    async upsertStationsAndHours(stations, { now = new Date() } = {}) {
      let hoursUpserted = 0;
      for (const s of stations) {
        stationsMap.set(s.id, {
          id: s.id,
          name: s.name,
          city: s.city,
          state: s.state,
          lat: s.lat ?? null,
          lon: s.lon ?? null,
        });
        if (!s.hour) continue;
        const key = `${s.id}::${s.hour}`;
        const nextRow = {
          station_id: s.id,
          hour: s.hour,
          aqi: s.aqi ?? null,
          category: s.category ?? null,
          dominant: s.dominant ?? null,
          pm25: s.pm25 ?? null,
          pm10: s.pm10 ?? null,
          no2: s.no2 ?? null,
          so2: s.so2 ?? null,
          co: s.co ?? null,
          o3: s.o3 ?? null,
          nh3: s.nh3 ?? null,
        };
        const prev = hoursMap.get(key);
        if (!prev || !sameReading(prev, nextRow)) {
          hoursMap.set(key, nextRow);
          hoursUpserted += 1;
        }
      }

      const cutoff = now.getTime() - RETENTION_DAYS * MS_PER_DAY;
      let deletedOld = 0;
      for (const [key, row] of hoursMap.entries()) {
        if (new Date(row.hour).getTime() < cutoff) {
          hoursMap.delete(key);
          deletedOld += 1;
        }
      }
      return { stations: stations.length, hoursUpserted, deletedOld };
    },
    counts() {
      return { stations: stationsMap.size, stationHours: hoursMap.size };
    },
    dumpHours() {
      return [...hoursMap.values()];
    },
    async listStatesAndCities() {
      const states = new Set();
      const cities = new Set();
      for (const s of stationsMap.values()) {
        states.add(s.state);
        cities.add(s.city);
      }
      return {
        states: [...states].sort(),
        cities: [...cities].sort(),
      };
    },
    async queryStations({ state, city, q } = {}) {
      const qLow = q ? q.toLowerCase() : null;
      return [...stationsMap.values()]
        .filter((s) => (!state || s.state.toLowerCase() === state.toLowerCase()))
        .filter((s) => (!city || s.city.toLowerCase() === city.toLowerCase()))
        .filter((s) => (!qLow || s.name.toLowerCase().includes(qLow) || s.city.toLowerCase().includes(qLow)))
        .sort((a, b) => a.state.localeCompare(b.state) || a.city.localeCompare(b.city) || a.name.localeCompare(b.name));
    },
    async queryLatestAqi({ station, state, city, category } = {}) {
      const latestByStation = new Map();
      for (const row of hoursMap.values()) {
        const cur = latestByStation.get(row.station_id);
        if (!cur || row.hour > cur.hour) latestByStation.set(row.station_id, row);
      }
      const out = [];
      for (const s of stationsMap.values()) {
        const h = latestByStation.get(s.id);
        if (!h) continue;
        if (state && s.state.toLowerCase() !== state.toLowerCase()) continue;
        if (city && s.city.toLowerCase() !== city.toLowerCase()) continue;
        if (station && s.id !== station && s.name.toLowerCase() !== station.toLowerCase()) continue;
        if (category && (!h.category || h.category.toLowerCase() !== category.toLowerCase())) continue;
        out.push({ ...s, ...h });
      }
      return out.sort((a, b) => a.state.localeCompare(b.state) || a.city.localeCompare(b.city) || a.name.localeCompare(b.name));
    },
    async findStation(stationRef) {
      const refLow = stationRef.toLowerCase();
      for (const s of stationsMap.values()) {
        if (s.id === stationRef || s.name.toLowerCase() === refLow) return s;
      }
      return null;
    },
    async queryHistory({ stationId, from, to }) {
      const fromMs = new Date(from).getTime();
      const toMs = new Date(to).getTime();
      return [...hoursMap.values()]
        .filter((h) => h.station_id === stationId)
        .filter((h) => {
          const t = new Date(h.hour).getTime();
          return t >= fromMs && t <= toMs;
        })
        .sort((a, b) => a.hour.localeCompare(b.hour));
    },
    async queryCities({ state, q } = {}) {
      const latest = await this.queryLatestAqi({ state });
      const rollups = buildCityRollups(latest);
      if (!q) return rollups;
      const qLow = q.toLowerCase();
      return rollups.filter((r) => r.city.toLowerCase().includes(qLow));
    },
    async getMeta() {
      let latestHour = null;
      for (const h of hoursMap.values()) {
        if (!latestHour || h.hour > latestHour) latestHour = h.hour;
      }
      return { stationCount: stationsMap.size, latestHour };
    },
  };
}

/** Postgres store backed by pg Pool against db/schema.sql. */
export function createPostgresStore(pool) {
  return {
    mode: "postgres",
    async ensureSchema() {
      const sql = fs.readFileSync(SCHEMA_PATH, "utf8");
      await pool.query(sql);
    },
    async upsertStationsAndHours(stations, { now = new Date() } = {}) {
      const client = await pool.connect();
      let hoursUpserted = 0;
      let deletedOld = 0;
      try {
        await client.query("BEGIN");
        for (const s of stations) {
          await client.query(
            `INSERT INTO stations (id, name, city, state, lat, lon)
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (id) DO UPDATE SET
               name = EXCLUDED.name,
               city = EXCLUDED.city,
               state = EXCLUDED.state,
               lat = EXCLUDED.lat,
               lon = EXCLUDED.lon`,
            [s.id, s.name, s.city, s.state, s.lat ?? null, s.lon ?? null]
          );
          if (s.hour) {
            const res = await client.query(
              `INSERT INTO station_hours
                (station_id, hour, aqi, category, dominant, pm25, pm10, no2, so2, co, o3, nh3)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
               ON CONFLICT (station_id, hour) DO UPDATE SET
                 aqi = EXCLUDED.aqi,
                 category = EXCLUDED.category,
                 dominant = EXCLUDED.dominant,
                 pm25 = EXCLUDED.pm25,
                 pm10 = EXCLUDED.pm10,
                 no2 = EXCLUDED.no2,
                 so2 = EXCLUDED.so2,
                 co = EXCLUDED.co,
                 o3 = EXCLUDED.o3,
                 nh3 = EXCLUDED.nh3
               WHERE (
                 station_hours.aqi, station_hours.category, station_hours.dominant,
                 station_hours.pm25, station_hours.pm10, station_hours.no2,
                 station_hours.so2, station_hours.co, station_hours.o3, station_hours.nh3
               ) IS DISTINCT FROM (
                 EXCLUDED.aqi, EXCLUDED.category, EXCLUDED.dominant,
                 EXCLUDED.pm25, EXCLUDED.pm10, EXCLUDED.no2,
                 EXCLUDED.so2, EXCLUDED.co, EXCLUDED.o3, EXCLUDED.nh3
               )`,
              [
                s.id, s.hour, s.aqi ?? null, s.category ?? null, s.dominant ?? null,
                s.pm25 ?? null, s.pm10 ?? null, s.no2 ?? null, s.so2 ?? null,
                s.co ?? null, s.o3 ?? null, s.nh3 ?? null,
              ]
            );
            hoursUpserted += res.rowCount || 0;
          }
        }
        const cutoffIso = new Date(now.getTime() - RETENTION_DAYS * MS_PER_DAY).toISOString();
        const delRes = await client.query(`DELETE FROM station_hours WHERE hour < $1`, [cutoffIso]);
        deletedOld = delRes.rowCount || 0;
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
      return { stations: stations.length, hoursUpserted, deletedOld };
    },
    async listStatesAndCities() {
      const { rows: stRows } = await pool.query(`SELECT DISTINCT state FROM stations ORDER BY state`);
      const { rows: cRows } = await pool.query(`SELECT DISTINCT city FROM stations ORDER BY city`);
      return {
        states: stRows.map((r) => r.state),
        cities: cRows.map((r) => r.city),
      };
    },
    async queryStations({ state, city, q } = {}) {
      const clauses = [];
      const params = [];
      if (state) {
        params.push(state);
        clauses.push(`LOWER(state) = LOWER($${params.length})`);
      }
      if (city) {
        params.push(city);
        clauses.push(`LOWER(city) = LOWER($${params.length})`);
      }
      if (q) {
        params.push(`%${q}%`);
        clauses.push(`(name ILIKE $${params.length} OR city ILIKE $${params.length})`);
      }
      const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
      const { rows } = await pool.query(
        `SELECT id, name, city, state, lat, lon FROM stations ${where} ORDER BY state, city, name`,
        params
      );
      return rows;
    },
    async queryLatestAqi({ station, state, city, category } = {}) {
      const clauses = [];
      const params = [];
      if (state) {
        params.push(state);
        clauses.push(`LOWER(s.state) = LOWER($${params.length})`);
      }
      if (city) {
        params.push(city);
        clauses.push(`LOWER(s.city) = LOWER($${params.length})`);
      }
      if (station) {
        params.push(station);
        clauses.push(`(s.id = $${params.length} OR LOWER(s.name) = LOWER($${params.length}))`);
      }
      if (category) {
        params.push(category);
        clauses.push(`LOWER(h.category) = LOWER($${params.length})`);
      }
      const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
      const { rows } = await pool.query(
        `SELECT s.id, s.name, s.city, s.state, s.lat, s.lon,
                h.station_id, h.hour, h.aqi, h.category, h.dominant,
                h.pm25, h.pm10, h.no2, h.so2, h.co, h.o3, h.nh3
         FROM stations s
         JOIN LATERAL (
           SELECT * FROM station_hours sh
           WHERE sh.station_id = s.id
           ORDER BY sh.hour DESC
           LIMIT 1
         ) h ON true
         ${where}
         ORDER BY s.state, s.city, s.name`,
        params
      );
      return rows.map((r) => ({ ...r, hour: r.hour instanceof Date ? r.hour.toISOString() : r.hour }));
    },
    async findStation(stationRef) {
      const { rows } = await pool.query(
        `SELECT id, name, city, state, lat, lon FROM stations WHERE id = $1 OR LOWER(name) = LOWER($1) LIMIT 1`,
        [stationRef]
      );
      return rows[0] || null;
    },
    async queryHistory({ stationId, from, to }) {
      const { rows } = await pool.query(
        `SELECT station_id, hour, aqi, category, dominant, pm25, pm10, no2, so2, co, o3, nh3
         FROM station_hours
         WHERE station_id = $1 AND hour >= $2 AND hour <= $3
         ORDER BY hour ASC`,
        [stationId, from, to]
      );
      return rows.map((r) => ({ ...r, hour: r.hour instanceof Date ? r.hour.toISOString() : r.hour }));
    },
    async queryCities({ state, q } = {}) {
      const latest = await this.queryLatestAqi({ state });
      const rollups = buildCityRollups(latest);
      if (!q) return rollups;
      const qLow = q.toLowerCase();
      return rollups.filter((r) => r.city.toLowerCase().includes(qLow));
    },
    async getMeta() {
      const { rows: [c] } = await pool.query(`SELECT COUNT(*)::int AS cnt FROM stations`);
      const { rows: [h] } = await pool.query(`SELECT MAX(hour) AS latest FROM station_hours`);
      return {
        stationCount: c?.cnt || 0,
        latestHour: h?.latest instanceof Date ? h.latest.toISOString() : (h?.latest || null),
      };
    },
  };
}
