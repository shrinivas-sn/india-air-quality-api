import React from 'react';
import { Link } from 'react-router-dom';
import { GUIDES } from '../content/guidesData';

export default function GuidesIndexPage() {
  return (
    <div className="page-stack">
      <section className="card">
        <h1>Air Quality API Guides</h1>
        <p className="hero-lead">
          Implementation notes and live-response walkthroughs for CPCB National AQI aggregation, city roll-ups, and hourly history queries.
        </p>

        <div className="guide-list">
          {GUIDES.map((g) => (
            <article key={g.id} className="guide-card">
              <div className="guide-meta mono">
                <span>{g.date}</span>
                <span>{g.readTime}</span>
              </div>
              <h2>
                <Link to={`/guides/${g.id}`}>{g.title}</Link>
              </h2>
              <p>{g.summary}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
