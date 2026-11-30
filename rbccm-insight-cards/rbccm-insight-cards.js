/* =========================================================================
   RBCCM Insight Cards - share popup, filter pills, phone swipe row
   Deploy path: /assets/rbccm/js/components/rbccm-insight-cards.js
   =========================================================================
   Runs on every [data-insight-cards] section. The skin prints every
   story into the page; this file only adds four things, and all of
   them stay hidden if it never loads:

   1. Share popup
      Each story's share button ([data-insight-share]) is printed
      hidden and shown here. Pressing it opens the section's one share
      popup ([data-insight-share-panel]) beside that button, with the
      links filled in for that story. The button says whether the
      popup is open (aria-expanded) and names it (aria-controls, the
      popup's id):
        Copy link     copies the story's address
        X (Twitter)   twitter.com/intent/tweet
        LinkedIn      linkedin.com/sharing/share-offsite
        Email         mailto: with the title as the subject
        More apps     the device's own share sheet, where it has one
      The story's address is its link; a story with no link shares the
      page it is on. The popup is put straight after its button in the
      page, so Tab goes from the button into the share options and on
      to whatever follows; focus is never held inside. Escape or the
      close button closes the popup and returns focus to the share
      button. A click outside, or focus moving out of the popup, closes
      it too.

   2. Filter pills
      Shown when the skin printed them ([data-insight-filters]). Each
      pill shows the stories whose filter label matches; the first pill
      shows them all. The result is announced to screen readers.

   3. Phone swipe row
      When the skin marked the list as a swipe row
      ([data-insight-carousel], MobileLayout field), the stories scroll
      sideways on phones by CSS alone. This adds the arrows and one dot
      per story ([data-insight-carousel-nav]), keeps the current dot
      marked as the row scrolls, and scrolls to a story when its dot or
      an arrow is pressed.

   4. Missing images
      A story image that fails to load gets its block marked
      __card-media--missing and a pattern added to it
      (__card-pattern): the site's white logo, the file the header
      already loads, laid out in a grid. The stylesheet shows it as a
      navy block with the logo repeated faintly across it. The mark
      comes off again if the image does load.

   Safe to include more than once (each section's skin outputs the
   script tag): sections are set up once and the page-level listeners
   are bound once.
   ========================================================================= */
(function () {
  'use strict';

  var BLOCK = 'rbccm-insight-cards';
  var OPEN_CLASS = BLOCK + '__share--open';
  var CARD_OPEN_CLASS = BLOCK + '__card--share-open';
  var ITEM_OPEN_CLASS = BLOCK + '__item--share-open';
  var FILTER_ACTIVE_CLASS = BLOCK + '__filter--active';

  /* The popup that is open, if any: { panel, trigger, card, item }. */
  var open = null;
  var flashTimer = 0;
  var shareCount = 0;

  function closest(el, selector) {
    return el && el.closest ? el.closest(selector) : null;
  }

  function absoluteUrl(url) {
    if (!url || url === '#') return window.location.href.split('#')[0];
    try { return new URL(url, window.location.href).href; }
    catch (e) { return window.location.href.split('#')[0]; }
  }

  /* ---------- Share popup ---------- */

  function flash(panel, message) {
    var el = panel.querySelector('[data-insight-share-flash]');
    if (!el) return;
    el.textContent = message;
    window.clearTimeout(flashTimer);
    flashTimer = window.setTimeout(function () { el.textContent = ''; }, 2000);
  }

  function closeShare(returnFocus) {
    if (!open) return;
    var state = open;
    open = null;
    state.panel.classList.remove(OPEN_CLASS);
    state.panel.hidden = true;
    state.panel.style.top = '';
    state.panel.style.bottom = '';
    state.panel.style.left = '';
    state.panel.style.right = '';
    state.trigger.setAttribute('aria-expanded', 'false');
    if (state.card) state.card.classList.remove(CARD_OPEN_CLASS);
    if (state.item) state.item.classList.remove(ITEM_OPEN_CLASS);
    var el = state.panel.querySelector('[data-insight-share-flash]');
    if (el) el.textContent = '';
    if (returnFocus) state.trigger.focus();
  }

  function openShare(trigger) {
    var root = closest(trigger, '[data-insight-cards]');
    var panel = root && root.querySelector('[data-insight-share-panel]');
    if (!panel) return;
    closeShare(false);

    var title = trigger.getAttribute('data-insight-share-title') || document.title;
    var url = absoluteUrl(trigger.getAttribute('data-insight-share-url'));
    var u = encodeURIComponent(url);
    var t = encodeURIComponent(title);
    var links = {
      x: 'https://twitter.com/intent/tweet?url=' + u + '&text=' + t,
      linkedin: 'https://www.linkedin.com/sharing/share-offsite/?url=' + u,
      email: 'mailto:?subject=' + t + '&body=' + u
    };
    var options = panel.querySelectorAll('a[data-insight-share-to]');
    for (var i = 0; i < options.length; i++) {
      var kind = options[i].getAttribute('data-insight-share-to');
      if (links[kind]) options[i].setAttribute('href', links[kind]);
    }
    panel.setAttribute('aria-label', 'Share: ' + title);
    panel.setAttribute('data-insight-share-current-url', url);
    panel.setAttribute('data-insight-share-current-title', title);

    var card = closest(trigger, '.' + BLOCK + '__card');
    var item = closest(trigger, '.' + BLOCK + '__item');
    trigger.parentNode.appendChild(panel);
    panel.hidden = false;
    if (card) card.classList.add(CARD_OPEN_CLASS);
    if (item) item.classList.add(ITEM_OPEN_CLASS);
    trigger.setAttribute('aria-expanded', 'true');
    open = { panel: panel, trigger: trigger, card: card, item: item };

    /* Featured and single wide stories: the share button sits beside
       the action button, and the row itself anchors the popup. Line
       the popup up with the share button, not the start of the row. */
    if (panel.offsetParent === trigger.parentNode) {
      panel.style.right = 'auto';
      panel.style.left = trigger.offsetLeft + 'px';
    }

    /* Keep the popup on screen: drop below when there is no room
       above, and switch sides when it would leave the viewport. */
    var rect = panel.getBoundingClientRect();
    if (rect.top < 8) {
      panel.style.bottom = 'auto';
      panel.style.top = '100%';
    }
    if (rect.left < 8) {
      panel.style.right = 'auto';
      panel.style.left = '0';
    } else if (rect.right > window.innerWidth - 8) {
      panel.style.left = 'auto';
      panel.style.right = '0';
    }

    void panel.offsetWidth;            /* start the fade from the hidden state */
    panel.classList.add(OPEN_CLASS);
    /* Focus stays on the share button; the options are next in the
       tab order. */
  }

  function copyLink(panel) {
    var url = panel.getAttribute('data-insight-share-current-url') || window.location.href;
    var done = function (ok) { flash(panel, ok ? 'Link copied' : 'Copy failed'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { done(true); }, function () { done(false); });
      return;
    }
    /* Older browsers. */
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

  function nativeShare(panel) {
    if (!navigator.share) return;
    navigator.share({
      title: panel.getAttribute('data-insight-share-current-title') || document.title,
      url: panel.getAttribute('data-insight-share-current-url') || window.location.href
    }).then(function () { closeShare(true); }, function () {});
  }

  /* ---------- Filter pills ---------- */

  function applyFilter(root, pill) {
    var value = pill.getAttribute('data-insight-filter') || '';
    var pills = root.querySelectorAll('[data-insight-filter]');
    for (var i = 0; i < pills.length; i++) {
      var on = pills[i] === pill;
      pills[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      pills[i].classList.toggle(FILTER_ACTIVE_CLASS, on);
    }
    var items = root.querySelectorAll('.' + BLOCK + '__item');
    var shown = 0;
    for (var j = 0; j < items.length; j++) {
      var match = value === '' || items[j].getAttribute('data-insight-filter-tag') === value;
      items[j].hidden = !match;
      if (match) shown++;
    }
    if (open && open.item && open.item.hidden) closeShare(false);
    var status = root.querySelector('[data-insight-status]');
    if (status) {
      status.textContent = 'Showing ' + shown + ' of ' + items.length +
        (value === '' ? '' : ': ' + value);
    }
  }

  /* ---------- Phone swipe row: arrows and dots ---------- */

  function setupCarousel(root) {
    var list = root.querySelector('[data-insight-carousel]');
    var nav = root.querySelector('[data-insight-carousel-nav]');
    var dotsBox = nav && nav.querySelector('[data-insight-carousel-dots]');
    if (!list || !dotsBox) return;

    var steps = nav.querySelectorAll('[data-insight-carousel-step]');
    var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    var items = [];
    var dots = [];
    var current = -1;
    var frame = 0;

    /* Where the row sits when story i is at the start. The last
       stories may not reach the start, so stop at the end of the row. */
    function left(i) {
      var max = Math.max(0, list.scrollWidth - list.clientWidth);
      return Math.min(items[i].offsetLeft - items[0].offsetLeft, max);
    }

    function mark(index) {
      if (index === current) return;
      current = index;
      for (var i = 0; i < dots.length; i++) {
        dots[i].classList.toggle(BLOCK + '__nav-dot--active', i === index);
        if (i === index) dots[i].setAttribute('aria-current', 'true');
        else dots[i].removeAttribute('aria-current');
      }
      for (var j = 0; j < steps.length; j++) {
        var step = parseInt(steps[j].getAttribute('data-insight-carousel-step'), 10);
        steps[j].disabled = step < 0 ? index <= 0 : index >= items.length - 1;
      }
    }

    function sync() {
      frame = 0;
      if (!items.length) return;
      var at = list.scrollLeft;
      var best = 0;
      for (var i = 1; i < items.length; i++) {
        if (Math.abs(left(i) - at) < Math.abs(left(best) - at)) best = i;
      }
      mark(best);
    }

    function go(index) {
      if (!items.length) return;
      index = Math.max(0, Math.min(items.length - 1, index));
      list.scrollTo({ left: left(index), behavior: motion.matches ? 'auto' : 'smooth' });
    }

    /* One dot per story that is showing. */
    function build() {
      var all = list.children;
      var showing = [];
      for (var i = 0; i < all.length; i++) {
        if (all[i].offsetWidth > 0) showing.push(all[i]);
      }
      items = showing;
      if (items.length !== dots.length) {
        dotsBox.innerHTML = '';
        dots = items.map(function (item, index) {
          var li = document.createElement('li');
          li.className = BLOCK + '__nav-dot-item ' + BLOCK + '__nav-dot-item--outlook-2027';
          var dot = document.createElement('button');
          dot.type = 'button';
          dot.className = BLOCK + '__nav-dot ' + BLOCK + '__nav-dot--outlook-2027';
          dot.setAttribute('aria-label', 'Story ' + (index + 1) + ' of ' + items.length);
          dot.addEventListener('click', function () { go(index); });
          li.appendChild(dot);
          dotsBox.appendChild(li);
          return dot;
        });
      }
      nav.hidden = items.length < 2;
      current = -1;
      sync();
    }

    for (var s = 0; s < steps.length; s++) {
      steps[s].addEventListener('click', function () {
        go(current + parseInt(this.getAttribute('data-insight-carousel-step'), 10));
      });
    }
    list.addEventListener('scroll', function () {
      if (!frame) frame = window.requestAnimationFrame(sync);
    }, { passive: true });
    window.addEventListener('resize', build);
    window.addEventListener('load', build);
    build();
  }

  /* ---------- Missing images ---------- */

  var LOGO = '/assets/rbccm/images/rbc-cm-logo-white.svg';
  var LOGO_COUNT = 72;         /* 8 across, 9 rows */

  /* The logo pattern for a block whose image is missing. Decoration
     only, hidden from screen readers. Put first in the block so the
     badge, type icon and speaker's name stay on top of it. */
  function addPattern(media) {
    if (media.querySelector('.' + BLOCK + '__card-pattern')) return;
    var box = document.createElement('span');
    box.className = BLOCK + '__card-pattern ' + BLOCK + '__card-pattern--outlook-2027';
    box.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < LOGO_COUNT; i++) {
      var logo = document.createElement('img');
      logo.className = BLOCK + '__card-pattern-logo ' + BLOCK + '__card-pattern-logo--outlook-2027';
      logo.alt = '';
      logo.width = 132;
      logo.height = 62;
      logo.src = LOGO;
      box.appendChild(logo);
    }
    media.insertBefore(box, media.firstChild);
  }

  function watchImages(root) {
    var missing = BLOCK + '__card-media--missing';
    var imgs = root.querySelectorAll('.' + BLOCK + '__card-img');
    for (var i = 0; i < imgs.length; i++) {
      (function (img) {
        var media = closest(img, '.' + BLOCK + '__card-media');
        if (!media) return;
        var miss = function () { media.classList.add(missing); addPattern(media); };
        img.addEventListener('error', miss);
        img.addEventListener('load', function () {
          media.classList.remove(missing);
          var box = media.querySelector('.' + BLOCK + '__card-pattern');
          if (box) media.removeChild(box);
        });
        /* Already failed before this script ran. */
        if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) miss();
      })(imgs[i]);
    }
  }

  /* ---------- Set up each section once ---------- */

  function setup(root) {
    if (root.getAttribute('data-insight-cards-ready')) return;
    root.setAttribute('data-insight-cards-ready', 'true');

    var panel = root.querySelector('[data-insight-share-panel]');
    if (panel) {
      /* The share buttons name the popup by its id. Give it one if the
         skin did not, or if another element on the page has the same. */
      if (!panel.id || document.querySelectorAll('[id="' + panel.id + '"]').length > 1) {
        panel.id = BLOCK + '-share-' + (++shareCount);
      }
      var shares = root.querySelectorAll('[data-insight-share]');
      for (var i = 0; i < shares.length; i++) {
        shares[i].setAttribute('aria-controls', panel.id);
        shares[i].hidden = false;
      }
      var native = root.querySelector('[data-insight-share-native]');
      if (native && navigator.share) native.hidden = false;
    }

    var filters = root.querySelector('[data-insight-filters]');
    if (filters) filters.hidden = false;

    setupCarousel(root);
    watchImages(root);
  }

  function init() {
    var roots = document.querySelectorAll('[data-insight-cards]');
    for (var i = 0; i < roots.length; i++) setup(roots[i]);
  }

  init();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  }

  /* ---------- Page-level listeners, bound once ---------- */

  if (window.__rbccmInsightCardsBound) return;
  window.__rbccmInsightCardsBound = true;

  document.addEventListener('click', function (e) {
    var trigger = closest(e.target, '[data-insight-share]');
    if (trigger) {
      e.preventDefault();
      if (open && open.trigger === trigger) closeShare(true);
      else openShare(trigger);
      return;
    }

    if (closest(e.target, '[data-insight-share-close]')) {
      e.preventDefault();
      closeShare(true);
      return;
    }

    var option = closest(e.target, '[data-insight-share-to]');
    if (option && open) {
      var kind = option.getAttribute('data-insight-share-to');
      if (kind === 'copy') { e.preventDefault(); copyLink(open.panel); }
      else if (kind === 'native') { e.preventDefault(); nativeShare(open.panel); }
      else { window.setTimeout(function () { closeShare(false); }, 0); }
      return;
    }

    var pill = closest(e.target, '[data-insight-filter]');
    if (pill) {
      var root = closest(pill, '[data-insight-cards]');
      if (root) applyFilter(root, pill);
      return;
    }

    if (open && !closest(e.target, '[data-insight-share-panel]')) closeShare(false);
  });

  document.addEventListener('keydown', function (e) {
    if (!open) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault();
      closeShare(true);
    }
  });

  /* Focus has moved on, out of the popup and off its button: close it. */
  document.addEventListener('focusin', function (e) {
    if (!open) return;
    if (e.target === open.trigger || open.panel.contains(e.target)) return;
    closeShare(false);
  });
})();
