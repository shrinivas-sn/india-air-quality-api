import React from 'react';
import CodeSnippet from '../components/CodeSnippet';
import { useSiteOrigin } from '../lib/site';

export default function DocsPage() {
  const origin = useSiteOrigin();

  return (
    <div className="page-stack">
      <section className="card">
        <h1>API Documentation</h1>
        <p className="hero-lead">
          All endpoints are mounted under <code>/v1</code>, require no API key, enable <code>Access-Control-Allow-Origin: *</code>, and enforce 100 requests per 15 minutes per IP.
        </p>
        <p className="section-sub">
          Machine-readable files: <a href="/openapi.json">openapi.json</a> · <a href="/llms.txt">llms.txt</a> · <a href="/llms-full.txt">llms-full.txt</a>
        </p>
      </section>

      <section className="card">
        <h2>Endpoints</h2>

        <article className="doc-endpoint">
          <h3>
            <code>GET /v1/stations</code>
          </h3>
          <p>Returns the CPCB/SPCB monitoring station directory with deterministic station IDs and coordinates.</p>
          <p className="mono">Query: state, city, q, limit (default 100, max 1000)</p>
          <CodeSnippet language="bash" code={`curl -s "${origin}/v1/stations?state=Karnataka&limit=5"`} />
        </article>

        <article className="doc-endpoint">
          <h3>
            <code>GET /v1/aqi/latest</code>
          </h3>
          <p>
            Returns the latest hourly snapshot per station with computed National AQI, dominant pollutant, category, and per-pollutant CPCB sub-indices (0–500).
          </p>
          <p className="mono">Query: station, city, state, category, limit</p>
          <CodeSnippet language="bash" code={`curl -s "${origin}/v1/aqi/latest?city=Bengaluru"`} />
        </article>

        <article className="doc-endpoint">
          <h3>
            <code>GET /v1/aqi/history</code>
          </h3>
          <p>
            Returns hourly station snapshots in chronological order. <code>station</code> (ID or exact name) is required; <code>from</code> and <code>to</code> default to 7 days and are capped at 31 days.
          </p>
          <p className="mono">Query: station (required), from (ISO-8601), to (ISO-8601)</p>
          <CodeSnippet
            language="bash"
            code={`curl -s "${origin}/v1/aqi/history?station=karnataka-bengaluru-btm-layout-bengaluru-cpcb"`}
          />
        </article>

        <article className="doc-endpoint">
          <h3>
            <code>GET /v1/cities</code>
          </h3>
          <p>Returns city-level roll-ups (mean and worst valid station AQI) across all active cities.</p>
          <p className="mono">Query: state, q, limit</p>
          <CodeSnippet language="bash" code={`curl -s "${origin}/v1/cities?state=Karnataka"`} />
        </article>

        <article className="doc-endpoint">
          <h3>
            <code>GET /health</code>
          </h3>
          <p>Returns 200 JSON with station count, latest hourly timestamp, and storage mode (<code>Cache-Control: no-store</code>).</p>
          <CodeSnippet language="bash" code={`curl -s "${origin}/health"`} />
        </article>
      </section>

      <section className="card">
        <h2>Envelopes &amp; Error Codes</h2>
        <p>
          Successful responses wrap payloads in <code>{`{ "success": true, "data": ..., "meta": { ... } }`}</code> with <code>source</code>, <code>source_url</code>, <code>latest_fetched_at</code>, and <code>aqi_basis</code>.
        </p>
        <p>
          Errors return <code>{`{ "success": false, "error": { "code": "...", "message": "..." } }`}</code>:
        </p>
        <ul>
          <li><code>400 MISSING_PARAM</code> — required <code>station</code> omitted on <code>/v1/aqi/history</code>.</li>
          <li><code>400 INVALID_RANGE</code> — invalid dates or <code>from..to</code> span exceeding 31 days.</li>
          <li><code>400 INVALID_PARAM</code> — non-integer or out-of-bounds <code>limit</code>.</li>
          <li><code>404 NOT_FOUND</code> — unknown <code>state</code>, <code>city</code>, <code>station</code>, or <code>category</code>, listing valid values.</li>
          <li><code>429 RATE_LIMITED</code> — exceeded 100 requests per 15 minutes per IP.</li>
        </ul>
      </section>
    </div>
  );
}
