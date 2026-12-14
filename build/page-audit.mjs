#!/usr/bin/env node
/* =========================================================================
   Page audit: which loaded CSS and JS files a page really uses

     npm run page-audit                              the home page
     npm run page-audit -- /en/insights /en/about-us/in-the-media
     npm run page-audit -- https://www.rbccm.com/en/careers --width 390

   Loads each page in a browser and reports, file by file, whether the
   stylesheets and scripts it loads do anything there:

     Stylesheets   how many of the file's rules select something on the
                   page, and how much of the file the browser applied.
                   A file with no matching rule is a removal candidate.
     Scripts       whether the things the script looks for (".name",
                   "#name", data- attributes) exist on the page, and how
                   much of the file ran. A script that looks for things
                   and finds none of them is a removal candidate.
                   Libraries (jQuery, Bootstrap, Slick) are judged by
                   whether anything on the page still calls them.
                   Third-party scripts are listed but not judged.

   Below that, the page is split into its sections (nav, hero, each
   content band, footer) with every class, ID and data attribute in each
   and what uses it: CSS (looks), JS or other markup (behaviour), both,
   or nothing found.

   These are candidates to check, not a safe-to-delete list. The audit
   sees the page as it loads and after one scroll through; it does not
   click, hover or submit. A script that only acts on a click, or a
   stylesheet for content that is added later, can look unused. A JS
   match marked "word" is weaker than one marked "selector": a common
   word such as "active" can match by coincidence.

   Results go to dist/page-audit/<page>.html (open it in a browser) and
   <page>.json beside it. With more than one page, index.html compares
   the files across the pages: a file unused on every page can go from
   the template; one unused on some pages only needs loading where it
   is used.

   Needs Playwright's browser once: npx playwright install chromium
   ========================================================================= */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const OUT_DIR = path.join(ROOT, 'dist', 'page-audit');
const SITE = 'https://www.rbccm.com';

/* ---------- arguments ---------- */
const args = process.argv.slice(2);
const targets = [];
let width = 1440;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--width') { width = parseInt(args[++i], 10) || width; }
  else if (!args[i].startsWith('--')) targets.push(args[i]);
}
if (!targets.length) targets.push('/en/');
const toUrl = (t) => (/^https?:/.test(t) ? t : SITE + (t.startsWith('/') ? '' : '/') + t);
const toSlug = (u) => (new URL(u).pathname.replace(/^\/(en|fr)(\/|$)/, '').replace(/\/$/, '').replace(/[^a-z0-9]+/gi, '-') || 'home') + (width === 1440 ? '' : '-' + width);

/* ---------- script scan ----------
   Every word inside a string literal, with how it was written:
   ".name" / "#name" (a selector) or bare ("name", as passed to
   classList, hasClass, getElementById and the like). */
function scanScript(text) {
  const sel = new Set();
  const bare = new Set();
  const lit = /(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g;
  const word = /([.#]?)(-?[A-Za-z_][\w-]*)/g;
  let m;
  while ((m = lit.exec(text))) {
    const body = m[2];
    if (body.length > 4000) continue;
    /* A path, address or file name is not a selector: "a.min.js" must
       not count as looking for ".min" and ".js". */
    const notSelector = /[\/\\@%?&;{}]|^\s*$|\.(?:js|css|png|jpe?g|gif|svg|webp|html?|json|xml|mp4|woff2?|com|ca|net|org|io)\b/i.test(body);
    let w;
    word.lastIndex = 0;
    while ((w = word.exec(body))) {
      if (w[1]) { if (!notSelector) sel.add(w[1] + w[2]); }
      else bare.add(w[2]);
    }
  }
  /* dataset.fooBar and .data('foo-bar') reach data-foo-bar without
     spelling the attribute out. */
  const ds = /\.dataset\.([A-Za-z_$][\w$]*)/g;
  while ((m = ds.exec(text))) bare.add('data-' + m[1].replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()));
  const jq = /\.data\(\s*['"]([\w-]+)['"]/g;
  while ((m = jq.exec(text))) bare.add('data-' + m[1].replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()));
  return { sel, bare };
}

function shortName(u) {
  if (!/^https?:/.test(u)) return u;
  const p = new URL(u);
  const file = p.pathname.split('/').filter(Boolean).pop() || p.pathname;
  return (p.origin === SITE ? '' : p.hostname + ': ') + file;
}

/* ---------- runs in the page ---------- */
function analyse(sheets) {
  const SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, LINK: 1, META: 1, TEMPLATE: 1, BR: 1 };
  const pageH = document.documentElement.scrollHeight;
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.height > 1 && r.width > 1; };
  const LANDMARK = { HEADER: 1, NAV: 1, FOOTER: 1, SECTION: 1, ASIDE: 1, ARTICLE: 1 };
  /* A fixed nav leaves its wrappers with no height, so a wrapper also
     counts as shown when a nav or header inside it is. */
  const shown = (el) => visible(el) || Array.prototype.some.call(el.querySelectorAll('nav, header'), visible);

  /* Sections: start at the body's children and open up any plain
     wrapper that is most of the page and holds two or more blocks. */
  function split(el, depth) {
    const kids = Array.prototype.filter.call(el.children, (k) => !SKIP[k.tagName] && shown(k));
    const out = [];
    kids.forEach((k) => {
      const r = k.getBoundingClientRect();
      const inner = Array.prototype.filter.call(k.children, (c) => !SKIP[c.tagName] && shown(c));
      /* Open a plain wrapper when it is a large part of the page, or when
         it only stacks several full-width blocks (a column of
         components). */
      const stacked = inner.length >= 2 && inner.every((c) => c.getBoundingClientRect().width > r.width * 0.9) && r.height > 900;
      /* ...or when a nav or header sits somewhere inside it, so the
         navigation is reported apart from the hero it shares a row
         with. */
      const holdsNav = !!k.querySelector('nav, header, [role="navigation"], [role="banner"]');
      const wrapper = !LANDMARK[k.tagName] && inner.length >= 1 && depth < 30 && (r.height > pageH * 0.3 || stacked || holdsNav);
      if (wrapper) Array.prototype.push.apply(out, split(k, depth + 1));
      else out.push(k);
    });
    return out;
  }
  const roots = split(document.body, 0);

  function label(el) {
    const cls = (typeof el.className === 'string' ? el.className : '').trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.');
    const h = el.querySelector('h1, h2, h3');
    const head = h ? h.textContent.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
    return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (cls ? '.' + cls : '') + (head ? '  "' + head + '"' : '');
  }

  const sectionOf = new WeakMap();
  const sections = roots.map((el, i) => {
    const r = el.getBoundingClientRect();
    sectionOf.set(el, i);
    Array.prototype.forEach.call(el.querySelectorAll('*'), (d) => sectionOf.set(d, i));
    return { label: label(el), top: Math.round(r.top + window.scrollY), height: Math.round(r.height), position: getComputedStyle(el).position, tokens: {} };
  });
  /* Everything outside those blocks: hidden menus, pop-ups, overlays. */
  const other = { label: 'Not on screen at load (hidden menus, pop-ups, overlays)', top: -1, height: 0, position: '', tokens: {} };
  sections.push(other);
  const OTHER = sections.length - 1;
  const where = (el) => (sectionOf.has(el) ? sectionOf.get(el) : OTHER);

  function tok(sec, key, kind) {
    const t = sections[sec].tokens;
    if (!t[key]) t[key] = { kind, count: 0, css: {}, markup: [] };
    return t[key];
  }

  /* Names present in the markup. */
  Array.prototype.forEach.call(document.body.querySelectorAll('*'), (el) => {
    if (SKIP[el.tagName]) return;
    const s = where(el);
    if (el.id) tok(s, '#' + el.id, 'id').count++;
    const cn = typeof el.className === 'string' ? el.className : (el.getAttribute('class') || '');
    cn.split(/\s+/).forEach((c) => { if (c) tok(s, '.' + c, 'class').count++; });
    Array.prototype.forEach.call(el.attributes, (a) => { if (a.name.indexOf('data-') === 0) tok(s, a.name, 'data').count++; });
  });

  /* IDs another element points at. */
  const REF = ['for', 'aria-controls', 'aria-labelledby', 'aria-describedby', 'aria-owns', 'data-target', 'data-bs-target', 'href', 'list', 'form'];
  Array.prototype.forEach.call(document.body.querySelectorAll('*'), (el) => {
    REF.forEach((a) => {
      const v = el.getAttribute(a);
      if (!v) return;
      const ids = (a === 'href' || a.indexOf('data-') === 0) ? (v.charAt(0) === '#' && v.length > 1 ? [v.slice(1)] : []) : v.split(/\s+/);
      ids.forEach((id) => {
        const hit = id && document.getElementById(id);
        if (!hit) return;
        const t = sections[where(hit)].tokens['#' + id];
        if (t && t.markup.indexOf(a) < 0) t.markup.push(a);
      });
    });
  });

  /* Stylesheet rules that select something in each section. */
  const STATE = /::?(?:before|after|first-line|first-letter|placeholder|selection|marker|backdrop|file-selector-button|-webkit-[\w-]+|-moz-[\w-]+|-ms-[\w-]+)|:(?:hover|focus-visible|focus-within|focus|active|visited|link|checked|disabled|enabled|target|invalid|valid|required|optional|read-only|placeholder-shown|indeterminate|default|autofill|-webkit-autofill)/g;
  function parts(sel) {
    const out = []; let depth = 0; let cur = '';
    for (let i = 0; i < sel.length; i++) {
      const c = sel.charAt(i);
      if (c === '(' || c === '[') depth++;
      else if (c === ')' || c === ']') depth--;
      if (c === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += c;
    }
    if (cur.trim()) out.push(cur);
    return out;
  }
  const NAME = /([.#])(-?[_a-zA-Z][\w-]*)|\[\s*(data-[\w-]+)/g;
  let ruleCount = 0;
  const perFile = {};
  /* Animations and fonts in use anywhere on the page, to judge
     @keyframes and @font-face blocks. */
  const animations = {};
  Array.prototype.forEach.call(document.querySelectorAll('*'), (el) => {
    getComputedStyle(el).animationName.split(',').forEach((n) => { n = n.trim(); if (n && n !== 'none') animations[n] = 1; });
  });
  const fonts = {};
  if (document.fonts) document.fonts.forEach((f) => { if (f.status === 'loaded') fonts[f.family.replace(/["']/g, '').toLowerCase()] = 1; });
  function walk(rules, file) {
    const pf = perFile[file];
    for (let i = 0; i < rules.length; i++) {
      const rule = rules[i];
      if (rule.type === 7) { pf.keyframes++; if (animations[rule.name]) pf.keyframesUsed++; continue; }
      if (rule.type === 5) { pf.fonts++; if (fonts[(rule.style.getPropertyValue('font-family') || '').replace(/["']/g, '').trim().toLowerCase()]) pf.fontsUsed++; continue; }
      if (rule.cssRules && rule.type !== 1) { walk(rule.cssRules, file); continue; }
      if (rule.type !== 1 || !rule.selectorText) continue;
      ruleCount++;
      pf.rules++;
      let ruleHit = false;
      parts(rule.selectorText).forEach((part) => {
        const names = [];
        let m; NAME.lastIndex = 0;
        while ((m = NAME.exec(part))) names.push(m[3] ? m[3] : m[1] + m[2]);
        const clean = part.replace(STATE, '').trim();
        if (!clean || /[>+~]\s*$/.test(clean)) return;
        let hits;
        try { hits = document.querySelectorAll(clean); } catch (e) { return; }
        if (!hits.length) return;
        if (!ruleHit && pf.samples.length < 12) pf.samples.push(part.trim().slice(0, 90));
        ruleHit = true;
        if (!names.length) return;
        const seen = {};
        for (let h = 0; h < hits.length; h++) seen[where(hits[h])] = 1;
        Object.keys(seen).forEach((s) => {
          names.forEach((n) => {
            const t = sections[s].tokens[n];
            if (t) t.css[file] = (t.css[file] || 0) + 1;
          });
        });
      });
      if (ruleHit) pf.matched++;
      if (rule.cssRules && rule.cssRules.length) walk(rule.cssRules, file);
    }
  }
  const failed = [];
  sheets.forEach((s) => {
    try {
      perFile[s.name] = { rules: 0, matched: 0, keyframes: 0, keyframesUsed: 0, fonts: 0, fontsUsed: 0, samples: [] };
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(s.text);
      walk(sheet.cssRules, s.name);
    } catch (e) { failed.push(s.name); }
  });
  const toggles = document.querySelectorAll('[data-toggle], [data-bs-toggle], [data-dismiss], [data-bs-dismiss], [data-ride], [data-bs-ride]').length;
  return { sections, ruleCount, failed, perFile, toggles, title: document.title };
}

/* ---------- report ---------- */
const FILE_VERDICTS = {
  unused: 'Not used here',
  barely: 'Barely used',
  weak: 'Possibly used',
  used: 'Used',
  library: 'Library, in use',
  'library-unused': 'Library, nothing calls it',
  third: 'Third party'
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function report(data) {
  const VERDICTS = [['both', 'Looks and behaviour'], ['css', 'Looks only'], ['js', 'Behaviour only'], ['none', 'Nothing found']];
  const rows = (sec) => sec.list.map((t) =>
    '<tr data-v="' + t.verdict + '"><td><code>' + esc(t.name) + '</code></td><td>' + t.kind + '</td><td class="n">' + t.count + '</td>' +
    '<td><span class="v v-' + t.verdict + '">' + VERDICTS.find((v) => v[0] === t.verdict)[1] + '</span></td>' +
    '<td>' + (t.css.length ? t.css.map((c) => esc(c.file) + ' <i>(' + c.rules + ')</i>').join('<br>') : '') + '</td>' +
    '<td>' + (t.js.length ? t.js.map((j) => esc(j.file) + ' <i>(' + j.how + ')</i>').join('<br>') : '') + '</td>' +
    '<td>' + esc(t.markup.join(', ')) + '</td></tr>').join('');
  const secs = data.sections.map((sec, i) =>
    '<details><summary><b>' + (i + 1) + '. ' + esc(sec.label) + '</b> <span class="m">' +
    (sec.top >= 0 ? sec.top + 'px down, ' + sec.height + 'px tall' + (sec.position === 'fixed' || sec.position === 'sticky' ? ', ' + sec.position : '') + ' | ' : '') +
    sec.list.length + ' names: ' + VERDICTS.map((v) => sec.totals[v[0]] + ' ' + v[1].toLowerCase()).join(', ') + '</span></summary>' +
    '<table><thead><tr><th>Name</th><th>Type</th><th>Uses</th><th>Verdict</th><th>CSS files (rules that select it here)</th><th>JS files (how it is written)</th><th>Pointed at by</th></tr></thead><tbody>' +
    rows(sec) + '</tbody></table></details>').join('\n');
  const kb = (n) => (n < 1024 ? '&lt;1' : Math.round(n / 1024)) + ' KB';
  const badge = (f) => '<span class="v v-f-' + f.verdict + '">' + esc(FILE_VERDICTS[f.verdict]) + '</span>';
  const secList = (f) => (f.sections.length ? f.sections.join(', ') : '<span class="m">none</span>');
  const cssTable = '<table><thead><tr><th>Stylesheet</th><th>Size</th><th>Verdict</th><th>Rules that select something</th><th>Applied by the browser</th><th>Sections</th><th>Notes</th></tr></thead><tbody>' +
    data.stylesheets.map((f) => '<tr><td>' + esc(f.name) + '</td><td class="n">' + kb(f.bytes) + '</td><td>' + badge(f) + '</td>' +
      '<td class="n">' + f.matched + ' of ' + f.rules + '</td><td class="n">' + (f.applied == null ? '' : f.applied + '%') + '</td><td>' + secList(f) + '</td><td>' + esc(f.note) + '</td></tr>').join('') + '</tbody></table>';
  const jsTable = '<table><thead><tr><th>Script</th><th>Size</th><th>Verdict</th><th>Looks for</th><th>Ran</th><th>Sections</th><th>Notes</th></tr></thead><tbody>' +
    data.scripts.map((f) => '<tr><td>' + esc(f.name) + '</td><td class="n">' + kb(f.bytes) + '</td><td>' + badge(f) + '</td>' +
      '<td class="n">' + (f.looksFor ? f.found + ' of ' + f.looksFor + ' found' : '<span class="m">nothing by name</span>') + '</td><td class="n">' + (f.ran == null ? '' : f.ran + '%') + '</td><td>' + secList(f) + '</td><td>' + esc(f.note) + '</td></tr>').join('') + '</tbody></table>';
  const cand = data.stylesheets.concat(data.scripts).filter((f) => f.verdict === 'unused' || f.verdict === 'library-unused');
  const candBytes = cand.reduce((n, f) => n + f.bytes, 0);
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>Page audit: ' + esc(data.url) + '</title><style>' +
    'body{font:14px/1.45 system-ui,sans-serif;margin:24px;color:#1a1a1a}h1{font-size:22px;margin:0 0 4px}h2{font-size:17px;margin:28px 0 8px}' +
    '.m{color:#666;font-weight:400}table{border-collapse:collapse;width:100%;margin:8px 0 16px}th,td{border-bottom:1px solid #e3e3e3;padding:5px 8px;text-align:left;vertical-align:top}' +
    'th{background:#f5f6f8;font-size:12px}td.n{text-align:right}code{font-size:13px}i{color:#777;font-style:normal;font-size:12px}' +
    'details{border:1px solid #d9dce1;border-radius:6px;margin:8px 0;padding:8px 12px}summary{cursor:pointer}' +
    '.v{border-radius:10px;font-size:12px;padding:1px 8px;white-space:nowrap}.v-both{background:#e4ecfb}.v-css{background:#e6f4e6}.v-js{background:#fff1cc}.v-none{background:#f6dede}' +
    '.f label{margin-right:14px}.v-f-unused,.v-f-library-unused{background:#f6dede}.v-f-barely,.v-f-weak{background:#fff1cc}.v-f-used,.v-f-library{background:#e6f4e6}.v-f-third{background:#eee}' +
    '</style></head><body><h1>Page audit</h1><div class="m">' + esc(data.url) + ' | ' + data.width + 'px wide | ' + esc(data.when) + '</div>' +
    '<p>' + data.sections.length + ' sections, ' + data.stylesheets.length + ' stylesheets (' + data.ruleCount + ' rules), ' + data.scripts.length + ' scripts. ' +
    '<b>' + cand.length + ' removal candidates, ' + kb(candBytes) + '</b>' + (cand.length ? ': ' + cand.map((f) => esc(f.name)).join(', ') : '') + '.</p>' +
    '<p class="m">Candidates to check, not a safe-to-delete list: the audit sees the page as it loads and after one scroll, and does not click, hover or submit. Sizes are uncompressed.</p>' +
    '<h2>Stylesheets</h2>' + cssTable + '<h2>Scripts</h2>' + jsTable +
    '<h2>Sections</h2><p class="m">Every class, ID and data attribute in each section and what uses it. "Nothing found" means nothing loaded on this page uses the name; another page, a tag manager or a script that builds names at run time still might.</p>' +
    '<p class="f">Show: ' + VERDICTS.map((v) => '<label><input type="checkbox" checked value="' + v[0] + '"> ' + v[1] + '</label>').join('') + '</p>' + secs +
    '<script>document.querySelectorAll(".f input").forEach(function(c){c.addEventListener("change",function(){document.querySelectorAll("tr[data-v=\\""+c.value+"\\"]").forEach(function(r){r.style.display=c.checked?"":"none"})})})</script>' +
    '</body></html>';
}

/* ---------- coverage ---------- */
/* Share of a script that ran. Ranges nest (a function, then the blocks
   inside it), so paint the widest first and let inner ones overwrite. */
function ranPercent(entry) {
  const len = (entry.source || '').length;
  if (!len) return null;
  const mark = new Uint8Array(len);
  const ranges = [];
  entry.functions.forEach((f) => f.ranges.forEach((r) => ranges.push(r)));
  ranges.sort((a, b) => (b.endOffset - b.startOffset) - (a.endOffset - a.startOffset));
  ranges.forEach((r) => mark.fill(r.count > 0 ? 1 : 0, r.startOffset, Math.min(r.endOffset, len)));
  let n = 0;
  for (let i = 0; i < len; i++) n += mark[i];
  return Math.round((n / len) * 100);
}

const LIBRARIES = [
  { name: 'jQuery', is: (f) => /jquery[-.\w]*\.js/i.test(f.url) && !/jquery[-.](ui|migrate)|\.jquery\./i.test(f.url) && f.text.length > 30000, calledBy: /\bjQuery\b|\$\(|\$\.\w/ },
  { name: 'Slick carousel', is: (f) => f.text.indexOf('slick-initialized') > -1 && f.text.length > 30000, calledBy: /\.slick\(/ },
  { name: 'Bootstrap', is: (f) => /bootstrap[-.\w]*\.js/i.test(f.url) && f.text.length > 20000, calledBy: /\.(?:modal|collapse|dropdown|tooltip|popover|tab|carousel)\(|\bbootstrap\.\w/, markup: true }
];

/* ---------- one page ---------- */
async function audit(browser, url) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const css = new Map();
  const js = new Map();
  page.on('response', async (res) => {
    const type = res.request().resourceType();
    if (type !== 'stylesheet' && type !== 'script') return;
    try { (type === 'stylesheet' ? css : js).set(res.url(), await res.text()); } catch (e) { /* body gone (redirect, aborted) */ }
  });
  await page.coverage.startJSCoverage({ resetOnNavigation: false });
  await page.coverage.startCSSCoverage({ resetOnNavigation: false });
  console.log('\nLoading ' + url + ' at ' + width + 'px ...');
  await page.goto(url, { waitUntil: 'load', timeout: 90000 });
  await page.waitForTimeout(4000);
  /* Scroll through once so lazy sections and their files load. */
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(1500);
  const ran = {};
  (await page.coverage.stopJSCoverage()).forEach((e) => { if (e.url) ran[e.url] = ranPercent(e); });
  const applied = {};
  (await page.coverage.stopCSSCoverage()).forEach((e) => {
    if (!e.url || !e.text) return;
    applied[e.url] = Math.round((e.ranges.reduce((n, r) => n + (r.end - r.start), 0) / e.text.length) * 100);
  });

  const inline = await page.evaluate(() => ({
    styles: Array.prototype.map.call(document.querySelectorAll('style'), (s) => s.textContent),
    scripts: Array.prototype.filter.call(document.querySelectorAll('script:not([src])'), (s) => !s.type || /javascript|module/.test(s.type)).map((s) => s.textContent),
    handlers: Array.prototype.map.call(document.querySelectorAll('[onclick],[onchange],[onsubmit],[onload]'), (e) => ['onclick', 'onchange', 'onsubmit', 'onload'].map((a) => e.getAttribute(a) || '').join(';')).join('\n')
  }));

  const sheets = [];
  css.forEach((text, u) => sheets.push({ name: shortName(u), url: u, text }));
  inline.styles.forEach((text, i) => { if (text.trim()) sheets.push({ name: 'inline <style> ' + (i + 1), url: '', text }); });
  const scripts = [];
  js.forEach((text, u) => scripts.push({ name: shortName(u), url: u, text }));
  inline.scripts.forEach((text, i) => { if (text.trim()) scripts.push({ name: 'inline <script> ' + (i + 1), url: '', text }); });
  if (inline.handlers.trim()) scripts.push({ name: 'inline on* handlers', url: '', text: inline.handlers });
  /* Two files can share a name (same file name on two hosts or
     folders); keep them apart. */
  [sheets, scripts].forEach((list) => {
    const seen = {};
    list.forEach((f) => { seen[f.name] = (seen[f.name] || 0) + 1; if (seen[f.name] > 1) f.name += ' (' + seen[f.name] + ')'; });
  });

  const found = await page.evaluate(analyse, sheets.map((s) => ({ name: s.name, text: s.text })));
  await page.close();

  /* Every name on the page, for "does what the script looks for exist". */
  const onPage = new Set();
  found.sections.forEach((sec) => Object.keys(sec.tokens).forEach((n) => onPage.add(n)));

  const scans = scripts.map((s) => Object.assign({ name: s.name, thirdParty: !!s.url && !s.url.startsWith(SITE) }, scanScript(s.text)));
  const cssReach = {};
  const jsReach = {};
  const jsStrong = {};
  const jsWeak = {};
  const sections = found.sections.filter((s) => Object.keys(s.tokens).length).map((sec, i) => {
    const totals = { both: 0, css: 0, js: 0, none: 0 };
    const list = Object.keys(sec.tokens).map((name) => {
      const t = sec.tokens[name];
      const cssHits = Object.keys(t.css).map((file) => ({ file, rules: t.css[file] }));
      const bareName = t.kind === 'data' ? name : name.slice(1);
      const jsHits = [];
      scans.forEach((sc) => {
        const asSel = t.kind !== 'data' && sc.sel.has(name);
        /* A bare word in a third-party library (tag manager, analytics,
           forms) is nearly always a coincidence; only a written-out
           selector counts there. data- attributes are specific enough
           to keep. */
        const asWord = sc.bare.has(bareName) && (!sc.thirdParty || t.kind === 'data');
        if (!asSel && !asWord) return;
        jsHits.push({ file: sc.name, how: asSel ? 'selector' : 'word' });
        /* Strong: written as a selector, or an ID or data attribute by
           name. A bare word that happens to equal a class is weak. */
        const bucket = (asSel || t.kind !== 'class') ? jsStrong : jsWeak;
        (bucket[sc.name] = bucket[sc.name] || new Set()).add(name);
      });
      const verdict = cssHits.length && (jsHits.length || t.markup.length) ? 'both' : cssHits.length ? 'css' : (jsHits.length || t.markup.length) ? 'js' : 'none';
      totals[verdict]++;
      cssHits.forEach((c) => { (cssReach[c.file] = cssReach[c.file] || new Set()).add(i + 1); });
      jsHits.forEach((j) => { (jsReach[j.file] = jsReach[j.file] || new Set()).add(i + 1); });
      return { name, kind: t.kind, count: t.count, verdict, css: cssHits, js: jsHits, markup: t.markup };
    }).sort((a, b) => ['both', 'js', 'css', 'none'].indexOf(a.verdict) - ['both', 'js', 'css', 'none'].indexOf(b.verdict) || a.name.localeCompare(b.name));
    return { label: sec.label, top: sec.top, height: sec.height, position: sec.position, totals, list };
  });
  const reach = (map, name) => (map[name] ? Array.from(map[name]).sort((a, b) => a - b) : []);

  const stylesheets = sheets.map((f) => {
    const pf = found.perFile[f.name] || { rules: 0, matched: 0, keyframes: 0, keyframesUsed: 0, fonts: 0, fontsUsed: 0, samples: [] };
    const extras = pf.keyframesUsed + pf.fontsUsed;
    const imports = (f.text.match(/@import\b/g) || []).length;
    const share = pf.rules ? pf.matched / pf.rules : 0;
    let verdict = 'used';
    if (found.failed.indexOf(f.name) > -1) verdict = 'weak';
    else if (!pf.matched && !extras) verdict = 'unused';
    else if (pf.matched <= 3 || share < 0.03) verdict = 'barely';
    const notes = [];
    if (found.failed.indexOf(f.name) > -1) notes.push('could not be read');
    if (verdict === 'barely' && pf.samples.length) notes.push('only: ' + pf.samples.slice(0, 6).join(' | '));
    if (pf.fonts) notes.push(pf.fontsUsed + ' of ' + pf.fonts + ' fonts in use');
    if (pf.keyframes) notes.push(pf.keyframesUsed + ' of ' + pf.keyframes + ' animations in use');
    if (imports) notes.push(imports + ' @import not followed');
    return { name: f.name, url: f.url, bytes: f.text.length, verdict, rules: pf.rules, matched: pf.matched, applied: f.url in applied ? applied[f.url] : null, sections: reach(cssReach, f.name), note: notes.join('; ') };
  });

  const scriptRows = scripts.map((f, idx) => {
    const sc = scans[idx];
    const strong = jsStrong[f.name] ? Array.from(jsStrong[f.name]) : [];
    const weak = jsWeak[f.name] ? Array.from(jsWeak[f.name]) : [];
    const looksFor = sc.sel.size;
    let foundCount = 0;
    sc.sel.forEach((n) => { if (onPage.has(n)) foundCount++; });
    const lib = LIBRARIES.find((l) => l.is(f));
    const notes = [];
    let verdict;
    if (sc.thirdParty) {
      verdict = 'third';
    } else if (lib) {
      const callers = scripts.filter((o) => o !== f && !LIBRARIES.some((l) => l.is(o)) && lib.calledBy.test(o.text)).map((o) => o.name);
      const viaMarkup = lib.markup && found.toggles > 0;
      verdict = callers.length || viaMarkup ? 'library' : 'library-unused';
      notes.push(lib.name + (callers.length ? ', called by ' + callers.slice(0, 5).join(', ') + (callers.length > 5 ? ' and ' + (callers.length - 5) + ' more' : '') : ''));
      if (viaMarkup) notes.push(found.toggles + ' data-toggle style attributes on the page');
    } else if (strong.length) {
      verdict = 'used';
      notes.push('finds ' + strong.slice(0, 6).join(', ') + (strong.length > 6 ? ' and ' + (strong.length - 6) + ' more' : ''));
    } else if (looksFor === 0 && !weak.length) {
      /* Names nothing on the page: a helper, a config block, or code
         that builds its selectors at run time. Not judged by name. */
      verdict = 'weak';
      notes.push('does not name anything on the page; judge by what it does');
    } else if (weak.length) {
      verdict = 'weak';
      notes.push('matches by word only, not as a selector: ' + weak.slice(0, 6).join(', '));
    } else {
      verdict = 'unused';
      const wanted = Array.from(sc.sel).slice(0, 6).join(', ');
      notes.push('looks for ' + wanted + (sc.sel.size > 6 ? ' and ' + (sc.sel.size - 6) + ' more' : '') + '; none on this page');
    }
    return { name: f.name, url: f.url, bytes: f.text.length, verdict, thirdParty: sc.thirdParty, looksFor, found: foundCount, ran: f.url in ran ? ran[f.url] : null, sections: reach(jsReach, f.name), note: notes.join('; ') };
  });

  const data = {
    url, width, when: new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC', title: found.title,
    ruleCount: found.ruleCount, sections, stylesheets, scripts: scriptRows
  };
  const slug = toSlug(url);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, slug + '.json'), JSON.stringify(data, null, 1));
  fs.writeFileSync(path.join(OUT_DIR, slug + '.html'), report(data));

  const show = (title, list) => {
    console.log('\n  ' + title);
    list.forEach((f) => console.log('    ' + FILE_VERDICTS[f.verdict].padEnd(26) + (f.bytes < 1024 ? '<1' : String(Math.round(f.bytes / 1024))).padStart(4) + ' KB  ' + f.name.slice(0, 44).padEnd(44) + '  ' + (f.note || '').slice(0, 90)));
  };
  const order = ['unused', 'library-unused', 'barely', 'weak', 'used', 'library', 'third'];
  const byVerdict = (a, b) => order.indexOf(a.verdict) - order.indexOf(b.verdict) || b.bytes - a.bytes;
  console.log(sections.length + ' sections, ' + sheets.length + ' stylesheets (' + found.ruleCount + ' rules), ' + scripts.length + ' scripts');
  show('Stylesheets', stylesheets.slice().sort(byVerdict));
  show('Scripts', scriptRows.filter((f) => f.verdict !== 'third' && f.url).sort(byVerdict));
  console.log('\n  Report: ' + path.relative(ROOT, path.join(OUT_DIR, slug + '.html')));
  return Object.assign({ slug }, data);
}

/* ---------- several pages side by side ---------- */
function comparison(results) {
  const rows = {};
  results.forEach((r, i) => {
    r.stylesheets.concat(r.scripts).forEach((f) => {
      if (!f.url) return;
      /* Same file with a different ?v= is still the same file. */
      const key = f.url.split('?')[0];
      const row = rows[key] = rows[key] || { name: f.name, bytes: f.bytes, kind: r.stylesheets.indexOf(f) > -1 ? 'CSS' : 'JS', cells: [] };
      row.cells[i] = f.verdict;
    });
  });
  const list = Object.keys(rows).map((u) => rows[u]).filter((r) => r.cells.some((c) => c && c !== 'third'));
  const idle = (c) => c === 'unused' || c === 'library-unused';
  list.forEach((r) => {
    const loaded = r.cells.filter(Boolean);
    r.summary = loaded.every(idle) ? 'Unused on every page checked' : loaded.some(idle) ? 'Unused on ' + loaded.filter(idle).length + ' of ' + loaded.length + ' pages' : '';
    r.rank = loaded.every(idle) ? 0 : loaded.some(idle) ? 1 : 2;
  });
  list.sort((a, b) => a.rank - b.rank || b.bytes - a.bytes);
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Page audit: comparison</title><style>' +
    'body{font:14px/1.45 system-ui,sans-serif;margin:24px;color:#1a1a1a}h1{font-size:22px;margin:0 0 4px}.m{color:#666}table{border-collapse:collapse;width:100%;margin:12px 0}' +
    'th,td{border-bottom:1px solid #e3e3e3;padding:5px 8px;text-align:left;vertical-align:top}th{background:#f5f6f8;font-size:12px}td.n{text-align:right}' +
    '.v{border-radius:10px;font-size:12px;padding:1px 8px;white-space:nowrap}.v-f-unused,.v-f-library-unused{background:#f6dede}.v-f-barely,.v-f-weak{background:#fff1cc}.v-f-used,.v-f-library{background:#e6f4e6}' +
    '</style></head><body><h1>Page audit: files across ' + results.length + ' pages</h1>' +
    '<p class="m">A file unused on every page can come out of the shared template. One unused on some pages only needs loading where it is used. Blank = not loaded on that page. Third-party scripts are left out.</p>' +
    '<table><thead><tr><th>File</th><th>Type</th><th>Size</th><th>Across pages</th>' + results.map((r) => '<th><a href="' + esc(r.slug) + '.html">' + esc(new URL(r.url).pathname) + '</a></th>').join('') + '</tr></thead><tbody>' +
    list.map((r) => '<tr><td>' + esc(r.name) + '</td><td>' + r.kind + '</td><td class="n">' + (r.bytes < 1024 ? '&lt;1' : Math.round(r.bytes / 1024)) + ' KB</td><td>' + esc(r.summary) + '</td>' +
      results.map((x, i) => '<td>' + (r.cells[i] ? '<span class="v v-f-' + r.cells[i] + '">' + esc(FILE_VERDICTS[r.cells[i]]) + '</span>' : '') + '</td>').join('') + '</tr>').join('') +
    '</tbody></table></body></html>';
}

/* ---------- main ---------- */
const { chromium } = await import('playwright');
const browser = await chromium.launch();
const results = [];
for (const t of targets) {
  try { results.push(await audit(browser, toUrl(t))); }
  catch (e) { console.log('  Failed: ' + toUrl(t) + '  ' + String(e.message).split('\n')[0]); }
}
await browser.close();
if (results.length > 1) {
  fs.writeFileSync(path.join(OUT_DIR, 'index.html'), comparison(results));
  console.log('\nComparison: ' + path.relative(ROOT, path.join(OUT_DIR, 'index.html')));
}
