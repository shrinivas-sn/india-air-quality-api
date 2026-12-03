import test from "node:test";
import assert from "node:assert/strict";
import { subIndex, categoryForAqi, stationAqi, normalisePollutantKey } from "../ingest/naqi.js";

test("normalisePollutantKey maps CPCB pollutant_id strings cleanly", () => {
  assert.equal(normalisePollutantKey("PM2.5"), "pm25");
  assert.equal(normalisePollutantKey("PM10"), "pm10");
  assert.equal(normalisePollutantKey("NO2"), "no2");
  assert.equal(normalisePollutantKey("SO2"), "so2");
  assert.equal(normalisePollutantKey("CO"), "co");
  assert.equal(normalisePollutantKey("OZONE"), "o3");
  assert.equal(normalisePollutantKey("O3"), "o3");
  assert.equal(normalisePollutantKey("NH3"), "nh3");
  assert.equal(normalisePollutantKey("UNKNOWN"), null);
});

test("subIndex lands on CPCB breakpoint edges for all 7 pollutants", () => {
  // PM2.5 edges + CPCB About_AQI.pdf worked example (45 -> 75)
  assert.equal(subIndex("PM2.5", 0), 0);
  assert.equal(subIndex("PM2.5", 30), 50);
  assert.equal(subIndex("PM2.5", 31), 51);
  assert.equal(subIndex("PM2.5", 45), 75);
  assert.equal(subIndex("PM2.5", 60), 100);
  assert.equal(subIndex("PM2.5", 90), 200);
  assert.equal(subIndex("PM2.5", 120), 300);
  assert.equal(subIndex("PM2.5", 250), 400);

  // PM10
  assert.equal(subIndex("PM10", 50), 50);
  assert.equal(subIndex("PM10", 100), 100);
  assert.equal(subIndex("PM10", 250), 200);
  assert.equal(subIndex("PM10", 350), 300);
  assert.equal(subIndex("PM10", 430), 400);

  // NO2
  assert.equal(subIndex("NO2", 40), 50);
  assert.equal(subIndex("NO2", 80), 100);
  assert.equal(subIndex("NO2", 180), 200);
  assert.equal(subIndex("NO2", 280), 300);
  assert.equal(subIndex("NO2", 400), 400);

  // SO2
  assert.equal(subIndex("SO2", 40), 50);
  assert.equal(subIndex("SO2", 80), 100);
  assert.equal(subIndex("SO2", 380), 200);
  assert.equal(subIndex("SO2", 800), 300);
  assert.equal(subIndex("SO2", 1600), 400);

  // CO (mg/m3)
  assert.equal(subIndex("CO", 1.0), 50);
  assert.equal(subIndex("CO", 2.0), 100);
  assert.equal(subIndex("CO", 10), 200);
  assert.equal(subIndex("CO", 17), 300);
  assert.equal(subIndex("CO", 34), 400);

  // OZONE
  assert.equal(subIndex("OZONE", 50), 50);
  assert.equal(subIndex("OZONE", 100), 100);
  assert.equal(subIndex("OZONE", 168), 200);
  assert.equal(subIndex("OZONE", 208), 300);
  assert.equal(subIndex("OZONE", 748), 400);

  // NH3
  assert.equal(subIndex("NH3", 200), 50);
  assert.equal(subIndex("NH3", 400), 100);
  assert.equal(subIndex("NH3", 800), 200);
  assert.equal(subIndex("NH3", 1200), 300);
  assert.equal(subIndex("NH3", 1800), 400);
});

test("subIndex ignores NA, null, and negative values", () => {
  assert.equal(subIndex("PM2.5", "NA"), null);
  assert.equal(subIndex("PM2.5", null), null);
  assert.equal(subIndex("PM2.5", undefined), null);
  assert.equal(subIndex("PM2.5", -1), null);
});

test("stationAqi enforces >=3 pollutants and PM2.5 or PM10, ignoring NA", () => {
  // Only PM2.5 and SO2 -> valid: false
  const twoOnly = stationAqi({ "PM2.5": 80, SO2: 12, NO2: "NA", CO: null });
  assert.equal(twoOnly.valid, false);
  assert.equal(twoOnly.aqi, null);
  assert.equal(twoOnly.category, null);
  assert.equal(twoOnly.dominant, null);

  // 5 gases without PM2.5 or PM10 -> valid: false (matches CPCB Bapuji Nagar rule)
  const noPm = stationAqi({ CO: 26, NH3: 2, SO2: 23, NO2: 27, OZONE: 32 });
  assert.equal(noPm.valid, false);
  assert.equal(noPm.aqi, null);

  // Valid CPCB sub-index readings (Secretariat, Amaravati 03-12-2026 10:00 IST)
  const amaravati = stationAqi({
    CO: 26,
    NH3: 4,
    PM10: 72,
    SO2: 2,
    "PM2.5": 30,
    NO2: 25,
    OZONE: 36,
  });
  assert.equal(amaravati.valid, true);
  assert.equal(amaravati.aqi, 72);
  assert.equal(amaravati.category, "Satisfactory");
  assert.equal(amaravati.dominant, "PM10");

  // Concentration mode computes sub-indices first
  const concMode = stationAqi(
    { "PM2.5": 45, NO2: 40, CO: 1.0 },
    { mode: "concentration" }
  );
  assert.equal(concMode.valid, true);
  assert.equal(concMode.aqi, 75);
  assert.equal(concMode.dominant, "PM2.5");
  assert.equal(concMode.category, "Satisfactory");
});

test("categoryForAqi maps all 6 CPCB NAQI categories", () => {
  assert.equal(categoryForAqi(25), "Good");
  assert.equal(categoryForAqi(72), "Satisfactory");
  assert.equal(categoryForAqi(150), "Moderately polluted");
  assert.equal(categoryForAqi(250), "Poor");
  assert.equal(categoryForAqi(350), "Very poor");
  assert.equal(categoryForAqi(450), "Severe");
  assert.equal(categoryForAqi(null), null);
});
