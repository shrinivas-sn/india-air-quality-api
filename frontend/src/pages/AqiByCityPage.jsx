import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import snapshot from '../generated/snapshot.json';
import CustomSelect from '../components/CustomSelect';
import StatusBadge from '../components/StatusBadge';
import CodeSnippet from '../components/CodeSnippet';
import { useSiteOrigin } from '../lib/site';

export default function AqiByCityPage() {
  const origin = useSiteOrigin();
  const [stateFilter, setStateFilter] = useState('');
  const [citySearch, setCitySearch] = useState('');
  const [liveRows, setLiveRows] = useState(null);
  const [readingHour, setReadingHour] = useState(snapshot.meta.latest_hour || snapshot.meta.latest_fetched_at);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);

  useEffect(() => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setError(null);

    const params = new URLSearchParams({ limit: '500' });
    if (stateFilter) params.set('state', stateFilter);

    fetch(`/v1/cities?${params.toString()}`, { signal: ctrl.signal })
      .then((res) => res.json().then((body) => ({ ok: res.ok, body })))
      .then(({ ok, body }) => {
        if (!ok || !body.success || !Array.isArray(body.data)) {
          throw new Error(body.error?.message || 'Failed to load live hourly city readings');
        }
        setLiveRows(body.data);
        setReadingHour(body.meta?.latest_fetched_at || body.data[0]?.hour || snapshot.meta.latest_hour);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message);
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });

    return () => ctrl.abort();
  }, [stateFilter]);

  const baseRows = useMemo(() => {
    if (liveRows) return liveRows;
    return snapshot.cities.filter((c) => !stateFilter || c.state === stateFilter);
  }, [liveRows, stateFilter]);

  const visibleRows = useMemo(() => {
    const q = citySearch.trim().toLowerCase();
    if (!q) return baseRows;
    return baseRows.filter(
      (c) => c.city.toLowerCase().includes(q) || (c.state && c.state.toLowerCase().includes(q)),
    );
  }, [baseRows, citySearch]);

  const apiUrl = stateFilter
    ? `${origin}/v1/cities?state=${encodeURIComponent(stateFilter)}`
    : `${origin}/v1/cities`;

  return (
    <div className="page-stack">
      <section className="card">
        <div className="hero-top">
          <span className="eyebrow-mono">CPCB &amp; SPCB City Roll-ups</span>
        </div>
        <h1>AQI by city in India (hourly, from CPCB stations)</h1>
        <p className="hero-lead">
          Hourly National AQI across {snapshot.meta.city_count} Indian cities in {snapshot.meta.state_count} states and UTs,
          summarizing the mean and worst valid station reading per city.
        </p>

        <div className="metric-grid">
          <div className="metric-cell">
            <span className="metric-num">{visibleRows.length}</span>
            <span className="metric-label">{stateFilter ? `Cities in ${stateFilter}` : 'Cities Shown'}</span>
          </div>
          <div className="metric-cell">
            <span className="metric-num">{snapshot.meta.station_count}</span>
            <span className="metric-label">Stations Tracked</span>
          </div>
          <div className="metric-cell">
            <span className="metric-num">{readingHour ? readingHour.slice(11, 16) : 'Hourly'}</span>
            <span className="metric-label">Latest Hour (UTC)</span>
          </div>
          <div className="metric-cell">
            <span className="metric-num">1h</span>
            <span className="metric-label">Ingest Cadence</span>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="section-head">
          <h2>Filter Cities by State</h2>
          <p className="section-sub">
            Updated hourly from CPCB and state board CAAQMS feeds (not real-time streaming). Latest reading hour:{' '}
            <span className="mono">{readingHour || '—'}</span>.
          </p>
        </div>

        <form className="lookup-form" onSubmit={(e) => e.preventDefault()}>
          <CustomSelect
            id="city-aqi-state"
            label="State / UT"
            value={stateFilter}
            onChange={(val) => setStateFilter(val)}
            options={snapshot.states}
            placeholder="All states"
          />
          <label className="field-group" htmlFor="city-aqi-search">
            <span className="field-label">Search City</span>
            <input
              id="city-aqi-search"
              type="search"
              className="field-input"
              value={citySearch}
              onChange={(e) => setCitySearch(e.target.value)}
              placeholder="e.g. Bengaluru, Delhi, Pune"
            />
          </label>
          <div className="lookup-submit">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setStateFilter('');
                setCitySearch('');
              }}
            >
              Reset Filters
            </button>
          </div>
        </form>

        {loading ? <p className="mono">Loading hourly city readings from /v1/cities...</p> : null}
        {error ? (
          <p className="inline-error">
            Showing snapshot fallback rows ({error}).
          </p>
        ) : null}

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>City</th>
                <th>State / UT</th>
                <th>Mean AQI</th>
                <th>Worst AQI</th>
                <th>Category</th>
                <th>Reading Hour (UTC)</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((c) => (
                <tr key={`${c.state}-${c.city}`}>
                  <td>{c.city}</td>
                  <td>{c.state}</td>
                  <td className="mono">{c.aqi_mean ?? 'NA'}</td>
                  <td className="mono">{c.aqi_worst ?? 'NA'}</td>
                  <td>
                    <StatusBadge category={c.category} aqi={c.aqi_mean} />
                  </td>
                  <td className="mono">{c.hour || readingHour || '—'}</td>
                </tr>
              ))}
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={6}>No matching cities found for the selected filter.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Use this as an API</h2>
        <p>
          Fetch hourly city averages and worst-station AQI directly from <code>GET /v1/cities</code> without an API key.
        </p>
        <CodeSnippet language="bash" code={`curl -s "${apiUrl}"`} />
        <p>
          <Link to="/docs">Read /v1/cities API documentation</Link> or{' '}
          <Link to="/playground">test filters in the Playground</Link>.
        </p>
      </section>
    </div>
  );
}
