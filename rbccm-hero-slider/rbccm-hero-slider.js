/* =========================================================================
   RBCCM Hero Slider - runtime
   Deploy path: /assets/rbccm/js/components/rbccm-hero-slider.js

   No library needed. For each [data-rbccm-hero-slider] section with
   more than one slide it:
     - builds the dots (and a pause button when autoplay is on)
     - moves the track on dot click, swipe and the left / right keys
     - keeps slides that are off screen out of the tab order and
       away from screen readers
     - with data-autoplay-seconds set, advances on a timer; the timer
       stops on hover, on keyboard focus, when the tab is hidden,
       when the visitor presses pause, and never starts for visitors
       who ask for reduced motion
   ========================================================================= */
(function () {
  'use strict';

  var PAUSE_ICON = '<svg class="rbccm-hero-slider__toggle-pause" xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false"><rect x="1" y="0" width="3" height="10" fill="currentColor"/><rect x="6" y="0" width="3" height="10" fill="currentColor"/></svg>';
  var PLAY_ICON = '<svg class="rbccm-hero-slider__toggle-play" xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false"><path d="M2 0l8 5-8 5z" fill="currentColor"/></svg>';

  function setup(section) {
    if (section.getAttribute('data-rbccm-hero-slider-ready') === 'true') return;
    var track = section.querySelector('.rbccm-hero-slider__track');
    var controls = section.querySelector('.rbccm-hero-slider__controls');
    if (!track || !controls) return;
    var slides = Array.prototype.slice.call(track.children);
    var count = slides.length;
    if (count < 2) return;
    section.setAttribute('data-rbccm-hero-slider-ready', 'true');

    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var seconds = parseInt(section.getAttribute('data-autoplay-seconds'), 10);
    var autoplay = !reduced && seconds >= 3;
    var current = 0;
    var timer = null;
    var userPaused = false;
    var hold = false;

    /* Dots */
    var list = document.createElement('ul');
    list.className = 'rbccm-hero-slider__dots';
    var dots = slides.map(function (slide, i) {
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'rbccm-hero-slider__dot';
      b.setAttribute('aria-label', 'Slide ' + (i + 1) + ' of ' + count);
      b.addEventListener('click', function () { go(i, true); });
      li.appendChild(b);
      list.appendChild(li);
      return b;
    });
    controls.appendChild(list);

    /* Screen reader announcement of the slide in view (silent while
       the timer is running, so it does not interrupt). */
    var live = document.createElement('div');
    live.className = 'rbccm-hero-slider__sr-only';
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('aria-atomic', 'true');
    section.appendChild(live);

    /* Pause button */
    var toggle = null;
    if (autoplay) {
      toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'rbccm-hero-slider__toggle';
      toggle.innerHTML = PAUSE_ICON + PLAY_ICON;
      toggle.setAttribute('aria-label', 'Pause slides');
      toggle.addEventListener('click', function () {
        userPaused = !userPaused;
        toggle.className = 'rbccm-hero-slider__toggle' + (userPaused ? ' is-paused' : '');
        toggle.setAttribute('aria-label', userPaused ? 'Play slides' : 'Pause slides');
        schedule();
      });
      controls.appendChild(toggle);
    }

    function render(announce) {
      track.style.transform = 'translate3d(' + (-100 * current) + '%, 0, 0)';
      slides.forEach(function (slide, i) {
        var on = i === current;
        if (on) { slide.removeAttribute('aria-hidden'); slide.removeAttribute('inert'); }
        else { slide.setAttribute('aria-hidden', 'true'); slide.setAttribute('inert', ''); }
        /* inert is not everywhere yet: also take the links out of the
           tab order by hand. */
        Array.prototype.forEach.call(slide.querySelectorAll('a, button'), function (el) {
          if (on) el.removeAttribute('tabindex'); else el.setAttribute('tabindex', '-1');
        });
        if (on) dots[i].setAttribute('aria-current', 'true'); else dots[i].removeAttribute('aria-current');
      });
      if (announce) live.textContent = 'Slide ' + (current + 1) + ' of ' + count;
    }

    function go(i, byUser) {
      current = (i + count) % count;
      render(!!byUser);
      schedule();
    }

    function schedule() {
      if (timer) { window.clearTimeout(timer); timer = null; }
      if (!autoplay || userPaused || hold || document.hidden) return;
      timer = window.setTimeout(function () { go(current + 1, false); }, seconds * 1000);
    }

    /* Hover and keyboard focus hold the timer. */
    section.addEventListener('mouseenter', function () { hold = true; schedule(); });
    section.addEventListener('mouseleave', function () { hold = false; schedule(); });
    section.addEventListener('focusin', function () { hold = true; schedule(); });
    section.addEventListener('focusout', function (e) {
      if (!section.contains(e.relatedTarget)) { hold = false; schedule(); }
    });
    document.addEventListener('visibilitychange', schedule);

    /* Left / right keys, from anywhere in the banner. */
    section.addEventListener('keydown', function (e) {
      var dir = 0;
      if (e.key === 'ArrowLeft' || e.key === 'Left') dir = -1;
      if (e.key === 'ArrowRight' || e.key === 'Right') dir = 1;
      if (!dir) return;
      e.preventDefault();
      var onDot = dots.indexOf(document.activeElement) !== -1;
      go(current + dir, true);
      if (onDot) dots[current].focus();
    });

    /* Swipe. A drag that is mostly sideways and passes 40px moves one
       slide; anything else springs back and lets the page scroll. */
    var startX = 0, startY = 0, dx = 0, dragging = false, moved = false;
    track.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX; startY = e.touches[0].clientY; dx = 0; dragging = true; moved = false;
    }, { passive: true });
    track.addEventListener('touchmove', function (e) {
      if (!dragging) return;
      dx = e.touches[0].clientX - startX;
      var dy = e.touches[0].clientY - startY;
      if (!moved && Math.abs(dy) > Math.abs(dx)) { dragging = false; return; }
      moved = true;
      track.classList.add('is-dragging');
      track.style.transform = 'translate3d(calc(' + (-100 * current) + '% + ' + dx + 'px), 0, 0)';
    }, { passive: true });
    function endTouch() {
      if (!dragging && !moved) return;
      dragging = false;
      track.classList.remove('is-dragging');
      if (moved && Math.abs(dx) > 40) go(current + (dx < 0 ? 1 : -1), true); else render(false);
      moved = false;
    }
    track.addEventListener('touchend', endTouch);
    track.addEventListener('touchcancel', endTouch);

    render(false);
    schedule();
  }

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-rbccm-hero-slider]'), setup);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
