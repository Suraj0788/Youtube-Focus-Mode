(function (global) {
  'use strict';

  var SHORTS_CARD_SELECTORS = [
    'ytd-reel-item-renderer',
    'ytm-shorts-lockup-view-model',
    'ytm-shorts-lockup-view-model-v2',
    'ytd-rich-item-renderer',
    'ytd-video-renderer',
    'ytd-grid-video-renderer',
    'ytd-compact-video-renderer',
    'ytd-playlist-video-renderer',
    'yt-lockup-view-model',
    'ytm-video-with-context-renderer',
    'ytm-compact-video-renderer'
  ].join(', ');

  var SHORTS_SHELF_EXACT_SELECTORS = [
    'ytd-reel-shelf-renderer',
    'ytd-rich-shelf-renderer[is-shorts]',
    'ytd-shorts'
  ].join(', ');

  var GENERIC_SHELF_SELECTORS = [
    'ytd-rich-section-renderer',
    'ytd-shelf-renderer',
    'grid-shelf-view-model'
  ].join(', ');

  var GUIDE_ENTRY_SELECTORS = [
    'ytd-guide-entry-renderer',
    'ytd-mini-guide-entry-renderer',
    'ytm-pivot-bar-item-renderer',
    'tp-yt-paper-item'
  ].join(', ');

  function normalizePathname(urlLike) {
    if (!urlLike) {
      return '/';
    }
    if (typeof urlLike === 'string') {
      try {
        var parsed = new URL(urlLike, 'https://www.youtube.com');
        return parsed.pathname || '/';
      } catch (_err) {
        return urlLike.split('?')[0].split('#')[0] || '/';
      }
    }
    if (typeof urlLike.pathname === 'string') {
      return urlLike.pathname || '/';
    }
    return '/';
  }

  function classifyYouTubePage(urlLike) {
    var pathname = normalizePathname(urlLike);
    if (pathname === '/shorts' || pathname.indexOf('/shorts/') === 0) {
      return 'shorts';
    }
    if (pathname === '/' || pathname === '') {
      return 'home';
    }
    if (pathname === '/watch' || pathname.indexOf('/live/') === 0) {
      return 'watch';
    }
    if (pathname === '/results') {
      return 'search';
    }
    return 'other';
  }

  function isShortsHref(href) {
    if (!href || typeof href !== 'string') {
      return false;
    }
    var trimmed = href.trim();
    if (trimmed === '/shorts' || trimmed.indexOf('/shorts/') === 0 || trimmed.indexOf('/shorts?') === 0) {
      return true;
    }
    try {
      var parsed = new URL(trimmed, 'https://www.youtube.com');
      return (
        parsed.pathname === '/shorts' ||
        parsed.pathname.indexOf('/shorts/') === 0
      );
    } catch (_err) {
      return false;
    }
  }

  function getTextLower(el) {
    if (!el || typeof el.textContent !== 'string') {
      return '';
    }
    return el.textContent.replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function isShortsDedicatedShelf(shelfEl) {
    if (!shelfEl || !shelfEl.tagName) {
      return false;
    }
    var tag = shelfEl.tagName.toUpperCase();
    if (tag === 'YTD-REEL-SHELF-RENDERER' || tag === 'YTD-SHORTS') {
      return true;
    }
    if (tag === 'YTD-RICH-SHELF-RENDERER' && shelfEl.hasAttribute && shelfEl.hasAttribute('is-shorts')) {
      return true;
    }

    if (shelfEl.getAttribute) {
      var aria = (shelfEl.getAttribute('aria-label') || '').trim().toLowerCase();
      if (aria === 'shorts' || aria.indexOf('shorts ') === 0) {
        return true;
      }
    }

    if (shelfEl.querySelector) {
      var headerEl = shelfEl.querySelector('#title, h2, [role="heading"]');
      if (headerEl && getTextLower(headerEl) === 'shorts') {
        return true;
      }

      var hasShortsLink = Boolean(shelfEl.querySelector('a[href^="/shorts/"], a[href*="/shorts/"]'));
      var hasWatchLink = Boolean(shelfEl.querySelector('a[href^="/watch"], a[href*="/watch?"]'));
      if (hasShortsLink && !hasWatchLink) {
        return true;
      }
    }

    return false;
  }

  function findNearestShortsCard(anchorEl) {
    if (!anchorEl || typeof anchorEl.closest !== 'function') {
      return null;
    }
    return anchorEl.closest(SHORTS_CARD_SELECTORS);
  }

  function isShortsNavOrTabElement(el) {
    if (!el) {
      return false;
    }
    var tag = el.tagName ? el.tagName.toUpperCase() : '';
    if (tag === 'YT-TAB-SHAPE') {
      var tabTitle = (el.getAttribute && el.getAttribute('tab-title')) || '';
      if (tabTitle.trim().toLowerCase() === 'shorts') {
        return true;
      }
    }
    if (el.getAttribute) {
      var role = el.getAttribute('role');
      if (role === 'tab' && getTextLower(el) === 'shorts') {
        return true;
      }
      var title = (el.getAttribute('title') || '').trim().toLowerCase();
      var aria = (el.getAttribute('aria-label') || '').trim().toLowerCase();
      if (title === 'shorts' || aria === 'shorts') {
        return true;
      }
    }
    if (el.querySelector) {
      var link = el.querySelector('a[href="/shorts"], a[title="Shorts"]');
      if (link) {
        return true;
      }
    }
    return false;
  }

  function collectShortsTargets(root) {
    var doc = root || (typeof document !== 'undefined' ? document : null);
    if (!doc || !doc.querySelectorAll) {
      return [];
    }

    var targets = [];
    var seen = typeof Set !== 'undefined' ? new Set() : null;

    function addTarget(el) {
      if (!el) {
        return;
      }
      if (seen) {
        if (seen.has(el)) {
          return;
        }
        seen.add(el);
      } else if (targets.indexOf(el) !== -1) {
        return;
      }
      targets.push(el);
    }

    // 1. Explicit Shorts renderers & shelves
    var exactEls = doc.querySelectorAll(SHORTS_SHELF_EXACT_SELECTORS);
    for (var i = 0; i < exactEls.length; i++) {
      var exact = exactEls[i];
      var parentSection =
        typeof exact.closest === 'function' ? exact.closest('ytd-rich-section-renderer') : null;
      addTarget(parentSection || exact);
    }

    // 2. Generic shelves that are dedicated to Shorts
    var shelves = doc.querySelectorAll(GENERIC_SHELF_SELECTORS);
    for (var j = 0; j < shelves.length; j++) {
      if (isShortsDedicatedShelf(shelves[j])) {
        addTarget(shelves[j]);
      }
    }

    // 3. Individual Shorts links inside feeds/search/recommendations
    var shortsLinks = doc.querySelectorAll('a[href^="/shorts/"], a[href*="/shorts/"]');
    for (var k = 0; k < shortsLinks.length; k++) {
      var link = shortsLinks[k];
      if (!isShortsHref(link.getAttribute('href'))) {
        continue;
      }
      var card = findNearestShortsCard(link);
      if (card) {
        addTarget(card);
        continue;
      }
      var inTextContext =
        typeof link.closest === 'function' &&
        link.closest(
          '#description, #description-inner, ytd-text-inline-expander, ytd-comment-renderer, ytd-comment-view-model'
        );
      if (!inTextContext) {
        addTarget(link);
      }
    }

    // 4. Navigation sidebar links & Channel tabs for Shorts
    var navEntries = doc.querySelectorAll(GUIDE_ENTRY_SELECTORS + ', yt-tab-shape, [role="tab"]');
    for (var n = 0; n < navEntries.length; n++) {
      if (isShortsNavOrTabElement(navEntries[n])) {
        addTarget(navEntries[n]);
      }
    }

    return targets;
  }

  var api = {
    classifyYouTubePage: classifyYouTubePage,
    isShortsHref: isShortsHref,
    isShortsDedicatedShelf: isShortsDedicatedShelf,
    findNearestShortsCard: findNearestShortsCard,
    isShortsNavOrTabElement: isShortsNavOrTabElement,
    collectShortsTargets: collectShortsTargets
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    global.YTFocusSelectors = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
