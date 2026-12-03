import React from 'react';
import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="page-stack">
      <section className="card">
        <h1>Page not found</h1>
        <p className="hero-lead">
          The page you requested does not exist on the India Air Quality API portal.
        </p>
        <div className="hero-actions">
          <Link to="/" className="btn-primary">
            Go to Observatory
          </Link>
          <Link to="/docs" className="btn-secondary">
            Read API Docs
          </Link>
        </div>
      </section>
    </div>
  );
}
