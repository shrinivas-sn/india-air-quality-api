import React, { useEffect, useRef, useState } from 'react';
import snapshot from '../generated/snapshot.json';
import CodeSnippet from '../components/CodeSnippet';
import CustomSelect from '../components/CustomSelect';
import JsonViewer from '../components/JsonViewer';
import { useSiteOrigin } from '../lib/site';

const ENDPOINTS = [
  { value: '/v1/aqi/latest', label: 'GET /v1/aqi/latest' },
  { value: '/v1/cities', label: 'GET /v1/cities' },
  { value: '/v1/stations', label: 'GET /v1/stations' },
  { value: '/v1/aqi/history', label: 'GET /v1/aqi/history' },
  { value: '/health', label: 'GET /health' },
];

export default function PlaygroundPage() {
  const origin = useSiteOrigin();
  const [endpoint, setEndpoint] = useState('/v1/aqi/latest');
  const [stateVal, setStateVal] = useState('');
  const [cityVal, setCityVal] = useState('Bengaluru');
  const [stationVal, setStationVal] = useState(
    snapshot.featured_stations[0]?.id || 'karnataka-bengaluru-btm-layout-bengaluru-cpcb',
  );
  const [limitVal, setLimitVal] = useState('5');
  const [statusCode, setStatusCode] = useState(null);
  const [responseBody, setResponseBody] = useState(null);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  function buildPath() {
    if (endpoint === '/health') return '/health';
    const params = new URLSearchParams();
    if (endpoint === '/v1/aqi/history') {
      if (stationVal) params.set('station', stationVal);
    } else {
      if (stateVal) params.set('state', stateVal);
      if (cityVal && endpoint !== '/v1/cities') params.set('city', cityVal);
      if (limitVal) params.set('limit', limitVal);
    }
    const qs = params.toString();
    return qs ? `${endpoint}?${qs}` : endpoint;
  }

  const requestPath = buildPath();

  async function executeQuery(e) {
    e?.preventDefault();
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    try {
      const res = await fetch(requestPath, { signal: ctrl.signal });
      setStatusCode(res.status);
      const data = await res.json();
      setResponseBody(data);
    } catch (err) {
      if (err.name !== 'AbortError') {
        setStatusCode(null);
        setResponseBody({ success: false, error: { code: 'NETWORK_ERROR', message: err.message } });
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page-stack">
      <section className="card">
        <h1>Interactive API Playground</h1>
        <p className="hero-lead">
          Build and send live GET requests against the India Air Quality API. Responses include full CPCB attribution and sub-index payloads.
        </p>

        <form className="playground-form" onSubmit={executeQuery}>
          <CustomSelect
            id="pg-endpoint"
            label="Endpoint"
            value={endpoint}
            onChange={setEndpoint}
            options={ENDPOINTS}
            placeholder="Choose endpoint"
          />

          {endpoint === '/v1/aqi/history' ? (
            <label className="field-group" htmlFor="pg-station">
              <span className="field-label">Station ID or Exact Name (required)</span>
              <input
                id="pg-station"
                className="field-input"
                type="text"
                value={stationVal}
                onChange={(e) => setStationVal(e.target.value)}
                placeholder="e.g. karnataka-bengaluru-btm-layout-bengaluru-cpcb"
              />
            </label>
          ) : endpoint !== '/health' ? (
            <>
              <CustomSelect
                id="pg-state"
                label="State Filter"
                value={stateVal}
                onChange={setStateVal}
                options={snapshot.states}
                placeholder="Any state"
              />
              {endpoint !== '/v1/cities' ? (
                <label className="field-group" htmlFor="pg-city">
                  <span className="field-label">City Filter</span>
                  <input
                    id="pg-city"
                    className="field-input"
                    type="text"
                    value={cityVal}
                    onChange={(e) => setCityVal(e.target.value)}
                    placeholder="e.g. Bengaluru or Delhi"
                  />
                </label>
              ) : null}
              <label className="field-group" htmlFor="pg-limit">
                <span className="field-label">Limit</span>
                <input
                  id="pg-limit"
                  className="field-input"
                  type="number"
                  min="1"
                  max="1000"
                  value={limitVal}
                  onChange={(e) => setLimitVal(e.target.value)}
                />
              </label>
            </>
          ) : null}

          <div className="lookup-submit">
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Sending...' : 'Send Request'}
            </button>
          </div>
        </form>

        <CodeSnippet language="bash" code={`curl -s "${origin}${requestPath}"`} />

        {responseBody ? (
          <div className="response-panel">
            <div className="response-head">
              <strong>Response</strong>
              {statusCode ? <span className="mono">HTTP {statusCode}</span> : null}
            </div>
            <JsonViewer data={responseBody} />
          </div>
        ) : (
          <p className="section-sub">Click Send Request to inspect the live JSON envelope.</p>
        )}
      </section>
    </div>
  );
}
