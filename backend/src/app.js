import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import {
  AQI_BASIS,
  ApiError,
  SOURCE_NAME,
  SOURCE_URL,
  createAqiService,
} from "./aqi-service.js";

const NAME = "India Air Quality API";
const ENDPOINTS = [
  "GET /health",
  "GET /v1/stations[?state=&city=&q=&limit=]",
  "GET /v1/aqi/latest[?station=&city=&state=&category=&limit=]",
  "GET /v1/aqi/history?station=&from=&to=",
  "GET /v1/cities[?state=&q=&limit=]",
];

const distDir = fileURLToPath(new URL("../../frontend/dist", import.meta.url));
const PAGES = ["/", "/docs", "/playground", "/status", "/guides", "/about"];

export function createApp(options = {}) {
  const app = express();
  const service = options.service ?? createAqiService(options);

  app.set("trust proxy", options.trustProxy ?? 1);
  app.disable("x-powered-by");
  app.use(
    cors({
      origin: "*",
      methods: ["GET", "HEAD", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Accept"],
    })
  );

  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

  const limiter =
    options.rateLimit !== false
      ? rateLimit({
          windowMs: 15 * 60 * 1000,
          limit: options.rateLimitMax ?? 100,
          standardHeaders: false,
          legacyHeaders: false,
          handler: (req, res) =>
            res.set('Retry-After', String(Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000))).status(429).json({
              success: false,
              error: {
                code: "RATE_LIMITED",
                message:
                  "Too many requests. Limit is 100 requests per 15 minutes per IP address.",
              },
            }),
        })
      : (req, res, next) => next();

  const sendOk = async (res, data, extraMeta = {}) => {
    const meta = await service.getMeta();
    res.status(200).json({
      success: true,
      data,
      meta: {
        ...extraMeta,
        latest_fetched_at: meta.latestFetchedAt,
        source: SOURCE_NAME,
        source_url: SOURCE_URL,
        aqi_basis: AQI_BASIS,
      },
    });
  };

  const handleInfo = async (req, res, next) => {
    try {
      const meta = await service.getMeta();
      if (req.path === "/health") {
        res.setHeader("Cache-Control", "no-store");
      }
      await sendOk(res, {
        name: NAME,
        description:
          "Keyless REST API for Indian CPCB/SPCB CAAQMS stations, computed National AQI, city roll-ups, and hourly history.",
        stations: meta.stationCount,
        latest_hour: meta.latestHour,
        storage_mode: meta.storageMode,
        endpoints: ENDPOINTS,
        rate_limit: "100 requests per 15 minutes per IP address",
        status: "operational",
      });
    } catch (err) {
      next(err);
    }
  };

  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { index: false }));
    const sendPage = (file) => (req, res, next) =>
      req.accepts(["json", "html"]) === "html"
        ? res.sendFile(path.join(distDir, file))
        : next();
    for (const page of PAGES) {
      app.get(page, sendPage(page === "/" ? "index.html" : `${page.slice(1)}/index.html`));
    }
    app.get("/guides/:slug", (req, res, next) =>
      req.accepts(["json", "html"]) === "html" &&
      /^[a-z0-9-]+$/.test(req.params.slug) &&
      fs.existsSync(path.join(distDir, "guides", req.params.slug, "index.html"))
        ? res.sendFile(path.join(distDir, "guides", req.params.slug, "index.html"))
        : next()
    );
  }

  app.get("/", limiter, handleInfo);
  app.get("/health", limiter, handleInfo);

  const v1 = express.Router();
  v1.use(limiter);

  v1.get("/stations", async (req, res, next) => {
    try {
      const result = await service.getStations(req.query);
      await sendOk(res, result.items, {
        count: result.items.length,
        total_matched: result.totalMatched,
        ...result.filters,
      });
    } catch (err) {
      next(err);
    }
  });

  v1.get("/aqi/latest", async (req, res, next) => {
    try {
      const result = await service.getLatestAqi(req.query);
      await sendOk(res, result.items, {
        count: result.items.length,
        total_matched: result.totalMatched,
        ...result.filters,
      });
    } catch (err) {
      next(err);
    }
  });

  v1.get("/aqi/history", async (req, res, next) => {
    try {
      const result = await service.getHistory(req.query);
      await sendOk(
        res,
        result.hours,
        {
          count: result.hours.length,
          station_name: result.station.name,
          city: result.station.city,
          state: result.station.state,
          ...result.filters,
        }
      );
    } catch (err) {
      next(err);
    }
  });

  v1.get("/cities", async (req, res, next) => {
    try {
      const result = await service.getCities(req.query);
      await sendOk(res, result.items, {
        count: result.items.length,
        total_matched: result.totalMatched,
        ...result.filters,
      });
    } catch (err) {
      next(err);
    }
  });

  v1.use((req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: "NOT_FOUND",
        message: `Endpoint not found: ${req.method} /v1${req.path}`,
      },
    });
  });

  app.use("/v1", v1);

  app.use((err, req, res, _next) => {
    if (err instanceof ApiError) {
      res.status(err.status).json({
        success: false,
        error: { code: err.code, message: err.message },
      });
      return;
    }
    res.status(500).json({
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Unexpected server error while querying air quality data",
      },
    });
  });

  app.use((req, res) => {
    const notFoundPage = path.join(distDir, "404.html");
    if (req.accepts(["json", "html"]) === "html" && fs.existsSync(notFoundPage)) {
      res.status(404).sendFile(notFoundPage);
      return;
    }
    res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: `Route not found: ${req.path}` },
    });
  });

  return { app, service };
}
