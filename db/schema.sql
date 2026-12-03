CREATE TABLE IF NOT EXISTS stations (
  id text PRIMARY KEY,
  name text NOT NULL,
  city text NOT NULL,
  state text NOT NULL,
  lat double precision,
  lon double precision
);

CREATE TABLE IF NOT EXISTS station_hours (
  station_id text REFERENCES stations(id),
  hour timestamptz NOT NULL,
  aqi integer,
  category text,
  dominant text,
  pm25 real,
  pm10 real,
  no2 real,
  so2 real,
  co real,
  o3 real,
  nh3 real,
  PRIMARY KEY (station_id, hour)
);

CREATE INDEX IF NOT EXISTS station_hours_hour_idx ON station_hours (hour);
