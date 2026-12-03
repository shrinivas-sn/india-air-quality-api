import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import snapshot from '../generated/snapshot.json';
import { AQI_CATEGORIES } from '../content/site';
import CustomSelect from '../components/CustomSelect';
import StatusBadge from '../components/StatusBadge';
import CodeSnippet from '../components/CodeSnippet';
import { useSiteOrigin } from '../lib/site';

export default function HomePage() {
  const origin = useSiteOrigin();
  const [city, setCity] = useState('Bengaluru');
  const [stateFilter, setStateFilter] = useState('');
  const [stations, setStations] = useState(
    snapshot.featured_stations.filter((s) => s.city === 'Bengaluru'),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);

  const cityOptions = snapshot.cities
    .filter((c) => !stateFilter || c.state === stateFilter)
    .map((c) => ({ value: c.city, label: `${c.city} (${c.state})` }));

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  async function runLookup(e) {
    e.preventDefault();
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (city) params.set('city', city);
    if (stateFilter) params.set('state', stateFilter);
    params.set('limit', '25');
    try {
      const res = await fetch(`/v1/aqi/latest?${params.toString()}`, { signal: ctrl.signal });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message || `HTTP ${res.status}`);
      } else {
        setStations(json.data);
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page-stack">
      <section className="hero card">
        <div className="hero-top">
          <span className="eyebrow">CPCB CAAQMS · Keyless REST /v1</span>
          <span className="eyebrow-mono">CORS * · 100 req / 15 min</span>
        </div>
        <h1>India Air Quality API</h1>
        <p className="hero-lead">
          Query {snapshot.meta.station_count} CPCB/SPCB continuous air quality stations across{' '}
          {snapshot.meta.city_count} Indian cities with computed National AQI, dominant pollutant,
          city roll-ups, and 180-day hourly history—without API keys.
        </p>

        <div className="metric-grid">
          <div className="metric-cell">
            <span className="metric-num">{snapshot.meta.station_count}</span>
            <span className="metric-label">CAAQMS Stations</span>
          </div>
          <div className="metric-cell">
            <span className="metric-num">{snapshot.meta.city_count}</span>
            <span className="metric-label">Cities Tracked</span>
          </div>
          <div className="metric-cell">
            <span className="metric-num">{snapshot.meta.state_count}</span>
            <span className="metric-label">States &amp; UTs</span>
          </div>
          <div className="metric-cell">
            <span className="metric-num">180d</span>
            <span className="metric-label">Hourly Retention</span>
          </div>
        </div>

        <div className="hero-actions">
          <Link to="/playground" className="btn-primary">
            Open Playground
          </Link>
          <Link to="/docs" className="btn-secondary">
            Read API Docs
          </Link>
        </div>
      </section>

      <section className="card">
        <div className="section-head">
          <h2>Quick Station AQI Lookup</h2>
          <p className="section-sub">
            Live query against <code>GET /v1/aqi/latest</code>. Pollutant values are CPCB sub-indices (0–500).
          </p>
        </div>

        <form className="lookup-form" onSubmit={runLookup}>
          <CustomSelect
            id="home-state"
            label="State / UT"
            value={stateFilter}
            onChange={(val) => {
              setStateFilter(val);
              setCity('');
            }}
            options={snapshot.states}
            placeholder="All states"
          />
          <CustomSelect
            id="home-city"
            label="City"
            value={city}
            onChange={setCity}
            options={cityOptions}
            placeholder="All cities"
          />
          <div className="lookup-submit">
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Fetching...' : 'Fetch Latest AQI'}
            </button>
          </div>
        </form>

        {error ? <p className="inline-error">{error}</p> : null}

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Station</th>
                <th>City</th>
                <th>NAQI</th>
                <th>Dominant</th>
                <th>PM2.5 / PM10</th>
              </tr>
            </thead>
            <tbody>
              {stations.slice(0, 12).map((s) => (
                <tr key={s.station_id || s.id}>
                  <td>{s.name}</td>
                  <td>{s.city}</td>
                  <td>
                    <StatusBadge category={s.category} aqi={s.aqi} />
                  </td>
                  <td className="mono">{s.dominant || '—'}</td>
                  <td className="mono">
                    {s.pollutants
                      ? `${s.pollutants.pm25 ?? 'NA'} / ${s.pollutants.pm10 ?? 'NA'}`
                      : `${s.pm25 ?? 'NA'} / ${s.pm10 ?? 'NA'}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="two-col">
        <div className="card">
          <h2>CPCB National AQI Scale</h2>
          <p className="section-sub">
            Stations require at least 3 valid pollutants including PM2.5 or PM10 for a valid aggregate AQI.
          </p>
          <ul className="scale-list">
            {AQI_CATEGORIES.map((band) => (
              <li key={band.name} className="scale-row">
                <StatusBadge category={band.name} />
                <span className="mono">{band.range}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="card">
          <h2>Quickstart Request</h2>
          <p className="section-sub">
            Fetch city roll-ups or station readings directly over HTTPS with zero authentication headers.
          </p>
          <CodeSnippet
            language="bash"
            code={`curl -s "${origin}/v1/aqi/latest?city=Delhi&limit=3"`}
          />
          <p className="section-sub">
            See <Link to="/guides/cpcb-naqi-subindex-aggregation">how CPCB sub-indices aggregate</Link> or browse{' '}
            <Link to="/status">coverage &amp; ingest schedule</Link>.
          </p>
        </div>
      </section>
    </div>
  );
}
