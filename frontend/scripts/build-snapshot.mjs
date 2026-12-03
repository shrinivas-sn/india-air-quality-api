import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMemoryStore } from '../../ingest/store.js';

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(frontendDir, '..');
const rawSnapshotPath = path.join(repoRoot, 'data', 'snapshot.json');
const outDir = path.join(frontendDir, 'src', 'generated');

const rawSnapshot = JSON.parse(fs.readFileSync(rawSnapshotPath, 'utf8'));
const store = createMemoryStore(rawSnapshot.stations || []);
const cities = await store.queryCities();
const { states } = await store.listStatesAndCities();
const validStations = rawSnapshot.stations.filter((s) => s.valid);

const topCities = [...cities]
  .filter((c) => c.aqi_mean !== null)
  .sort((a, b) => b.aqi_mean - a.aqi_mean)
  .slice(0, 8);

const cleanestCities = [...cities]
  .filter((c) => c.aqi_mean !== null)
  .sort((a, b) => a.aqi_mean - b.aqi_mean)
  .slice(0, 6);

const featuredStations = ['Delhi', 'Bengaluru', 'Mumbai', 'Chennai', 'Amaravati']
  .map((city) => rawSnapshot.stations.find((s) => s.city === city && s.valid))
  .filter(Boolean);

const snapshot = {
  meta: {
    latest_fetched_at: rawSnapshot.fetchedAt,
    latest_hour: validStations[0]?.hour || rawSnapshot.stations[0]?.hour || null,
    station_count: rawSnapshot.stations.length,
    valid_station_count: validStations.length,
    city_count: cities.length,
    state_count: states.length,
    source_updated_date: rawSnapshot.sourceUpdatedDate || null,
  },
  states,
  cities: cities.map((c) => ({ city: c.city, state: c.state, aqi_mean: c.aqi_mean, aqi_worst: c.aqi_worst, category: c.category })),
  top_cities: topCities,
  cleanest_cities: cleanestCities,
  featured_stations: featuredStations,
};

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'snapshot.json'), `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
console.log(
  `[snapshot] Wrote ${snapshot.meta.station_count} stations, ${snapshot.meta.city_count} cities, ${snapshot.meta.state_count} states`,
);
