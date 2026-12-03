import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist');
const identity = JSON.parse(
  fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'content', 'identity.json'), 'utf8'),
);

test('dist contains prerendered pages and 404.html with filled #root and noindex', () => {
  const expectedFiles = [
    'index.html',
    'docs/index.html',
    'playground/index.html',
    'guides/index.html',
    'status/index.html',
    'about/index.html',
    'guides/cpcb-naqi-subindex-aggregation/index.html',
    'guides/querying-city-rollups-and-station-history/index.html',
    'guides/filtering-stations-by-state-and-aqi-category/index.html',
    '404.html',
  ];

  for (const rel of expectedFiles) {
    const full = path.join(distDir, rel);
    assert.ok(fs.existsSync(full), `Missing prerendered file: ${rel}`);
    const html = fs.readFileSync(full, 'utf8');
    assert.ok(!html.includes('<div id="root"></div>'), `${rel} has empty #root`);
    assert.match(html, /<h1\b[^>]*>[\s\S]+?<\/h1>/, `${rel} missing h1`);
  }

  const notFound = fs.readFileSync(path.join(distDir, '404.html'), 'utf8');
  assert.match(notFound, /<meta name="robots" content="noindex"/i);
});

test('dist contains llms.txt, llms-full.txt, and openapi.json 3.1.0', () => {
  const llms = fs.readFileSync(path.join(distDir, 'llms.txt'), 'utf8');
  const full = fs.readFileSync(path.join(distDir, 'llms-full.txt'), 'utf8');
  const spec = JSON.parse(fs.readFileSync(path.join(distDir, 'openapi.json'), 'utf8'));
  assert.match(llms, /^# /);
  assert.ok(llms.includes('/openapi.json'));
  assert.ok(full.includes('## Documentation Page (/docs)'));
  assert.equal(spec.openapi, '3.1.0');
  assert.ok(Object.keys(spec.paths).length >= 5);
});

test('dist includes TechArticle, BreadcrumbList, WebAPI, and Last updated text', () => {
  const docsHtml = fs.readFileSync(path.join(distDir, 'docs', 'index.html'), 'utf8');
  assert.ok(docsHtml.includes('"@type":"WebAPI"') || docsHtml.includes('"@type": "WebAPI"'));
  assert.ok(docsHtml.includes('"@type":"BreadcrumbList"'));

  for (const sub of ['playground', 'status', 'guides']) {
    const subHtml = fs.readFileSync(path.join(distDir, sub, 'index.html'), 'utf8');
    assert.ok(subHtml.includes('"@type":"BreadcrumbList"'), `${sub} missing BreadcrumbList`);
  }

  const statusHtml = fs.readFileSync(path.join(distDir, 'status', 'index.html'), 'utf8');
  assert.match(statusHtml, /Last updated:\s*\d{2} [A-Z][a-z]{2} \d{4}/);

  const guideHtml = fs.readFileSync(
    path.join(distDir, 'guides', 'cpcb-naqi-subindex-aggregation', 'index.html'),
    'utf8',
  );
  assert.ok(guideHtml.includes('"@type":"TechArticle"'));
  assert.ok(guideHtml.includes('"dateModified"'));
  assert.match(guideHtml, /Last updated:\s*\d{2} [A-Z][a-z]{2} \d{4}/);
});

test('dist embeds generated identity Person, AboutPage, sitemap /about, llms /about, and openapi contact', () => {
  const aboutHtml = fs.readFileSync(path.join(distDir, 'about', 'index.html'), 'utf8');
  assert.ok(aboutHtml.includes('"AboutPage"'));
  assert.ok(aboutHtml.includes(identity.person.id));

  const indexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
  const ldScripts = [...indexHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((m) => JSON.parse(m[1]));
  const webApiNode = ldScripts
    .flatMap((doc) => (Array.isArray(doc['@graph']) ? doc['@graph'] : [doc]))
    .find((node) => node['@type'] === 'WebAPI');
  assert.ok(webApiNode, 'missing WebAPI node in dist/index.html');
  assert.equal(webApiNode.provider?.['@id'], identity.person.id);

  const sitemap = fs.readFileSync(path.join(distDir, 'sitemap.xml'), 'utf8');
  assert.ok(sitemap.includes('/about'));

  const llms = fs.readFileSync(path.join(distDir, 'llms.txt'), 'utf8');
  assert.ok(llms.includes('/about'));

  const spec = JSON.parse(fs.readFileSync(path.join(distDir, 'openapi.json'), 'utf8'));
  assert.equal(spec.info.contact.email, identity.contact.primaryEmail);
});
