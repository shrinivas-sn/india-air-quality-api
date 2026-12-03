import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { createPgPoolConfig, loadLocalEnv } from "../backend/src/env.js";
import { fetchAllFeedRows, normaliseFeedRows } from "./fetch.js";
import { createPostgresStore } from "./store.js";

export async function runIngest({
  databaseUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
  apiKey = process.env.DATA_GOV_API_KEY,
  relayUrl = process.env.DATA_GOV_RELAY_URL,
  fromSnapshot = false,
} = {}) {
  if (!databaseUrl) {
    throw new Error("DATABASE_URL_UNPOOLED or DATABASE_URL is required for ingest/run.js");
  }
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  let stations;
  if (fromSnapshot) {
    const snap = JSON.parse(
      fs.readFileSync(path.join(repoRoot, "data", "snapshot.json"), "utf8")
    );
    stations = snap.stations;
  } else {
    const { rows } = await fetchAllFeedRows({ apiKey, relayUrl });
    stations = normaliseFeedRows(rows);
  }

  const pool = new pg.Pool(createPgPoolConfig(databaseUrl));

  try {
    const store = createPostgresStore(pool);
    await store.ensureSchema();
    const res = await store.upsertStationsAndHours(stations);
    console.log(
      `stations=${res.stations} hours_upserted=${res.hoursUpserted} deleted_old=${res.deletedOld}`
    );
    return res;
  } finally {
    await pool.end();
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  loadLocalEnv(repoRoot);
  await runIngest({ fromSnapshot: process.argv.includes("--from-snapshot") });
}
