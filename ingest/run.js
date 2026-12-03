import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { fetchAllFeedRows, normaliseFeedRows } from "./fetch.js";
import { createPostgresStore } from "./store.js";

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

export async function runIngest({
  databaseUrl = process.env.DATABASE_URL,
  apiKey = process.env.DATA_GOV_API_KEY,
  relayUrl = process.env.DATA_GOV_RELAY_URL,
} = {}) {
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required for ingest/run.js");
  }
  const { rows } = await fetchAllFeedRows({ apiKey, relayUrl });
  const stations = normaliseFeedRows(rows);

  const pool = new pg.Pool({
    connectionString: databaseUrl,
    ssl: databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1")
      ? false
      : { rejectUnauthorized: false },
  });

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
  await runIngest();
}
