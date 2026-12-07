#!/usr/bin/env node
/* =========================================================================
   Post-launch page validation

     npm run validate                     check every page in the config
     npm run validate -- outlook-2027     check one page by id
     npm run validate -- https://www.rbccm.com/en/some/page
     npm run validate -- --serve          start the viewer with a Run button

   For each page it checks the launch checklist against the live site:

     Page loads               status, one h1, images, files, script errors
     Redirects working        http and the addresses listed in the config
     Analytics events firing  Tag Manager loaded, page view sent to GA4,
                              and the clicks listed in the config
     Links working            every link on the page
     Indexing/canonical       robots, canonical, share tags, robots.txt

   and prints every meta tag on the page so it can be read against what
   was asked for.

   Results go to validation/results/ (one JSON file per page). Open
   validation/index.html through the local server to read them, or run
   with --serve and open http://localhost:8750/ to run checks from the
   page.

   The pages and what to expect of them are in build/validate.config.mjs.
   Needs Playwright's browser once: npx playwright install chromium
   ========================================================================= */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { site, pages } from './validate.config.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const VIEW_DIR = path.join(ROOT, 'validation');
const OUT_DIR = path.join(VIEW_DIR, 'results');
const PORT = 8750;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const SITE_HOST = new URL(site.origin).hostname;
const BARE_HOST = SITE_HOST.replace(/^www\./, '');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isSiteHost = (h) => h === BARE_HOST || h.endsWith('.' + BARE_HOST);
const sameAddress = (a, b) => String(a || '').replace(/\/$/, '') === String(b || '').replace(/\/$/, '');

/* ---------- Plain requests ---------- */

/* One request, redirects not followed. Never throws. */
async function request(url, { body = false, timeout = 25000 } = {}) {
  try {
    const res = await fetch(url, {
      redirect: 'manual',
      headers: { 'user-agent': UA, accept: '*/*' },
      signal: AbortSignal.timeout(timeout)
    });
    const out = {
      status: res.status,
      location: res.headers.get('location') || '',
      type: res.headers.get('content-type') || '',
      robots: res.headers.get('x-robots-tag') || '',
      text: ''
    };
    if (body) out.text = await res.text();
    else if (res.body) res.body.cancel().catch(() => {});
    return out;
  } catch (err) {
    return { status: 0, location: '', type: '', robots: '', text: '', error: err.name === 'TimeoutError' ? 'timed out' : 'no response' };
  }
}

/* Follow an address to where it ends up: server redirects and the
   meta refresh pages the site uses for short addresses. */
async function follow(start) {
  const hops = [];
  let url = start;
  for (let i = 0; i < 6; i++) {
    const res = await request(url, { body: true });
    if (res.status >= 300 && res.status < 400 && res.location) {
      const next = new URL(res.location, url).href;
      hops.push({ url, status: res.status, how: 'redirect' });
      url = next;
      continue;
    }
    const refresh = res.status === 200 && /html/i.test(res.type)
      ? res.text.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]*content=["']\s*\d+\s*;\s*url=([^"'>\s]+)/i)
      : null;
    if (refresh) {
      hops.push({ url, status: res.status, how: 'meta refresh' });
      url = new URL(refresh[1], url).href;
      continue;
    }
    hops.push({ url, status: res.status, how: 'final', error: res.error || '' });
    return { hops, final: url, status: res.status };
  }
  return { hops, final: url, status: 0 };
}

async function pool(items, size, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }));
  return out;
}

/* ---------- The browser pass ---------- */

/* Runs in the page. Returns everything read from the rendered page. */
function readPage() {
  const text = (el) => (el ? (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim() : '');
  const h1 = document.querySelector('h1');
  const firstRow = h1 ? (h1.closest('.ls-row') || h1) : null;
  const metas = [];
  document.querySelectorAll('meta').forEach((m) => {
    const key = m.getAttribute('name') || m.getAttribute('property') || m.getAttribute('http-equiv') ||
      (m.hasAttribute('charset') ? 'charset' : '');
    if (!key) return;
    metas.push({ key, content: m.getAttribute('content') || m.getAttribute('charset') || '' });
  });
  const links = [];
  document.querySelectorAll('a[href]').forEach((a) => {
    if (a.closest('.cc-window')) return;
    let area = 'page';
    if (a.closest('footer')) area = 'site footer';
    else if (firstRow && (firstRow.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_PRECEDING)) area = 'site header';
    let abs = '';
    try { abs = a.href; } catch (e) { abs = ''; }
    links.push({
      raw: a.getAttribute('href'),
      abs,
      text: text(a).slice(0, 80) || a.getAttribute('aria-label') || a.getAttribute('title') || '',
      area,
      scripted: Object.keys(a.dataset).length > 0 || a.getAttribute('role') === 'button'
    });
  });
  const jsonld = [];
  document.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    try {
      const j = JSON.parse(s.textContent);
      const list = Array.isArray(j) ? j : (j['@graph'] || [j]);
      jsonld.push({ valid: true, types: list.map((x) => [].concat(x['@type'] || '?').join('/')).join(', ') });
    } catch (e) {
      jsonld.push({ valid: false, types: '' });
    }
  });
  return {
    title: document.title,
    lang: document.documentElement.getAttribute('lang') || '',
    canonical: (document.querySelector('link[rel="canonical"]') || {}).href || '',
    alternates: [].map.call(document.querySelectorAll('link[rel="alternate"][hreflang]'), (l) => ({ lang: l.hreflang, href: l.href })),
    h1: [].map.call(document.querySelectorAll('h1'), (h) => text(h)),
    metas,
    links,
    ids: [].map.call(document.querySelectorAll('[id]'), (e) => e.id),
    jsonld,
    images: document.images.length,
    brokenImages: [].filter.call(document.images, (i) => i.complete && i.naturalWidth === 0 && i.getAttribute('src'))
      .map((i) => i.currentSrc || i.src),
    containers: window.google_tag_manager ? Object.keys(window.google_tag_manager).filter((k) => /^(GTM|G|UA|AW|DC)-/.test(k)) : [],
    dataLayer: (window.dataLayer || []).map((e) => (e && e.event) || '').filter(Boolean)
  };
}

/* GA4 hits carry the event name in the address or, when several are
   sent together, one per line in the body. */
function readGa4Hit(req) {
  let u;
  try { u = new URL(req.url()); } catch (e) { return []; }
  if (!/(^|\.)google-analytics\.com$|(^|\.)analytics\.google\.com$/.test(u.hostname) || !/\/g\/collect$/.test(u.pathname)) return [];
  const tid = u.searchParams.get('tid') || '';
  const names = [];
  if (u.searchParams.get('en')) names.push(u.searchParams.get('en'));
  (req.postData() || '').split('\n').forEach((line) => {
    const en = new URLSearchParams(line).get('en');
    if (en) names.push(en);
  });
  if (!names.length) names.push('(unnamed)');
  return names.map((name) => ({ tid, name }));
}

async function browse(url, clicks, log) {
  let chromium;
  try {
    ({ chromium } = await import('playwright'));
  } catch (err) {
    throw new Error('Playwright is not installed. Run: npm install, then npx playwright install chromium');
  }
  let browser;
  try {
    browser = await chromium.launch();
  } catch (err) {
    throw new Error('The Playwright browser is missing. Run: npx playwright install chromium');
  }
  try {
    const context = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const hits = [];
    const failed = [];
    const errors = [];
    page.on('request', (req) => readGa4Hit(req).forEach((h) => hits.push(h)));
    page.on('response', (res) => {
      if (res.status() >= 400) failed.push({ url: res.url(), status: res.status() });
    });
    page.on('pageerror', (err) => errors.push(String(err.message || err).split('\n')[0]));

    log('opening the page', 5);
    const started = Date.now();
    const res = await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    const loadMs = Date.now() - started;
    log('reading the page', 20);

    /* Scroll to the bottom and back so lazy images load. */
    await page.evaluate(async () => {
      document.documentElement.style.scrollBehavior = 'auto';
      const step = Math.max(400, window.innerHeight - 100);
      for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 120));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(5000);
    const dom = await page.evaluate(readPage);
    const loadHits = hits.slice();

    const clicked = [];
    for (const [n, click] of clicks.entries()) {
      log('clicking: ' + click.label, 30 + Math.round(12 * n / clicks.length));
      const hitsBefore = hits.length;
      const eventsBefore = await page.evaluate(() => (window.dataLayer || []).length);
      const found = await page.evaluate((selector) => {
        const el = document.querySelector(selector);
        if (!el) return false;
        el.scrollIntoView({ block: 'center' });
        /* Stay on the page: the click is still seen by Tag Manager. */
        el.addEventListener('click', (e) => e.preventDefault(), { once: true });
        el.click();
        return true;
      }, click.selector);
      await page.waitForTimeout(3500);
      const events = found
        ? await page.evaluate((n) => (window.dataLayer || []).slice(n).map((e) => (e && e.event) || '').filter(Boolean), eventsBefore)
        : [];
      clicked.push({ label: click.label, selector: click.selector, found, events, hits: hits.slice(hitsBefore) });
    }
    return { status: res ? res.status() : 0, finalUrl: page.url(), loadMs, dom, loadHits, clicked, failed, errors };
  } finally {
    await browser.close();
  }
}

/* ---------- The checks ---------- */

const worst = (items) => {
  const order = ['fail', 'warn', 'manual', 'pass', 'info', 'na'];
  return items.map((i) => i.status).sort((a, b) => order.indexOf(a) - order.indexOf(b))[0] || 'pass';
};
const line = (status, text) => ({ status, text });

function checkLoads(b, pageUrl) {
  const d = [];
  d.push(line(b.status === 200 ? 'pass' : 'fail', 'Status ' + b.status + ', loaded in ' + (b.loadMs / 1000).toFixed(1) + ' s'));
  if (!sameAddress(b.finalUrl, pageUrl)) d.push(line('warn', 'The browser ended up at ' + b.finalUrl));
  d.push(line(b.dom.h1.length === 1 ? 'pass' : 'warn',
    b.dom.h1.length === 1 ? 'One h1: "' + b.dom.h1[0] + '"' : b.dom.h1.length + ' h1 headings (expected one)'));
  d.push(line(b.dom.brokenImages.length ? 'fail' : 'pass',
    b.dom.brokenImages.length ? b.dom.brokenImages.length + ' of ' + b.dom.images + ' images did not load' : 'All ' + b.dom.images + ' images loaded'));
  b.dom.brokenImages.forEach((src) => d.push(line('fail', 'Missing image: ' + src)));
  const own = b.failed.filter((f) => { try { return isSiteHost(new URL(f.url).hostname); } catch (e) { return false; } });
  const other = b.failed.length - own.length;
  d.push(line(own.length ? 'fail' : 'pass', own.length ? own.length + ' site files failed to load' : 'No site files failed to load'));
  own.forEach((f) => d.push(line('fail', f.status + ' ' + f.url)));
  if (other) d.push(line('info', other + ' third-party request' + (other === 1 ? '' : 's') + ' failed (not part of the page)'));
  const errors = b.errors.filter((e) => !site.ignoreErrors.some((known) => e.includes(known)));
  errors.forEach((e) => d.push(line('warn', 'Script error: ' + e)));
  const status = worst(d);
  return { id: 'loads', label: 'Page loads', status, summary: status === 'pass' ? 'Pass.' : status === 'warn' ? 'Loads, with warnings.' : 'Fail.', details: d };
}

async function checkRedirects(cfg, pageUrl) {
  const d = [];
  const rows = [];
  const u = new URL(pageUrl);
  const plain = await follow('http://' + BARE_HOST + u.pathname);
  rows.push({ from: 'http://' + BARE_HOST + u.pathname, expected: pageUrl, final: plain.final, status: plain.status,
    ok: plain.status === 200 && sameAddress(plain.final, pageUrl), hops: plain.hops, standard: true });
  for (const r of cfg.redirects || []) {
    const from = new URL(r.from, site.origin).href;
    const expected = r.to ? new URL(r.to, site.origin).href : pageUrl;
    const res = await follow(from);
    rows.push({ from, expected, final: res.final, status: res.status, ok: res.status === 200 && sameAddress(res.final, expected), hops: res.hops });
  }
  rows.forEach((r) => {
    const how = r.hops.filter((h) => h.how !== 'final').map((h) => h.how === 'redirect' ? String(h.status) : h.how).join(', ');
    d.push(line(r.ok ? 'pass' : 'fail', r.from + (r.ok ? ' lands on the page' : ' ends at ' + r.final + ' (' + (r.status || 'no response') + ')') + (how ? ' [' + how + ']' : '')));
  });
  const slash = await request(pageUrl.replace(/\/$/, '') + '/');
  d.push(line('info', 'With a trailing slash the address returns ' + (slash.status || 'no response')));
  const listed = (cfg.redirects || []).length;
  const bad = rows.filter((r) => !r.ok);
  let status = bad.length ? 'fail' : 'pass';
  let summary = bad.length ? 'Fail. ' + bad.length + ' address' + (bad.length === 1 ? ' does' : 'es do') + ' not land on the page.' : 'Pass.';
  if (!listed && !bad.length) {
    status = 'na';
    summary = 'Not applicable. ' + (cfg.redirectsNote || 'No redirects are listed for this page.');
  } else if (!bad.length) {
    summary = 'Pass. ' + (cfg.redirects || []).map((r) => r.from).join(', ') + ' land' + (listed === 1 ? 's' : '') + ' on the page.';
  }
  return { id: 'redirects', label: 'Redirects working', status, summary, details: d, rows };
}

function checkAnalytics(b, cfg) {
  const d = [];
  const hasGtm = b.dom.containers.includes(site.gtm);
  d.push(line(hasGtm ? 'pass' : 'fail', hasGtm ? 'Tag Manager ' + site.gtm + ' loaded' : 'Tag Manager ' + site.gtm + ' did not load'));
  const view = b.loadHits.find((h) => h.name === 'page_view' && h.tid === site.ga4);
  d.push(line(view ? 'pass' : 'fail', view ? 'page_view sent to GA4 ' + site.ga4 : 'No page_view was sent to GA4 ' + site.ga4));
  const others = [...new Set(b.loadHits.filter((h) => h.name !== 'page_view').map((h) => h.name))];
  if (others.length) d.push(line('info', 'Also sent on load: ' + others.join(', ')));
  const passed = [];
  b.clicked.forEach((c) => {
    if (!c.found) { d.push(line('warn', c.label + ': nothing on the page matches ' + c.selector)); return; }
    const seen = c.events.some((e) => e === 'gtm.linkClick' || e === 'gtm.click');
    const sent = [...new Set(c.hits.map((h) => h.name))];
    d.push(line(seen ? 'pass' : 'fail', c.label + ': ' + (seen ? 'click seen by Tag Manager' : 'click not seen by Tag Manager') +
      (sent.length ? ', GA4 sent ' + sent.join(', ') : ', nothing sent to GA4')));
    if (seen) passed.push(c.label);
  });
  if (!b.clicked.length) d.push(line('info', 'No clicks are listed for this page in the config'));
  const status = worst(d.filter((x) => x.status !== 'info'));
  const summary = status === 'pass'
    ? 'Pass. Page view sent to GA4' + (passed.length ? ', and the ' + passed.join(', ') + ' click is recorded by Tag Manager.' : '.')
    : status === 'warn' ? 'Page view sent. A listed click could not be tested.' : 'Fail.';
  return { id: 'analytics', label: 'Analytics events firing', status, summary, details: d,
    events: b.dom.dataLayer, containers: b.dom.containers, loadHits: b.loadHits, clicked: b.clicked };
}

async function checkLinks(b, pageUrl, log) {
  const seen = new Map();
  const ids = new Set(b.dom.ids);
  const here = pageUrl.split('#')[0];
  b.dom.links.forEach((l) => {
    const key = l.raw + '|' + l.area;
    if (!seen.has(key)) seen.set(key, l);
  });
  const list = [...seen.values()];
  log('checking ' + list.length + ' links', 50);
  const cache = new Map();
  let done = 0;
  const rows = await pool(list, 8, async (l) => {
    const row = await checkLink(l);
    done++;
    log('checking links (' + done + ' of ' + list.length + ')', 50 + Math.round(40 * done / list.length));
    return row;
  });
  async function checkLink(l) {
    const row = { href: l.raw, text: l.text, area: l.area, status: 'pass', result: '' };
    if (!l.raw || l.raw === '#') {
      row.status = l.scripted ? 'info' : 'fail';
      row.result = l.scripted ? 'Set by script on click' : 'Empty link';
      return row;
    }
    if (/^(mailto|tel|sms|javascript):/i.test(l.raw)) { row.status = 'info'; row.result = 'Not a page link'; return row; }
    let u;
    try { u = new URL(l.abs); } catch (e) { row.status = 'fail'; row.result = 'Not a valid address'; return row; }
    if (u.href.split('#')[0] === here) {
      const id = decodeURIComponent(u.hash.slice(1));
      row.status = !id || ids.has(id) ? 'pass' : 'fail';
      row.result = !id ? 'This page' : ids.has(id) ? 'Anchor found on the page' : 'No element with id "' + id + '"';
      return row;
    }
    const target = u.href.split('#')[0];
    if (!cache.has(target)) cache.set(target, follow(target));
    const res = await cache.get(target);
    const moved = res.hops.length > 1;
    if (res.status >= 200 && res.status < 300) {
      row.result = res.status + (moved ? ' after redirect to ' + res.final : '');
    } else if (!isSiteHost(u.hostname) && [0, 401, 403, 405, 429, 999].includes(res.status)) {
      row.status = 'warn';
      row.result = (res.status || 'No response') + ': the other site blocks automated checks, open it by hand';
    } else {
      row.status = 'fail';
      row.result = (res.status || 'No response') + (moved ? ' at ' + res.final : '');
    }
    return row;
  }
  const inPage = rows.filter((r) => r.area === 'page');
  const bad = rows.filter((r) => r.status === 'fail');
  const unsure = rows.filter((r) => r.status === 'warn');
  const d = [];
  d.push(line(inPage.some((r) => r.status === 'fail') ? 'fail' : 'pass', inPage.length + ' links in the page content, ' +
    inPage.filter((r) => r.status === 'fail').length + ' broken'));
  d.push(line(rows.some((r) => r.area !== 'page' && r.status === 'fail') ? 'fail' : 'pass', (rows.length - inPage.length) +
    ' links in the site header and footer, ' + rows.filter((r) => r.area !== 'page' && r.status === 'fail').length + ' broken'));
  bad.forEach((r) => d.push(line('fail', r.href + ' (' + r.area + '): ' + r.result)));
  unsure.forEach((r) => d.push(line('warn', r.href + ': ' + r.result)));
  const status = bad.length ? 'fail' : unsure.length ? 'warn' : 'pass';
  const summary = bad.length ? 'Fail. ' + bad.length + ' broken link' + (bad.length === 1 ? '' : 's') + '.'
    : unsure.length ? 'Pass, with ' + unsure.length + ' outside link' + (unsure.length === 1 ? '' : 's') + ' to open by hand.'
      : 'Pass. All ' + rows.length + ' links resolve.';
  return { id: 'links', label: 'Links working', status, summary, details: d, rows };
}

async function checkIndexing(b, cfg, pageUrl) {
  const d = [];
  const meta = (key) => (b.dom.metas.find((m) => m.key.toLowerCase() === key) || {}).content || '';
  const wantIndex = cfg.expectIndex !== false;
  const head = await request(pageUrl);
  const robots = meta('robots');
  const blocked = /noindex/i.test(robots) || /noindex/i.test(head.robots);
  d.push(line(blocked !== wantIndex ? 'pass' : 'fail', 'Robots: ' + (robots || '(no robots tag)') +
    (head.robots ? ', header: ' + head.robots : '') + (wantIndex ? '' : ' (this page should stay out of search)')));
  d.push(line(sameAddress(b.dom.canonical, pageUrl) ? 'pass' : 'fail',
    b.dom.canonical ? 'Canonical: ' + b.dom.canonical : 'No canonical tag'));

  for (const key of ['og:url', 'twitter:url']) {
    const value = meta(key);
    if (!value) { d.push(line('warn', key + ' is not set')); continue; }
    d.push(line(sameAddress(value, pageUrl) ? 'pass' : 'fail', key + ': ' + value + (sameAddress(value, pageUrl) ? '' : ' (should be the page address)')));
  }
  for (const key of ['og:image', 'twitter:image']) {
    const value = meta(key);
    if (!value) { d.push(line('warn', key + ' is not set')); continue; }
    const res = await follow(new URL(value, pageUrl).href);
    d.push(line(res.status === 200 ? 'pass' : 'fail', key + ': ' + value + (res.status === 200 ? '' : ' (returns ' + (res.status || 'no response') + ')')));
  }
  d.push(line(b.dom.title ? 'pass' : 'fail', 'Title (' + b.dom.title.length + ' characters): ' + (b.dom.title || '(empty)')));
  const desc = meta('description');
  d.push(line(desc ? 'pass' : 'warn', 'Description (' + desc.length + ' characters): ' + (desc || '(empty)')));

  const robotsTxt = await request(site.origin + '/robots.txt', { body: true });
  let rule = '';
  if (robotsTxt.status === 200) {
    let applies = false;
    const pathName = new URL(pageUrl).pathname;
    robotsTxt.text.split(/\r?\n/).forEach((raw) => {
      const l = raw.replace(/#.*$/, '').trim();
      const m = l.match(/^([a-z-]+)\s*:\s*(.*)$/i);
      if (!m) return;
      if (/^user-agent$/i.test(m[1])) applies = m[2].trim() === '*';
      else if (applies && /^disallow$/i.test(m[1]) && m[2].trim() && pathName.startsWith(m[2].trim())) rule = m[2].trim();
    });
    d.push(line(rule && wantIndex ? 'fail' : 'pass', rule ? 'robots.txt blocks this page (Disallow: ' + rule + ')' : 'robots.txt does not block this page'));
  } else {
    d.push(line('warn', 'robots.txt could not be read'));
  }
  if (b.dom.jsonld.length) {
    const broken = b.dom.jsonld.filter((j) => !j.valid).length;
    d.push(line(broken ? 'warn' : 'pass', 'Structured data: ' + (broken ? broken + ' block(s) are not valid JSON' : b.dom.jsonld.map((j) => j.types).join('; '))));
  } else {
    d.push(line('info', 'No structured data on the page'));
  }
  const status = worst(d.filter((x) => x.status !== 'info'));
  const failed = d.filter((x) => x.status === 'fail').length;
  const summary = status === 'fail' ? 'Fail. ' + failed + ' tag' + (failed === 1 ? '' : 's') + ' to fix.'
    : status === 'warn' ? 'Pass, with tags missing.' : 'Pass. ' + (wantIndex ? 'Indexable' : 'Kept out of search') + ', canonical and share tags correct.';
  return { id: 'indexing', label: 'Indexing/canonical correct', status, summary, details: d };
}

/* Every meta tag, grouped the way a brief lists them. */
function metaTable(b) {
  const rows = [{ group: 'Page', key: 'title', value: b.dom.title }];
  const group = (key) => /^og:/.test(key) ? 'Open Graph' : /^twitter:/.test(key) ? 'Twitter' : 'Page';
  const meta = (key) => (b.dom.metas.find((m) => m.key.toLowerCase() === key) || {}).content || '';
  rows.push({ group: 'Page', key: 'description', value: meta('description') });
  rows.push({ group: 'Page', key: 'robots', value: meta('robots') });
  rows.push({ group: 'Page', key: 'canonical', value: b.dom.canonical });
  rows.push({ group: 'Page', key: 'lang', value: b.dom.lang });
  b.dom.h1.forEach((h) => rows.push({ group: 'Page', key: 'h1', value: h }));
  b.dom.alternates.forEach((a) => rows.push({ group: 'Page', key: 'alternate (' + a.lang + ')', value: a.href }));
  b.dom.metas.forEach((m) => {
    if (['description', 'robots'].includes(m.key.toLowerCase())) return;
    rows.push({ group: group(m.key), key: m.key, value: m.content });
  });
  b.dom.jsonld.forEach((j) => rows.push({ group: 'Structured data', key: 'JSON-LD', value: j.valid ? j.types : 'Not valid JSON' }));
  const order = ['Page', 'Open Graph', 'Twitter', 'Structured data'];
  return rows.sort((a, c) => order.indexOf(a.group) - order.indexOf(c.group));
}

function reportText(result) {
  const failing = result.checks.some((c) => c.status === 'fail');
  const out = [];
  out.push(result.name + ' post-launch validation: ' + (failing ? 'items to fix' : 'passing'));
  out.push(result.url);
  out.push('');
  result.checks.forEach((c) => out.push('- ' + c.label + ': ' + c.summary));
  (result.notes || []).forEach((n) => out.push('- ' + n.label + ': ' + n.text));
  const fixes = [];
  result.checks.forEach((c) => c.details.filter((x) => x.status === 'fail').forEach((x) => fixes.push(x.text)));
  if (fixes.length) {
    out.push('');
    out.push('To fix:');
    fixes.forEach((f) => out.push('- ' + f));
  }
  return out.join('\n');
}

/* ---------- One page ---------- */

function pageConfig(arg) {
  const known = pages.find((p) => p.id === arg || sameAddress(new URL(p.path, site.origin).href, arg));
  if (known) return known;
  let u;
  try { u = new URL(arg); } catch (e) { throw new Error('"' + arg + '" is not a page id in the config or a full address'); }
  if (u.protocol !== 'https:' || !isSiteHost(u.hostname)) throw new Error('Only https pages on ' + BARE_HOST + ' can be checked');
  const id = u.pathname.replace(/^\/+|\/+$/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'home';
  return { id, name: id, path: u.pathname, redirects: [], clicks: [], adHoc: true };
}

async function validate(cfg, log = () => {}) {
  const pageUrl = new URL(cfg.path, site.origin).href;
  const b = await browse(pageUrl, cfg.clicks || [], log);
  if (cfg.adHoc && b.dom.title) cfg.name = b.dom.title.split('|')[0].trim() || cfg.name;
  log('checking redirects', 44);
  const redirects = await checkRedirects(cfg, pageUrl);
  const links = await checkLinks(b, pageUrl, log);
  log('checking tags', 92);
  const indexing = await checkIndexing(b, cfg, pageUrl);
  const result = {
    id: cfg.id,
    name: cfg.name,
    url: pageUrl,
    ranAt: new Date().toISOString(),
    checks: [checkLoads(b, pageUrl), redirects, checkAnalytics(b, cfg), links, indexing,
      { id: 'google', label: 'Page is on Google', status: 'manual',
        summary: 'Check by hand: search Google for site:' + pageUrl.replace(/^https?:\/\/(www\.)?/, ''),
        details: [line('manual', 'A script cannot ask Google reliably. Open the search link and confirm the page is listed.')],
        link: 'https://www.google.com/search?q=' + encodeURIComponent('site:' + pageUrl.replace(/^https?:\/\/(www\.)?/, '')) }],
    meta: metaTable(b),
    notes: cfg.notes || []
  };
  result.overall = worst(result.checks.filter((c) => c.status !== 'manual' && c.status !== 'na'));
  result.report = reportText(result);
  save(result);
  log('done', 100);
  return result;
}

function save(result) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, result.id + '.json'), JSON.stringify(result, null, 1) + '\n');
  const indexFile = path.join(OUT_DIR, 'index.json');
  let index = [];
  try { index = JSON.parse(fs.readFileSync(indexFile, 'utf8')); } catch (e) { index = []; }
  index = index.filter((r) => r.id !== result.id);
  index.push({ id: result.id, name: result.name, url: result.url, ranAt: result.ranAt, overall: result.overall });
  const order = pages.map((p) => p.id);
  index.sort((a, b) => (order.indexOf(a.id) + 1 || 999) - (order.indexOf(b.id) + 1 || 999) || a.name.localeCompare(b.name));
  fs.writeFileSync(indexFile, JSON.stringify(index, null, 1) + '\n');
}

/* ---------- The viewer server (--serve) ---------- */

const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript' };
const localOrigin = (o) => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o || '');

function serve() {
  let running = null;
  const server = http.createServer(async (req, res) => {
    const host = (req.headers.host || '').replace(/:\d+$/, '');
    if (host !== 'localhost' && host !== '127.0.0.1') { res.writeHead(403).end(); return; }
    const origin = req.headers.origin;
    if (origin && !localOrigin(origin)) { res.writeHead(403).end(); return; }
    const cors = origin ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type', vary: 'origin' } : {};
    const json = (code, body) => { res.writeHead(code, { 'content-type': TYPES['.json'], 'cache-control': 'no-store', ...cors }); res.end(JSON.stringify(body)); };
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'OPTIONS') { res.writeHead(204, cors).end(); return; }

    if (url.pathname === '/api/pages') {
      json(200, { pages: pages.map((p) => ({ id: p.id, name: p.name, url: new URL(p.path, site.origin).href })),
        running: running && running.id, step: running && running.step, percent: running ? running.percent : null });
      return;
    }
    if (url.pathname === '/api/run' && req.method === 'POST') {
      if (running) { json(409, { error: 'A check is already running: ' + running.id }); return; }
      let raw = '';
      for await (const chunk of req) { raw += chunk; if (raw.length > 4096) break; }
      let cfg;
      try { cfg = pageConfig(String(JSON.parse(raw || '{}').page || '')); } catch (err) { json(400, { error: err.message }); return; }
      running = { id: cfg.id, step: 'starting', percent: 0 };
      try {
        const result = await validate(cfg, (step, percent) => {
          running.step = step;
          if (percent !== undefined) running.percent = percent;
          if (!/^checking links \(/.test(step)) console.log('  ' + cfg.id + ': ' + step);
        });
        json(200, result);
      } catch (err) {
        console.error(err);
        json(500, { error: err.message });
      } finally {
        running = null;
      }
      return;
    }
    if (req.method !== 'GET') { res.writeHead(405).end(); return; }
    const rel = path.normalize(decodeURIComponent(url.pathname)).replace(/^[/\\]+/, '') || 'index.html';
    const file = path.join(VIEW_DIR, rel);
    if (!file.startsWith(VIEW_DIR + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  server.listen(PORT, '127.0.0.1', () => {
    console.log('Validation viewer: http://localhost:' + PORT + '/');
    console.log('Stop it with Ctrl+C.');
  });
}

/* ---------- Command line ---------- */

const MARK = { pass: 'PASS', fail: 'FAIL', warn: 'WARN', manual: 'HAND', na: 'N/A ', info: 'info' };

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--serve')) { serve(); return; }
  const targets = args.filter((a) => !a.startsWith('--'));
  const list = targets.length ? targets.map(pageConfig) : pages;
  let failed = false;
  for (const cfg of list) {
    console.log('\n' + cfg.name + '  ' + new URL(cfg.path, site.origin).href);
    const result = await validate(cfg, (step) => { if (!/^(checking links \(|done$)/.test(step)) console.log('  ... ' + step); });
    result.checks.forEach((c) => {
      console.log('  ' + MARK[c.status] + '  ' + c.label + ': ' + c.summary);
      c.details.filter((x) => x.status === 'fail' || x.status === 'warn').forEach((x) => console.log('          ' + MARK[x.status] + '  ' + x.text));
    });
    console.log('\n' + result.report.split('\n').map((l) => '  ' + l).join('\n'));
    if (result.overall === 'fail') failed = true;
  }
  console.log('\nResults: validation/results/  View: validation/index.html through the local server,');
  console.log('or `npm run validate -- --serve` and open http://localhost:' + PORT + '/');
  if (failed) process.exitCode = 1;
}

main().catch((err) => { console.error('\n' + err.message); process.exitCode = 1; });
