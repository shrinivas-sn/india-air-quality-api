import crypto from "node:crypto";

const ALLOWED_RESOURCES = new Set([
  "3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69",
  "5c2f62fe-5afa-4119-a499-fec9d604d5bd",
]);

function constantTimeBearerMatch(authHeader, expectedSecret) {
  if (typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
    return false;
  }
  const provided = authHeader.slice("Bearer ".length).trim();
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expectedSecret, "utf8");
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

/**
 * Authenticated Mumbai (bom1) GET relay for allowed data.gov.in resources.
 * Avoids TCP blocks/timeouts seen from US GitHub-hosted runners.
 */
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "GET") {
    return res.status(405).json({
      success: false,
      error: { code: "METHOD_NOT_ALLOWED", message: "Only GET requests are allowed." },
    });
  }

  const relaySecret = (process.env.INGEST_RELAY_SECRET || "").trim();
  if (!relaySecret) {
    return res.status(503).json({
      success: false,
      error: { code: "RELAY_NOT_CONFIGURED", message: "Relay authentication is not configured." },
    });
  }

  if (!constantTimeBearerMatch(req.headers?.authorization, relaySecret)) {
    return res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Missing or invalid relay authorization." },
    });
  }

  const rawKey = req.headers?.["x-data-gov-api-key"] || req.headers?.["x-api-key"];
  const apiKey = typeof rawKey === "string" ? rawKey.trim() : "";
  if (!apiKey) {
    return res.status(400).json({
      success: false,
      error: { code: "MISSING_API_KEY", message: 'Header "x-data-gov-api-key" is required.' },
    });
  }

  const resource = typeof req.query?.resource === "string" ? req.query.resource.trim() : "";
  if (!ALLOWED_RESOURCES.has(resource)) {
    return res.status(400).json({
      success: false,
      error: { code: "INVALID_RESOURCE", message: "Unsupported or missing resource parameter." },
    });
  }

  const offsetRaw = req.query?.offset === undefined ? "0" : String(req.query.offset).trim();
  const limitRaw = req.query?.limit === undefined ? "1000" : String(req.query.limit).trim();
  if (!/^\d+$/.test(offsetRaw) || !/^\d+$/.test(limitRaw)) {
    return res.status(400).json({
      success: false,
      error: { code: "INVALID_PAGINATION", message: "offset and limit must be non-negative integers." },
    });
  }
  const limit = Number(limitRaw);
  if (limit < 1 || limit > 10000) {
    return res.status(400).json({
      success: false,
      error: { code: "INVALID_PAGINATION", message: "limit must be between 1 and 10000." },
    });
  }

  const upstreamUrl = new URL(`https://api.data.gov.in/resource/${resource}`);
  upstreamUrl.searchParams.set("api-key", apiKey);
  upstreamUrl.searchParams.set("format", "json");
  upstreamUrl.searchParams.set("offset", offsetRaw);
  upstreamUrl.searchParams.set("limit", String(limit));

  try {
    const upstreamRes = await fetch(upstreamUrl.toString(), {
      signal: AbortSignal.timeout(12000),
    });
    if (!upstreamRes.ok) {
      return res.status(502).json({
        success: false,
        error: { code: "UPSTREAM_ERROR", message: `Upstream responded with HTTP ${upstreamRes.status}.` },
      });
    }
    const payload = await upstreamRes.json();
    return res.status(200).json(payload);
  } catch (err) {
    const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError";
    return res.status(isTimeout ? 504 : 502).json({
      success: false,
      error: {
        code: isTimeout ? "UPSTREAM_TIMEOUT" : "UPSTREAM_FETCH_FAILED",
        message: isTimeout ? "Upstream request timed out." : "Failed to reach upstream dataset.",
      },
    });
  }
}
