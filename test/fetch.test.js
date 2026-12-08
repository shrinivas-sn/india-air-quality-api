import test from "node:test";
import assert from "node:assert/strict";
import { fetchAllFeedRows } from "../ingest/fetch.js";
import relay from "../api/data-gov.js";

const feed = (n) => Array.from({ length: n }, (_, i) => ({ station: `S${i}`, pollutant_id: "PM10" }));

function fakeFeed(rows, total = rows.length) {
  const calls = [];
  const fetchImpl = async (url) => {
    const q = new URL(url).searchParams;
    const offset = Number(q.get("offset"));
    const limit = Number(q.get("limit"));
    calls.push({ offset, limit });
    return { ok: true, status: 200, json: async () => ({ total, records: rows.slice(offset, offset + limit) }) };
  };
  return { calls, fetchImpl };
}

test("the whole feed comes in one request, because data.gov.in reorders rows between requests", async () => {
  for (const relayUrl of ["", "https://relay.example/api/data-gov"]) {
    const { calls, fetchImpl } = fakeFeed(feed(3969));
    const { rows } = await fetchAllFeedRows({ apiKey: "k", relayUrl, relaySecret: "s", fetchImpl });
    assert.equal(rows.length, 3969);
    assert.equal(calls.length, 1, `expected one request, got ${calls.length}`);
  }
});

test("an answer with fewer rows than data.gov.in's total is refused, not stored with gaps", async () => {
  const { fetchImpl } = fakeFeed(feed(900), 3969);
  await assert.rejects(
    fetchAllFeedRows({ apiKey: "k", relayUrl: "", fetchImpl }),
    /incomplete.*900 of 3969/i
  );
});

test("the relay passes on the limit the job asks for, and refuses more than 10000", async () => {
  const realFetch = globalThis.fetch;
  const realSecret = process.env.INGEST_RELAY_SECRET;
  process.env.INGEST_RELAY_SECRET = "s";
  const upstream = [];
  globalThis.fetch = async (url) => {
    upstream.push(new URL(url).searchParams.get("limit"));
    return { ok: true, status: 200, json: async () => ({ total: 0, records: [] }) };
  };
  const call = async (limit) => {
    let code;
    const res = { setHeader() {}, status(c) { code = c; return this; }, json() { return this; } };
    await relay({
      method: "GET",
      query: { resource: "3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69", offset: "0", limit },
      headers: { authorization: "Bearer s", "x-data-gov-api-key": "k" },
    }, res);
    return code;
  };
  try {
    assert.equal(await call("10000"), 200);
    assert.equal(await call("10001"), 400);
    assert.deepEqual(upstream, ["10000"]);
  } finally {
    globalThis.fetch = realFetch;
    if (realSecret === undefined) delete process.env.INGEST_RELAY_SECRET;
    else process.env.INGEST_RELAY_SECRET = realSecret;
  }
});
