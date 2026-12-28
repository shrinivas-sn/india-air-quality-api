import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "../src/app.js";
import { createMemoryStore } from "../../ingest/store.js";
import { subIndex } from "../../ingest/naqi.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const snapshot = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "..", "data", "snapshot.json"), "utf8")
);

async function withServer(fn) {
  const store = createMemoryStore(snapshot.stations);
  const { app } = createApp({ store, fetchedAt: snapshot.fetchedAt, rateLimit: false });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("GET /health and GET / return 200 with CORS and source attribution", async () => {
  await withServer(async (baseUrl) => {
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get("access-control-allow-origin"), "*");
    assert.equal(healthRes.headers.get("cache-control"), "no-store");
    const healthJson = await healthRes.json();
    assert.equal(healthJson.success, true);
    assert.ok(healthJson.meta.source.includes("CPCB"));
    assert.ok(healthJson.meta.source_url.includes("data.gov.in"));
    assert.ok(healthJson.meta.aqi_basis);

    const rootRes = await fetch(`${baseUrl}/`, { headers: { Accept: "application/json" } });
    assert.equal(rootRes.status, 200);
    assert.equal(rootRes.headers.get("access-control-allow-origin"), "*");
    const rootJson = await rootRes.json();
    assert.equal(rootJson.success, true);
    assert.equal(rootJson.data.name, "India Air Quality API");
  });
});

test("GET /v1/stations returns directory and 404s with valid values on unknown state", async () => {
  await withServer(async (baseUrl) => {
    const okRes = await fetch(`${baseUrl}/v1/stations?state=Karnataka&limit=5`);
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get("access-control-allow-origin"), "*");
    const okJson = await okRes.json();
    assert.equal(okJson.success, true);
    assert.ok(Array.isArray(okJson.data) && okJson.data.length > 0 && okJson.data.length <= 5);
    assert.equal(okJson.meta.count, okJson.data.length);
    assert.ok(okJson.meta.latest_fetched_at);

    const badRes = await fetch(`${baseUrl}/v1/stations?state=Atlantis`);
    assert.equal(badRes.status, 404);
    const badJson = await badRes.json();
    assert.equal(badJson.success, false);
    assert.equal(badJson.error.code, "NOT_FOUND");
    assert.match(badJson.error.message, /Karnataka/);
  });
});

test("GET /v1/aqi/latest returns envelope and 404s unknown city or category", async () => {
  await withServer(async (baseUrl) => {
    const okRes = await fetch(`${baseUrl}/v1/aqi/latest?city=Bengaluru`);
    assert.equal(okRes.status, 200);
    const okJson = await okRes.json();
    assert.equal(okJson.success, true);
    assert.equal(okJson.data.length, 9);

    const badCity = await fetch(`${baseUrl}/v1/aqi/latest?city=Gotham`);
    assert.equal(badCity.status, 404);
    const badCityJson = await badCity.json();
    assert.equal(badCityJson.success, false);
    assert.match(badCityJson.error.message, /Bengaluru/);

    const badCat = await fetch(`${baseUrl}/v1/aqi/latest?category=Hazardous`);
    assert.equal(badCat.status, 404);
    const badCatJson = await badCat.json();
    assert.match(badCatJson.error.message, /Good, Satisfactory, Moderately polluted, Poor, Very poor, Severe/);
  });
});

test("GET /v1/aqi/history validates required station and 31-day cap", async () => {
  await withServer(async (baseUrl) => {
    const missingRes = await fetch(`${baseUrl}/v1/aqi/history`);
    assert.equal(missingRes.status, 400);
    const missingJson = await missingRes.json();
    assert.equal(missingJson.success, false);
    assert.equal(missingJson.error.code, "MISSING_PARAM");

    const stationId = snapshot.stations[0].id;
    const tooWideRes = await fetch(
      `${baseUrl}/v1/aqi/history?station=${encodeURIComponent(stationId)}&from=2026-10-01T00:00:00Z&to=2026-12-03T00:00:00Z`
    );
    assert.equal(tooWideRes.status, 400);
    const tooWideJson = await tooWideRes.json();
    assert.equal(tooWideJson.error.code, "INVALID_RANGE");

    const okRes = await fetch(
      `${baseUrl}/v1/aqi/history?station=${encodeURIComponent(stationId)}&from=2026-11-26T00:00:00Z&to=2026-12-03T23:00:00Z`
    );
    assert.equal(okRes.status, 200);
    const okJson = await okRes.json();
    assert.equal(okJson.success, true);
    assert.ok(okJson.data.length >= 1);
  });
});

test("Known truths: matches live CPCB airquality.cpcb.gov.in (03-12-2026 10:00 IST) and About_AQI.pdf", async () => {
  await withServer(async (baseUrl) => {
    const citiesRes = await fetch(`${baseUrl}/v1/cities?limit=500`);
    const citiesJson = await citiesRes.json();
    const byCity = new Map(citiesJson.data.map((c) => [`${c.state}|${c.city}`, c]));

    // 1-4: Exact city AQI averages verified on airquality.cpcb.gov.in at 03-12-2026 10:00 AM IST
    assert.equal(byCity.get("Delhi|Delhi")?.aqi_mean, 310);
    assert.equal(byCity.get("Karnataka|Bengaluru")?.aqi_mean, 76);
    assert.equal(byCity.get("Andhra Pradesh|Amaravati")?.aqi_mean, 72);
    assert.equal(byCity.get("Andhra Pradesh|Anantapur")?.aqi_mean, 72);

    // 5: Bapuji Nagar lacks PM2.5/PM10 so valid=false and Bengaluru uses 8 of 9 stations
    assert.equal(byCity.get("Karnataka|Bengaluru")?.valid_station_count, 8);
    const bapujiRes = await fetch(`${baseUrl}/v1/aqi/latest?city=Bengaluru`);
    const bapujiJson = await bapujiRes.json();
    const bapuji = bapujiJson.data.find((s) => s.name.includes("Bapuji Nagar"));
    assert.equal(bapuji?.valid, false);
    assert.equal(bapuji?.aqi, null);

    // 6: CPCB About_AQI.pdf worked example: PM2.5 45 ug/m3 -> sub-index 75
    assert.equal(subIndex("PM2.5", 45), 75);
  });
});
