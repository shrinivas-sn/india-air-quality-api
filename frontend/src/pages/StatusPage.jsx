import React, { useState } from 'react';
import snapshot from '../generated/snapshot.json';
import { DISPLAY_UPDATED } from '../content/site';
import JsonViewer from '../components/JsonViewer';

export default function StatusPage() {
  const [health, setHealth] = useState(null);
  const [checking, setChecking] = useState(false);

  async function runHealthCheck() {
    setChecking(true);
    try {
      const res = await fetch('/health');
      const data = await res.json();
      setHealth({ status: res.status, payload: data });
    } catch (err) {
      setHealth({ status: 'error', payload: { message: err.message } });
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="page-stack">
      <section className="card">
        <h1>Service Status &amp; Coverage</h1>
        <p className="hero-lead">
          Hourly ingestion runs via GitHub Actions at minute <code>:23</code> UTC, retaining 180 days of station-hour rows in Postgres.
        </p>
        <p className="about-updated">{`Last updated: ${DISPLAY_UPDATED}`}</p>

        <div className="metric-grid">
          <div className="metric-cell">
            <span className="metric-num">{snapshot.meta.station_count}</span>
            <span className="metric-label">Total Stations</span>
          </div>
          <div className="metric-cell">
            <span className="metric-num">{snapshot.meta.valid_station_count}</span>
            <span className="metric-label">Valid NAQI Stations</span>
          </div>
          <div className="metric-cell">
            <span className="metric-num">{snapshot.meta.city_count}</span>
            <span className="metric-label">Cities</span>
          </div>
          <div className="metric-cell">
            <span className="metric-num">23 * * * *</span>
            <span className="metric-label">Hourly Cron (UTC)</span>
          </div>
        </div>

        <div className="status-actions">
          <button type="button" className="btn-primary" onClick={runHealthCheck} disabled={checking}>
            {checking ? 'Checking /health...' : 'Check Live /health'}
          </button>
          <span className="mono">{`Latest snapshot hour: ${snapshot.meta.latest_hour}`}</span>
        </div>

        {health ? (
          <div className="response-panel">
            <div className="response-head">
              <strong>Live /health response</strong>
              <span className="mono">{`HTTP ${health.status}`}</span>
            </div>
            <JsonViewer data={health.payload} />
          </div>
        ) : null}
      </section>
    </div>
  );
}
