import React from 'react';
import { AQI_CATEGORIES } from '../content/site';

export default function StatusBadge({ category, aqi }) {
  const match = AQI_CATEGORIES.find(
    (c) => c.name.toLowerCase() === String(category || '').toLowerCase(),
  );
  if (!match) {
    return <span className="aqi-badge aqi-badge-muted">Insufficient data</span>;
  }
  return (
    <span
      className="aqi-badge"
      style={{ backgroundColor: match.color, color: '#FFFFFF' }}
    >
      {aqi !== undefined && aqi !== null ? `${aqi} · ${match.name}` : match.name}
    </span>
  );
}
