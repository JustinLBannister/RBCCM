/* =========================================================================
   rbccm-filtered-content - SINGLE CONSOLIDATED JS
   ========================================================================= */

/* ---------- PART 1: filter engine (ported from filter-by.js) ---------- */

/* =========================================================================
   Filter Component (shared)
   -------------------------------------------------------------------------
   Vanilla JS, no dependencies. Self-contained IIFE. Idempotent.

   ---- Container-driven API ---------------------------------------------
   Author provides a single `data-container` selector on the filter root.
   The filter then:
     1. Finds every element inside that container with `[data-search-text]`
        (or a custom selector via `data-item-selector`)
     2. Auto-injects an empty-state block and pagination nav at the end
        of the container (unless the author already placed them there)
     3. Filters + paginates the item set as inputs change

   ---- Dimension-agnostic dropdowns -------------------------------------
   Every dropdown in the filter markup has `data-filter="<dim>"` (e.g.
   "year", "region", "topic", "platform", "conference"). On init the
   JS:
     - Scans all items for unique values of `data-<dim>`
     - Populates the dropdown with one option per unique value
     - If ZERO unique values are found, HIDES the dropdown's wrapper
       entirely (until content ops backfills the tag on articles)

   This means authors can drop any number of dropdowns into the filter
   UI - the JS handles auto-populate, hide-if-empty, and match logic
   without code changes. Add a new filter dimension by:
     1. Adding a <select data-filter="topic"> to the filter markup
     2. Emitting data-topic="..." on the items

   ---- Multi-value item attributes --------------------------------------
   Item data attributes can carry multiple values, whitespace / comma /
   slash separated. e.g. data-topic="healthcare energy-transition"
   or data-region="UK/US". The match logic checks if the selected
   dropdown value is any of the item's split values.

   ---- Region bucketing (special) ---------------------------------------
   The `region` dimension uses bucketing: dropdown values are bucket keys
   (e.g. "europe") that expand to raw ISO codes via REGION_BUCKETS.
   Other dimensions use exact match.

   ---- Data contract on filtered items -----------------------------------
     data-<dim>      value(s) for the dropdown labelled data-filter="<dim>"
     data-search-text lowercased searchable haystack (required to be found)

   ---- Free-text search scope --------------------------------------------
   Search matches data-search-text (title + description) PLUS every
   registered dropdown dimension, so typing "financial" also returns
   everything tagged data-topic="financial-institutions", and "europe"
   returns everything tagged data-region="de".
   Hyphens are flattened to spaces on both the query and the haystack, so
   slugged values match either way ("financial institutions" == the slug).
   Region codes are reverse-mapped to their bucket key + label first, since
   nobody searches "de" - see haystackFor() / regionSearchTerms().

   ---- Plural + synonym handling -----------------------------------------
   Query "financials" would normally miss "financial institutions" because
   the substring match is too literal. normalizeSearch() therefore also:
     1. Applies a phrase-level SEARCH_SYNONYMS lookup (whole-query match)
        so common paraphrases route to the canonical taxonomy label
        (e.g. "financial services" -> "financial institutions").
     2. Strips trailing "s" per word so plurals fold onto their singular
        (financials -> financial, services -> service). Skips short words
        (<=3 chars) and double-s words (class -> class, not clas).
   Both are applied to query AND haystack so they stay in sync.
   ========================================================================= */

(function () {
  'use strict';

  var REGION_BUCKETS = {
    'global': ['global'],
    'us':     ['us', 'usa', 'global'],   /* TEMP: US matches Global until DCR adds a real "us" option */
    'canada': ['ca', 'canada'],
    'europe': ['be', 'fr', 'de', 'it', 'ie', 'lu', 'ch', 'gb', 'uk', 'ae', 'europe', 'emea'],
    'apac':   ['au', 'hk', 'my', 'sg', 'apac', 'asia', 'asia-pacific']
  };

  /* Order buckets appear in the Region dropdown. */
  var REGION_ORDER = ['global', 'us', 'canada', 'europe', 'apac'];

  var REGION_LABELS = {
    'global': 'Global',
    'us':     'US',
    'canada': 'Canada',
    'europe': 'Europe',
    'apac':   'APAC'
  };

  /* Known acronyms -> keep uppercase in display labels rather than
     title-casing them into "Us", "Apac", etc. */
  var ACRONYM_LABELS = {
    'apac':  'APAC',
    'us':    'US',
    'usa':   'USA',
    'uk':    'UK',
    'ai':    'AI',
    'esg':   'ESG',
    'emea':  'EMEA'
  };

  /* Whole-query synonyms - route common paraphrases to the canonical
     taxonomy phrase so search finds articles tagged under the official
     Topic label. Applied by normalizeSearch() before the plural strip.
     Keys and values are lowercased, hyphen-flattened, whitespace-collapsed
     - i.e. the same shape normalizeSearch produces. Extend as content ops
     identifies gaps between what editors write and what users type. */
  var SEARCH_SYNONYMS = {
    'financial services': 'financial institutions'
  };

  /* Canonical Topic labels - kebab-case DCR values map to human-readable
     labels with proper spaces and ampersands. Matches the July 2 taxonomy
     Joe locked in (9 topics). Add here when new topics land in the DCR. */
  var TOPIC_LABELS = {
    'energy':                          'Energy',
    'energy-transition':               'Energy Transition',
    'financial-institutions':          'Financial Institutions',
    'healthcare':                      'Healthcare',
    'industrials':                     'Industrials',
    'markets-economics':               'Markets & Economics',
    'mining-materials':                'Mining & Materials',
    'power-utilities-infrastructure':  'Power, Utilities & Infrastructure',
    'technology-innovation':           'Technology & Innovation'
  };

  /* Type dropdown labels -- ITM preset uses "press" and "media" as the
     raw data-type tokens, but the dropdown should read "News release"
     and "Media coverage" (matching the eyebrow labels on the cards
     themselves). Applied via formatValue() below. */
  var TYPE_LABELS = {
    'press':  'News release',
    'media':  'Media coverage'
  };

  /* Transaction type dropdown (deals preset). Items carry the slug; the
     dropdown, chips and empty message show the canonical label, in the
     canonical order used by the transactions page (filter-deals.js) -
     not title-cased slugs in alphabetical order. */
  var TRANSACTION_TYPE_LABELS = {
    'mergers-and-acquisitions': 'Mergers and Acquisitions',
    'equity-capital-markets':   'Equity Capital Markets',
    'debt-capital-markets':     'Debt Capital Markets',
    'gold-stream':              'Gold Stream'
  };
  var TRANSACTION_TYPE_SLUG_ORDER = [
    'mergers-and-acquisitions',
    'equity-capital-markets',
    'debt-capital-markets',
    'gold-stream'
  ];

  var DEFAULT_STRINGS = {
    emptyHeading:           'No results found',
    emptyMessage:           "We couldn't find any results that match your current filters.",
    emptyMessageEmphasis:   'Try adjusting your filters or search terms.',
    emptyMessageSubject:    '',
    emptyClearLabel:        'Clear filters',
    prevPageLabel:          'Previous page',
    nextPageLabel:          'Next page',
    pageBtnLabel:           'Page {n}',
    pageOfLabel:            'Page {n} of {total}',
    pageCurrentSuffix:      ', current page',
    ellipsis:               '\u2026'
  };

  var STRING_ATTRS = {
    emptyHeading:           'data-empty-heading',
    emptyMessage:           'data-empty-message',
    emptyMessageEmphasis:   'data-empty-message-emphasis',
    emptyMessageSubject:    'data-empty-message-subject',
    emptyClearLabel:        'data-empty-clear-label',
    prevPageLabel:          'data-prev-page-label',
    nextPageLabel:          'data-next-page-label',
    pageBtnLabel:           'data-page-btn-label',
    pageOfLabel:            'data-page-of-label',
    pageCurrentSuffix:      'data-page-current-suffix',
    ellipsis:               'data-ellipsis'
  };

  var EMPTY_ICON_SVG = '<svg class="rbccm-filtered-content__empty-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 43 43" fill="none" aria-hidden="true">'
    + '<circle cx="17" cy="17" r="12" stroke="currentColor" stroke-width="2.5"/>'
    + '<line x1="25.5" y1="25.5" x2="37" y2="37" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>'
    + '</svg>';

  function fmt(template, vars) {
    return String(template).replace(/\{(\w+)\}/g, function (_, k) {
      return (vars && vars[k] != null) ? vars[k] : '';
    });
  }

  function readStrings(filterRoot) {
    var strings = {};
    for (var key in DEFAULT_STRINGS) {
      if (!DEFAULT_STRINGS.hasOwnProperty(key)) continue;
      var attrVal = filterRoot.getAttribute(STRING_ATTRS[key]);
      strings[key] = (attrVal != null && attrVal !== '') ? attrVal : DEFAULT_STRINGS[key];
    }
    return strings;
  }

  /* Split a raw attribute value into normalized tokens.
     Handles space, comma, and slash separators. Lowercases everything. */
  function tokenize(raw) {
    if (!raw) return [];
    return String(raw).toLowerCase().split(/[\s,\/]+/).filter(Boolean);
  }

  /* Format a raw value into a display label for a given dimension.
     Month YYYY-MM -> "Month YYYY". Other dimensions get title-cased with
     hyphens replaced by spaces. */
  /* Option labels authored on the items themselves: an item with
     data-company="t-rowe-price" data-company-label="T. Rowe Price" makes
     the dropdown, chips and empty message read "T. Rowe Price" rather
     than a title-cased slug. Filled by buildCustomDropdown. */
  var VALUE_LABELS = {};

  function formatValue(value, dim) {
    if (!value) return value;
    if (VALUE_LABELS[dim] && VALUE_LABELS[dim][value]) return VALUE_LABELS[dim][value];
    /* Year is already display-ready ("2025", "2026") - pass through. */
    if (dim === 'year') {
      return value;
    }
    if (dim === 'region') {
      return REGION_LABELS[value.toLowerCase()] || value;
    }
    if (dim === 'topic') {
      /* Canonical taxonomy label wins so ampersands, commas, and casing
         match Joe's spreadsheet exactly. Falls back to generic title-case
         for unknown topics (new taxonomy entries not yet added to map). */
      return TOPIC_LABELS[value.toLowerCase()] || genericTitleCase(value);
    }
    if (dim === 'type') {
      /* ITM type tokens ("press" / "media") map to human labels
         "News release" / "Media coverage" so the dropdown option
         reads the same way as the eyebrow on the card itself. */
      return TYPE_LABELS[value.toLowerCase()] || genericTitleCase(value);
    }
    if (dim === 'transaction-type') {
      return TRANSACTION_TYPE_LABELS[value.toLowerCase()] || genericTitleCase(value);
    }
    /* Generic fallback for any other dimension: title-case each word,
       keep known acronyms all-caps ("apac" -> "APAC", not "Apac"). */
    return genericTitleCase(value);
  }

  function genericTitleCase(value) {
    return value.replace(/[-_]+/g, ' ').replace(/\S+/g, function (word) {
      var lower = word.toLowerCase();
      if (ACRONYM_LABELS[lower]) return ACRONYM_LABELS[lower];
      return word.charAt(0).toUpperCase() + word.substring(1).toLowerCase();
    });
  }

  /* Range filter values. `amount` is in millions (the deals adapter turns
     "US$2.34 billion" into 2340) and displays the same way as the
     transactions page filter-deals.js: $250M, $2.3B. */
  function formatAmountMillions(v) {
    if (!isFinite(v)) return '';
    if (v >= 1000) return '$' + (v / 1000).toFixed(1).replace(/\.0$/, '') + 'B';
    return '$' + Math.round(v) + 'M';
  }
  function formatRangeValue(dim, v) {
    return dim === 'amount' ? formatAmountMillions(v) : String(v);
  }

  /* Items marked data-unfiltered-only="true" (pending deals) appear in the
     default unfiltered list but drop out as soon as any filter is active,
     and never feed the dropdown options or counts. Matches filter-deals.js,
     which builds options from closed deals and filters closed deals only. */
  function isUnfilteredOnly(item) {
    return item.getAttribute('data-unfiltered-only') === 'true';
  }

  function ensureEmptyState(container, isDark) {
    var existing = container.querySelector('.rbccm-filtered-content__empty');
    if (existing) {
      if (isDark) existing.classList.add('rbccm-filtered-content__empty--dark');
      return existing;
    }
    var el = document.createElement('div');
    el.className = 'rbccm-filtered-content__empty' + (isDark ? ' rbccm-filtered-content__empty--dark' : '');
    container.appendChild(el);
    return el;
  }

  function ensurePaginationHost(container) {
    var existing = container.querySelector('.rbccm-filtered-content__pagination-host');
    if (existing) return existing;
    var el = document.createElement('div');
    el.className = 'rbccm-filtered-content__pagination-host';
    container.appendChild(el);
    return el;
  }

  /* Active-filter chip row. Auto-injected as the last child of the
     `.__filter-inner` wrapper so it appears directly below the filter
     controls. Starts hidden -- syncChips() below toggles visibility. */
  function ensureChipRow(filterRoot) {
    var inner = filterRoot.querySelector('.rbccm-filtered-content__filter-inner')
             || filterRoot;
    var existing = inner.querySelector(':scope > .rbccm-filtered-content__chip-row');
    if (existing) return existing;
    var el = document.createElement('div');
    el.className = 'rbccm-filtered-content__chip-row';
    el.setAttribute('role', 'list');
    el.setAttribute('aria-label', 'Active filters');
    el.hidden = true;
    inner.appendChild(el);
    return el;
  }

  function bindFilter(filterRoot) {
    if (filterRoot.getAttribute('data-filter-bound') === 'true') return;
    filterRoot.setAttribute('data-filter-bound', 'true');

    var strings        = readStrings(filterRoot);
    var isDark         = filterRoot.classList.contains('rbccm-filtered-content--dark');
    var containerSel   = filterRoot.getAttribute('data-container');
    var container      = containerSel ? document.querySelector(containerSel) : null;

    if (!container) {
      console.warn('[rbccm-filtered-content__filter] No container found for selector:', containerSel);
      return;
    }

    var itemSelector   = filterRoot.getAttribute('data-item-selector') || '[data-search-text], [data-title]';
    var pageSize       = parseInt(filterRoot.getAttribute('data-page-size'), 10) || 0;
    /* Optional "when filter is active" page size. Editorial pattern: default
       view shows a hero + few items (page-size=4); active filtering flips
       to a denser utilitarian view (page-size-filtered=6). Falls back to
       the default page size if not set. */
    var filteredPageSize = parseInt(filterRoot.getAttribute('data-page-size-filtered'), 10) || pageSize;
    /* Optional page size below 768px (both default and filtered views).
       The resize handler re-applies, so crossing the breakpoint repaginates. */
    /* The ETF Innovators preset shows 3 on phones unless the attribute
       says otherwise (data-page-size-mobile="0" turns that off). */
    var mobileAttr = filterRoot.getAttribute('data-page-size-mobile');
    var mobilePageSize = mobileAttr != null && mobileAttr !== ''
      ? (parseInt(mobileAttr, 10) || 0)
      : ((filterRoot.closest && filterRoot.closest('.rbccm-filtered-content--etf-innovators')) ? 3 : 0);
    function isMobileViewport() {
      return !!(mobilePageSize > 0 && window.matchMedia && window.matchMedia('(max-width: 767px)').matches);
    }
    /* Multi-select dropdowns: a visitor can tick several values in one
       dropdown (Company: A or B) and the list keeps items matching any
       of them; different dropdowns still combine (Company AND Year).
       On for the ETF Innovators preset; data-multi-select="true" /
       "false" on the root turns it on or off for any preset. A
       dropdown's value is then its ticked values joined by commas,
       which is also how it is written to the URL (?company=a,b).
       The list has tick boxes with "Clear" and "Show results" under
       them: ticks only take effect on "Show results", and closing
       the list any other way drops ticks that were not applied. */
    var multiAttr = filterRoot.getAttribute('data-multi-select');
    var isMultiSelect = multiAttr === 'true' ||
      (multiAttr !== 'false' && !!(filterRoot.closest && filterRoot.closest('.rbccm-filtered-content--etf-innovators')));
    /* Dropdowns that take one value at a time inside the multi-select
       look (round marks, not tick boxes): data-single-select="year"
       on the root, several names separated by spaces or commas. */
    var singleDims = tokenize(filterRoot.getAttribute('data-single-select') || '');
    /* How ticks in different dropdowns combine. "any" (the multi-select
       default): an item shows when it matches any ticked value in any
       dropdown, so Company "Vanguard" + Year "2023" lists Vanguard's
       episodes and every 2023 episode. "all": it must match a ticked
       value in every dropdown that has ticks (set
       data-filter-match="all" on the root). Search text and range
       filters always narrow the result. */
    var matchAttr = filterRoot.getAttribute('data-filter-match');
    var matchAny = matchAttr === 'any' || (isMultiSelect && matchAttr !== 'all');
    function selectedList(val) {
      if (!val) return [];
      if (!isMultiSelect) return [val];
      return String(val).split(',').map(function (v) { return v.trim(); }).filter(Boolean);
    }
    var allItems       = container.querySelectorAll(itemSelector);
    var emptyState     = ensureEmptyState(container, isDark);
    var paginationHost = ensurePaginationHost(container);
    var chipRow        = ensureChipRow(filterRoot);

    /* -------- Lazy per-year loading --------
       When the ITM component has a full archive available at per-year URLs
       (e.g. /en/about-us/data/{year}), the XSL can seed the initial DOM
       with just the current year and let the JS fetch older years on
       demand as the user selects them from the Year dropdown.

       Two data attributes control this:
         data-available-years        comma-separated list of years the
                                     Year dropdown should offer, e.g.
                                     "2010,2011,...,2026". When present,
                                     Year dropdown is built from this
                                     list instead of auto-populating from
                                     items already in the DOM.
         data-year-feed-template     URL template with {year} placeholder,
                                     e.g. "/en/about-us/data/{year}". On
                                     year select, if no items exist in the
                                     DOM for that year, JS fetches this
                                     URL, parses the <news> nodes, and
                                     injects <li>s into the container
                                     before running the filter.

       yearLoadedCache tracks which years are known-loaded in the DOM
       so re-selecting a year doesn't re-fetch. Seeded lazily on first
       year-select from whatever items are already in the DOM. */
    var availableYears   = (filterRoot.getAttribute('data-available-years') || '').split(/[\s,]+/).filter(Boolean);
    var yearFeedTemplate = filterRoot.getAttribute('data-year-feed-template') || '';
    /* ETF Innovators loads its own feeds: the year archive settings
       (meant for In the Media) are ignored there even when filled in. */
    if (filterRoot.closest && filterRoot.closest('.rbccm-filtered-content--etf-innovators')) {
      availableYears = [];
      yearFeedTemplate = '';
    }
    var yearLoadedCache  = null;

    /* Track link URLs already present in the DOM so lazy-fetched
       archives can dedup against them. Rebuilt every time we seed
       (i.e. same time as yearLoadedCache). */
    var seededLinkSet = null;

    function isYearLoaded(year) {
      if (!yearLoadedCache) {
        yearLoadedCache = {};
        seededLinkSet   = {};
        for (var i = 0; i < allItems.length; i++) {
          var y = allItems[i].getAttribute('data-year');
          if (y) yearLoadedCache[y] = true;
          var a = allItems[i].querySelector('a[href]');
          if (a) seededLinkSet[a.getAttribute('href')] = true;
        }
        /* The CURRENT year (first entry in availableYears) is seeded
           from a MetaQueryExternal capped at 200 items, so it may only
           cover recent months. Treat it as NOT loaded so selecting it
           triggers the archive fetch (which returns the full year with
           ?qPagesize=500). Dedup by link URL below prevents dupes. */
        if (availableYears.length > 0) {
          delete yearLoadedCache[availableYears[0]];
        }
      }
      return !!yearLoadedCache[year];
    }

    /* Fetch one year's archive. On the RBC archive endpoints, a URL like
       /en/about-us/data/2025 actually returns items spanning 2025 back
       through the earliest available year (2010) - one endpoint = all
       history from that year down. So instead of trusting the year arg
       to stamp items, we parse each <date> for its real year and mark
       every year we actually saw as loaded. If the requested year has
       no dedicated endpoint (404 / empty), we fall back to the earliest
       available year (last entry in availableYears), which is the
       master archive on the RBC feed. */
    /* Insert N skeleton row placeholders into the list. Sized to
       roughly match the real ITM item shape so the container height
       stays consistent when real items land. Skeleton rows use their
       own class (not `__item`) so filter/pagination logic ignores
       them. */
    function injectSkeletonRows(count) {
      var listEl = container.matches && container.matches('ul')
        ? container
        : (container.querySelector && container.querySelector('.rbccm-filtered-content__list'))
            || container;
      if (!listEl) return;
      var frag = document.createDocumentFragment();
      for (var i = 0; i < count; i++) {
        var li = document.createElement('li');
        li.className = 'rbccm-filtered-content__skeleton-row';
        li.setAttribute('aria-hidden', 'true');
        li.innerHTML =
          '<div class="rbccm-filtered-content__skeleton-row-bar rbccm-filtered-content__skeleton-row-bar--title"></div>' +
          '<div class="rbccm-filtered-content__skeleton-row-bar rbccm-filtered-content__skeleton-row-bar--footer"></div>';
        frag.appendChild(li);
      }
      listEl.appendChild(frag);
    }

    function removeSkeletonRows() {
      var rows = container.querySelectorAll('.rbccm-filtered-content__skeleton-row');
      for (var i = 0; i < rows.length; i++) {
        rows[i].parentNode && rows[i].parentNode.removeChild(rows[i]);
      }
    }

    function fetchYearArchive(year) {
      if (!yearFeedTemplate) return Promise.resolve();
      /* Loading state - hide real items via `.is-lazy-loading` on
         root and inject skeleton rows in their place. Clear on
         success OR failure so a failed fetch doesn't leave the
         list stuck in skeleton mode. */
      container.classList.add('is-lazy-loading');
      injectSkeletonRows(pageSize > 0 ? pageSize : 6);
      var clear = function () {
        container.classList.remove('is-lazy-loading');
        removeSkeletonRows();
      };
      return fetchYearArchiveUrl(yearFeedTemplate.replace('{year}', year), year, true)
        .then(function (r) { clear(); return r; }, function (e) { clear(); throw e; });
    }

    function fetchYearArchiveUrl(url, requestedYear, allowFallback) {
      return fetch(url).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      }).then(function (xmlStr) {
        var doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
        if (!doc || doc.getElementsByTagName('parsererror').length > 0) return null;
        var newsNodes = doc.getElementsByTagName('news');
        if (!newsNodes.length) return null;
        var frag = document.createDocumentFragment();
        var yearsSeen = {};
        var addedForRequested = false;
        /* Ensure seed set exists (may not have been triggered yet if
           this is the very first fetch on this filter instance). */
        if (!seededLinkSet) { isYearLoaded('__seed__'); }
        for (var i = 0; i < newsNodes.length; i++) {
          var built = buildYearArchiveItem(newsNodes[i]);
          if (!built) continue;
          /* Dedup against server-rendered items - the current year's
             initial 200 items overlap with the fetched archive. */
          if (built.link && seededLinkSet[built.link]) continue;
          if (built.link) seededLinkSet[built.link] = true;
          frag.appendChild(built.li);
          if (built.year) {
            yearsSeen[built.year] = true;
            if (built.year === String(requestedYear)) addedForRequested = true;
          }
        }
        /* If the endpoint returned items but none for the requested year,
           and we haven't already tried the fallback, try the master
           archive at the earliest available year. */
        if (!addedForRequested && allowFallback && availableYears.length > 0) {
          var fallbackYear = availableYears[availableYears.length - 1];
          if (fallbackYear && fallbackYear !== String(requestedYear)) {
            return fetchYearArchiveUrl(
              yearFeedTemplate.replace('{year}', fallbackYear),
              requestedYear,
              false
            );
          }
        }
        /* `container` may be the OUTER section (when data-container
           points at it) rather than the list <ul>. Inject items into
           the actual list so they participate in the grid - appending
           to the section would put them AFTER the pagination host. */
        var listEl = container.matches && container.matches('ul')
          ? container
          : (container.querySelector && container.querySelector('.rbccm-filtered-content__list'))
              || container;
        listEl.appendChild(frag);
        /* Mark every year that actually appeared in the feed as loaded
           so re-selecting any of them skips a redundant fetch. */
        for (var y in yearsSeen) {
          if (yearsSeen.hasOwnProperty(y)) yearLoadedCache[y] = true;
        }
        yearLoadedCache[requestedYear] = true;
        allItems = container.querySelectorAll(itemSelector);
        /* Clear per-item cached search haystacks - items with the same
           dim tokens will regenerate cleanly on next haystackFor() call. */
        for (var j = 0; j < allItems.length; j++) delete allItems[j].__rbccmHaystack;
        return null;
      }).catch(function (err) {
        /* Direct-year endpoint may 404 for older years - fall back to
           the master archive at the earliest available year. */
        if (allowFallback && availableYears.length > 0) {
          var fallbackYear = availableYears[availableYears.length - 1];
          if (fallbackYear && fallbackYear !== String(requestedYear)) {
            return fetchYearArchiveUrl(
              yearFeedTemplate.replace('{year}', fallbackYear),
              requestedYear,
              false
            );
          }
        }
        console.warn('[rbccm-filtered-content] year lazy-load failed for ' + requestedYear + ':', err);
      });
    }

    /* Convert a <news> node from the archive feed into a
       .rbccm-filtered-content__item <li> that matches the shape of the
       inline server-rendered items. Feed fields:
         <date>September 4, 2026</date>
         <link>...</link>
         <title><![CDATA[ ... ]]></title>
         <description><![CDATA[ ... ]]></description>
         <topic><![CDATA[ media|press|(blank) ]]></topic>
       Returns { li, year } so the caller can track which years were
       actually present in the feed (endpoints span multiple years). */
    function buildYearArchiveItem(node) {
      var getText = function (tag) {
        var el = node.getElementsByTagName(tag)[0];
        return el ? String(el.textContent || '').trim() : '';
      };
      var title = getText('title');
      if (!title) return null;
      var link = getText('link');
      var description = getText('description');
      var dateStr = getText('date');   /* "September 4, 2026" */
      var topic = getText('topic').toLowerCase();

      /* Local HTML-escape - the shared `esc` helper lives in a
         different IIFE and isn't visible from bindFilter's closure. */
      var localEsc = function (s) {
        return String(s == null ? '' : s)
          .replace(/&/g,'&amp;').replace(/</g,'&lt;')
          .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
      };
      /* Local month lookup - MONTH_NUM lives in a different IIFE and
         isn't visible from bindFilter's closure. Keep this table in
         sync if the shared one gains new tokens. */
      var LOCAL_MONTH_NUM = {
        january:'01', february:'02', march:'03', april:'04', may:'05', june:'06',
        july:'07', august:'08', september:'09', october:'10', november:'11', december:'12',
        jan:'01', feb:'02', mar:'03', apr:'04', jun:'06', jul:'07',
        aug:'08', sep:'09', sept:'09', oct:'10', nov:'11', dec:'12'
      };
      var monthTok = (dateStr.match(/^([A-Za-z]+)/) || [])[1];
      var monthNum = monthTok ? (LOCAL_MONTH_NUM[monthTok.toLowerCase()] || '') : '';
      var yearMatch = dateStr.match(/(\d{4})/);
      var itemYear = yearMatch ? yearMatch[1] : '';
      var typeToken = topic.indexOf('press') !== -1 ? 'press' : 'media';
      var eyebrowLabel = typeToken === 'press' ? 'News release' : 'Media coverage';
      var eyebrowMod = typeToken === 'press'
        ? 'rbccm-filtered-content__card-eyebrow--press'
        : 'rbccm-filtered-content__card-eyebrow--media';
      var isExternal = /^https?:\/\//i.test(link);
      var haystack = (title + ' ' + description).toLowerCase();

      var li = document.createElement('li');
      li.className = 'rbccm-filtered-content__item rbccm-filtered-content__item--article';
      li.setAttribute('data-type', typeToken);
      if (itemYear) li.setAttribute('data-year', itemYear);
      if (monthNum) li.setAttribute('data-month', monthNum);
      li.setAttribute('data-search-text', haystack);

      var linkAttrs = ' href="' + localEsc(link || '#') + '"';
      if (isExternal) linkAttrs += ' target="_blank" rel="noopener"';

      /* Description block only emits when populated so items with a
         blank <description> don't leave an empty <p> in the DOM.
         Mirrors the XSL template for server-rendered items. */
      var descriptionHtml = description
        ? '<p class="rbccm-filtered-content__card-description rbccm-filtered-content__card-description--article">' + localEsc(description) + '</p>'
        : '';

      li.innerHTML =
        '<div class="rbccm-filtered-content__card rbccm-filtered-content__card--article">' +
          '<div class="rbccm-filtered-content__card-topbar rbccm-filtered-content__card-topbar--article">' +
            '<div class="rbccm-filtered-content__card-date rbccm-filtered-content__card-date--article">' + localEsc(dateStr) + '</div>' +
          '</div>' +
          '<h3 class="rbccm-filtered-content__card-title rbccm-filtered-content__card-title--article"><a' + linkAttrs + '>' + localEsc(title) + '</a></h3>' +
          descriptionHtml +
          '<div class="rbccm-filtered-content__card-footer rbccm-filtered-content__card-footer--article">' +
            '<div class="rbccm-filtered-content__card-footer-metadata rbccm-filtered-content__card-footer-metadata--article">' +
              '<span class="rbccm-filtered-content__card-eyebrow rbccm-filtered-content__card-eyebrow--article ' + eyebrowMod + '">' + localEsc(eyebrowLabel) + '</span>' +
            '</div>' +
          '</div>' +
        '</div>';
      return { li: li, year: itemYear, link: link };
    }

    /* -------- Register every dropdown in the filter markup --------
       Each `.rbccm-filtered-content__select-wrapper[data-filter="<dim>"]` gets a
       custom-styled popup listbox built from item data-<dim> values.
       Wrap is hidden if no items carry that attribute. */
    var dropdowns = [];      /* [{ dim, wrap, button, panel, getValue, setValue, close }] */
    var dropdownWraps = filterRoot.querySelectorAll('.rbccm-filtered-content__select-wrapper[data-filter]');
    for (var d = 0; d < dropdownWraps.length; d++) {
      var w = dropdownWraps[d];
      var dm = w.getAttribute('data-filter');
      if (!dm || dm === 'search') continue;
      var built = buildCustomDropdown(w, dm);
      if (built) dropdowns.push(built);
    }

    function buildCustomDropdown(wrap, dim) {
      var attrName = 'data-' + dim;
      var button = wrap.querySelector('.rbccm-filtered-content__select');
      if (!button) return null;

      /* Reset any prior inline display state from a previous bind
         (e.g. a rebind after tiles were populated by the feed script -
         the first bind ran on an empty item set and hid the wrap;
         this bind may find data and needs the wrap visible again). */
      wrap.style.display = '';

      /* On rebind, the previous bind's click/keydown listeners are still
         attached to the button. Clone-and-replace drops them so we don't
         stack a second set of listeners (which would fire twice per
         click and net to open+close = no visible change). */
      var freshButton = button.cloneNode(true);
      button.parentNode.replaceChild(freshButton, button);
      button = freshButton;

      /* Collect unique lowercased tokens across all items (unfiltered-only
         items excluded - they can never match an active filter). */
      var seen = {};
      var rawTokens = [];
      for (var i = 0; i < allItems.length; i++) {
        if (isUnfilteredOnly(allItems[i])) continue;
        var tokens = tokenize(allItems[i].getAttribute(attrName) || '');
        for (var t = 0; t < tokens.length; t++) {
          if (!seen[tokens[t]]) {
            seen[tokens[t]] = true;
            rawTokens.push(tokens[t]);
          }
        }
      }

      /* Item-authored option labels (data-<dim>-label). */
      var labelAttrName = attrName + '-label';
      for (var la = 0; la < allItems.length; la++) {
        var itemLabel = allItems[la].getAttribute(labelAttrName);
        if (!itemLabel) continue;
        var labelTokens = tokenize(allItems[la].getAttribute(attrName) || '');
        if (labelTokens.length !== 1) continue;
        VALUE_LABELS[dim] = VALUE_LABELS[dim] || {};
        VALUE_LABELS[dim][labelTokens[0]] = itemLabel;
      }

      /* Year dropdown special case: when data-available-years is authored,
         use that list verbatim instead of auto-populating from items.
         This lets the ITM preset offer historical years (e.g. 2010-2026)
         in the dropdown while only having the current year's items in
         the DOM initially - lazy-loaded on year select. Seed the `seen`
         map with each authored year so subsequent logic treats them as
         known values. */
      if (dim === 'year' && availableYears.length > 0) {
        for (var ay = 0; ay < availableYears.length; ay++) {
          if (!seen[availableYears[ay]]) {
            seen[availableYears[ay]] = true;
            rawTokens.push(availableYears[ay]);
          }
        }
      }

      /* Month dropdown special case: months are universal, so always
         offer all 12 rather than auto-populating from whatever items
         happen to be in the DOM. Otherwise the initial DOM (which may
         only cover the current year, e.g. Apr-Sep) would show a partial
         month list, and lazy-loading older years wouldn't extend it. */
      if (dim === 'month') {
        var allMonths = ['01','02','03','04','05','06','07','08','09','10','11','12'];
        for (var am = 0; am < allMonths.length; am++) {
          if (!seen[allMonths[am]]) {
            seen[allMonths[am]] = true;
            rawTokens.push(allMonths[am]);
          }
        }
      }

      /* No data for this dimension -> hide the whole dropdown. */
      if (rawTokens.length === 0) {
        wrap.style.display = 'none';
        return null;
      }

      /* Region: dropdown options are BUCKETS (Global/US/Canada/Europe/APAC),
         not raw ISO codes. Compute which buckets have at least one matching
         code among the collected tokens. */
      var values;
      if (dim === 'region') {
        values = [];
        for (var b = 0; b < REGION_ORDER.length; b++) {
          var bucketKey = REGION_ORDER[b];
          var codes = REGION_BUCKETS[bucketKey];
          for (var c = 0; c < codes.length; c++) {
            if (seen[codes[c]]) { values.push(bucketKey); break; }
          }
        }
        /* No bucket matched - nothing to show. */
        if (values.length === 0) {
          wrap.style.display = 'none';
          return null;
        }
      } else {
        values = rawTokens.slice();
        /* Sort: year descending (newest first), transaction type in its
           canonical order, everything else alphabetical. */
        values.sort();
        if (dim === 'year') values.reverse();
        if (VALUE_LABELS[dim]) {
          values.sort(function (a, b) {
            var la2 = formatValue(a, dim).toLowerCase();
            var lb2 = formatValue(b, dim).toLowerCase();
            return la2 < lb2 ? -1 : la2 > lb2 ? 1 : 0;
          });
        }
        if (dim === 'transaction-type') {
          values.sort(function (a, b) {
            var ia = TRANSACTION_TYPE_SLUG_ORDER.indexOf(a);
            var ib = TRANSACTION_TYPE_SLUG_ORDER.indexOf(b);
            if (ia === -1) ia = TRANSACTION_TYPE_SLUG_ORDER.length;
            if (ib === -1) ib = TRANSACTION_TYPE_SLUG_ORDER.length;
            return ia - ib || (a < b ? -1 : a > b ? 1 : 0);
          });
        }
      }

      /* Optional per-option counts (data-option-counts="true" on the
         filter root, set for the deals preset). Rendered in a span that
         CSS hides with display: none, like the transactions page's
         hidden .ycnt / .tcnt counts. */
      /* Multi-select dropdowns show the count at the right of each row
         unless data-option-counts="false". */
      var countsAttr = filterRoot.getAttribute('data-option-counts');
      var countsOn = countsAttr === 'true' || (isMultiSelect && countsAttr !== 'false');
      function countFor(value) {
        var n = 0;
        for (var ci = 0; ci < allItems.length; ci++) {
          if (isUnfilteredOnly(allItems[ci])) continue;
          var itemTokens = tokenize(allItems[ci].getAttribute(attrName) || '');
          if (dim === 'region' ? matchesRegion(itemTokens, value) : itemTokens.indexOf(value) !== -1) n++;
        }
        return n;
      }

      /* Derive the default label from the button's aria-label (e.g. "Filter
         by topic" -> "Topic"). Sourcing from aria-label rather than the
         current visible text is important: if URL params or an earlier
         setValue call have already changed the button's visible text to
         (say) "Energy", rebuilding the dropdown would otherwise capture
         "Energy" as the default and stamp it on the clear-filter option,
         producing a duplicate "Energy" at the top of the list.

         Falls back to the current visible text only if aria-label is
         missing, and to the dimension name last of all. */
      var labelEl = button.querySelector('.rbccm-filtered-content__select-label');
      /* The button's own name ("Filter by Company") is kept in
         data-fc-label, because aria-label also carries the chosen
         value once one is picked (see setValue). */
      var baseAria = button.getAttribute('data-fc-label') || button.getAttribute('aria-label') || '';
      var ariaLabel = baseAria.replace(/^Filter by\s+/i, '').trim();
      var defaultLabel;
      if (ariaLabel) {
        defaultLabel = ariaLabel.charAt(0).toUpperCase() + ariaLabel.slice(1);
      } else if (labelEl) {
        defaultLabel = labelEl.textContent.replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
      } else {
        defaultLabel = dim.charAt(0).toUpperCase() + dim.slice(1);
      }
      if (!labelEl) {
        button.textContent = '';
        labelEl = document.createElement('span');
        labelEl.className = 'rbccm-filtered-content__select-label';
        labelEl.textContent = defaultLabel;
        button.appendChild(labelEl);
      }

      if (!baseAria) baseAria = 'Filter by ' + defaultLabel;
      button.setAttribute('data-fc-label', baseAria);

      /* Build popup panel. `panel` is what opens and closes; `list`
         holds the options. They are the same element unless
         multi-select is on, where the panel is a box holding the
         list and a footer with "Clear" and "Show results". */
      var panel = document.createElement(isMultiSelect ? 'div' : 'ul');
      panel.className = 'rbccm-filtered-content__select-panel';
      panel.setAttribute('hidden', 'hidden');
      var list = panel;
      var clearBtn = null;
      var headClearBtn = null;
      var applyBtn = null;
      var backdrop = null;
      var progress = null;
      var progressThumb = null;
      var oneAtATime = isMultiSelect && singleDims.indexOf(dim) !== -1;
      if (isMultiSelect) {
        panel.className += ' rbccm-filtered-content__select-panel--multi';
        panel.setAttribute('role', 'group');
        panel.setAttribute('aria-label', baseAria);
        wrap.classList.add('rbccm-filtered-content__select-wrapper--multi');
        if (oneAtATime) wrap.classList.add('rbccm-filtered-content__select-wrapper--single');
        /* Phones: the panel is a sheet that rises from the bottom of
           the screen over a dimmed page. The head (grab bar, the
           dropdown's name, Clear) shows only there; from 768px the
           panel drops under its button and Clear sits in the footer. */
        var oldBackdrop = wrap.querySelector('.rbccm-filtered-content__select-backdrop');
        if (oldBackdrop) oldBackdrop.parentNode.removeChild(oldBackdrop);
        backdrop = document.createElement('div');
        backdrop.className = 'rbccm-filtered-content__select-backdrop';
        wrap.appendChild(backdrop);
        var head = document.createElement('div');
        head.className = 'rbccm-filtered-content__select-head';
        head.innerHTML = '<span class="rbccm-filtered-content__select-handle" aria-hidden="true"></span>' +
          '<span class="rbccm-filtered-content__select-title"></span>';
        head.querySelector('.rbccm-filtered-content__select-title').textContent = defaultLabel;
        headClearBtn = document.createElement('button');
        headClearBtn.type = 'button';
        headClearBtn.className = 'rbccm-filtered-content__select-clear rbccm-filtered-content__select-clear--head';
        headClearBtn.textContent = 'Clear';
        headClearBtn.setAttribute('aria-label', 'Clear ' + defaultLabel + ' filter');
        head.appendChild(headClearBtn);
        panel.appendChild(head);
        list = document.createElement('ul');
        list.className = 'rbccm-filtered-content__select-list';
        if (!oneAtATime) list.setAttribute('aria-multiselectable', 'true');
        panel.appendChild(list);
        var footer = document.createElement('div');
        footer.className = 'rbccm-filtered-content__select-footer';
        clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'rbccm-filtered-content__select-clear rbccm-filtered-content__select-clear--foot';
        clearBtn.textContent = 'Clear';
        clearBtn.setAttribute('aria-label', 'Clear ' + defaultLabel + ' filter');
        applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.className = 'rbccm-filtered-content__select-apply';
        applyBtn.innerHTML = '<span>Show results</span>' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="12" viewBox="0 0 16 12" fill="none" aria-hidden="true" focusable="false">' +
          '<path d="M0.75 6H15.25M15.25 6L10.25 1M15.25 6L10.25 11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        footer.appendChild(clearBtn);
        footer.appendChild(applyBtn);
        panel.appendChild(footer);
        /* When the values do not all fit, the list scrolls inside the
           panel and a slim bar down its right edge shows how far
           through it is. Decorative, so hidden from screen readers. */
        progress = document.createElement('span');
        progress.className = 'rbccm-filtered-content__select-progress';
        progress.setAttribute('aria-hidden', 'true');
        progress.hidden = true;
        progressThumb = document.createElement('span');
        progressThumb.className = 'rbccm-filtered-content__select-progress-thumb';
        progress.appendChild(progressThumb);
        panel.appendChild(progress);
      }
      list.setAttribute('role', 'listbox');
      list.setAttribute('aria-label', defaultLabel);

      /* First option clears the filter (multi-select has "Clear" in
         its footer instead). */
      if (!isMultiSelect) list.appendChild(makeOption('', defaultLabel));
      for (var v = 0; v < values.length; v++) {
        list.appendChild(makeOption(values[v], formatValue(values[v], dim), countsOn ? countFor(values[v]) : null));
      }
      wrap.appendChild(panel);

      var options = list.querySelectorAll('.rbccm-filtered-content__select-option');
      var currentValue = '';
      if (!isMultiSelect) options[0].setAttribute('aria-selected', 'true');

      function makeOption(value, text, count) {
        var li = document.createElement('li');
        li.className = 'rbccm-filtered-content__select-option';
        li.setAttribute('role', 'option');
        li.setAttribute('data-value', value);
        li.setAttribute('data-label', text);
        li.setAttribute('aria-selected', 'false');
        /* Multi-select: every row is a Tab stop (the arrow keys work
           too), so Tab walks the list before Clear / Show results. */
        li.tabIndex = isMultiSelect ? 0 : -1;
        li.textContent = text;
        if (count != null) {
          var countEl = document.createElement('span');
          countEl.className = 'rbccm-filtered-content__select-option-count';
          countEl.textContent = String(count);
          li.appendChild(countEl);
          if (isMultiSelect) li.setAttribute('aria-label', text + ', ' + count + (count === 1 ? ' result' : ' results'));
        }
        return li;
      }

      function findOption(value) {
        for (var i = 0; i < options.length; i++) {
          if (options[i].getAttribute('data-value') === value) return options[i];
        }
        return null;
      }

      /* Multi-select. currentValues are the applied values, in option
         order; pending are the ticks showing in the open list, which
         become the applied values on "Show results". */
      var currentValues = [];
      var pending = [];
      function showTicks() {
        for (var i = 0; i < options.length; i++) {
          options[i].setAttribute('aria-selected', pending.indexOf(options[i].getAttribute('data-value')) !== -1 ? 'true' : 'false');
        }
      }
      function setValues(value) {
        var want = String(value || '').toLowerCase().split(',').map(function (v) { return v.trim(); }).filter(Boolean);
        var labels = [];
        currentValues = [];
        for (var i = 0; i < options.length; i++) {
          var optValue = options[i].getAttribute('data-value');
          if (want.indexOf(String(optValue).toLowerCase()) === -1) continue;
          currentValues.push(optValue);
          labels.push(options[i].getAttribute('data-label') || options[i].textContent);
        }
        pending = currentValues.slice();
        showTicks();
        currentValue = currentValues.join(',');
        /* The pill keeps its name with a count: "Year (1)",
           "Company (2)". The chips name the values. */
        labelEl.textContent = labels.length ? defaultLabel + ' (' + labels.length + ')' : defaultLabel;
        button.setAttribute('aria-label', labels.length ? baseAria + ': ' + labels.join(', ') : baseAria);
        if (labels.length) wrap.classList.add('rbccm-filtered-content__select-wrapper--active');
        else wrap.classList.remove('rbccm-filtered-content__select-wrapper--active');
      }
      /* Apply the given values and re-run the list. Years not loaded
         yet (lazy-loaded archives) are fetched first. */
      function commit(value) {
        setValues(value);
        close();
        button.focus();
        runList();
      }
      function runList() {
        var missing = [];
        if (dim === 'year' && yearFeedTemplate) {
          for (var my = 0; my < currentValues.length; my++) {
            if (!isYearLoaded(currentValues[my])) missing.push(fetchYearArchive(currentValues[my]));
          }
        }
        if (missing.length) Promise.all(missing).then(function () { apply(true); });
        else apply(true);
      }

      function setValue(value) {
        if (isMultiSelect) { setValues(value); return; }
        currentValue = value;
        for (var i = 0; i < options.length; i++) {
          options[i].setAttribute('aria-selected', options[i].getAttribute('data-value') === value ? 'true' : 'false');
        }
        var match = findOption(value);
        /* data-label, not textContent: the option may also hold a count span. */
        var chosen = (match && value !== '') ? (match.getAttribute('data-label') || match.textContent) : '';
        labelEl.textContent = chosen || defaultLabel;
        /* aria-label replaces the visible text for screen readers, so
           the chosen value has to be part of it or it is never read. */
        button.setAttribute('aria-label', chosen ? baseAria + ': ' + chosen : baseAria);
      }

      function isOpen() {
        return button.getAttribute('aria-expanded') === 'true';
      }

      /* Size and place the scroll bar beside the list (see above). */
      function syncProgress() {
        if (!progress) return;
        var over = list.scrollHeight - list.clientHeight;
        /* The last rows fade while there is more below them. */
        panel.classList.toggle('rbccm-filtered-content__select-panel--more-below', over - list.scrollTop > 4);
        if (over <= 1) { progress.hidden = true; return; }
        progress.hidden = false;
        var inset = 8;
        var track = Math.max(0, list.clientHeight - inset * 2);
        var thumb = Math.max(24, Math.round(track * list.clientHeight / list.scrollHeight));
        progress.style.top = (list.offsetTop + inset) + 'px';
        progress.style.height = track + 'px';
        progressThumb.style.height = thumb + 'px';
        progressThumb.style.transform = 'translateY(' + Math.round((track - thumb) * list.scrollTop / over) + 'px)';
      }
      if (progress) {
        list.addEventListener('scroll', syncProgress);
        window.addEventListener('resize', function () { if (isOpen()) syncProgress(); });
      }

      function open() {
        /* Phones with the one "Filters" sheet: the lists sit open in
           the sheet, so the dropdown itself does not open. */
        if (sheetMode()) return;
        closeAllExcept(panel);
        panel.removeAttribute('hidden');
        button.setAttribute('aria-expanded', 'true');
        /* Phones: the page behind the sheet does not scroll. */
        if (isMultiSelect) document.documentElement.classList.add('rbccm-filtered-content-sheet-open');
        var focused = isMultiSelect ? options[0] : (panel.querySelector('.rbccm-filtered-content__select-option[aria-selected="true"]') || options[0]);
        if (focused) focused.focus();
        syncProgress();
      }

      function close() {
        var wasOpen = button.getAttribute('aria-expanded') === 'true';
        panel.setAttribute('hidden', 'hidden');
        button.setAttribute('aria-expanded', 'false');
        if (isMultiSelect && wasOpen) document.documentElement.classList.remove('rbccm-filtered-content-sheet-open');
        if (isMultiSelect && pending.join(',') !== currentValues.join(',')) {
          if (wasOpen && !discarding) {
            /* Closing with ticks changed (a click elsewhere, another
               dropdown opened, focus moved on) applies them, the same
               as "Show results". */
            setValues(pending.join(','));
            runList();
          } else {
            pending = currentValues.slice();
            showTicks();
          }
        }
      }
      /* Escape is the one way out that drops ticks not yet applied. */
      var discarding = false;
      function discard() {
        discarding = true;
        close();
        discarding = false;
      }

      if (isMultiSelect) {
        applyBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          /* Keep option order whatever order they were ticked in. */
          commit(pending.join(','));
        });
        clearBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          commit('');
        });
        headClearBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          commit('');
        });
        /* A tap on the dimmed page closes the sheet without applying. */
        backdrop.addEventListener('click', function (e) {
          e.stopPropagation();
          close();
          button.focus();
        });
        panel.addEventListener('click', function (e) { e.stopPropagation(); });
        /* Tab moves from the options to Clear and Show results; once
           focus leaves the dropdown altogether, it closes. */
        wrap.addEventListener('focusout', function (e) {
          if (!isOpen()) return;
          var to = e.relatedTarget;
          if (to && !wrap.contains(to)) close();
        });
      }

      /* ---------- Button events ---------- */
      button.addEventListener('click', function (e) {
        e.stopPropagation();
        if (isOpen()) close();
        else open();
      });
      button.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        } else if (e.key === 'Escape' && isOpen()) {
          e.preventDefault();
          discard();
        }
      });

      /* ---------- Option events ---------- */
      for (var o = 0; o < options.length; o++) {
        (function (opt) {
          opt.addEventListener('click', function (e) {
            e.stopPropagation();
            var value = opt.getAttribute('data-value');
            if (isMultiSelect) {
              /* Tick or untick; nothing changes in the results until
                 "Show results". */
              var at = pending.indexOf(value);
              if (oneAtATime) pending = at === -1 ? [value] : [];
              else if (at === -1) pending.push(value);
              else pending.splice(at, 1);
              var ordered = [];
              for (var po = 0; po < options.length; po++) {
                if (pending.indexOf(options[po].getAttribute('data-value')) !== -1) ordered.push(options[po].getAttribute('data-value'));
              }
              pending = ordered;
              showTicks();
              opt.focus();
              return;
            }
            setValue(value);
            close();
            button.focus();

            /* Year dropdown + lazy-load: if this year's items aren't in
               the DOM yet, fetch the per-year archive first, inject the
               items, then run apply(). If the year IS loaded (or if
               lazy-load isn't configured), apply immediately. */
            if (dim === 'year' && value !== '' && yearFeedTemplate && !isYearLoaded(value)) {
              fetchYearArchive(value).then(function () { apply(true); });
            } else {
              apply(true);
            }
          });
          opt.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              opt.click();
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              (opt.nextElementSibling || options[0]).focus();
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              (opt.previousElementSibling || options[options.length - 1]).focus();
            } else if (e.key === 'Home') {
              e.preventDefault();
              options[0].focus();
            } else if (e.key === 'End') {
              e.preventDefault();
              options[options.length - 1].focus();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              discard();
              button.focus();
            } else if (e.key === 'Tab') {
              /* Multi-select: Tab goes on to Clear / Show results. */
              if (!isMultiSelect) close();
            }
          });
        })(options[o]);
      }

      return {
        dim: dim,
        wrap: wrap,
        button: button,
        panel: panel,
        getValue: function () { return currentValue; },
        /* The chosen values as a list (one at most unless multi-select). */
        getValues: function () { return isMultiSelect ? currentValues.slice() : (currentValue ? [currentValue] : []); },
        /* Drop one chosen value (a chip's remove button). */
        removeValue: function (value) {
          if (!isMultiSelect) { setValue(''); return; }
          var keep = [];
          for (var kv = 0; kv < currentValues.length; kv++) {
            if (currentValues[kv] !== value) keep.push(currentValues[kv]);
          }
          setValues(keep.join(','));
        },
        setValue: setValue,
        close: close,
        discard: discard,
        /* For the phone "Filters" sheet: the dropdown's name, its
           options, and applying the ticks without closing or
           re-running the list (returns any year fetches to wait on). */
        label: defaultLabel,
        options: options,
        applyPending: function () {
          if (!isMultiSelect) return [];
          setValues(pending.join(','));
          var waits = [];
          if (dim === 'year' && yearFeedTemplate) {
            for (var wy = 0; wy < currentValues.length; wy++) {
              if (!isYearLoaded(currentValues[wy])) waits.push(fetchYearArchive(currentValues[wy]));
            }
          }
          return waits;
        }
      };
    }

    /* Close all open panels except the given one. */
    function closeAllExcept(exceptPanel) {
      for (var i = 0; i < dropdowns.length; i++) {
        if (dropdowns[i].panel !== exceptPanel) dropdowns[i].close();
      }
    }

    /* Escape closes an open panel on the first press wherever focus
       is (button, option, or elsewhere after a mouse click), and puts
       focus back on that dropdown's button. */
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' && e.key !== 'Esc') return;
      for (var i = 0; i < dropdowns.length; i++) {
        var b = dropdowns[i].button;
        if (b && b.getAttribute('aria-expanded') === 'true') {
          dropdowns[i].discard();
          b.focus();
        }
      }
    });

    /* Outside-click closes any open panel. Bound at document level so a
       click anywhere off the wraps dismisses. */
    /* Capture phase: a click outside closes (and applies) the open
       dropdown even when something else on the page stops its clicks
       from bubbling (carousels, video players, menus). */
    document.addEventListener('click', function (e) {
      for (var i = 0; i < dropdowns.length; i++) {
        /* Only a dropdown that is open: inside the phone Filters
           sheet none is, and closing one there would drop its ticks. */
        var dd = dropdowns[i];
        if (dd.button && dd.button.getAttribute('aria-expanded') !== 'true') continue;
        if (!dd.wrap.contains(e.target)) dd.close();
      }
    }, true);

    /* -------- Range filters (e.g. deals Amount) --------
       Markup: `.rbccm-filtered-content__range[data-filter-range="<dim>"]`
       with data-min / data-max / data-step and two range inputs
       (__range-input--min / --max). Items carry a numeric data-<dim>.
       Active when either thumb leaves its end stop. Matching mirrors the
       transactions page filter-deals.js: an item with no numeric value
       fails, and values above the max count as the max ("$50B+"). The
       deals preset ships this hidden with display: none. */
    var ranges = [];
    var rangeWraps = filterRoot.querySelectorAll('.rbccm-filtered-content__range[data-filter-range]');
    for (var rw = 0; rw < rangeWraps.length; rw++) {
      var builtRange = buildRange(rangeWraps[rw]);
      if (builtRange) ranges.push(builtRange);
    }

    function buildRange(wrap) {
      var dim = wrap.getAttribute('data-filter-range');
      var minInput = wrap.querySelector('.rbccm-filtered-content__range-input--min');
      var maxInput = wrap.querySelector('.rbccm-filtered-content__range-input--max');
      if (!dim || !minInput || !maxInput) return null;
      var min  = parseFloat(wrap.getAttribute('data-min'));
      var max  = parseFloat(wrap.getAttribute('data-max'));
      var step = parseFloat(wrap.getAttribute('data-step'));
      if (!isFinite(min)) min = 0;
      if (!isFinite(max)) max = 100;
      if (!isFinite(step) || step <= 0) step = 1;
      var valueEl = wrap.querySelector('.rbccm-filtered-content__range-value');
      var clearEl = wrap.querySelector('.rbccm-filtered-content__range-clear');
      [minInput, maxInput].forEach(function (inp) {
        inp.min = String(min);
        inp.max = String(max);
        inp.step = String(step);
      });
      minInput.value = String(min);
      maxInput.value = String(max);

      function lo() { return parseFloat(minInput.value); }
      function hi() { return parseFloat(maxInput.value); }
      function isActive() { return lo() > min || hi() < max; }
      function label() {
        return formatRangeValue(dim, lo()) + ' \u2013 ' + formatRangeValue(dim, hi()) + (hi() >= max ? '+' : '');
      }
      function sync() {
        if (valueEl) valueEl.textContent = label();
        if (clearEl) clearEl.hidden = !isActive();
        wrap.classList.toggle('is-active', isActive());
      }
      function reset() {
        minInput.value = String(min);
        maxInput.value = String(max);
        sync();
      }
      /* Keep the thumbs from crossing: whichever one moved gives way. */
      minInput.addEventListener('input', function () {
        if (lo() > hi()) minInput.value = maxInput.value;
        sync();
        apply(true);
      });
      maxInput.addEventListener('input', function () {
        if (hi() < lo()) maxInput.value = minInput.value;
        sync();
        apply(true);
      });
      if (clearEl) {
        clearEl.addEventListener('click', function (e) {
          e.preventDefault();
          reset();
          apply(true);
        });
      }
      sync();

      return {
        dim: dim,
        max: max,
        isActive: isActive,
        label: label,
        reset: reset,
        matches: function (item) {
          var v = parseFloat(item.getAttribute('data-' + dim));
          if (!isFinite(v)) return false;
          var capped = Math.min(v, max);
          return capped >= lo() && capped <= hi();
        }
      };
    }

    var searchInput = filterRoot.querySelector('[data-filter="search"]');
    var resetBtn    = filterRoot.querySelector('.rbccm-filtered-content__reset');
    var currentPage = 0;

    /* ---------- Result count and sort ----------
       With the multi-select dropdowns the filter row also carries, on
       its right, how many items match ("13 results") and a sort choice
       (newest or oldest first). Both are added here, after the row's
       own content, unless data-sort="false" is on the root. Items are
       ordered by their data-sort-ts (a timestamp the preset writes);
       items with the same date keep the order they arrived in. */
    var sortMode = 'newest';
    var sortDone = 'newest';
    var sortCount = 0;
    var sortSeq = 0;
    var sortSelect = null;
    var resultCount = null;
    /* ---------- Phones: one "Filters" sheet ----------
       Under 768px the row shows a "Filters" button and the sort choice
       side by side. "Filters" raises one bottom sheet holding every
       dropdown's list under its name, with Clear at the top and one
       "Show results" at the bottom. The sheet is the filter group
       itself, restyled; nothing moves in the markup. The button reads
       "Filters (2)" while filters are applied. Off with
       data-filters-sheet="false" on the root. */
    var sheetToggle = null;
    var sheetQuery = window.matchMedia ? window.matchMedia('(max-width: 767px)') : null;
    function sheetMode() {
      return !!(sheetToggle && sheetQuery && sheetQuery.matches);
    }
    function syncFiltersToggle() {
      if (!sheetToggle) return;
      var n = 0;
      for (var i = 0; i < dropdowns.length; i++) n += dropdowns[i].getValues().length;
      sheetToggle.querySelector('.rbccm-filtered-content__filters-toggle-label').textContent = n ? 'Filters (' + n + ')' : 'Filters';
      sheetToggle.classList.toggle('rbccm-filtered-content__filters-toggle--active', n > 0);
    }
    (function buildSheet() {
      if (!isMultiSelect || !sheetQuery || filterRoot.getAttribute('data-filters-sheet') === 'false') return;
      var row = filterRoot.querySelector('.rbccm-filtered-content__filter-row');
      var group = row ? row.querySelector('.rbccm-filtered-content__group') : null;
      if (!row || !group || !dropdowns.length) return;
      var olds = row.querySelectorAll('.rbccm-filtered-content__filters-toggle, .rbccm-filtered-content__sheet-backdrop, .rbccm-filtered-content__sheet-head, .rbccm-filtered-content__sheet-footer');
      for (var od = 0; od < olds.length; od++) olds[od].parentNode.removeChild(olds[od]);

      var toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'rbccm-filtered-content__filters-toggle';
      toggle.setAttribute('aria-haspopup', 'dialog');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.innerHTML =
        '<svg class="rbccm-filtered-content__filters-toggle-icon" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">' +
          '<path d="M2 4H14M4.5 8H11.5M6.5 12H9.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' +
        '</svg>' +
        '<span class="rbccm-filtered-content__filters-toggle-label">Filters</span>';
      row.insertBefore(toggle, row.firstChild);

      var backdrop = document.createElement('div');
      backdrop.className = 'rbccm-filtered-content__sheet-backdrop';
      row.appendChild(backdrop);

      var head = document.createElement('div');
      head.className = 'rbccm-filtered-content__sheet-head rbccm-filtered-content__select-head';
      head.innerHTML =
        '<span class="rbccm-filtered-content__select-handle" aria-hidden="true"></span>' +
        '<span class="rbccm-filtered-content__select-title">Filters</span>' +
        '<button type="button" class="rbccm-filtered-content__select-clear rbccm-filtered-content__select-clear--head" aria-label="Clear all filters">Clear</button>';
      group.insertBefore(head, group.firstChild);

      var foot = document.createElement('div');
      foot.className = 'rbccm-filtered-content__sheet-footer rbccm-filtered-content__select-footer';
      foot.innerHTML =
        '<button type="button" class="rbccm-filtered-content__select-apply"><span>Show results</span>' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="12" viewBox="0 0 16 12" fill="none" aria-hidden="true" focusable="false">' +
            '<path d="M0.75 6H15.25M15.25 6L10.25 1M15.25 6L10.25 11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>' +
          '</svg></button>';
      group.appendChild(foot);

      for (var d = 0; d < dropdowns.length; d++) {
        if (dropdowns[d].button) dropdowns[d].button.setAttribute('data-fc-title', dropdowns[d].label || '');
      }
      row.classList.add('rbccm-filtered-content__filter-row--sheet');
      sheetToggle = toggle;

      /* The sheet's scroll bar: the same pale track and navy marker as
         the dropdowns, down the right edge between the sheet's head
         and its "Show results". Only there when the lists overflow. */
      var oldBar = row.querySelector('.rbccm-filtered-content__sheet-progress');
      if (oldBar) oldBar.parentNode.removeChild(oldBar);
      var bar = document.createElement('span');
      bar.className = 'rbccm-filtered-content__select-progress rbccm-filtered-content__sheet-progress';
      bar.setAttribute('aria-hidden', 'true');
      bar.hidden = true;
      var barThumb = document.createElement('span');
      barThumb.className = 'rbccm-filtered-content__select-progress-thumb';
      bar.appendChild(barThumb);
      row.appendChild(bar);
      function syncBar() {
        var over = group.scrollHeight - group.clientHeight;
        if (toggle.getAttribute('aria-expanded') !== 'true' || over <= 1) { bar.hidden = true; return; }
        bar.hidden = false;
        var box = group.getBoundingClientRect();
        var inset = 8;
        var top = box.top + head.offsetHeight + inset;
        var track = Math.max(0, box.height - head.offsetHeight - foot.offsetHeight - inset * 2);
        var thumb = Math.max(24, Math.round(track * group.clientHeight / group.scrollHeight));
        bar.style.top = Math.round(top) + 'px';
        bar.style.height = Math.round(track) + 'px';
        barThumb.style.height = thumb + 'px';
        barThumb.style.transform = 'translateY(' + Math.round((track - thumb) * group.scrollTop / over) + 'px)';
      }
      group.addEventListener('scroll', syncBar);
      window.addEventListener('resize', syncBar);

      function isOpen() { return toggle.getAttribute('aria-expanded') === 'true'; }
      /* In the sheet each dropdown is a section: its button opens and
         closes its list (a class on the wrapper; the button's own
         aria-expanded stays for the desktop dropdown), carries a badge
         with the number of ticks, and says its state in its label.
         The first row of each list is the Tab stop for that list. */
      var OPEN = 'rbccm-filtered-content__select-wrapper--section-open';
      var savedLabels = [];
      function ticksIn(dd) {
        var n = 0;
        for (var i = 0; i < dd.options.length; i++) if (dd.options[i].getAttribute('aria-selected') === 'true') n++;
        return n;
      }
      function syncSection(dd) {
        var n = ticksIn(dd);
        var open = dd.wrap.classList.contains(OPEN);
        var badge = dd.button.querySelector('.rbccm-filtered-content__select-section-count');
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'rbccm-filtered-content__select-section-count';
          badge.setAttribute('aria-hidden', 'true');
          dd.button.appendChild(badge);
        }
        badge.textContent = String(n);
        badge.hidden = n === 0;
        dd.button.setAttribute('aria-label', (dd.label || '') + (n ? ', ' + n + ' selected' : '') + (open ? ', expanded' : ', collapsed'));
      }
      function setStops(on) {
        for (var i = 0; i < dropdowns.length; i++) {
          var dd = dropdowns[i];
          if (on) {
            savedLabels[i] = dd.button.getAttribute('aria-label');
            /* Open to start with: the first section and any with ticks. */
            dd.wrap.classList.toggle(OPEN, i === 0 || ticksIn(dd) > 0);
            syncSection(dd);
          } else {
            dd.wrap.classList.remove(OPEN);
            if (savedLabels[i] != null) dd.button.setAttribute('aria-label', savedLabels[i]);
          }
        }
      }
      function sectionOf(target) {
        for (var i = 0; i < dropdowns.length; i++) {
          if (dropdowns[i].wrap.contains(target)) return dropdowns[i];
        }
        return null;
      }
      /* Capture phase, so the dropdown's own button handlers (which
         would open the desktop panel) never see these. */
      group.addEventListener('click', function (e) {
        if (!isOpen()) return;
        var dd = sectionOf(e.target);
        if (!dd) return;
        if (dd.button.contains(e.target)) {
          e.stopPropagation();
          e.preventDefault();
          dd.wrap.classList.toggle(OPEN);
          syncSection(dd);
          syncBar();
        } else {
          /* A row was ticked: refresh the badge once it has changed. */
          window.setTimeout(function () { syncSection(dd); }, 0);
        }
      }, true);
      group.addEventListener('keydown', function (e) {
        if (!isOpen()) return;
        var dd = sectionOf(e.target);
        if (!dd || e.target !== dd.button) return;
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
          e.stopPropagation();
          e.preventDefault();
          if (e.key === 'ArrowDown') dd.wrap.classList.add(OPEN);
          else dd.wrap.classList.toggle(OPEN);
          syncSection(dd);
          syncBar();
          if (e.key === 'ArrowDown' && dd.options[0]) dd.options[0].focus();
        } else {
          window.setTimeout(function () { syncSection(dd); }, 0);
        }
      }, true);
      /* Closing the sheet applies the ticks ("Show results", a tap on
         the dimmed page, the Filters button again); only Escape drops
         them. */
      function closeSheet(refocus, drop) {
        if (!isOpen()) return;
        var waits = [];
        setStops(false);
        for (var i = 0; i < dropdowns.length; i++) {
          if (!drop) waits = waits.concat(dropdowns[i].applyPending());
          dropdowns[i].close();
        }
        row.classList.remove('rbccm-filtered-content__filter-row--sheet-open');
        document.documentElement.classList.remove('rbccm-filtered-content-sheet-open');
        toggle.setAttribute('aria-expanded', 'false');
        group.removeAttribute('role');
        group.removeAttribute('aria-modal');
        group.removeAttribute('aria-label');
        syncBar();
        if (refocus) toggle.focus();
        if (drop) return;
        if (waits.length) Promise.all(waits).then(function () { apply(true); });
        else apply(true);
      }
      function openSheet() {
        for (var i = 0; i < dropdowns.length; i++) dropdowns[i].close();
        row.classList.add('rbccm-filtered-content__filter-row--sheet-open');
        document.documentElement.classList.add('rbccm-filtered-content-sheet-open');
        toggle.setAttribute('aria-expanded', 'true');
        group.setAttribute('role', 'dialog');
        group.setAttribute('aria-modal', 'true');
        group.setAttribute('aria-label', 'Filters');
        group.scrollTop = 0;
        setStops(true);
        var first = dropdowns[0].options && dropdowns[0].options[0];
        if (first) first.focus();
        syncBar();
      }
      toggle.addEventListener('click', function (e) {
        e.stopPropagation();
        if (isOpen()) closeSheet(false); else openSheet();
      });
      backdrop.addEventListener('click', function () { closeSheet(true); });
      group.addEventListener('keydown', function (e) {
        if ((e.key === 'Escape' || e.key === 'Esc') && isOpen()) { e.stopPropagation(); closeSheet(true, true); }
      });
      foot.querySelector('button').addEventListener('click', function (e) {
        e.stopPropagation();
        closeSheet(true);
      });
      head.querySelector('button').addEventListener('click', function (e) {
        e.stopPropagation();
        for (var i = 0; i < dropdowns.length; i++) dropdowns[i].setValue('');
        closeSheet(true);
      });
      /* Turning or widening the screen past 768 puts the row back. */
      var onChange = function () { if (!sheetQuery.matches) closeSheet(false); };
      if (sheetQuery.addEventListener) sheetQuery.addEventListener('change', onChange);
      else if (sheetQuery.addListener) sheetQuery.addListener(onChange);
    })();

    var SORT_NAMES = { newest: 'Newest first', oldest: 'Oldest first' };
    var syncSortUi = function () {};
    (function buildTools() {
      if (!isMultiSelect || filterRoot.getAttribute('data-sort') === 'false') return;
      var row = filterRoot.querySelector('.rbccm-filtered-content__filter-row');
      if (!row) return;
      var old = row.querySelector('.rbccm-filtered-content__tools');
      if (old) old.parentNode.removeChild(old);
      var W = 'rbccm-filtered-content__select';
      var tools = document.createElement('div');
      tools.className = 'rbccm-filtered-content__tools';
      /* The sort choice is built like the filter dropdowns (same
         button, panel and rows; a bottom sheet on phones) but takes
         one value and applies it as soon as a row is chosen, so it has
         no Clear or "Show results". */
      tools.innerHTML =
        '<p class="rbccm-filtered-content__result-count" role="status" aria-live="polite"></p>' +
        '<div class="' + W + '-wrapper ' + W + '-wrapper--multi ' + W + '-wrapper--single rbccm-filtered-content__sort">' +
          '<button type="button" class="' + W + '" aria-haspopup="listbox" aria-expanded="false">' +
            '<span class="rbccm-filtered-content__sort-prefix">Sort</span>' +
            '<span class="' + W + '-label"></span>' +
          '</button>' +
          '<span class="' + W + '-chevron" aria-hidden="true"></span>' +
          '<div class="' + W + '-backdrop"></div>' +
          '<div class="' + W + '-panel ' + W + '-panel--multi ' + W + '-panel--sort" hidden>' +
            '<div class="' + W + '-head">' +
              '<span class="' + W + '-handle" aria-hidden="true"></span>' +
              '<span class="' + W + '-title">Sort by</span>' +
            '</div>' +
            '<ul class="' + W + '-list" role="listbox" aria-label="Sort by">' +
              '<li class="' + W + '-option" role="option" tabindex="0" data-value="newest" aria-selected="false">' + SORT_NAMES.newest + '</li>' +
              '<li class="' + W + '-option" role="option" tabindex="0" data-value="oldest" aria-selected="false">' + SORT_NAMES.oldest + '</li>' +
            '</ul>' +
          '</div>' +
        '</div>';
      row.appendChild(tools);
      resultCount = tools.querySelector('.rbccm-filtered-content__result-count');
      var wrap = tools.querySelector('.rbccm-filtered-content__sort');
      var button = wrap.querySelector('.' + W);
      var label = wrap.querySelector('.' + W + '-label');
      var panel = wrap.querySelector('.' + W + '-panel');
      var backdrop = wrap.querySelector('.' + W + '-backdrop');
      var opts = Array.prototype.slice.call(wrap.querySelectorAll('.' + W + '-option'));
      sortSelect = wrap;

      syncSortUi = function () {
        label.textContent = SORT_NAMES[sortMode];
        button.setAttribute('aria-label', 'Sort by: ' + SORT_NAMES[sortMode]);
        for (var i = 0; i < opts.length; i++) {
          opts[i].setAttribute('aria-selected', opts[i].getAttribute('data-value') === sortMode ? 'true' : 'false');
        }
      };
      function isOpen() { return button.getAttribute('aria-expanded') === 'true'; }
      function close(refocus) {
        if (!isOpen()) return;
        panel.setAttribute('hidden', 'hidden');
        button.setAttribute('aria-expanded', 'false');
        document.documentElement.classList.remove('rbccm-filtered-content-sheet-open');
        if (refocus) button.focus();
      }
      function open() {
        closeAllExcept(panel);
        panel.removeAttribute('hidden');
        button.setAttribute('aria-expanded', 'true');
        document.documentElement.classList.add('rbccm-filtered-content-sheet-open');
        (wrap.querySelector('.' + W + '-option[aria-selected="true"]') || opts[0]).focus();
      }
      function choose(value) {
        sortMode = value === 'oldest' ? 'oldest' : 'newest';
        syncSortUi();
        close(true);
        apply(true);
      }
      button.addEventListener('click', function () { if (isOpen()) close(false); else open(); });
      button.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!isOpen()) open(); }
      });
      backdrop.addEventListener('click', function () { close(true); });
      panel.addEventListener('click', function (e) {
        var li = e.target.closest ? e.target.closest('.' + W + '-option') : null;
        if (li) choose(li.getAttribute('data-value'));
      });
      panel.addEventListener('keydown', function (e) {
        var at = opts.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') { e.preventDefault(); opts[Math.min(opts.length - 1, at + 1)].focus(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); opts[Math.max(0, at - 1)].focus(); }
        else if (e.key === 'Home') { e.preventDefault(); opts[0].focus(); }
        else if (e.key === 'End') { e.preventDefault(); opts[opts.length - 1].focus(); }
        else if ((e.key === 'Enter' || e.key === ' ') && at !== -1) { e.preventDefault(); choose(opts[at].getAttribute('data-value')); }
        /* Tab walks the options; past either end it closes. */
        else if (e.key === 'Tab' && (at === -1 || (e.shiftKey ? at === 0 : at === opts.length - 1))) close(false);
      });
      wrap.addEventListener('keydown', function (e) {
        if ((e.key === 'Escape' || e.key === 'Esc') && isOpen()) { e.stopPropagation(); close(true); }
      });
      /* A click anywhere else closes it (capture: the filter dropdowns
         stop their own clicks from bubbling). */
      document.addEventListener('click', function (e) {
        if (isOpen() && !wrap.contains(e.target)) close(false);
      }, true);
      syncSortUi();
    })();

    /* Put the items in the chosen order. Runs from apply(): when the
       choice changed, or when more items arrived while "oldest first"
       is on (new items always arrive newest first). */
    function ensureSorted() {
      if (!sortSelect) return;
      if (sortMode === sortDone && (sortMode === 'newest' || allItems.length === sortCount)) return;
      var list = Array.prototype.slice.call(allItems);
      if (!list.length) return;
      for (var i = 0; i < list.length; i++) {
        if (list[i].__rbccmOrder == null) list[i].__rbccmOrder = sortSeq++;
      }
      var dir = sortMode === 'oldest' ? 1 : -1;
      list.sort(function (a, b) {
        var ta = parseFloat(a.getAttribute('data-sort-ts')) || 0;
        var tb = parseFloat(b.getAttribute('data-sort-ts')) || 0;
        return ((ta - tb) * dir) || ((b.__rbccmOrder - a.__rbccmOrder) * dir);
      });
      var parent = list[0].parentNode;
      for (var k = 0; k < list.length; k++) {
        if (list[k].parentNode === parent) parent.appendChild(list[k]);
      }
      allItems = container.querySelectorAll(itemSelector);
      sortDone = sortMode;
      sortCount = allItems.length;
    }

    function resetFilters() {
      /* Clear each dropdown via its setValue('') closure, which resets
         currentValue, aria-selected states, and labelEl.textContent to
         the default. Also close any open panel so a mid-interaction
         reset doesn't leave a stray panel visible. Belt-and-suspenders:
         re-query the visible label span from the DOM and force it back
         to the button's aria-label as a fallback in case setValue's
         labelEl closure reference got detached. */
      for (var i = 0; i < dropdowns.length; i++) {
        dropdowns[i].setValue('');
        dropdowns[i].close();
        var btn = dropdowns[i].button;
        if (btn) {
          var lbl = btn.querySelector('.rbccm-filtered-content__select-label');
          var fallback = (btn.getAttribute('data-fc-label') || btn.getAttribute('aria-label') || '').replace(/^Filter by\s+/i, '');
          if (lbl && fallback) {
            // Capitalize first letter to match default (e.g. "year" -> "Year")
            lbl.textContent = fallback.charAt(0).toUpperCase() + fallback.slice(1);
          }
        }
      }
      for (var r = 0; r < ranges.length; r++) ranges[r].reset();
      if (searchInput) searchInput.value = '';
      apply(true);
    }

    /* Search terms and haystacks are normalised the same way: lowercased,
       hyphens flattened to spaces, whitespace collapsed. Dimension values
       are slugs ("financial-institutions markets-economics"), so without
       the hyphen flattening a search for "financial institutions" would
       miss the very items the Topic dropdown returns.

       Also does two matching-friendlier passes:
         1. Whole-query synonym lookup so "financial services" folds to
            "financial institutions" before comparison. Applied to the
            haystack too, harmlessly: an item tagged "financial services"
            would surface under a "financial institutions" query as well.
         2. Trailing-s strip per word so plurals match singulars
            (financials -> financial). Skips length <=3 (spare "as", "is",
            "us", "his") and words ending in "ss" (spare "class"). */
    function stripTrailingS(word) {
      if (word.length <= 3) return word;
      if (word.charAt(word.length - 1) !== 's') return word;
      if (word.charAt(word.length - 2) === 's') return word;
      return word.slice(0, -1);
    }
    function normalizeSearch(raw) {
      var s = String(raw || '').toLowerCase().replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
      if (!s) return '';
      if (SEARCH_SYNONYMS[s]) s = SEARCH_SYNONYMS[s];
      s = s.split(' ').map(stripTrailingS).join(' ');
      return s;
    }

    function getState() {
      var state = { search: searchInput ? normalizeSearch(searchInput.value) : '' };
      for (var i = 0; i < dropdowns.length; i++) {
        state[dropdowns[i].dim] = dropdowns[i].getValue().trim();
      }
      return state;
    }

    /* ---------------------------------------------------------------
       Search haystack
       ---------------------------------------------------------------
       data-search-text is built from title + description only, so the
       taxonomy was invisible to search: typing "financial" returned just
       the articles with the word in their copy, while the Financial
       Institutions dropdown returned every article tagged with it.

       The haystack is therefore the item's text PLUS every registered
       dropdown dimension.

       Region needs translating first. Items carry raw ISO codes
       ("global us", "de"), while the dropdown offers buckets
       (Global/US/Canada/Europe/APAC), so the codes alone are not what
       anyone would type. regionSearchTerms() reverse-maps an item's OWN
       codes to the bucket key + label it belongs to, and folds those in
       alongside the codes.

       Note it maps the item's own codes only - NOT the bucket's full code
       list. Folding in the whole list would put every European code on a
       German article, so searching "uk" would return it. The narrower map
       keeps "europe"/"canada"/"apac" working without that false positive.
       The trade-off: aliases that live only in the bucket list ("emea")
       won't match an item tagged "de". Supporting those means expanding
       the query through the buckets, which is a different mechanism.

       Cached per element: apply() runs on every keystroke, and these
       attributes don't change between renders. Feed re-renders produce new
       elements, which get fresh caches. */
    function regionSearchTerms(raw) {
      var codes = tokenize(raw);
      if (!codes.length) return '';
      var out = codes.slice();
      var seenBucket = {};
      for (var b = 0; b < REGION_ORDER.length; b++) {
        var bucketKey = REGION_ORDER[b];
        var bucketCodes = REGION_BUCKETS[bucketKey] || [];
        for (var c = 0; c < bucketCodes.length; c++) {
          if (codes.indexOf(bucketCodes[c]) === -1) continue;
          if (seenBucket[bucketKey]) break;
          seenBucket[bucketKey] = true;
          out.push(bucketKey);
          if (REGION_LABELS[bucketKey]) out.push(REGION_LABELS[bucketKey]);
          break;
        }
      }
      return out.join(' ');
    }

    function haystackFor(item) {
      if (item.__rbccmHaystack) return item.__rbccmHaystack;
      var parts = [item.getAttribute('data-search-text') || item.getAttribute('data-title') || ''];
      for (var i = 0; i < dropdowns.length; i++) {
        var dim = dropdowns[i].dim;
        var raw = item.getAttribute('data-' + dim) || '';
        parts.push(dim === 'region' ? regionSearchTerms(raw) : raw);
      }
      item.__rbccmHaystack = normalizeSearch(parts.join(' '));
      return item.__rbccmHaystack;
    }

    /* Region gets special bucketing via REGION_BUCKETS. */
    function matchesRegion(itemRegions, selectedBucket) {
      if (!selectedBucket) return true;
      var bucketKey = selectedBucket.toLowerCase();
      var codes = REGION_BUCKETS[bucketKey];
      if (!codes) return itemRegions.indexOf(bucketKey) !== -1;
      for (var i = 0; i < codes.length; i++) {
        if (itemRegions.indexOf(codes[i]) !== -1) return true;
      }
      return false;
    }

    /* Generic exact-match: any of the item's tokens for this dimension
       equals the selected dropdown value. */
    function matchesDim(item, dim, selectedValue) {
      if (!selectedValue) return true;
      var tokens = tokenize(item.getAttribute('data-' + dim) || '');
      return tokens.indexOf(selectedValue.toLowerCase()) !== -1;
    }

    function computeMatches() {
      var state = getState();
      var filtering = anyFilterActive(state);
      var matched = [];
      var unmatched = [];

      for (var i = 0; i < allItems.length; i++) {
        var item = allItems[i];
        var pass = true;

        /* Pending deals etc: default list only. */
        if (filtering && isUnfilteredOnly(item)) {
          unmatched.push(item);
          continue;
        }

        /* Range filters (AND with everything else). */
        for (var rg = 0; rg < ranges.length; rg++) {
          if (ranges[rg].isActive() && !ranges[rg].matches(item)) { pass = false; break; }
        }

        /* Iterate every registered dropdown. */
        var dimsActive = 0;
        var dimsHit = 0;
        for (var d = 0; d < dropdowns.length; d++) {
          var dim = dropdowns[d].dim;
          var val = state[dim];
          if (!val) continue;

          /* Any one of the chosen values is enough (one value unless
             multi-select is on). */
          var chosen = selectedList(val);
          var hit = false;
          if (dim === 'region') {
            var itemRegions = tokenize(item.getAttribute('data-region') || '');
            for (var cr = 0; cr < chosen.length && !hit; cr++) hit = matchesRegion(itemRegions, chosen[cr]);
          } else {
            for (var cd = 0; cd < chosen.length && !hit; cd++) hit = matchesDim(item, dim, chosen[cd]);
          }
          dimsActive++;
          if (hit) dimsHit++;
          else if (!matchAny) { pass = false; break; }
        }
        if (matchAny && dimsActive && !dimsHit) pass = false;

        if (pass && state.search) {
          if (haystackFor(item).indexOf(state.search) === -1) pass = false;
        }

        if (pass) matched.push(item);
        else unmatched.push(item);
      }

      return { state: state, matched: matched, unmatched: unmatched };
    }

    function paginate(matched, unmatched, isFiltered) {
      for (var u = 0; u < unmatched.length; u++) unmatched[u].setAttribute('hidden', 'hidden');

      /* Mixed page sizes for the editorial pattern:
           - Unfiltered page 1: `pageSize` (default 4 - featured hero + 3).
           - Unfiltered page 2+: `filteredPageSize` (default 6 - dense 3x2).
           - Any filtered page: `filteredPageSize` (dense grid).
         The featured tile only exists as the first item, so once you
         leave page 1 there's no hero to anchor the hero layout anyway -
         switching to the dense page size gives a clean 3-up grid.

         When either size is 0/unset we degrade gracefully to a single page. */
      var heroSize  = pageSize > 0 ? pageSize : matched.length;
      var denseSize = filteredPageSize > 0 ? filteredPageSize : (pageSize > 0 ? pageSize : matched.length);
      if (isMobileViewport()) { heroSize = mobilePageSize; denseSize = mobilePageSize; }

      var totalPages;
      var start, end;

      if (isFiltered) {
        /* Uniform dense pages. */
        totalPages = denseSize > 0 ? Math.ceil(matched.length / denseSize) : 1;
        if (currentPage >= totalPages) currentPage = Math.max(0, totalPages - 1);
        start = currentPage * denseSize;
        end   = start + denseSize;
      } else {
        /* Mixed: first page = heroSize, remaining pages = denseSize. */
        if (matched.length <= heroSize) {
          totalPages = 1;
        } else {
          totalPages = 1 + Math.ceil((matched.length - heroSize) / denseSize);
        }
        if (currentPage >= totalPages) currentPage = Math.max(0, totalPages - 1);

        if (currentPage === 0) {
          start = 0;
          end   = heroSize;
        } else {
          start = heroSize + (currentPage - 1) * denseSize;
          end   = start + denseSize;
        }
      }

      for (var m = 0; m < matched.length; m++) {
        if (m >= start && m < end) matched[m].removeAttribute('hidden');
        else matched[m].setAttribute('hidden', 'hidden');
      }

      /* Mark the last row of currently-visible items with
         `is-last-visible-row` so CSS can draw a border-bottom on the
         real last row (not the DOM-last items, which pagination
         usually has hidden). The ITM list is one column, so only the
         last visible item is tagged (tagging two stacked the
         second-to-last item's bottom border on the last item's top
         border, a 2px line). Other presets can key off the same class
         if they later want a matching bottom rule. */
      var visibleItems = [];
      for (var v = 0; v < matched.length; v++) {
        matched[v].classList.remove('is-last-visible-row');
        if (!matched[v].hasAttribute('hidden')) visibleItems.push(matched[v]);
      }
      if (visibleItems.length > 0) {
        visibleItems[visibleItems.length - 1].classList.add('is-last-visible-row');
      }

      /* The featured-hero layout only makes sense on page 1 unfiltered,
         since the featured tile is index 0. Mirror the `is-filtered`
         class as `is-past-first-page` on page 2+ so the CSS grid can
         collapse the hero back to a plain tile without needing a new
         selector convention. */
      if (!isFiltered && currentPage > 0) {
        container.classList.add('is-past-first-page');
      } else {
        container.classList.remove('is-past-first-page');
      }

      renderPagination(totalPages);
    }

    function anyFilterActive(state) {
      if (state.search) return true;
      for (var d = 0; d < dropdowns.length; d++) {
        if (state[dropdowns[d].dim]) return true;
      }
      for (var r = 0; r < ranges.length; r++) {
        if (ranges[r].isActive()) return true;
      }
      return false;
    }

    /* ---------- Active-filter chips ----------
       Renders one dismissible pill in the auto-injected chip row per
       active dropdown or search value. Runs after every apply(). The
       X button on each chip clears just that filter and re-runs
       apply(true) so pagination resets to page 1.

       Order: chips follow the dropdown order in the markup (so Type
       appears left of Year, matching the input row), search last. */
    function syncChips() {
      if (!chipRow) return;
      while (chipRow.firstChild) chipRow.removeChild(chipRow.firstChild);

      var built = [];
      for (var i = 0; i < dropdowns.length; i++) {
        var dd  = dropdowns[i];
        var vals = dd.getValues();
        /* One chip per chosen value; its X removes just that value. */
        for (var vi = 0; vi < vals.length; vi++) {
          built.push({
            key:     dd.dim,
            label:   formatValue(vals[vi], dd.dim),
            onClear: (function (dropdown, value) {
              return function () { dropdown.removeValue(value); apply(true); };
            })(dd, vals[vi])
          });
        }
      }
      for (var ri = 0; ri < ranges.length; ri++) {
        if (!ranges[ri].isActive()) continue;
        built.push({
          key:     ranges[ri].dim,
          label:   ranges[ri].label(),
          onClear: (function (rng) {
            return function () { rng.reset(); apply(true); };
          })(ranges[ri])
        });
      }
      if (searchInput && searchInput.value && searchInput.value.trim()) {
        built.push({
          key:     'search',
          label:   '"' + searchInput.value.trim() + '"',
          onClear: function () { searchInput.value = ''; apply(true); }
        });
      }

      if (!built.length) {
        chipRow.hidden = true;
        return;
      }
      chipRow.hidden = false;

      /* Dimension label prefix ("Type: News release"). Kept subtle
         visually but carried in the accessible name for AT users. */
      var DIM_LABELS = { type:'Type', year:'Year', month:'Month',
                         region:'Region', topic:'Topic', search:'Search',
                         'transaction-type':'Transaction type',
                         company:'Company',
                         amount:'Amount' };

      for (var j = 0; j < built.length; j++) {
        var c = built[j];
        var dimName = DIM_LABELS[c.key] || c.key;

        var chip = document.createElement('span');
        chip.className = 'rbccm-filtered-content__chip';
        chip.setAttribute('role', 'listitem');

        var labelWrap = document.createElement('span');
        labelWrap.className = 'rbccm-filtered-content__chip-label';

        var dimSpan = document.createElement('span');
        dimSpan.className = 'rbccm-filtered-content__chip-dim';
        dimSpan.textContent = dimName + ':';
        labelWrap.appendChild(dimSpan);

        var valSpan = document.createElement('span');
        valSpan.className = 'rbccm-filtered-content__chip-value';
        valSpan.textContent = c.label;
        labelWrap.appendChild(valSpan);

        chip.appendChild(labelWrap);

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rbccm-filtered-content__chip-remove';
        btn.setAttribute('aria-label', 'Remove ' + dimName + ' filter: ' + c.label);
        /* Inline X glyph -- small SVG so it inherits currentColor and
           stays crisp at any zoom without pulling in a sprite. */
        btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" aria-hidden="true" focusable="false">'
                      + '<path d="M1 1L9 9 M9 1L1 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>'
                      + '</svg>';
        (function (handler) {
          btn.addEventListener('click', function (e) {
            e.preventDefault();
            handler();
          });
        })(c.onClear);

        chip.appendChild(btn);
        chipRow.appendChild(chip);
      }
      /* With the phone "Filters" sheet the chips end in a "Clear"
         link (shown on phones, where "Clear filters" is not). */
      if (sheetToggle) {
        var clearAll = document.createElement('button');
        clearAll.type = 'button';
        clearAll.className = 'rbccm-filtered-content__chips-clear';
        clearAll.textContent = 'Clear';
        clearAll.setAttribute('aria-label', 'Clear all filters');
        clearAll.addEventListener('click', function (e) { e.preventDefault(); resetFilters(); });
        chipRow.appendChild(clearAll);
      }
    }


    function apply(resetPage) {
      if (resetPage) currentPage = 0;
      ensureSorted();
      var r = computeMatches();
      var isFiltered = anyFilterActive(r.state);
      if (resultCount) resultCount.textContent = r.matched.length + (r.matched.length === 1 ? ' result' : ' results');
      syncFiltersToggle();

      /* Toggle `is-filtered` BEFORE paginate so CSS + pagination see the
         same state (e.g. neutralize featured-tile layout + swap page size
         when active filtering flips the list into a denser view). */
      if (isFiltered) container.classList.add('is-filtered');
      else container.classList.remove('is-filtered');

      paginate(r.matched, r.unmatched, isFiltered);
      renderEmptyState(r.matched.length === 0 && isFiltered);
      syncChips();

      /* Sync URL. Filter changes use replaceState (no history bloat as
         the user tries combos). Pagination handlers below use pushState
         so back button walks page steps. Init call uses replaceState. */
      writeUrlState(false);
    }


    /* ---------- URL param sync ----------
       Deep-link support. Reads state from
       ?year=...&region=...&topic=...&search=...&page=... on load, writes it back
       on every filter/page change. Popstate re-applies from URL so
       browser back/forward works.

       Param names match dimension keys 1:1 (year, region, topic - whatever
       the filter's dropdown data-dim attributes are), plus `search` for
       the search input and `page` for the 1-indexed page number. All
       values lowercase for readable, shareable URLs. */
    function writeUrlState(pushHistory) {
      if (!window.history || !window.URLSearchParams) return;
      try {
        var params = new URLSearchParams(window.location.search);
        var owned = ['search', 'page', 'sort'];
        for (var i = 0; i < dropdowns.length; i++) owned.push(dropdowns[i].dim.toLowerCase());
        for (var j = 0; j < owned.length; j++) params.delete(owned[j]);

        for (var k = 0; k < dropdowns.length; k++) {
          var v = (dropdowns[k].getValue() || '').trim();
          if (v) params.set(dropdowns[k].dim.toLowerCase(), v);
        }
        if (searchInput && searchInput.value && searchInput.value.trim()) {
          params.set('search', searchInput.value.trim());
        }
        if (currentPage > 0) params.set('page', String(currentPage + 1));
        if (sortSelect && sortMode === 'oldest') params.set('sort', 'oldest');

        var query = params.toString();
        var newUrl = window.location.pathname + (query ? '?' + query : '') + window.location.hash;
        var method = pushHistory ? 'pushState' : 'replaceState';
        window.history[method]({ page: currentPage }, '', newUrl);
      } catch (e) { /* sandboxed iframes / older browsers - silent fail */ }
    }

    function readUrlState() {
      if (!window.URLSearchParams) return;
      var params = new URLSearchParams(window.location.search);
      for (var i = 0; i < dropdowns.length; i++) {
        var val = params.get(dropdowns[i].dim.toLowerCase());
        if (val !== null) dropdowns[i].setValue(val);
      }
      if (searchInput) {
        var s = params.get('search');
        if (s !== null) searchInput.value = s;
      }
      var p = parseInt(params.get('page'), 10);
      if (!isNaN(p) && p > 0) currentPage = p - 1;
      if (sortSelect) {
        sortMode = params.get('sort') === 'oldest' ? 'oldest' : 'newest';
        syncSortUi();
      }
    }

    /* If the URL is hydrating a year we haven't loaded yet, fetch that
       year's archive first so the deep-linked page can actually match
       items. Falls through to a no-op if lazy-load isn't configured or
       the year is already in the DOM. Returns a Promise so callers can
       chain apply() after the fetch. */
    function ensureUrlYearLoaded() {
      if (!yearFeedTemplate || !window.URLSearchParams) return Promise.resolve();
      try {
        var y = new URLSearchParams(window.location.search).get('year');
        if (y && !isYearLoaded(y)) return fetchYearArchive(y);
      } catch (e) { /* silent */ }
      return Promise.resolve();
    }

    /* Back / forward - re-apply state from the URL that the browser
       just restored. Don't reset page - the URL is authoritative. */
    window.addEventListener('popstate', function () {
      readUrlState();
      ensureUrlYearLoaded().then(function () { apply(false); });
    });

    /* ---------- Empty state ---------- */
    /* Build a natural-language recap of the currently-active filters so
       the empty-state message names WHAT the user was looking for
       instead of just saying "your current filters." Examples:
         Type=media, Year=2004    -> "We couldn't find any media coverage in 2004."
         Type=press, Year=2025    -> "We couldn't find any news releases in 2025."
         Year=2018 alone          -> "We couldn't find any media coverage in 2018."
         search only              -> "We couldn't find any media coverage matching \"donald\"."
       Deals use their own order (year, then transaction type):
         Year=2025, Type=Equity Offering
                                  -> "We couldn't find any matching transactions for 2025 in Equity Offerings."
       Falls back to the generic data-empty-message when we somehow
       land here with zero filters active (defensive). */
    function buildDynamicEmptyMessage() {
      var typeLabel = '';
      var yearLabel = '';
      var monthLabel = '';
      var regionLabel = '';
      var topicLabel = '';
      var txTypeLabel = '';
      var companyLabel = '';
      var hasTxTypeDim = false;
      var searchQuery = (searchInput && searchInput.value) ? searchInput.value.trim() : '';

      for (var i = 0; i < dropdowns.length; i++) {
        var dd = dropdowns[i];
        if (dd.dim === 'transaction-type') hasTxTypeDim = true;
        var v = (dd.getValue() || '').trim();
        if (!v) continue;
        /* Several chosen values read "A or B". */
        var pretty = selectedList(v).map(function (one) { return formatValue(one, dd.dim); }).join(' or ');
        if (dd.dim === 'type')        typeLabel   = pretty;
        else if (dd.dim === 'year')   yearLabel   = pretty;
        else if (dd.dim === 'month')  monthLabel  = pretty;
        else if (dd.dim === 'region') regionLabel = pretty;
        else if (dd.dim === 'topic')  topicLabel  = pretty;
        else if (dd.dim === 'transaction-type') txTypeLabel = pretty;
        else if (dd.dim === 'company') companyLabel = pretty;
      }

      if (!typeLabel && !yearLabel && !monthLabel && !regionLabel && !topicLabel && !txTypeLabel && !companyLabel && !searchQuery) {
        return strings.emptyMessage || '';
      }

      /* Deals: "for {year}" then "in {transaction types}". Type labels are
         pluralized unless they already end in "s" (Debt Capital Markets). */
      if (hasTxTypeDim) {
        var dealParts = ["We couldn't find any " + (strings.emptyMessageSubject || 'matching transactions')];
        if (yearLabel) dealParts.push('for ' + yearLabel);
        if (txTypeLabel) dealParts.push('in ' + (/s$/i.test(txTypeLabel) ? txTypeLabel : txTypeLabel + 's'));
        if (searchQuery) dealParts.push('matching "' + searchQuery + '"');
        return dealParts.join(' ') + '.';
      }

      /* Subject noun -- lowercase the type label if set ("News release"
         becomes "news releases"; "Media coverage" stays "media coverage").
         Otherwise use the generic fallback authored on data-empty-message-
         subject, or "coverage" as a last resort. */
      var subject;
      if (typeLabel) {
        var lower = typeLabel.toLowerCase();
        /* Simple pluralization for the two ITM cases -- news release ->
           news releases; media coverage is already a mass noun so it
           stays. Guarded to a one-word check so we don't accidentally
           add "s" to values that are already plural or use a different
           idiom for other presets. */
        subject = /release$/.test(lower) ? lower + 's' : lower;
      } else {
        subject = strings.emptyMessageSubject || 'coverage';
      }

      var parts = ["We couldn't find any " + subject];
      if (companyLabel) parts.push('from ' + companyLabel);
      if (regionLabel) parts.push('in ' + regionLabel);
      if (topicLabel)  parts.push('on ' + topicLabel);
      if (monthLabel && yearLabel) {
        parts.push('for ' + monthLabel + ' ' + yearLabel);
      } else if (yearLabel) {
        parts.push('in ' + yearLabel);
      } else if (monthLabel) {
        parts.push('for ' + monthLabel);
      }
      if (searchQuery) parts.push('matching "' + searchQuery + '"');

      return parts.join(' ') + '.';
    }

    function renderEmptyState(show) {
      if (!show) {
        emptyState.classList.remove('is-visible');
        emptyState.innerHTML = '';
        return;
      }

      emptyState.classList.add('is-visible');
      emptyState.innerHTML = '';

      var iconWrap = document.createElement('div');
      iconWrap.className = 'rbccm-filtered-content__empty-icon-wrapper';
      iconWrap.setAttribute('aria-hidden', 'true');
      iconWrap.innerHTML = EMPTY_ICON_SVG;
      emptyState.appendChild(iconWrap);

      if (strings.emptyHeading) {
        var heading = document.createElement('h3');
        heading.className = 'rbccm-filtered-content__empty-heading';
        heading.textContent = strings.emptyHeading;
        emptyState.appendChild(heading);
      }
      /* Dynamic recap of the active filters replaces the old static
         data-empty-message string. buildDynamicEmptyMessage() falls
         back to the authored data-empty-message when there are somehow
         zero filters active, so the authored copy still gets used in
         defensive corner cases. */
      var dynamicMsg = buildDynamicEmptyMessage();
      if (dynamicMsg) {
        var msg1 = document.createElement('p');
        msg1.className = 'rbccm-filtered-content__empty-message';
        msg1.textContent = dynamicMsg;
        emptyState.appendChild(msg1);
      }
      if (strings.emptyMessageEmphasis) {
        var msg2 = document.createElement('p');
        msg2.className = 'rbccm-filtered-content__empty-message rbccm-filtered-content__empty-message--emphasis';
        msg2.textContent = strings.emptyMessageEmphasis;
        emptyState.appendChild(msg2);
      }
      if (strings.emptyClearLabel) {
        var clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'rbccm-filtered-content__empty-clear';
        clearBtn.textContent = strings.emptyClearLabel;
        clearBtn.addEventListener('click', resetFilters);
        emptyState.appendChild(clearBtn);
      }
    }

    /* ---------- Pagination controls ---------- */
    function renderPagination(totalPages) {
      if (pageSize <= 0) return;
      paginationHost.innerHTML = '';
      if (totalPages <= 1) return;

      var nav = document.createElement('nav');
      nav.className = 'rbccm-filtered-content__pagination';
      nav.setAttribute('aria-label', 'Pagination');

      /* The page numbers sit in an ordered list so screen readers
         announce them as one numbered set ("list, 2 items"). The
         arrows stay outside it. role="list" keeps the list announced
         where the bullets are styled away. */
      var list = document.createElement('ol');
      list.className = 'rbccm-filtered-content__page-list';
      list.setAttribute('role', 'list');

      nav.appendChild(buildArrowBtn('previous', currentPage === 0));
      var pages = computePageList(currentPage, totalPages);
      for (var i = 0; i < pages.length; i++) {
        var item = document.createElement('li');
        item.className = 'rbccm-filtered-content__page-item';
        if (pages[i] === '\u2026') {
          var el = document.createElement('span');
          el.className = 'rbccm-filtered-content__page-ellipsis';
          el.textContent = strings.ellipsis;
          item.setAttribute('aria-hidden', 'true');
          item.appendChild(el);
        } else {
          item.appendChild(buildPageBtn(pages[i], totalPages));
        }
        list.appendChild(item);
      }
      nav.appendChild(list);
      nav.appendChild(buildArrowBtn('next', currentPage >= totalPages - 1));
      paginationHost.appendChild(nav);
    }

    /* Responsive target circle count. Odd numbers keep the current-page
       chip visually centered when it's in the middle of the range:
         - Mobile   (<768px): 7 max, degrades to 5 when total <= 5
         - Tablet   (768-1023): 9 max
         - Desktop  (>=1024): 11 max
       Fall back to 7 when window is unavailable (SSR/pre-hydrate). */
    function getTargetPageCount() {
      if (typeof window === 'undefined' || !window.matchMedia) return 7;
      if (window.matchMedia('(min-width: 1024px)').matches) return 11;
      if (window.matchMedia('(min-width: 768px)').matches) return 9;
      return 7;
    }

    function computePageList(current, total) {
      var target = getTargetPageCount();

      /* Total fits in the window - show every page, no ellipsis. */
      if (total <= target) {
        var all = [];
        for (var i = 0; i < total; i++) all.push(i);
        return all;
      }

      /* Reserve 4 slots for first + last + two ellipses, then a
         centered window of the remaining N pages around current. */
      var windowSize = target - 4;
      var half = Math.floor(windowSize / 2);
      var out;

      /* Near start - no left ellipsis, extend right window. */
      if (current <= half + 1) {
        out = [];
        for (var i = 0; i < target - 2; i++) out.push(i);
        out.push('\u2026');
        out.push(total - 1);
        return out;
      }

      /* Near end - no right ellipsis, extend left window. */
      if (current >= total - half - 2) {
        out = [0, '\u2026'];
        for (var i = total - (target - 2); i < total; i++) out.push(i);
        return out;
      }

      /* Middle - both ellipses, current centered inside window. */
      out = [0, '\u2026'];
      for (var i = current - half; i <= current + half; i++) out.push(i);
      out.push('\u2026');
      out.push(total - 1);
      return out;
    }

    /* ---------- Scroll to first visible result after pagination ----------
       On page change (page number or prev/next arrow), smooth-scroll the
       viewport so the first visible item in the current page is at the
       top of the results area. Prevents users landing mid-page after
       clicking "Page 3" and having to hunt for where the new tiles start.

       Filter changes do NOT trigger this - user's eye is already at the
       filter when they interact, and the results updating in place is
       the expected micro-iteration flow.

       Respects prefers-reduced-motion: skips animation, jumps instantly.

       Offset for sticky headers is handled via CSS `scroll-margin-top`
       on the target element - set it in the consuming component's CSS
       if the page has a fixed top bar. */
    function scrollToFirstResult() {
      /* Default: scroll to the filter root itself. Puts the filter bar
         at the top of the viewport with the first result of the new
         page immediately below - user has both the controls they just
         used and the fresh content in a single glance.

         Override with [data-scroll-target="#some-id"] on the filter root
         if the page prefers landing somewhere else. */
      var targetSelector = filterRoot.getAttribute('data-scroll-target');
      var target = targetSelector ? document.querySelector(targetSelector) : filterRoot;
      if (!target) return;

      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    }

    /* ---------- Focus retention after pagination clicks ----------
       paginate() rebuilds the entire nav on every click, so the button
       the user just activated is destroyed and replaced. Without help,
       focus drops to <body> - keyboard users get dumped mid-navigation.
       These helpers restore focus to the equivalent button after
       re-render, preserving the "focus stays on the thing I clicked"
       expectation that lets keyboard users rapid-fire pagination. */
    /* All focus() calls in these helpers pass { preventScroll: true } so
       the browser's default "scroll focused element into view" doesn't
       yank the viewport back down and undo scrollToFirstResult's
       scroll-to-top. Focus semantics preserved, scroll semantics owned
       entirely by scrollToFirstResult. */
    function focusRebuiltPageBtn(pageIndex) {
      var buttons = paginationHost.querySelectorAll('.rbccm-filtered-content__page-button:not(.rbccm-filtered-content__page-button--previous):not(.rbccm-filtered-content__page-button--next)');
      /* Match by the button label (page number, 1-indexed). */
      var target = String(pageIndex + 1);
      for (var i = 0; i < buttons.length; i++) {
        if (buttons[i].textContent === target) { buttons[i].focus({ preventScroll: true }); return; }
      }
    }

    function focusRebuiltArrowBtn(dir) {
      var arrow = paginationHost.querySelector('.rbccm-filtered-content__page-button--' + dir);
      /* If the arrow is now disabled (reached start/end of range), fall
         back to the newly-current page number so focus doesn't land on
         an unreachable control. */
      if (arrow && !arrow.hasAttribute('disabled')) { arrow.focus({ preventScroll: true }); return; }
      var active = paginationHost.querySelector('.rbccm-filtered-content__page-button--active');
      if (active) active.focus({ preventScroll: true });
    }

    function buildPageBtn(pageIndex, totalPages) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rbccm-filtered-content__page-button';
      if (pageIndex === currentPage) {
        btn.className += ' rbccm-filtered-content__page-button--active';
        btn.setAttribute('aria-current', 'page');
      }
      btn.textContent = String(pageIndex + 1);
      /* "Page 1 of 2, current page": the total and the current state
         are in the name, not left to the surrounding markup. */
      btn.setAttribute('aria-label',
        (totalPages ? fmt(strings.pageOfLabel, { n: pageIndex + 1, total: totalPages }) : fmt(strings.pageBtnLabel, { n: pageIndex + 1 })) +
        (pageIndex === currentPage ? strings.pageCurrentSuffix : ''));
      btn.addEventListener('click', function () {
        if (pageIndex === currentPage) return;
        currentPage = pageIndex;
        var r = computeMatches();
        paginate(r.matched, r.unmatched, anyFilterActive(r.state));
        writeUrlState(true); // pushState - back button walks page steps
        scrollToFirstResult();
        focusRebuiltPageBtn(pageIndex);
      });
      return btn;
    }

    function buildArrowBtn(dir, disabled) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rbccm-filtered-content__page-button rbccm-filtered-content__page-button--' + dir;
      btn.setAttribute('aria-label', dir === 'previous' ? strings.prevPageLabel : strings.nextPageLabel);
      /* Chevron SVG - 14x24 viewBox from the RBC design spec. Base path
         is a right-facing chevron; prev mirrors it horizontally to point
         left. stroke="currentColor" so hover/focus/dark/disabled states
         adapt automatically. */
      var chevronPath = dir === 'previous'
        ? 'M13 1L2.111 11.889L13 22.778'
        : 'M1 1L11.889 11.889L1 22.778';
      btn.innerHTML =
        '<svg class="rbccm-filtered-content__page-button-icon" width="14" height="24" viewBox="0 0 14 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
          '<path d="' + chevronPath + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" />' +
        '</svg>';
      if (disabled) btn.setAttribute('disabled', 'disabled');
      btn.addEventListener('click', function () {
        if (dir === 'previous' && currentPage > 0) currentPage--;
        if (dir === 'next') currentPage++;
        var r = computeMatches();
        paginate(r.matched, r.unmatched, anyFilterActive(r.state));
        writeUrlState(true); // pushState - back button walks page steps
        scrollToFirstResult();
        focusRebuiltArrowBtn(dir);
      });
      return btn;
    }

    /* ---------- Event wiring ----------
       Dropdowns already call apply(true) from their option-click
       handler in buildCustomDropdown; no extra listener needed. */
    if (searchInput) {
      searchInput.addEventListener('input', function () { apply(true); });
      searchInput.addEventListener('search', function () { apply(true); });
    }
    if (resetBtn) resetBtn.addEventListener('click', resetFilters);

    /* Re-render pagination when the viewport crosses a breakpoint so the
       circle count adapts (mobile 7 -> tablet 9 -> desktop 11). Debounced
       so drag-resizes don't rebuild the DOM on every frame; matchMedia
       fires the callback once per crossing, resize fires continuously so
       we throttle it. Skipped when pageSize <= 0 (no pagination in play). */
    var resizeRaf = 0;
    function onViewportChange() {
      if (resizeRaf) return;
      resizeRaf = window.requestAnimationFrame(function () {
        resizeRaf = 0;
        apply(false);
      });
    }
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('resize', onViewportChange);
    }

    /* Hydrate filter + page state from the URL BEFORE the first apply()
       so a deep link like ?year=2026&region=us&page=3 lands directly
       on that filtered page instead of flashing page 1 first. If the
       URL year isn't in the DOM yet, ensureUrlYearLoaded() fetches
       that archive first so the deep link actually matches items. */
    readUrlState();

    /* ITM only: pick up items published since the page itself was last
       published. The server-rendered list is a snapshot from the page's
       last publish (and doesn't include news releases), while the
       current-year feed updates on its own. Once the list has rendered,
       fetch that feed and add any media coverage / news release that
       isn't on the page yet:
         - external links only (internal story.page items are already in
           the server list under a different URL)
         - matched by link, so nothing doubles up
         - only items dated within the range the list already covers
           (its oldest item onwards), so the list doesn't grow back into
           older history; older years still load from the Year filter
         - each new item goes in date order without reshuffling the
           items already there
       Then the current view is re-applied (filters / page kept). */
    var isItmList = !!(container.closest &&
      container.closest('.rbccm-filtered-content--in-the-media-and-press-releases'));

    function itemDateTs(li) {
      var d = li.querySelector('.rbccm-filtered-content__card-date');
      var ts = d ? Date.parse(String(d.textContent || '').trim()) : NaN;
      return isNaN(ts) ? 0 : ts;
    }

    function refreshLatestFromFeed() {
      if (!isItmList || !yearFeedTemplate || !availableYears.length) return Promise.resolve(0);
      var url = yearFeedTemplate.replace('{year}', availableYears[0]);
      return fetch(url).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      }).then(function (xmlStr) {
        var doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
        if (!doc || doc.getElementsByTagName('parsererror').length > 0) return 0;
        var newsNodes = doc.getElementsByTagName('news');
        if (!seededLinkSet) { isYearLoaded('__seed__'); }
        var listEl = container.matches && container.matches('ul')
          ? container
          : (container.querySelector && container.querySelector('.rbccm-filtered-content__list'))
              || container;
        var existing = Array.prototype.slice.call(listEl.children).filter(function (el) {
          return el.matches && el.matches(itemSelector);
        });
        /* Oldest date the list already shows. */
        var floorTs = Infinity;
        for (var k = 0; k < existing.length; k++) {
          var kt = itemDateTs(existing[k]);
          if (kt && kt < floorTs) floorTs = kt;
        }
        if (floorTs === Infinity) floorTs = 0;
        var fresh = [];
        for (var i = 0; i < newsNodes.length; i++) {
          var built = buildYearArchiveItem(newsNodes[i]);
          if (!built || !built.link) continue;
          if (!/^https?:\/\//i.test(built.link)) continue;
          if (seededLinkSet[built.link]) continue;
          var ts = itemDateTs(built.li);
          if (!ts || ts < floorTs) continue;
          seededLinkSet[built.link] = true;
          fresh.push({ li: built.li, ts: ts });
        }
        if (!fresh.length) return 0;
        fresh.sort(function (a, b) { return b.ts - a.ts; });
        for (var f = 0; f < fresh.length; f++) {
          var before = null;
          for (var e = 0; e < existing.length; e++) {
            if (itemDateTs(existing[e]) < fresh[f].ts) { before = existing[e]; break; }
          }
          if (before) listEl.insertBefore(fresh[f].li, before);
          else listEl.appendChild(fresh[f].li);
          existing = Array.prototype.slice.call(listEl.children).filter(function (el) {
            return el.matches && el.matches(itemSelector);
          });
        }
        allItems = container.querySelectorAll(itemSelector);
        for (var j = 0; j < allItems.length; j++) delete allItems[j].__rbccmHaystack;
        return fresh.length;
      }).catch(function (err) {
        console.warn('[rbccm-filtered-content] latest-items refresh failed:', err);
        return 0;
      });
    }

    ensureUrlYearLoaded().then(function () {
      apply(false);
      return refreshLatestFromFeed();
    }).then(function (added) {
      if (added) apply(false);
    });

    /* Signal to consumer CSS that the filter has initialized and tiles
       are in their correct visible/hidden state. Consumers can hide the
       tile grid (opacity 0) + show a skeleton state until this attribute
       lands, then cross-fade to the real tiles - kills the "everything
       flashes then re-renders" moment on page load. */
    container.setAttribute('data-filter-ready', 'true');
  }

  /* ---------- Re-bind hook ----------
     When an adapter (or any external script) populates items into a
     filter's target container AFTER our initial bind, unbind and re-bind
     the matching filter root(s) so the dropdowns pick up the fresh items.
     Safe no-op for filters bound to a container that isn't the event's
     target. Kept for backward compat + belt-and-suspenders - the
     coordinator below already calls bindFilter after each adapter run. */
  function rebindFilterForContainer(container) {
    if (!container) return;
    var roots = document.querySelectorAll('.rbccm-filtered-content__filter[data-container]');
    for (var i = 0; i < roots.length; i++) {
      var sel = roots[i].getAttribute('data-container');
      if (!sel) continue;
      var target = document.querySelector(sel);
      if (target !== container) continue;
      roots[i].removeAttribute('data-filter-bound');
      var panels = roots[i].querySelectorAll('.rbccm-filtered-content__select-panel');
      for (var p = 0; p < panels.length; p++) panels[p].parentNode.removeChild(panels[p]);
      bindFilter(roots[i]);
    }
  }
  document.addEventListener('rbccm:tiles-populated', function (e) {
    rebindFilterForContainer(e.target);
  });

  /* Expose bindFilter so the coordinator (separate IIFE below) can call it. */
  window.__rbccmFilteredContent = window.__rbccmFilteredContent || {};
  window.__rbccmFilteredContent.bindFilter = bindFilter;
})();


/* =========================================================================
   PART 2 - Preset adapters (feed fetch + parse + render)
   -------------------------------------------------------------------------
   One file, four presets. Each adapter defines:
     - fetchItems(root)     -> Promise<Array<entry>>   (feed -> common entry shape)
     - render(entry, i)     -> HTMLElement (li)         (entry -> DOM)

   Common entry fields (all optional except title/href):
     title, href, thumbnail, description, dateStr, year, month (01-12),
     dateTs (numeric for sort), searchText (lowercased haystack),
     + preset-specific fields.

   Preset selection: coordinator reads the root modifier class
   (`--conference-insights`, `--in-the-media-and-press-releases`,
   `--deals-and-transactions`, `--etf-innovators`). When no adapter matches, the coordinator
   just binds the filter engine over author-provided items - the "custom"
   preset case.
   ========================================================================= */

(function () {
  'use strict';

  var ENGINE = window.__rbccmFilteredContent || {};

  /* ---------- Shared helpers (fetch + XML parse + text normalization) ---------- */

  function fetchOptional(url) {
    return fetch(url).then(function (r) { return r.ok ? r.text() : null; }).catch(function () { return null; });
  }
  function fetchJson(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error('fetch failed: ' + url); return r.json(); });
  }
  function escapeStrayAmpersands(s) {
    if (!s) return s;
    var parts = s.split(/(<!\[CDATA\[[\s\S]*?\]\]>)/);
    for (var i = 0; i < parts.length; i += 2) {
      parts[i] = parts[i].replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;');
    }
    return parts.join('');
  }
  function parseNewsNodes(xmlStr) {
    if (!xmlStr) return [];
    try {
      var doc = new DOMParser().parseFromString(escapeStrayAmpersands(xmlStr), 'application/xml');
      if (!doc || doc.getElementsByTagName('parsererror').length > 0) return [];
      return Array.prototype.slice.call(doc.getElementsByTagName('news'));
    } catch (e) { return []; }
  }
  function child(node, tag) {
    var el = node.getElementsByTagName(tag)[0];
    return el ? (el.textContent || '') : '';
  }
  function normalizeTitle(t) {
    if (!t) return '';
    return t.toLowerCase()
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/[^\w\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function parseYear(dateStr) {
    if (!dateStr) return '';
    var m = String(dateStr).match(/(\d{4})/);
    return m ? m[1] : '';
  }
  /* Month lookups accept both full names ("August") AND 3/4-letter abbrevs
     ("Aug", "Sept"). The deals feed emits pre-abbreviated dates like
     "Aug 2026"; the insights + ITM feeds emit ISO or full-month strings.
     One map handles both. */
  var MONTH_ABBR = {
    january:'Jan', february:'Feb', march:'Mar', april:'Apr', may:'May', june:'Jun',
    july:'Jul', august:'Aug', september:'Sep', october:'Oct', november:'Nov', december:'Dec',
    jan:'Jan', feb:'Feb', mar:'Mar', apr:'Apr', jun:'Jun', jul:'Jul',
    aug:'Aug', sep:'Sep', sept:'Sep', oct:'Oct', nov:'Nov', dec:'Dec'
  };
  var MONTH_NUM  = {
    january:'01', february:'02', march:'03', april:'04', may:'05', june:'06',
    july:'07', august:'08', september:'09', october:'10', november:'11', december:'12',
    jan:'01', feb:'02', mar:'03', apr:'04', jun:'06', jul:'07',
    aug:'08', sep:'09', sept:'09', oct:'10', nov:'11', dec:'12'
  };
  /* Deterministic "Month YYYY" -> unix ms. Falls back to Date.parse for
     ISO strings, then to 0 if nothing parses. Used to sort deals whose
     <date> is already pre-abbreviated ("Aug 2026") - Date.parse of that
     string returns NaN in some browsers, so we build it ourselves. */
  function parseMonthYearToTs(dateStr) {
    if (!dateStr) return 0;
    var s = String(dateStr).trim();
    var monthTok = (s.match(/^([A-Za-z]+)/) || [])[1];
    var yearTok  = (s.match(/(\d{4})/) || [])[1];
    if (monthTok && yearTok) {
      var monthNum = MONTH_NUM[monthTok.toLowerCase()];
      if (monthNum) return new Date(parseInt(yearTok, 10), parseInt(monthNum, 10) - 1, 1).getTime();
    }
    var iso = Date.parse(s);
    return isNaN(iso) ? 0 : iso;
  }
  /* Deals feed emits <thumbnail> as a CSS declaration:
       background-image: url('/assets/rbccm/images/deals/foo-th.webp');
     Peel the URL out so we can drop it into an <img src>. Also
     tolerates a plain URL value if the feed schema ever normalises. */
  function extractImageUrl(raw) {
    if (!raw) return '';
    var s = String(raw).trim();
    var m = s.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/i);
    return m ? m[1].trim() : s;
  }
  function formatMonthYear(dateStr) {
    if (!dateStr) return '';
    var s = String(dateStr).trim();
    var year = (s.match(/(\d{4})/) || [])[1] || '';
    var month = (s.match(/^([A-Za-z]+)/) || [])[1];
    var abbr = month ? MONTH_ABBR[month.toLowerCase()] : '';
    return abbr && year ? abbr + ' ' + year : year;
  }
  function parseMonthNum(dateStr) {
    if (!dateStr) return '';
    var month = (String(dateStr).match(/^([A-Za-z]+)/) || [])[1];
    return month ? MONTH_NUM[month.toLowerCase()] || '' : '';
  }
  function truncateDescription(text, maxChars) {
    if (!text) return '';
    if (text.length <= maxChars) return text;
    var cut = text.substring(0, maxChars);
    var lastSpace = cut.lastIndexOf(' ');
    if (lastSpace > maxChars * 0.6) cut = cut.substring(0, lastSpace);
    cut = cut.replace(/[\s,.;:!?\-\u2013\u2014]+$/, '');
    return cut + '\u2026';
  }
  function firstToken(str) {
    if (!str) return '';
    var t = String(str).trim().split(/\s+/)[0];
    return t || '';
  }
  function formatMeta(readtime, watchtime, type) {
    var t = (type || '').toLowerCase().trim();
    var wt = (watchtime || '').trim();
    var rt = (readtime || '').trim();
    if (t === 'audio' && wt) return wt + ' listen';
    if (t === 'video' && wt) return wt + ' watch';
    if (t === 'text'  && rt) return rt + ' read';
    if (rt) return rt + ' read';
    if (wt) return wt;
    return '';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  var TOPIC_LABELS = {
    'energy': 'Energy',
    'energy-transition': 'Energy Transition',
    'financial-institutions': 'Financial Institutions',
    'healthcare': 'Healthcare',
    'industrials': 'Industrials',
    'markets-economics': 'Markets & Economics',
    'mining-materials': 'Mining & Materials',
    'power-utilities-infrastructure': 'Power, Utilities & Infrastructure',
    'technology-innovation': 'Technology & Innovation'
  };
  function labelForTopic(slug) {
    if (!slug) return '';
    var s = slug.toLowerCase();
    if (TOPIC_LABELS[s]) return TOPIC_LABELS[s];
    return s.split(/[-_\s]+/).map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(' ');
  }
  var REGION_LABELS = { 'us':'US', 'ca':'Canada', 'global':'Global', 'eu':'Europe', 'apac':'APAC' };
  function labelForRegion(slug) {
    if (!slug) return '';
    var s = slug.toLowerCase();
    if (REGION_LABELS[s]) return REGION_LABELS[s];
    return s.length <= 3 ? s.toUpperCase() : (s.charAt(0).toUpperCase() + s.slice(1));
  }

  /* Transaction type normalization - ported from live filter-deals.js. */
  var TRANSACTION_TYPE_MAP = {
    'mergers and acquisitions': 'Mergers and Acquisitions',
    'equity capital markets':   'Equity Capital Markets',
    'debt capital markets':     'Debt Capital Markets',
    'gold stream':              'Gold Stream',
    'm&a':                      'Mergers and Acquisitions',
    'ma':                       'Mergers and Acquisitions',
    'ecm':                      'Equity Capital Markets',
    'dcm':                      'Debt Capital Markets',
    'equity':                   'Equity Capital Markets',
    'ipo':                      'Equity Capital Markets',
    'joint bookrunner':         'Equity Capital Markets',
    'debt':                     'Debt Capital Markets',
    'sustainable finance':      'Debt Capital Markets',
    'capital structuring':      'Debt Capital Markets',
    'take private':             'Mergers and Acquisitions',
    'spinout':                  'Mergers and Acquisitions'
  };
  var TRANSACTION_TYPE_ORDER = ['Mergers and Acquisitions','Equity Capital Markets','Debt Capital Markets','Gold Stream'];
  function normalizeTransactionType(raw) {
    if (!raw) return null;
    return TRANSACTION_TYPE_MAP[String(raw).trim().toLowerCase()] || null;
  }
  /* Deal amount -> millions, ported from filter-deals.js parseAmount():
     "US&#36;2.34 billion" -> 2340. Anything without a million / billion /
     trillion figure ("Undisclosed", "24.5% stake") returns null. */
  function parseDealAmount(raw) {
    if (!raw) return null;
    var normalized = String(raw).replace(/&#36;/g, '').replace(/\$/g, '').replace(/,/g, '').trim();
    var match = normalized.match(/([\d.]+)\s*(billion|million|trillion)/i);
    if (!match) return null;
    var value = parseFloat(match[1]);
    if (!isFinite(value)) return null;
    var unit = match[2].toLowerCase();
    if (unit === 'million') return value;
    if (unit === 'billion') return value * 1000;
    return value * 1000000;
  }

  function slugifyTransactionType(name) {
    return String(name || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  /* ==========================================================================
     ADAPTER: conference-insights
     -------------------------------------------------------------------------
     Fetches per-year insights feeds + whitelist JSON, cross-references titles
     against the whitelist, renders featured (first) + regular tile cards.
     Override any URL via `window.RBCCM_FEED_CONFIG` before this script loads.
     ========================================================================== */

  var CI_CONFIG = {
    fetchItems: function (root) {
      var opts = window.RBCCM_FEED_CONFIG || {};
      var years = opts.years || [2024, 2025, 2026];
      var template = opts.feedUrlTemplate || '/en/insights/data/{year}-insights';
      var whitelistUrl = opts.whitelistUrl || '/assets/rbccm/js/components/data/conference-insights-whitelist.json';

      var yearFetches = years.map(function (y) { return fetchOptional(template.replace('{year}', String(y))); });

      return Promise.all([fetchJson(whitelistUrl)].concat(yearFetches)).then(function (results) {
        var whitelist = results[0];
        var xmlStrings = results.slice(1);
        var byKey = {};
        whitelist.articles.forEach(function (a) { byKey[a.match_key] = a; });

        var allNews = [];
        xmlStrings.forEach(function (xml) { allNews = allNews.concat(parseNewsNodes(xml)); });

        /* Seed dedup with any pre-authored tiles already in the list. */
        var seen = {};
        var container = root.querySelector('.rbccm-filtered-content__list');
        var preExisting = container ? container.querySelectorAll('.rbccm-filtered-content__item') : [];
        for (var p = 0; p < preExisting.length; p++) {
          var titleEl = preExisting[p].querySelector('.rbccm-filtered-content__card-title');
          if (titleEl) seen[normalizeTitle(titleEl.textContent || '')] = true;
        }

        var entries = [];
        allNews.forEach(function (n) {
          var titleRaw = child(n, 'title').trim();
          var key = normalizeTitle(titleRaw);
          var wl = byKey[key];
          if (!wl || seen[key]) return;
          seen[key] = true;
          entries.push(buildCIEntry(n, wl));
        });

        /* Second pass: whitelist entries with manual data (not yet in the feed). */
        whitelist.articles.forEach(function (wl) {
          if (!wl.manual || seen[wl.match_key]) return;
          seen[wl.match_key] = true;
          entries.push(buildCIManualEntry(wl));
        });

        entries.sort(function (a, b) { return (b.dateTs || 0) - (a.dateTs || 0); });
        return entries;
      });
    },
    render: function (entry, index) {
      var li = document.createElement('li');
      li.className = 'rbccm-filtered-content__item rbccm-filtered-content__item--insight';
      if (entry.year)       li.setAttribute('data-year', entry.year);
      if (entry.dataRegion) li.setAttribute('data-region', entry.dataRegion);
      if (entry.dataTopic)  li.setAttribute('data-topic', entry.dataTopic);
      if (entry.searchText) li.setAttribute('data-search-text', entry.searchText);

      var isFeatured = index === 0;
      var featuredCls = isFeatured ? ' rbccm-filtered-content__card--featured' : '';
      var ariaLabel = (entry.eyebrow || 'Insights') + ': ' + (entry.title || '');
      if (entry.meta) ariaLabel += '. ' + entry.meta + '.';

      var taxonomyHtml = '';
      if (entry.topicLabel || entry.regionLabel || entry.dateLabel) {
        taxonomyHtml = '<div class="rbccm-filtered-content__card-taxonomy rbccm-filtered-content__card-taxonomy--insight">';
        if (entry.topicLabel)  taxonomyHtml += '<span class="rbccm-filtered-content__card-topic rbccm-filtered-content__card-topic--insight">' + esc(entry.topicLabel) + '</span>';
        if (entry.regionLabel) taxonomyHtml += '<span class="rbccm-filtered-content__card-region rbccm-filtered-content__card-region--insight">' + esc(entry.regionLabel) + (entry.dateLabel ? ' \u00b7 ' : '') + '</span>';
        if (entry.dateLabel)   taxonomyHtml += '<span class="rbccm-filtered-content__card-date rbccm-filtered-content__card-date--insight">' + esc(entry.dateLabel) + '</span>';
        taxonomyHtml += '</div>';
      }

      var arrowSvg = '<svg xmlns="http://www.w3.org/2000/svg" class="rbccm-filtered-content__card-arrow rbccm-filtered-content__card-arrow--insight" width="4" height="10" viewBox="0 0 4 10" fill="none" aria-hidden="true"><path d="M0.995898 9.03271L3.46359 5.25064C3.51814 5.16868 3.56143 5.07118 3.59098 4.96374C3.62053 4.85631 3.63574 4.74108 3.63574 4.6247C3.63574 4.50832 3.62053 4.39309 3.59098 4.28566C3.56143 4.17823 3.51814 4.08072 3.46359 3.99876L0.995898 0.260776C0.941794 0.178145 0.877424 0.112559 0.806501 0.067801C0.735579 0.0230433 0.659508 0 0.582677 0C0.505846 0 0.429775 0.0230433 0.358852 0.067801C0.28793 0.112559 0.22356 0.178145 0.169455 0.260776C0.0610566 0.425955 0.000213623 0.649398 0.000213623 0.882305C0.000213623 1.11521 0.0610566 1.33865 0.169455 1.50383L2.22974 4.6247L0.169455 7.74557C0.0619338 7.90978 0.0013175 8.13141 0.000674486 8.36269C0.000231743 8.47871 0.0149126 8.59373 0.0438757 8.70114C0.0728388 8.80855 0.115515 8.90625 0.169455 8.98863C0.221613 9.07421 0.284449 9.14328 0.354334 9.19187C0.424218 9.24045 0.499765 9.26757 0.57661 9.27167C0.653455 9.27577 0.730073 9.25676 0.80204 9.21574C0.874007 9.17473 0.939896 9.11252 0.995898 9.03271Z" fill="currentColor"/></svg>';
      var metaHtml = '<p class="rbccm-filtered-content__card-metadata rbccm-filtered-content__card-metadata--insight"><span>' + esc(entry.meta || '') + '</span>' + arrowSvg + '</p>';
      var bottomHtml = taxonomyHtml
        ? '<div class="rbccm-filtered-content__card-bottom rbccm-filtered-content__card-bottom--insight">' + metaHtml + taxonomyHtml + '</div>'
        : metaHtml;

      li.innerHTML =
        '<a class="rbccm-filtered-content__card rbccm-filtered-content__card--insight' + featuredCls + '" href="' + esc(entry.href || '#') + '" aria-label="' + esc(ariaLabel) + '">' +
          '<div class="rbccm-filtered-content__card-media rbccm-filtered-content__card-media--insight"><img loading="lazy" alt="" src="' + esc(entry.thumbnail || '') + '"></div>' +
          '<div class="rbccm-filtered-content__card-body rbccm-filtered-content__card-body--insight">' +
            '<div class="rbccm-filtered-content__card-label rbccm-filtered-content__card-label--insight">' + esc(entry.eyebrow || 'Insights') + '</div>' +
            '<div class="rbccm-filtered-content__card-divider rbccm-filtered-content__card-divider--insight" aria-hidden="true"></div>' +
            '<h2 class="rbccm-filtered-content__card-title rbccm-filtered-content__card-title--insight">' + esc(entry.title || '') + '</h2>' +
            '<p class="rbccm-filtered-content__card-description rbccm-filtered-content__card-description--insight">' + esc(entry.description || '') + '</p>' +
            bottomHtml +
          '</div>' +
        '</a>';
      return li;
    }
  };

  function buildCIEntry(newsNode, wl) {
    var title = child(newsNode, 'title').trim();
    var description = child(newsNode, 'description').trim();
    var dateStr = child(newsNode, 'date').trim();
    var year = wl.year || parseYear(dateStr);
    var link = child(newsNode, 'link').trim();
    var thumb = child(newsNode, 'thumbnail').trim();
    var category = wl.category || child(newsNode, 'category').trim() || 'Insights';
    var readtime = child(newsNode, 'readtime').trim();
    var watchtime = child(newsNode, 'watchtime').trim();
    var type = child(newsNode, 'type').trim();
    var feedRegion = child(newsNode, 'region').trim();

    var regionTokens = [];
    if (wl.region_origination) regionTokens.push(wl.region_origination);
    if (wl.region_relevancy && wl.region_relevancy !== wl.region_origination) regionTokens.push(wl.region_relevancy);
    if (!regionTokens.length && feedRegion) {
      regionTokens = feedRegion.split(/[\s,]+/).filter(function (t) { return t.length > 0; });
    }
    var topicTokens = (wl.topics && wl.topics.length) ? wl.topics.slice() : [];

    var dateTs = dateStr ? Date.parse(dateStr) : 0;
    if (isNaN(dateTs)) dateTs = 0;

    return {
      title: title,
      description: truncateDescription(description, 150),
      href: link,
      thumbnail: thumb,
      eyebrow: category,
      year: year,
      dateLabel: formatMonthYear(dateStr),
      dateTs: dateTs,
      topicLabel: labelForTopic(firstToken(topicTokens.join(' '))),
      regionLabel: labelForRegion(firstToken(regionTokens.join(' '))),
      meta: formatMeta(readtime, watchtime, type),
      dataRegion: regionTokens.join(' '),
      dataTopic: topicTokens.join(' '),
      searchText: (title + ' ' + description).toLowerCase()
    };
  }
  function buildCIManualEntry(wl) {
    var m = wl.manual || {};
    var title = wl.title || '';
    var description = m.description || '';
    var dateStr = m.date || '';
    var year = wl.year || parseYear(dateStr);
    var regionTokens = [];
    if (wl.region_origination) regionTokens.push(wl.region_origination);
    if (wl.region_relevancy && wl.region_relevancy !== wl.region_origination) regionTokens.push(wl.region_relevancy);
    var topicTokens = (wl.topics && wl.topics.length) ? wl.topics.slice() : [];
    var dateTs = dateStr ? Date.parse(dateStr) : 0;
    if (isNaN(dateTs)) dateTs = 0;

    return {
      title: title,
      description: truncateDescription(description, 150),
      href: m.link || '',
      thumbnail: m.thumbnail || '',
      eyebrow: m.category || 'Insights',
      year: year,
      dateLabel: formatMonthYear(dateStr),
      dateTs: dateTs,
      topicLabel: labelForTopic(firstToken(topicTokens.join(' '))),
      regionLabel: labelForRegion(firstToken(regionTokens.join(' '))),
      meta: formatMeta(m.readtime || '', m.watchtime || '', m.type || 'text'),
      dataRegion: regionTokens.join(' '),
      dataTopic: topicTokens.join(' '),
      searchText: (title + ' ' + description).toLowerCase()
    };
  }

  /* ==========================================================================
     ADAPTER: in-the-media-and-press-releases
     -------------------------------------------------------------------------
     Fetches the /press_release DCR feed and renders each item as a bare
     row stub - real markup drops in when the authored ITM item CSS spec
     is locked. Data attrs already wired so the filter engine's Type /
     Year / Month / Region dropdowns auto-populate.
     ========================================================================== */

  var ITM_CONFIG = {
    fetchItems: function (root) {
      var opts = window.RBCCM_FEED_CONFIG || {};
      var url = opts.pressReleaseUrl || '/en/press-releases/data/press-releases.page';
      return fetchOptional(url).then(function (xml) {
        var news = parseNewsNodes(xml);
        var entries = news.map(buildITMEntry).filter(Boolean);
        entries.sort(function (a, b) { return (b.dateTs || 0) - (a.dateTs || 0); });
        return entries;
      });
    },
    render: function (entry) {
      var li = document.createElement('li');
      li.className = 'rbccm-filtered-content__item rbccm-filtered-content__item--article';
      if (entry.type)       li.setAttribute('data-type', entry.type);
      if (entry.year)       li.setAttribute('data-year', entry.year);
      if (entry.month)      li.setAttribute('data-month', entry.month);
      if (entry.dataRegion) li.setAttribute('data-region', entry.dataRegion);
      if (entry.searchText) li.setAttribute('data-search-text', entry.searchText);

      /* Row markup per authored Figma spec:
           [outlet ......... date]                                  (topbar)
           [title]                                                  (only link)
           [Featured: person ....................  region - eyebrow] (footer)
         Wrapper is a <div> - only the title text is a link, which lets
         the CSS :has(.__card-title a:hover) selector propagate hover
         state to the wrapper for the row-level bg tint.
         Footer has two clusters: Featured on the left, meta (region
         pill + type eyebrow) pinned right via margin-left: auto so
         meta always sits right even when Featured is empty. */

      var featuredInner = '';
      if (entry.featured) {
        featuredInner =
          '<div class="rbccm-filtered-content__card-featured rbccm-filtered-content__card-featured--article">' +
            '<span class="rbccm-filtered-content__card-featured-label rbccm-filtered-content__card-featured-label--article">Featured:</span>' +
            '<span class="rbccm-filtered-content__card-featured-name rbccm-filtered-content__card-featured-name--article">' + esc(entry.featured) + '</span>' +
          '</div>';
      }

      var regionHtml = entry.regionLabel
        ? '<span class="rbccm-filtered-content__card-region rbccm-filtered-content__card-region--article">' + esc(entry.regionLabel) + '</span>'
        : '';

      var eyebrowHtml = '';
      if (entry.type === 'press' || entry.type === 'media') {
        var eyebrowLabel = entry.type === 'press' ? 'News release' : 'Media coverage';
        var eyebrowMod   = entry.type === 'press'
          ? 'rbccm-filtered-content__card-eyebrow--press'
          : 'rbccm-filtered-content__card-eyebrow--media';
        eyebrowHtml =
          '<span class="rbccm-filtered-content__card-eyebrow rbccm-filtered-content__card-eyebrow--article ' + eyebrowMod + '">' +
            esc(eyebrowLabel) +
          '</span>';
      }

      var metaInner = '';
      if (regionHtml || eyebrowHtml) {
        metaInner =
          '<div class="rbccm-filtered-content__card-footer-metadata rbccm-filtered-content__card-footer-metadata--article">' +
            regionHtml + eyebrowHtml +
          '</div>';
      }

      var footerHtml = '';
      if (featuredInner || metaInner) {
        footerHtml =
          '<div class="rbccm-filtered-content__card-footer rbccm-filtered-content__card-footer--article">' +
            featuredInner + metaInner +
          '</div>';
      }

      li.innerHTML =
        '<div class="rbccm-filtered-content__card rbccm-filtered-content__card--article">' +
          '<div class="rbccm-filtered-content__card-topbar rbccm-filtered-content__card-topbar--article">' +
            '<div class="rbccm-filtered-content__card-source rbccm-filtered-content__card-source--article">' + esc(entry.outlet || '') + '</div>' +
            '<div class="rbccm-filtered-content__card-date rbccm-filtered-content__card-date--article">' + esc(entry.dateLongLabel || entry.dateLabel || '') + '</div>' +
          '</div>' +
          '<h3 class="rbccm-filtered-content__card-title rbccm-filtered-content__card-title--article"><a href="' + esc(entry.href || '#') + '">' + esc(entry.title || '') + '</a></h3>' +
          footerHtml +
        '</div>';
      return li;
    }
  };

  /* Long-format date for ITM topbar ("June 28, 2025"). Prefers the raw
     Date parser output; falls back to the raw string if parsing fails so
     we always display something. */
  var MONTH_FULL = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  function formatLongDate(dateStr) {
    if (!dateStr) return '';
    var ts = Date.parse(dateStr);
    if (isNaN(ts)) return String(dateStr);
    var d = new Date(ts);
    return MONTH_FULL[d.getUTCMonth()] + ' ' + String(d.getUTCDate()).padStart(2, '0') + ', ' + d.getUTCFullYear();
  }

  /* Concatenated-title parser for the ITM feed. Real items follow:
       "RBC {KIND}: {PERSON} on {NETWORK}   [optionally: (timecode)]"
     where KIND is TV / Radio / Podcast / Talks. Returns
     { kind, person, source, timecode, raw } - fields not matched
     come back as ''. Trailing "(...)" only extracts when it clearly
     looks like a timecode / modifier ("starts, HH:MM", "from HH:MM",
     or a bare HH:MM); anything else (e.g. "(Video)") stays in the
     source. Used as a fallback when the feed's dedicated <outlet> /
     <featured> tags come back blank (which they do today). */
  function parseITMTitle(raw) {
    var out = { kind: '', person: '', source: '', timecode: '', raw: raw || '' };
    if (!raw) return out;
    var s = String(raw).replace(/\s+/g, ' ').trim();

    var paren = s.match(/^(.+?)\s*\((?:(starts|from)[,\s].*?|\d+:\d+(?::\d+)?)\)\s*$/i);
    if (paren) { s = paren[1].trim(); out.timecode = raw.match(/\(([^)]+)\)\s*$/)[1].trim(); }

    /* Shape A: "RBC {KIND}: {PERSON} on {NETWORK}" */
    var m = s.match(/^RBC\s+([A-Za-z]+):\s*(.+?)\s+on\s+(.+)$/i);
    if (m) {
      out.kind   = 'RBC ' + m[1].trim();
      out.person = m[2].trim();
      out.source = m[3].trim();
      return out;
    }

    /* Shape B (fallback, no RBC prefix): "{PERSON} on {NETWORK}" */
    m = s.match(/^(.+?)\s+on\s+(.+)$/i);
    if (m) {
      out.person = m[1].trim();
      out.source = m[2].trim();
      return out;
    }

    return out;
  }

  function buildITMEntry(node) {
    var title = child(node, 'title').trim();
    if (!title) return null;
    var link = child(node, 'link').trim();
    var dateStr = child(node, 'date').trim() || child(node, 'publish_date').trim();
    /* Try the dedicated feed tags first (in case the schema gets
       richer later) - today they ship blank on every real item, so
       fall through to parsing the concatenated title. */
    var outlet = child(node, 'outlet').trim() || child(node, 'publication').trim() || child(node, 'source').trim();
    /* Description / summary for the row body - try common tag names. */
    var description = child(node, 'description').trim() || child(node, 'summary').trim() || child(node, 'abstract').trim();
    /* "Featured" person from the feed (kept in searchText for filtering). */
    var featured = child(node, 'featured').trim() || child(node, 'person').trim() || child(node, 'spokesperson').trim();

    /* Title-parse fallback: when the feed's dedicated tags are blank
       (the common case), pull outlet + featured out of the title.
       kind (e.g. "RBC TV") is always populated from the parse so
       row-render can display the kind label if design calls for it. */
    var parsed = parseITMTitle(title);
    if (!outlet)   outlet   = parsed.source;
    if (!featured) featured = parsed.person;
    var kind = parsed.kind;

    /* Feed may expose either a "topic" (media / press) or a "type" field. */
    var rawType = (child(node, 'topic') || child(node, 'type') || '').trim().toLowerCase();
    /* Type resolution priority - <topic> is unreliable (blank /
       misclassified on several items), so we harden with the link
       shape and, as a last resort, the title parse:
         1. link on /rbccm/ or /assets/rbccm/  -> press
         2. <topic> contains "press"           -> press
         3. <topic> contains "media"           -> media
         4. title parses cleanly               -> media
         5. otherwise                          -> ''  (shows in both) */
    var type = '';
    if (link.indexOf('/rbccm/') === 0 || link.indexOf('/assets/rbccm/') === 0) {
      type = 'press';
    } else if (rawType.indexOf('press') !== -1) {
      type = 'press';
    } else if (rawType.indexOf('media') !== -1) {
      type = 'media';
    } else if (parsed.kind || parsed.person || parsed.source) {
      type = 'media';
    }

    var region = child(node, 'region').trim();
    var dateTs = dateStr ? Date.parse(dateStr) : 0;
    if (isNaN(dateTs)) dateTs = 0;

    /* External flag - media coverage links leave the RBC domain; press
       releases stay on-site. Also flag any explicit protocol-based URL. */
    var isExternal = (type === 'media') || /^https?:\/\//i.test(link);

    return {
      title: title,
      href: link,
      external: isExternal,
      outlet: outlet,
      featured: featured,
      kind: kind,                                /* "RBC TV" / "RBC Radio" / etc - blank when unparseable */
      description: description,
      type: type,
      year: parseYear(dateStr),
      month: parseMonthNum(dateStr),
      dateLabel: formatMonthYear(dateStr),       /* "Jun 2025" - used for filter dropdown option display */
      dateLongLabel: formatLongDate(dateStr),    /* "June 28, 2025" - used for the row date line */
      dateTs: dateTs,
      dataRegion: region ? region.toLowerCase() : '',
      regionLabel: labelForRegion(region),       /* "Global" / "US" / etc - displayed as inline pill */
      searchText: (title + ' ' + outlet + ' ' + featured + ' ' + description).toLowerCase()
    };
  }

  /* ==========================================================================
     ADAPTER: deals-and-transactions
     -------------------------------------------------------------------------
     Fetches the deals XML feed (closed + pending; pending are default-list
     only via data-unfiltered-only), normalizes each
     item's transaction type via the canonical map, renders tombstone-style
     cards. Item CSS is placeholder pending final spec - data attrs wired.
     ========================================================================== */

  var DEALS_CONFIG = {
    fetchItems: function (root) {
      var opts = window.RBCCM_FEED_CONFIG || {};
      var url = opts.dealsUrl || '/en/expertise/transactions/data/deals.page';
      return fetchOptional(url).then(function (xml) {
        var news = parseNewsNodes(xml);
        /* Closed AND pending deals. Pending ones are rendered with
           data-unfiltered-only, so (like the transactions page) they show
           in the default list but drop out once any filter is active and
           don't feed the dropdown options. */
        var entries = news.map(buildDealsEntry).filter(function (e) {
          return !!e;
        });
        entries.sort(function (a, b) { return (b.dateTs || 0) - (a.dateTs || 0); });
        return entries;
      });
    },
    render: function (entry) {
      var li = document.createElement('li');
      li.className = 'rbccm-filtered-content__item rbccm-filtered-content__item--deal';
      if (entry.year)                li.setAttribute('data-year', entry.year);
      if (entry.transactionTypeSlug) li.setAttribute('data-transaction-type', entry.transactionTypeSlug);
      if (entry.searchText)          li.setAttribute('data-search-text', entry.searchText);
      if (entry.amountMillions != null) li.setAttribute('data-amount', String(entry.amountMillions));
      if (entry.status !== 'closed')   li.setAttribute('data-unfiltered-only', 'true');

      /* Card structure (BEM subclasses; visual spec ported from the
         live .tombstone via the deals preset CSS scope):
           __card-header  -> date row (top)
           __card-media   -> logo container (background-image contain-fit)
           __card-info    -> amount (deal value) + deal title + role (desc)
           __card-bottom  -> status line (specialty|type / status) + Read more
         Subclasses __card-value / __card-status / __card-link are new;
         __card-title / __card-description collide with CI tile classes and get
         re-styled under the .rbccm-filtered-content--deals-and-transactions
         scope. */
      var logoHtml = entry.thumbnail
        ? '<div class="rbccm-filtered-content__card-media rbccm-filtered-content__card-media--deal"><div class="rbccm-filtered-content__card-logo rbccm-filtered-content__card-logo--deal" style="background-image:url(\'' + esc(entry.thumbnail) + '\')"></div></div>'
        : '';

      var typeLabel = entry.specialty || entry.transactionType || '';
      var statusLineText = '';
      if (typeLabel && entry.statusLabel)  statusLineText = typeLabel + ' / ' + entry.statusLabel;
      else if (typeLabel)                  statusLineText = typeLabel;
      else if (entry.statusLabel)          statusLineText = entry.statusLabel;

      /* Role line, as on the live tombstone: the role, plus " / Pending"
         when the deal isn't closed. It sits in the bottom row where the
         type / status line used to be; that line now sits in the info
         block and is hidden by CSS. */
      var roleLineText = entry.role || '';
      if (entry.status && entry.status !== 'closed' && entry.statusLabel) {
        roleLineText = roleLineText ? roleLineText + ' / ' + entry.statusLabel : entry.statusLabel;
      }

      var linkAriaLabel = entry.role
        ? 'Link to ' + entry.role
        : 'Deal: ' + (entry.title || '');

      li.innerHTML =
        '<a class="rbccm-filtered-content__card rbccm-filtered-content__card--deal" href="' + esc(entry.href || '#') + '" title="' + esc(linkAriaLabel) + '" aria-label="' + esc(linkAriaLabel) + '">' +
          '<div class="rbccm-filtered-content__card-header rbccm-filtered-content__card-header--deal">' +
            '<p class="rbccm-filtered-content__card-date rbccm-filtered-content__card-date--deal">' + esc(entry.dateLabel || '') + '</p>' +
          '</div>' +
          logoHtml +
          '<div class="rbccm-filtered-content__card-info rbccm-filtered-content__card-info--deal">' +
            '<p class="rbccm-filtered-content__card-value rbccm-filtered-content__card-value--deal">' + esc(entry.amount || '') + '</p>' +
            (entry.title ? '<p class="rbccm-filtered-content__card-title rbccm-filtered-content__card-title--deal">' + esc(entry.title) + '</p>' : '') +
            (statusLineText ? '<p class="rbccm-filtered-content__card-status rbccm-filtered-content__card-status--deal">' + esc(statusLineText) + '</p>' : '') +
          '</div>' +
          '<div class="rbccm-filtered-content__card-bottom rbccm-filtered-content__card-bottom--deal">' +
            (roleLineText ? '<p class="rbccm-filtered-content__card-description rbccm-filtered-content__card-description--deal">' + esc(roleLineText) + '</p>' : '') +
            '<p class="rbccm-filtered-content__card-link rbccm-filtered-content__card-link--deal">Read more</p>' +
          '</div>' +
        '</a>';
      return li;
    }
  };

  /* The deals feed stores some characters as HTML character references
     INSIDE its CDATA blocks, e.g. <amount><![CDATA[US&#36;1.65 billion]]>
     and "Inc&period;" in titles (2026-10: 143 amounts, 45 titles). CDATA
     is literal, so textContent hands back "&#36;" and the card showed
     "US&#36;1.65 billion". The live transactions page renders the same
     strings as HTML, which decodes them; this does the same for the text
     fields. A <textarea> parses its content as text only (no elements,
     nothing runs), so it is a safe decoder. */
  var entityDecoder = null;
  function decodeEntities(s) {
    if (!s || s.indexOf('&') === -1) return s;
    if (!entityDecoder) entityDecoder = document.createElement('textarea');
    entityDecoder.innerHTML = s;
    return entityDecoder.value;
  }
  function dealText(node, tag) {
    return decodeEntities(child(node, tag)).trim();
  }

  function buildDealsEntry(node) {
    var title = dealText(node, 'title');
    if (!title) return null;
    var link = child(node, 'link').trim();
    var thumb = extractImageUrl(child(node, 'thumbnail').trim());  /* CSS bg-image -> plain URL */
    var dateStr = child(node, 'date').trim();
    var role = dealText(node, 'role');
    var status = child(node, 'status').trim().toLowerCase();
    var amount = dealText(node, 'amount');
    var specialty = dealText(node, 'specialty');                   /* "Senior Unsecured Notes" etc - populated on debt deals, empty on M&A */
    var rawType = child(node, 'type').trim();
    var canonicalType = normalizeTransactionType(rawType);

    /* Human-facing status ("Closed" / "Pending") for the status line. */
    var statusNorm = status || 'closed';
    var statusLabel = statusNorm.charAt(0).toUpperCase() + statusNorm.slice(1);

    return {
      title: title,                                     /* deal name - used for aria-label + card fallback */
      href: link,
      thumbnail: thumb,
      dateLabel: formatMonthYear(dateStr),              /* "Aug 2026" - displayed at top of card */
      dateTs: parseMonthYearToTs(dateStr),              /* deterministic sort key (Date.parse of "Aug 2026" is browser-inconsistent) */
      role: role,                                       /* "Sole Financial Adviser", "Active Bookrunner" - shown as desc */
      status: statusNorm,
      statusLabel: statusLabel,
      amount: amount || 'Undisclosed',                  /* ensure something renders in the amount slot */
      amountMillions: parseDealAmount(amount),          /* numeric, for the (hidden) Amount range filter */
      specialty: specialty,                             /* takes precedence over canonicalType in the status line */
      transactionType: canonicalType,                   /* "Mergers and Acquisitions" - filter dropdown value */
      transactionTypeSlug: canonicalType ? slugifyTransactionType(canonicalType) : '',
      year: parseYear(dateStr),
      searchText: (title + ' ' + role + ' ' + amount + ' ' + specialty + ' ' + (canonicalType || '')).toLowerCase()
    };
  }

  /* ==========================================================================
     ADAPTER: etf-innovators
     -------------------------------------------------------------------------
     ETF Innovators episode grid. The live insights feeds are the source
     (one per year, settings.firstYear to the current year), kept to links
     matching settings.linkMatch (etf-innovators / etf_innovators). A small
     JSON file (data-episodes-url on the root) adds what the feed does not
     carry and overrides it where needed:
       settings       first year, link match, title prefix, title source
                      ("feed" = as published, "short" = prefix stripped),
                      pill label, date source ("feed" = <date> with its
                      day, "url" = the URL month)
       companies      names for the Company filter, found in the title,
                      then tags, then description
       categoryRules  ordered keyword rules for the eyebrow label
       overrides      per episode, keyed by URL slug: title, company,
                      category, speaker, date, watch, thumbnail, hidden
     An override with a title and url for a slug not in the feed adds that
     episode by hand. Old story.page duplicates in the 2023 feed are
     dropped, then anything with the same title.

     Root attributes (optional):
       data-episodes-url        the JSON above
       data-feed-url-template   per year feed, {year} placeholder
       data-asset-origin        prefix for root-relative links and images
                                (local preview only)
     ========================================================================== */

  var ETF_DEFAULTS = {
    episodesUrl: '/assets/rbccm/js/components/data/etf-innovators-episodes.json',
    feedUrlTemplate: '/en/insights/data/{year}-insights',
    firstYear: 2023,
    linkMatch: 'etf[-_]innovators',
    titlePrefix: '^ETF Innovators\\s*:?\\s*',
    titleFrom: 'feed',          /* 'feed' = the title as published; 'short' = series prefix stripped */
    pillLabel: '',              /* pill on the picture; blank = none */
    dateFrom: 'feed',           /* 'feed' = <date>, shown with its day; 'url' = the URL month */
    eyebrow: '',                /* one label above every title (e.g. "ETF Innovators"); blank = the category rules */
    byline: 'show',             /* 'show' = "<host> ft. <guest> . <date>" under the title; 'hide' = the names stay in the markup and the stylesheet hides them */
    readTime: 'hide'            /* 'show' = footer link reads "Watch . 8 min | Read . 1 min" when the episode has both */
  };

  function etfRegex(pattern) {
    try { return new RegExp(pattern, 'i'); } catch (e) { return null; }
  }
  function escapeRegex(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  function slugify(s) {
    return String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  function stripTags(s) {
    return String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  }
  function etfText(node, tag) {
    return stripTags(decodeEntities(child(node, tag)));
  }
  function slugFromLink(link) {
    var parts = String(link || '').split('?')[0].replace(/\/+$/, '').split('/');
    return parts[parts.length - 1] || '';
  }
  function withOrigin(url, origin) {
    if (!origin || !url || url.charAt(0) !== '/' || url.charAt(1) === '/') return url;
    return origin.replace(/\/+$/, '') + url;
  }
  /* "/en/insights/2026/05/slug" -> { label: "May 2026", ts, year } */
  function etfUrlMonth(link) {
    var m = String(link || '').match(/\/(\d{4})\/(\d{2})\//);
    if (!m) return null;
    var month = parseInt(m[2], 10);
    if (!(month >= 1 && month <= 12)) return null;
    return {
      label: MONTH_ABBR_LIST[month - 1] + ' ' + m[1],
      ts: new Date(parseInt(m[1], 10), month - 1, 1).getTime(),
      year: m[1]
    };
  }
  var MONTH_ABBR_LIST = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  /* "June 16, 2026" -> { label: "Jun 2026", ts, year }. withDay keeps
     the day when the feed date has one: "Jun 16, 2026". */
  function etfFeedMonth(dateStr, withDay) {
    var ts = Date.parse(dateStr || '');
    var hasDay = !isNaN(ts) && /\d{1,2}\s*,?\s*\d{4}/.test(String(dateStr || ''));
    if (isNaN(ts)) ts = parseMonthYearToTs(dateStr);
    if (!ts) return null;
    var d = new Date(ts);
    var label = MONTH_ABBR_LIST[d.getMonth()] + ' ' + (withDay && hasDay ? d.getDate() + ', ' : '') + d.getFullYear();
    return { label: label, ts: ts, year: String(d.getFullYear()) };
  }
  /* Feed author line -> "Valerie Grimba ft. Luke Gould". The feed reads
     "By <host>, Featuring <guest>"; anything else is returned as is. */
  function etfByline(author) {
    var a = String(author || '').replace(/\s+/g, ' ').replace(/\s+,/g, ',').trim();
    if (!a) return '';
    a = a.replace(/^by\s+/i, '');
    var m = a.match(/^(.*?)[\s,]+featuring\s+(.+)$/i);
    if (m) return m[1].replace(/[\s,]+$/, '') + ' ft. ' + m[2].replace(/[\s,]+$/, '');
    return a;
  }

  function etfFindCompany(companies, fields) {
    for (var f = 0; f < fields.length; f++) {
      if (!fields[f]) continue;
      for (var c = 0; c < companies.length; c++) {
        var co = companies[c];
        if (!co || !co.name) continue;
        var re = etfRegex(co.match || escapeRegex(co.name));
        if (re && re.test(fields[f])) return co.name;
      }
    }
    return '';
  }
  function etfFindCategory(rules, fields) {
    for (var f = 0; f < fields.length; f++) {
      if (!fields[f]) continue;
      for (var r = 0; r < rules.length; r++) {
        var re = rules[r] && rules[r].match ? etfRegex(rules[r].match) : null;
        if (re && re.test(fields[f])) return rules[r].label || '';
      }
    }
    return '';
  }
  function etfWatch(raw) {
    var s = String(raw || '').trim();
    if (!s) return '';
    return /watch$/i.test(s) ? s : s + ' watch';
  }

  /* Feed node (or a hand-added override) -> card entry. */
  function buildEtfEntry(src, cfg) {
    var ov = src.override || {};
    var settings = cfg.settings;

    /* Title: strip the series prefix. 2023 titles read "ETF Innovators
       featuring <name>, <role>, <company>": the part after "featuring"
       becomes the speaker line and the title falls back to
       "In conversation with <name>" unless an override sets one. */
    var rawTitle = src.title || '';
    var prefixRe = etfRegex(settings.titlePrefix);
    var stripped = prefixRe ? rawTitle.replace(prefixRe, '') : rawTitle;
    var speakerFromTitle = '';
    var featuring = stripped.match(/^featuring\s+(.+)$/i);
    if (featuring) {
      speakerFromTitle = featuring[1].trim();
      stripped = 'In conversation with ' + speakerFromTitle.split(',')[0].trim();
    }
    if (stripped) stripped = stripped.charAt(0).toUpperCase() + stripped.slice(1);
    var title = ov.title || (settings.titleFrom === 'short' ? (stripped || rawTitle) : (rawTitle || stripped));

    var tagsTitle = (src.tags || '') + ' ' + rawTitle;
    var company = ov.company || etfFindCompany(cfg.companies, [rawTitle, src.tags, src.description]);
    var category = ov.category || etfFindCategory(cfg.rules, [tagsTitle, src.description]);

    /* Speaker line: override, else the 2023 title, else "Featuring <name>"
       from the author field plus the company, else the company alone. */
    var speaker = ov.speaker || speakerFromTitle;
    if (!speaker) {
      var guest = (String(src.author || '').match(/featuring\s+(.+)$/i) || [])[1];
      guest = guest ? guest.replace(/[\s,]+$/, '').trim() : '';
      speaker = guest ? (company ? guest + ', ' + company : guest) : company;
    }

    /* Date: the URL month by default (the feed <date> runs one to three
       months later on most 2025-2026 episodes), else the feed date. */
    var when = null;
    if (ov.date) {
      /* "Nov 26, 2025" keeps its day; "Nov 2025" stays a month. */
      when = etfFeedMonth(ov.date, true);
      if (!when) {
        var ovTs = parseMonthYearToTs(ov.date);
        when = { label: formatMonthYear(ov.date) || ov.date, ts: ovTs, year: parseYear(ov.date) };
      }
    }
    if (!when && settings.dateFrom !== 'feed') when = etfUrlMonth(src.link);
    if (!when) when = etfFeedMonth(src.date, settings.dateFrom === 'feed');
    if (!when) when = etfUrlMonth(src.link);
    if (!when) when = { label: '', ts: 0, year: '' };

    /* Watch time: <watchtime>, else <readtime> on video items (four of
       the 2023 episodes put the running time there). */
    var watch = ov.watch || src.watchtime || (String(src.type || '').toLowerCase() === 'video' ? src.readtime : '');
    var meta = [when.label, etfWatch(watch)].filter(Boolean).join(' \u00b7 ');
    /* Line under the title: "<host> ft. <guest> . <date>". Footer link:
       "Watch . 9 min". */
    var byline = ov.byline || etfByline(src.author) || speaker;
    var metaLine = [byline, when.label].filter(Boolean).join(' \u00b7 ');
    var length = String(watch || '').replace(/\s*watch$/i, '').trim();
    var action = length ? 'Watch \u00b7 ' + length : 'Watch';
    /* Read time beside the watch time, only when the episode has a
       watch time of its own: the 2023 episodes keep their running
       time in <readtime>, which is not a reading time. */
    var read = String(ov.read != null ? ov.read : ((ov.watch || src.watchtime) ? (src.readtime || '') : '')).replace(/\s*read$/i, '').trim();
    var actions = [{ kind: 'watch', word: 'Watch', time: length || '' }];
    if (settings.readTime === 'show' && length && read) {
      action += ' | Read \u00b7 ' + read;
      actions.push({ kind: 'read', word: 'Read', time: read });
    }
    if (settings.eyebrow) category = settings.eyebrow;

    var feedTs = Date.parse(src.date || '');
    return {
      title: title,
      href: withOrigin(src.link, cfg.origin),
      thumbnail: withOrigin(ov.thumbnail || src.thumbnail, cfg.origin),
      pillLabel: settings.pillLabel,
      category: category,
      speaker: speaker,
      company: company,
      companySlug: slugify(company),
      year: when.year,
      meta: meta,
      metaLine: metaLine,
      byline: byline,
      when: when.label,
      bylineHidden: settings.byline === 'hide',
      action: action,
      actions: actions,
      dateTs: when.ts || 0,
      feedTs: isNaN(feedTs) ? 0 : feedTs,
      video: ov.video || src.video || '',       /* Brightcove player URL (<video>), for #latest-episode */
      searchText: (title + ' ' + speaker + ' ' + byline + ' ' + company + ' ' + category).toLowerCase()
    };
  }

  /* ---------- ETF Innovators: share popup ----------
     Each episode card has a share button. Pressing it opens the
     section's one share popup beside that button: Copy link, X,
     LinkedIn, Email and, where the device has one, its own share
     sheet. The popup is a plain group the button shows and hides
     (aria-expanded + aria-controls), not a dialog: Tab goes from the
     button into the options and on down the page. Escape or the close
     button closes it and returns focus to the share button; it also
     closes when focus or a click lands anywhere else. */
  var ETF_BLOCK = 'rbccm-filtered-content';
  function etfCls(el) {
    return ETF_BLOCK + '__' + el + ' ' + ETF_BLOCK + '__' + el + '--etf-innovators';
  }
  var ETF_ICON_SHARE = '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>';
  function etfIcon(cls, inner, filled) {
    return '<svg xmlns="http://www.w3.org/2000/svg" class="' + etfCls(cls) + '" width="18" height="18" viewBox="0 0 24 24" ' +
      (filled ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"') +
      ' aria-hidden="true" focusable="false">' + inner + '</svg>';
  }
  var etfShareOpen = null;   /* { panel, trigger, card } */
  var etfShareFlashTimer = 0;
  var etfShareCount = 0;

  function etfSharePanel(root) {
    var panel = root.querySelector('[data-fc-share-panel]');
    if (panel) return panel;
    function option(kind, label, icon, isLink) {
      var body = icon + '<span class="' + etfCls('share-option-label') + '">' + label + '</span>';
      return '<li class="' + etfCls('share-item') + '"' + (kind === 'native' ? ' hidden data-fc-share-native' : '') + '>' +
        (isLink
          ? '<a class="' + etfCls('share-option') + '" href="#"' + (kind === 'email' ? '' : ' target="_blank" rel="noopener noreferrer"') + ' data-fc-share-to="' + kind + '">' + body + '</a>'
          : '<button type="button" class="' + etfCls('share-option') + '" data-fc-share-to="' + kind + '">' + body + '</button>') +
        '</li>';
    }
    panel = document.createElement('div');
    panel.className = etfCls('share');
    panel.id = (root.id || ETF_BLOCK) + '-share-' + (++etfShareCount);
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', 'Share');
    panel.setAttribute('data-fc-share-panel', '');
    panel.hidden = true;
    panel.innerHTML =
      '<div class="' + etfCls('share-head') + '">' +
        '<p class="' + etfCls('share-title') + '">Share</p>' +
        '<button type="button" class="' + etfCls('share-close') + '" aria-label="Close share options" data-fc-share-close>' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>' +
        '</button>' +
      '</div>' +
      '<ul class="' + etfCls('share-list') + '">' +
        option('copy', 'Copy link', etfIcon('share-option-icon', '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>'), false) +
        option('x', 'X (Twitter)', etfIcon('share-option-icon', '<path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>', true), true) +
        option('linkedin', 'LinkedIn', etfIcon('share-option-icon', '<path d="M20.5 2h-17A1.5 1.5 0 0 0 2 3.5v17A1.5 1.5 0 0 0 3.5 22h17a1.5 1.5 0 0 0 1.5-1.5v-17A1.5 1.5 0 0 0 20.5 2zM8 19H5v-9h3zM6.5 8.25A1.75 1.75 0 1 1 8.3 6.5a1.78 1.78 0 0 1-1.8 1.75zM19 19h-3v-4.74c0-1.42-.6-1.93-1.38-1.93A1.74 1.74 0 0 0 13 14.19a.66.66 0 0 0 0 .14V19h-3v-9h2.9v1.3a3.11 3.11 0 0 1 2.7-1.4c1.55 0 3.36.86 3.36 3.66z"/>', true), true) +
        option('email', 'Email', etfIcon('share-option-icon', '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>'), true) +
        option('native', 'More apps\u2026', etfIcon('share-option-icon', ETF_ICON_SHARE), false) +
      '</ul>' +
      '<p class="' + etfCls('share-flash') + '" role="status" aria-live="polite" data-fc-share-flash></p>';
    var native = panel.querySelector('[data-fc-share-native]');
    if (native && navigator.share) native.hidden = false;
    root.appendChild(panel);
    return panel;
  }

  function etfShareClose(returnFocus) {
    if (!etfShareOpen) return;
    var state = etfShareOpen;
    etfShareOpen = null;
    state.panel.classList.remove(ETF_BLOCK + '__share--open');
    state.panel.hidden = true;
    state.panel.style.top = state.panel.style.bottom = state.panel.style.left = state.panel.style.right = '';
    state.trigger.setAttribute('aria-expanded', 'false');
    if (state.card) state.card.classList.remove(ETF_BLOCK + '__card--share-open');
    var flash = state.panel.querySelector('[data-fc-share-flash]');
    if (flash) flash.textContent = '';
    /* Park the popup back on the section so a redrawn list cannot
       take it away with the card. */
    if (state.root && state.panel.parentNode !== state.root) state.root.appendChild(state.panel);
    if (returnFocus && document.body.contains(state.trigger)) state.trigger.focus();
  }

  function etfShareOpenFor(trigger) {
    var root = trigger.closest('.' + ETF_BLOCK);
    if (!root) return;
    var panel = etfSharePanel(root);
    etfShareClose(false);

    var title = trigger.getAttribute('data-fc-share-title') || document.title;
    var url = trigger.getAttribute('data-fc-share-url') || '';
    try { url = (!url || url === '#') ? window.location.href.split('#')[0] : new URL(url, window.location.href).href; }
    catch (e) { url = window.location.href.split('#')[0]; }
    var u = encodeURIComponent(url);
    var t = encodeURIComponent(title);
    var links = {
      x: 'https://twitter.com/intent/tweet?url=' + u + '&text=' + t,
      linkedin: 'https://www.linkedin.com/sharing/share-offsite/?url=' + u,
      email: 'mailto:?subject=' + t + '&body=' + u
    };
    var options = panel.querySelectorAll('a[data-fc-share-to]');
    for (var i = 0; i < options.length; i++) {
      var kind = options[i].getAttribute('data-fc-share-to');
      if (links[kind]) options[i].setAttribute('href', links[kind]);
    }
    panel.setAttribute('aria-label', 'Share: ' + title);
    panel.setAttribute('data-fc-share-url', url);
    panel.setAttribute('data-fc-share-title', title);

    var card = trigger.closest('.' + ETF_BLOCK + '__card');
    trigger.parentNode.appendChild(panel);
    trigger.setAttribute('aria-controls', panel.id);
    trigger.setAttribute('aria-expanded', 'true');
    panel.hidden = false;
    if (card) card.classList.add(ETF_BLOCK + '__card--share-open');
    etfShareOpen = { panel: panel, trigger: trigger, card: card, root: root };

    /* Keep the popup on screen: drop below the footer when there is
       no room above, and switch sides when it would leave the window. */
    var rect = panel.getBoundingClientRect();
    if (rect.top < 8) { panel.style.bottom = 'auto'; panel.style.top = '100%'; }
    if (rect.left < 8) { panel.style.right = 'auto'; panel.style.left = '0'; }

    void panel.offsetWidth;            /* start the fade from the hidden state */
    panel.classList.add(ETF_BLOCK + '__share--open');
  }

  function etfShareFlash(panel, message) {
    var el = panel.querySelector('[data-fc-share-flash]');
    if (!el) return;
    el.textContent = message;
    window.clearTimeout(etfShareFlashTimer);
    etfShareFlashTimer = window.setTimeout(function () { el.textContent = ''; }, 2000);
  }

  function etfShareCopy(panel) {
    var url = panel.getAttribute('data-fc-share-url') || window.location.href;
    var done = function (ok) { etfShareFlash(panel, ok ? 'Link copied' : 'Copy failed'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { done(true); }, function () { done(false); });
      return;
    }
    var field = document.createElement('textarea');
    field.value = url;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    try { done(document.execCommand('copy')); } catch (e) { done(false); }
    document.body.removeChild(field);
  }

  if (!window.__rbccmFilteredShareBound) {
    window.__rbccmFilteredShareBound = true;
    document.addEventListener('click', function (e) {
      var target = e.target && e.target.closest ? e.target : null;
      if (!target) return;
      var trigger = target.closest('[data-fc-share]');
      if (trigger) {
        e.preventDefault();
        if (etfShareOpen && etfShareOpen.trigger === trigger) etfShareClose(true);
        else etfShareOpenFor(trigger);
        return;
      }
      if (!etfShareOpen) return;
      if (target.closest('[data-fc-share-close]')) { e.preventDefault(); etfShareClose(true); return; }
      var option = target.closest('[data-fc-share-to]');
      if (option) {
        var kind = option.getAttribute('data-fc-share-to');
        var panel = etfShareOpen.panel;
        if (kind === 'copy') { e.preventDefault(); etfShareCopy(panel); }
        else if (kind === 'native') {
          e.preventDefault();
          if (navigator.share) {
            navigator.share({ title: panel.getAttribute('data-fc-share-title') || document.title, url: panel.getAttribute('data-fc-share-url') || window.location.href })
              .then(function () { etfShareClose(true); }, function () {});
          }
        }
        else { window.setTimeout(function () { etfShareClose(false); }, 0); }
        return;
      }
      if (!target.closest('[data-fc-share-panel]')) etfShareClose(false);
    });
    document.addEventListener('keydown', function (e) {
      if (!etfShareOpen) return;
      if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); etfShareClose(true); }
    });
    /* Focus has moved on, out of the popup and off its button: close it. */
    document.addEventListener('focusin', function (e) {
      if (!etfShareOpen) return;
      if (e.target === etfShareOpen.trigger || etfShareOpen.panel.contains(e.target)) return;
      etfShareClose(false);
    });
  }

  /* Line under the title: host and guest, a dot, the date. The names
     stay in the markup when settings.byline is "hide"; the modifier
     class lets the stylesheet hide them (and the dot) instead. */
  /* Card footer: one item per way to take the episode in (watch,
     listen, read), each an icon and its length ("8 min"), with a thin
     divider between items. The word ("Watch") and its dot stay in the
     markup for screen readers and are shown only when there is no
     length to show. Icons are 16px and take the link colour. */
  var ETF_ACTION_ICONS = {
    listen: '<path d="M8 3C6.67392 3 5.40215 3.52678 4.46447 4.46447C3.52678 5.40215 3 6.67392 3 8V9H4C4.26522 9 4.51957 9.10536 4.70711 9.29289C4.89464 9.48043 5 9.73478 5 10V13C5 13.2652 4.89464 13.5196 4.70711 13.7071C4.51957 13.8946 4.26522 14 4 14H3C2.73478 14 2.48043 13.8946 2.29289 13.7071C2.10536 13.5196 2 13.2652 2 13V8C2 7.21207 2.15519 6.43185 2.45672 5.7039C2.75825 4.97595 3.20021 4.31451 3.75736 3.75736C4.31451 3.20021 4.97595 2.75825 5.7039 2.45672C6.43185 2.15519 7.21207 2 8 2C8.78793 2 9.56815 2.15519 10.2961 2.45672C11.0241 2.75825 11.6855 3.20021 12.2426 3.75736C12.7998 4.31451 13.2417 4.97595 13.5433 5.7039C13.8448 6.43185 14 7.21207 14 8V13C14 13.2652 13.8946 13.5196 13.7071 13.7071C13.5196 13.8946 13.2652 14 13 14H12C11.7348 14 11.4804 13.8946 11.2929 13.7071C11.1054 13.5196 11 13.2652 11 13V10C11 9.73478 11.1054 9.48043 11.2929 9.29289C11.4804 9.10536 11.7348 9 12 9H13V8C13 6.67392 12.4732 5.40215 11.5355 4.46447C10.5979 3.52678 9.32608 3 8 3Z" fill="currentColor"/>',
    read: '<path d="M1 2.82861C1.885 2.45861 3.154 2.05961 4.388 1.93561C5.718 1.80161 6.846 1.99861 7.5 2.68761V12.4336C6.565 11.9036 5.38 11.8306 4.287 11.9406C3.107 12.0606 1.917 12.4016 1 12.7516V2.82861ZM8.5 2.68761C9.154 1.99861 10.282 1.80161 11.612 1.93561C12.846 2.05961 14.115 2.45861 15 2.82861V12.7516C14.082 12.4016 12.893 12.0596 11.713 11.9416C10.619 11.8306 9.435 11.9026 8.5 12.4336V2.68761ZM8 1.78361C7.015 0.936613 5.587 0.810613 4.287 0.940613C2.773 1.09361 1.245 1.61261 0.293 2.04561C0.205649 2.08534 0.131575 2.14937 0.079621 2.23005C0.0276667 2.31073 2.65714e-05 2.40465 0 2.50061L0 13.5006C2.3162e-05 13.5843 0.0210371 13.6666 0.0611171 13.74C0.101197 13.8135 0.159062 13.8757 0.229411 13.9209C0.29976 13.9662 0.380345 13.9931 0.463783 13.9992C0.547222 14.0052 0.630848 13.9902 0.707 13.9556C1.589 13.5556 3.01 13.0746 4.387 12.9356C5.796 12.7936 6.977 13.0226 7.61 13.8126C7.65685 13.871 7.71622 13.9181 7.78372 13.9505C7.85122 13.9829 7.92513 13.9997 8 13.9997C8.07487 13.9997 8.14878 13.9829 8.21628 13.9505C8.28378 13.9181 8.34315 13.871 8.39 13.8126C9.023 13.0226 10.204 12.7936 11.612 12.9356C12.99 13.0746 14.412 13.5556 15.293 13.9556C15.3692 13.9902 15.4528 14.0052 15.5362 13.9992C15.6197 13.9931 15.7002 13.9662 15.7706 13.9209C15.8409 13.8757 15.8988 13.8135 15.9389 13.74C15.979 13.6666 16 13.5843 16 13.5006V2.50061C16 2.40465 15.9723 2.31073 15.9204 2.23005C15.8684 2.14937 15.7944 2.08534 15.707 2.04561C14.755 1.61261 13.227 1.09361 11.713 0.940613C10.413 0.809613 8.985 0.936613 8 1.78361Z" fill="currentColor"/>'
  };
  /* Extra shapes that only show while the card is hovered (CSS runs
     the animation): two music notes rising from the headphones, and a
     page turning across the book. */
  var ETF_NOTE = '<circle cx="1.1" cy="3.6" r="1.1" fill="currentColor"/><path d="M2.2 3.6V0.4L4.3 1" stroke="currentColor" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round"/>';
  ETF_ACTION_ICONS.listen +=
    '<g class="rbccm-filtered-content__card-action-note rbccm-filtered-content__card-action-note--1" transform="translate(3.2 -3)">' + ETF_NOTE + '</g>' +
    '<g class="rbccm-filtered-content__card-action-note rbccm-filtered-content__card-action-note--2" transform="translate(9 -2)">' + ETF_NOTE + '</g>';
  ETF_ACTION_ICONS.read +=
    '<path class="rbccm-filtered-content__card-action-page" d="M8 2.7C9.4 1.7 12.4 1.8 14.6 2.8V12.6C12.4 11.7 9.4 11.6 8 12.5Z" fill="currentColor"/>';
  /* Watch items: a solid play triangle (headphones are for listen). */
  var ETF_PLAY = 'd="M4 2.6C4 2.2 4.4 2 4.7 2.2L12.6 7.5C12.9 7.7 12.9 8.3 12.6 8.5L4.7 13.8C4.4 14 4 13.8 4 13.4V2.6Z" fill="currentColor"/>';
  /* The two echoes only show while the card is hovered: copies of the
     triangle that grow out of it and fade, one after the other. */
  ETF_ACTION_ICONS.watch =
    '<path class="rbccm-filtered-content__card-action-echo rbccm-filtered-content__card-action-echo--1" ' + ETF_PLAY +
    '<path class="rbccm-filtered-content__card-action-echo rbccm-filtered-content__card-action-echo--2" ' + ETF_PLAY +
    '<path class="rbccm-filtered-content__card-action-play" ' + ETF_PLAY;
  function etfActionsHtml(entry, action) {
    var items = entry.actions;
    if (!items || !items.length) {
      return '<span class="' + etfCls('card-action-label') + '">' + esc(action) + '</span>';
    }
    var html = '';
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (i) html += '<span class="' + etfCls('card-action-divider') + '" aria-hidden="true"></span>';
      html += '<span class="' + etfCls('card-action-item') + ' rbccm-filtered-content__card-action-item--' + esc(it.kind) + (it.time ? ' rbccm-filtered-content__card-action-item--timed' : '') + '">' +
        '<svg class="' + etfCls('card-action-icon') + '" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">' + (ETF_ACTION_ICONS[it.kind] || '') + '</svg>' +
        '<span class="' + etfCls('card-action-label') + '">' +
          '<span class="' + etfCls('card-action-word') + '">' + esc(it.word) + (it.time ? ' \u00b7 ' : '') + '</span>' +
          (it.time ? '<span class="' + etfCls('card-action-time') + '">' + esc(it.time) + '</span>' : '') +
        '</span>' +
      '</span>';
    }
    return html;
  }

  function etfMetaHtml(entry, metaLine) {
    if (entry.byline == null && entry.when == null) {
      return metaLine ? '<p class="' + etfCls('card-metadata') + '">' + esc(metaLine) + '</p>' : '';
    }
    if (!entry.byline && !entry.when) return '';
    var hidden = entry.bylineHidden ? ' rbccm-filtered-content__card-metadata--byline-hidden' : '';
    return '<p class="' + etfCls('card-metadata') + hidden + '">' +
      (entry.byline ? '<span class="' + etfCls('card-byline') + '">' + esc(entry.byline) + '</span>' : '') +
      (entry.byline && entry.when ? '<span class="' + etfCls('card-metadata-sep') + '" aria-hidden="true"> \u00b7 </span>' : '') +
      (entry.when ? '<span class="' + etfCls('card-date') + '">' + esc(entry.when) + '</span>' : '') +
      '</p>';
  }

  var ETF_CONFIG = {
    fetchItems: function (root) {
      var episodesUrl = root.getAttribute('data-episodes-url') || ETF_DEFAULTS.episodesUrl;
      var template = root.getAttribute('data-feed-url-template') || ETF_DEFAULTS.feedUrlTemplate;
      var origin = root.getAttribute('data-asset-origin') || '';

      /* The JSON is optional: without it the grid still renders from the
         feed, just without company, category or overrides. */
      return fetchJson(episodesUrl).catch(function (err) {
        console.warn('[rbccm-filtered-content] etf-innovators: episodes JSON not loaded, using the feed only', err);
        return {};
      }).then(function (data) {
        data = data || {};
        var settings = {};
        var s = data.settings || {};
        for (var k in ETF_DEFAULTS) {
          if (ETF_DEFAULTS.hasOwnProperty(k)) settings[k] = (s[k] != null && s[k] !== '') ? s[k] : ETF_DEFAULTS[k];
        }
        var cfg = {
          settings: settings,
          companies: data.companies || [],
          rules: data.categoryRules || [],
          overrides: data.overrides || {},
          origin: origin
        };

        var years = [];
        var thisYear = new Date().getFullYear();
        for (var y = parseInt(settings.firstYear, 10) || thisYear; y <= thisYear; y++) years.push(y);

        return Promise.all(years.map(function (yr) {
          return fetchOptional(template.replace('{year}', String(yr)));
        })).then(function (xmlStrings) {
          var linkRe = etfRegex(settings.linkMatch);
          var seenSlug = {};
          var seenTitle = {};
          var entries = [];

          function add(src, slug) {
            var ov = cfg.overrides[slug] || {};
            if (ov.hidden === true) { seenSlug[slug] = true; return; }
            src.override = ov;
            var entry = buildEtfEntry(src, cfg);
            var key = normalizeTitle(entry.title);
            if (seenTitle[key]) return;
            seenSlug[slug] = true;
            seenTitle[key] = true;
            entries.push(entry);
          }

          xmlStrings.forEach(function (xml) {
            parseNewsNodes(xml).forEach(function (n) {
              var link = child(n, 'link').trim();
              if (!link || !linkRe || !linkRe.test(link)) return;
              if (/story\.page/i.test(link)) return;   /* 2023 duplicates with the old URL */
              var slug = slugFromLink(link);
              if (seenSlug[slug]) return;
              add({
                title: etfText(n, 'title'),
                link: link,
                date: child(n, 'date').trim(),
                thumbnail: child(n, 'thumbnail').trim(),
                description: etfText(n, 'description'),
                author: etfText(n, 'author'),
                tags: etfText(n, 'tags'),
                readtime: child(n, 'readtime').trim(),
                watchtime: child(n, 'watchtime').trim(),
                type: child(n, 'type').trim(),
                video: child(n, 'video').trim()
              }, slug);
            });
          });

          /* Hand-added episodes (override with title + url, not in the feed). */
          for (var slug in cfg.overrides) {
            if (!cfg.overrides.hasOwnProperty(slug) || seenSlug[slug]) continue;
            var ov = cfg.overrides[slug];
            if (!ov || !ov.title || !ov.url) continue;
            add({ title: ov.title, link: ov.url, date: ov.date || '', thumbnail: ov.thumbnail || '', description: ov.description || '', author: ov.author || '', type: 'video' }, slug);
          }

          entries.sort(function (a, b) {
            return (b.dateTs - a.dateTs) || (b.feedTs - a.feedTs);
          });
          return entries;
        });
      });
    },
    render: function (entry) {
      var li = document.createElement('li');
      li.className = 'rbccm-filtered-content__item rbccm-filtered-content__item--etf-innovators';
      if (entry.year)        li.setAttribute('data-year', entry.year);
      if (entry.companySlug) {
        li.setAttribute('data-company', entry.companySlug);
        li.setAttribute('data-company-label', entry.company);
      }
      li.setAttribute('data-search-text', entry.searchText || '');
      if (entry.dateTs) li.setAttribute('data-sort-ts', String(entry.dateTs));

      /* The card is not one big link: the "Watch" link in the footer is
         stretched over the card, and the share button sits above it.
         The title links to the same place but stays out of the tab
         order, so keyboard users meet one link and one button per
         card. Entries from before the footer existed (speaker + meta)
         still draw. */
      var href = entry.href || '#';
      var title = entry.title || '';
      var metaLine = entry.metaLine != null ? entry.metaLine : [entry.speaker, entry.meta].filter(Boolean).join(' \u00b7 ');
      var action = entry.action || 'Watch';
      var playSvg = '<svg class="' + etfCls('card-play-icon') + '" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';

      li.innerHTML =
        '<article class="' + etfCls('card') + '">' +
          '<div class="' + etfCls('card-media') + '">' +
            '<img class="' + etfCls('card-image') + '" loading="lazy" alt="" src="' + esc(entry.thumbnail || '') + '">' +
            (entry.pillLabel ? '<span class="' + etfCls('card-pill') + '">' + esc(entry.pillLabel) + '</span>' : '') +
            '<span class="' + etfCls('card-play') + '" aria-hidden="true">' + playSvg + '</span>' +
          '</div>' +
          '<div class="' + etfCls('card-body') + '">' +
            (entry.category ? '<p class="' + etfCls('card-label') + '">' + esc(entry.category) + '</p>' : '') +
            '<h3 class="' + etfCls('card-title') + '"><a class="' + etfCls('card-title-link') + '" tabindex="-1" href="' + esc(href) + '">' + esc(title) + '</a></h3>' +
            etfMetaHtml(entry, metaLine) +
          '</div>' +
          '<div class="' + etfCls('card-footer') + '">' +
            '<a class="' + etfCls('card-action') + '" href="' + esc(href) + '" aria-label="' + esc(action + ': ' + title) + '">' +
              etfActionsHtml(entry, action) +
            '</a>' +
            '<button type="button" class="' + etfCls('card-share') + '" aria-expanded="false" aria-label="' + esc('Share: ' + title) + '" data-fc-share data-fc-share-title="' + esc(title) + '" data-fc-share-url="' + esc(href) + '">' +
              etfIcon('card-share-icon', ETF_ICON_SHARE) +
            '</button>' +
          '</div>' +
        '</article>';
      return li;
    }
  };

  /* ---------- Adapter registry (preset -> config) ---------- */
  var PRESET_ADAPTERS = {
    'conference-insights':             CI_CONFIG,
    'in-the-media-and-press-releases': ITM_CONFIG,
    'deals-and-transactions':          DEALS_CONFIG,
    'etf-innovators':                  ETF_CONFIG
  };

  ENGINE.PRESET_ADAPTERS = PRESET_ADAPTERS;
  ENGINE.TRANSACTION_TYPE_MAP = TRANSACTION_TYPE_MAP;
  ENGINE.TRANSACTION_TYPE_ORDER = TRANSACTION_TYPE_ORDER;
  window.__rbccmFilteredContent = ENGINE;
})();


/* =========================================================================
   PART 3 - Coordinator
   -------------------------------------------------------------------------
   For each `.rbccm-filtered-content` root on the page:
     1. Detect preset from the root modifier class (`--conference-insights`,
        `--in-the-media-and-press-releases`, `--deals-and-transactions`).
     2. Locate the inner filter section + list container.
     3. Copy any `data-container` / `data-page-size` / `data-empty-*`
        attributes authored on the root onto the filter section. If
        `data-container` isn't provided anywhere, auto-generate it pointing
        to the inner list.
     4. Run the matching preset adapter (if any) to populate the list from
        its feed. If no adapter matches (e.g., custom preset), skip straight
        to the filter bind.
     5. Bind the filter engine to the filter section.
   ========================================================================= */

(function () {
  'use strict';

  var ENGINE = window.__rbccmFilteredContent || {};
  if (!ENGINE.bindFilter) {
    console.warn('[rbccm-filtered-content] filter engine not loaded - bindFilter missing');
    return;
  }
  var PRESET_ADAPTERS = ENGINE.PRESET_ADAPTERS || {};

  /* Data attrs authored on the root that we forward to the inner filter
     section, since the filter engine reads them from its own root. */
  var FORWARDED_ATTRS = [
    'data-container',
    'data-item-selector',
    'data-page-size',
    'data-page-size-filtered',
    'data-page-size-mobile',
    'data-multi-select',
    'data-single-select',
    'data-sort',
    'data-filters-sheet',
    'data-filter-match',
    'data-empty-heading',
    'data-empty-message',
    'data-empty-message-emphasis',
    'data-empty-message-subject',
    'data-empty-clear-label',
    'data-scroll-target',
    'data-available-years',
    'data-year-feed-template',
    'data-option-counts'
  ];

  function detectPreset(root) {
    for (var preset in PRESET_ADAPTERS) {
      if (!PRESET_ADAPTERS.hasOwnProperty(preset)) continue;
      if (root.classList.contains('rbccm-filtered-content--' + preset)) return preset;
    }
    return null;
  }

  function coordinate() {
    var roots = document.querySelectorAll('.rbccm-filtered-content');
    for (var i = 0; i < roots.length; i++) initInstance(roots[i], i);
  }

  function initInstance(root, index) {
    var filterSection = root.querySelector('.rbccm-filtered-content__filter');
    var listContainer = root.querySelector('.rbccm-filtered-content__list');
    if (!filterSection || !listContainer) return;

    /* Ensure the list has an ID so data-container can point at it. */
    if (!listContainer.id) listContainer.id = 'rbccm-filtered-content-list-' + index;

    /* Forward data-* config from root -> filter section (unless already set). */
    for (var a = 0; a < FORWARDED_ATTRS.length; a++) {
      var name = FORWARDED_ATTRS[a];
      if (root.hasAttribute(name) && !filterSection.hasAttribute(name)) {
        filterSection.setAttribute(name, root.getAttribute(name));
      }
    }
    /* Auto-generate data-container if not authored anywhere. */
    if (!filterSection.hasAttribute('data-container')) {
      filterSection.setAttribute('data-container', '#' + listContainer.id);
    }

    var preset = detectPreset(root);
    var adapter = preset && PRESET_ADAPTERS[preset];

    /* Server-rendered items already in the DOM (e.g. TeamSite XSL emits
       the ITM list inline from a MetaQueryExternal result) -> skip the
       async fetch entirely and let the filter engine bind against those
       pre-existing items. This is the primary path for ITM in production;
       CI and Deals typically arrive via JS fetch adapters. */
    var preExistingItems = listContainer.querySelectorAll('[data-search-text]');
    if (preExistingItems.length > 0) {
      finalize(filterSection, listContainer);
      return;
    }

    if (adapter && typeof adapter.fetchItems === 'function') {
      adapter.fetchItems(root).then(function (entries) {
        if (entries && entries.length) {
          var frag = document.createDocumentFragment();
          entries.forEach(function (entry, i) {
            var el = adapter.render(entry, i);
            if (el) frag.appendChild(el);
          });
          listContainer.appendChild(frag);
          linkLatest(entries[0]);
        }
        finalize(filterSection, listContainer);
      }).catch(function (err) {
        console.warn('[rbccm-filtered-content] adapter failed for preset "' + preset + '":', err);
        finalize(filterSection, listContainer);
      });
    } else {
      /* No adapter or unknown preset -> bind against author-provided items only. */
      finalize(filterSection, listContainer);
    }
  }

  /* "Latest" links: any link on the page to #latest-episode (e.g. the
     ETF hero's "Watch the latest interview" button) is pointed at the
     newest item, i.e. card 1 of the unfiltered, newest-first list. The
     button's screen reader label gains the title, unless it already has
     its own. Links stay on #latest-episode if the list can't load.
     When the item has a video (the feed's <video> Brightcove URL), the
     link also gets data-video-src / data-video-label: the video poster
     script then plays it in the page's video modal on click, and the
     href stays the episode page (new tab, crawlers, no JS). */
  function linkLatest(entry) {
    if (!entry || !entry.href || entry.href === '#') return;
    var links = document.querySelectorAll('a[href="#latest-episode"]');
    Array.prototype.forEach.call(links, function (a) {
      var label = (a.textContent || '').replace(/\s+/g, ' ').trim();
      a.setAttribute('href', entry.href);
      a.setAttribute('data-latest-episode', 'true');
      if (!a.hasAttribute('aria-label') && entry.title) {
        a.setAttribute('aria-label', label + ': ' + entry.title);
      }
      if (/^(https?:)?\/\//i.test(entry.video || '')) {
        a.setAttribute('data-video-src', entry.video);
        a.setAttribute('data-video-label', entry.title || label);
        a.setAttribute('aria-haspopup', 'dialog');
      }
    });
  }

  function finalize(filterSection, listContainer) {
    listContainer.setAttribute('data-filter-ready', 'true');
    try {
      listContainer.dispatchEvent(new CustomEvent('rbccm:tiles-populated', { bubbles: true }));
    } catch (e) { /* older browsers */ }
    ENGINE.bindFilter(filterSection);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', coordinate);
  } else {
    coordinate();
  }
})();
