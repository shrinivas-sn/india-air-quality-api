import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normaliseFeedRows, parseIstHour } from "../ingest/fetch.js";
import { createMemoryStore } from "../ingest/store.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtureRows = JSON.parse(
  fs.readFileSync(path.join(__dirname, "fixtures", "feed-sample.json"), "utf8")
);

test("parseIstHour converts IST DD-MM-YYYY HH:MM:SS to top-of-hour UTC ISO", () => {
  assert.equal(parseIstHour("03-12-2026 10:15:30"), "2026-12-03T04:30:00.000Z");
  assert.equal(parseIstHour("03-12-2026 10:00:00"), "2026-12-03T04:30:00.000Z");
  assert.equal(parseIstHour("bad-date"), null);
});

test("upsertStationsAndHours is idempotent on (station_id, hour)", async () => {
  const store = createMemoryStore();
  const stations = normaliseFeedRows(fixtureRows);
  const now = new Date("2026-12-03T05:30:00.000Z");

  const first = await store.upsertStationsAndHours(stations, { now });
  assert.equal(first.stations, stations.length);
  assert.ok(first.hoursUpserted > 0);
  const countAfterFirst = store.counts().stationHours;

  // Running exact same fixture a second time inserts 0 new hours
  const second = await store.upsertStationsAndHours(stations, { now });
  assert.equal(second.hoursUpserted, 0);
  assert.equal(store.counts().stationHours, countAfterFirst);
});

test("upsertStationsAndHours deletes station_hours rows older than 180 days", async () => {
  const store = createMemoryStore();
  const stations = normaliseFeedRows(fixtureRows);
  const oldTime = new Date("2026-06-04T04:30:00.000Z"); // 182 days before 2026-12-03
  const currentTime = new Date("2026-12-03T05:30:00.000Z");

  const oldStations = stations.slice(0, 2).map((s) => ({
    ...s,
    hour: oldTime.toISOString(),
  }));
  await store.upsertStationsAndHours(oldStations, { now: oldTime });
  assert.equal(store.counts().stationHours, 2);

  // Ingesting current hour prunes rows older than 180 days
  const res = await store.upsertStationsAndHours(stations, { now: currentTime });
  assert.equal(res.deletedOld, 2);
  const remainingHours = store.dumpHours();
  assert.ok(remainingHours.every((h) => new Date(h.hour).getTime() > oldTime.getTime()));
});
