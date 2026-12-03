import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const snap = JSON.parse(fs.readFileSync(path.join(frontendDir, 'src', 'generated', 'snapshot.json'), 'utf8'));
const publicDir = path.join(frontendDir, 'public');
const outPng = path.join(publicDir, 'og-image.png');
const tempHtml = path.join(publicDir, '.og-image-render.html');

const chromeCandidates = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];

const browser = chromeCandidates.find((p) => fs.existsSync(p));
if (!browser) {
  throw new Error(`No headless Chrome/Edge binary found in: ${chromeCandidates.join(', ')}`);
}

const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body {
        width: 1200px;
        height: 630px;
        overflow: hidden;
        background: #F5F7F8;
        color: #14212B;
        font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      }
      .frame {
        width: 1200px;
        height: 630px;
        padding: 48px 58px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        background: linear-gradient(180deg, #F8FAFB 0%, #E9EEF1 100%);
        border: 2px solid #C8D4DC;
      }
      .top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        border-bottom: 1px solid #C8D4DC;
        padding-bottom: 18px;
      }
      .brand {
        font-size: 22px;
        font-weight: 700;
        color: #14212B;
      }
      .pill {
        font-family: Consolas, monospace;
        font-size: 15px;
        color: #FFFFFF;
        background: #146C43;
        padding: 6px 14px;
        border-radius: 6px;
      }
      .title {
        font-size: 50px;
        line-height: 1.12;
        font-weight: 700;
        margin-bottom: 16px;
      }
      .sub {
        font-size: 22px;
        line-height: 1.4;
        color: #435563;
        max-width: 960px;
      }
      .stats {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 16px;
      }
      .card {
        background: #FFFFFF;
        border: 1px solid #C8D4DC;
        border-radius: 8px;
        padding: 18px 20px;
      }
      .num {
        font-family: Consolas, monospace;
        font-size: 32px;
        font-weight: 700;
        color: #14212B;
      }
      .lbl {
        margin-top: 4px;
        font-size: 14px;
        color: #435563;
      }
      .foot {
        font-family: Consolas, monospace;
        font-size: 14px;
        color: #435563;
        display: flex;
        justify-content: space-between;
      }
    </style>
  </head>
  <body>
    <div class="frame">
      <div class="top">
        <div class="brand">INDIA AIR QUALITY API</div>
        <div class="pill">KEYLESS REST /v1 • CORS *</div>
      </div>
      <div>
        <div class="title">CPCB Stations, National AQI &amp; History</div>
        <div class="sub">Keyless hourly readings, dominant pollutants, city roll-ups, and 180-day station history across India.</div>
      </div>
      <div class="stats">
        <div class="card"><div class="num">${snap.meta.station_count}</div><div class="lbl">CAAQMS Stations</div></div>
        <div class="card"><div class="num">${snap.meta.city_count}</div><div class="lbl">Cities Tracked</div></div>
        <div class="card"><div class="num">${snap.meta.state_count}</div><div class="lbl">States &amp; UTs</div></div>
        <div class="card"><div class="num">180d</div><div class="lbl">Hourly Retention</div></div>
      </div>
      <div class="foot">
        <span>Source: CPCB / data.gov.in (GODL)</span>
        <span>GET /v1/aqi/latest · /v1/cities</span>
      </div>
    </div>
  </body>
</html>`;

fs.mkdirSync(publicDir, { recursive: true });
fs.writeFileSync(tempHtml, html);
try {
  execFileSync(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--window-size=1200,630',
      `--screenshot=${outPng}`,
      `file://${tempHtml.replace(/\\/g, '/')}`,
    ],
    { stdio: 'pipe' },
  );
  console.log(`[og-image] Generated ${outPng}`);
} finally {
  fs.rmSync(tempHtml, { force: true });
}
