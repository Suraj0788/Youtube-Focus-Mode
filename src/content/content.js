(function () {
  'use strict';

  var Storage = window.YTFocusStorage;
  var Selectors = window.YTFocusSelectors;

  var currentState = {
    settings: Storage.cloneSettings(),
    session: Storage.cloneSession()
  };

  var lastHref = window.location.href;
  var scanScheduled = false;
  var lastScanAtMs = 0;
  var throttleTimer = null;
  var panelMinimized = false;
  var panelTickTimer = null;

  var HOST_IDS = {
    PANEL: 'ytfm-study-panel-host',
    HOME_BANNER: 'ytfm-home-banner-host',
    SHORTS_OVERLAY: 'ytfm-shorts-blocker-host'
  };

  function getPageType() {
    return Selectors.classifyYouTubePage(window.location);
  }

  function applyRootAttributes() {
    var root = document.documentElement;
    if (!root) {
      return;
    }
    var enabled = Boolean(currentState.session.isStudying);
    var settings = currentState.settings;
    var pageType = getPageType();

    root.setAttribute('data-ytfm-enabled', enabled ? 'true' : 'false');
    root.setAttribute('data-ytfm-page', pageType);
    root.setAttribute('data-ytfm-hide-shorts', settings.hideShorts ? 'true' : 'false');
    root.setAttribute('data-ytfm-hide-home', settings.hideHomeFeed ? 'true' : 'false');
    root.setAttribute('data-ytfm-hide-suggested', settings.hideSuggested ? 'true' : 'false');
    root.setAttribute('data-ytfm-hide-endscreen', settings.hideEndScreen ? 'true' : 'false');
    root.setAttribute('data-ytfm-hide-comments', settings.hideComments ? 'true' : 'false');
  }

  function clearHiddenTags(kind) {
    var selector = kind
      ? '[data-ytfm-hidden="' + kind + '"]'
      : '[data-ytfm-hidden]';
    var tagged = document.querySelectorAll(selector);
    for (var i = 0; i < tagged.length; i++) {
      tagged[i].removeAttribute('data-ytfm-hidden');
    }
  }

  function applyDomFilters() {
    var enabled = Boolean(currentState.session.isStudying);
    var settings = currentState.settings;
    var pageType = getPageType();

    if (!enabled) {
      clearHiddenTags();
      return;
    }

    // 1. Shorts (dynamic structural + URL-based detection)
    if (settings.hideShorts) {
      var shortsTargets = Selectors.collectShortsTargets(document);
      for (var i = 0; i < shortsTargets.length; i++) {
        var target = shortsTargets[i];
        if (target.getAttribute('data-ytfm-hidden') !== 'shorts') {
          target.setAttribute('data-ytfm-hidden', 'shorts');
        }
      }
      if (pageType === 'shorts') {
        pauseShortsPlayback();
      }
    } else {
      clearHiddenTags('shorts');
    }

    // 2. Suggested videos on watch pages (fallback structural marking for layout variants)
    if (settings.hideSuggested && pageType === 'watch') {
      var relatedNodes = document.querySelectorAll(
        '#related, ytd-watch-next-results-renderer'
      );
      for (var j = 0; j < relatedNodes.length; j++) {
        if (relatedNodes[j].getAttribute('data-ytfm-hidden') !== 'suggested') {
          relatedNodes[j].setAttribute('data-ytfm-hidden', 'suggested');
        }
      }
    } else {
      clearHiddenTags('suggested');
    }
  }

  function pauseShortsPlayback() {
    var shortsVideos = document.querySelectorAll('ytd-shorts video, #shorts-container video, ytm-shorts video');
    for (var i = 0; i < shortsVideos.length; i++) {
      var video = shortsVideos[i];
      if (!video.paused) {
        try {
          video.pause();
        } catch (_err) {
          // Ignore autoplay/media errors
        }
      }
    }
  }

  function removeElementById(id) {
    var el = document.getElementById(id);
    if (el && el.parentNode) {
      el.parentNode.removeChild(el);
    }
  }

  function getSessionDisplayData() {
    var elapsedMs = Storage.getElapsedMs(currentState.session, Date.now());
    var minutes = Storage.getMinutesSpent(elapsedMs);
    var formatted = Storage.formatDuration(elapsedMs);
    var goal = (currentState.session.goal || '').trim();
    return {
      elapsedMs: elapsedMs,
      minutes: minutes,
      minutesLabel: minutes === 1 ? '1 min spent' : minutes + ' mins spent',
      formatted: formatted,
      goal: goal
    };
  }

  function ensureStudyPanel() {
    var shouldShow =
      Boolean(currentState.session.isStudying) &&
      Boolean(currentState.settings.showStudyPanel);

    if (!shouldShow || !document.body) {
      removeElementById(HOST_IDS.PANEL);
      stopPanelTick();
      return;
    }

    var host = document.getElementById(HOST_IDS.PANEL);
    if (!host) {
      host = document.createElement('div');
      host.id = HOST_IDS.PANEL;
      host.style.cssText =
        'position:fixed;bottom:18px;right:18px;z-index:2147483640;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;';
      var shadow = host.attachShadow({ mode: 'open' });
      shadow.innerHTML =
        '<style>' +
        '*,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}' +
        '.card{background:#FFFFFF;color:#1E242B;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;min-width:236px;max-width:300px;box-shadow:0 12px 32px rgba(15,23,42,0.16);}' +
        '.card.min{min-width:auto;padding:8px 13px;border-radius:999px;cursor:pointer;box-shadow:0 8px 22px rgba(15,23,42,0.14);}' +
        '.top{background:#5D6F95;color:#FFFFFF;padding:9px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;}' +
        '.badge{display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:700;color:#FFFFFF;letter-spacing:0.01em;}' +
        '.dot{width:8px;height:8px;border-radius:50%;background:#E07A5F;box-shadow:0 0 0 3px rgba(224,122,95,0.28);flex-shrink:0;}' +
        '.btn{background:rgba(255,255,255,0.16);border:none;color:#FFFFFF;cursor:pointer;font-size:14px;font-weight:700;line-height:1;padding:3px 7px;border-radius:7px;}' +
        '.btn:hover{background:rgba(255,255,255,0.28);}' +
        '.body{padding:11px 13px;}' +
        '.goal{font-size:12.5px;line-height:1.4;color:#1E242B;font-weight:600;word-break:break-word;}' +
        '.goal.empty{color:#64748B;font-weight:400;font-style:italic;}' +
        '.timer-row{margin-top:9px;padding-top:8px;border-top:1px solid #EDF1F7;display:flex;align-items:baseline;justify-content:space-between;gap:8px;}' +
        '.mins{font-size:11.5px;color:#64748B;font-weight:600;}' +
        '.clock{font-size:15px;font-weight:800;font-variant-numeric:tabular-nums;color:#1E242B;}' +
        '.min-row{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700;color:#1E242B;font-variant-numeric:tabular-nums;}' +
        '.min-btn{background:#F1F5F9;border:none;color:#64748B;cursor:pointer;font-size:13px;font-weight:700;line-height:1;padding:2px 6px;border-radius:999px;}' +
        '.min-btn:hover{background:#E2E8F0;color:#1E242B;}' +
        '</style>' +
        '<div class="card" id="card">' +
        '  <div id="full-view">' +
        '    <div class="top">' +
        '      <span class="badge"><span class="dot"></span>Study Mode</span>' +
        '      <button class="btn" id="toggle-min" title="Minimize panel" aria-label="Minimize panel">&minus;</button>' +
        '    </div>' +
        '    <div class="body">' +
        '      <div class="goal" id="goal-text"></div>' +
        '      <div class="timer-row">' +
        '        <span class="mins" id="mins-text">0 mins spent</span>' +
        '        <span class="clock" id="clock-text">00:00</span>' +
        '      </div>' +
        '    </div>' +
        '  </div>' +
        '  <div id="min-view" class="min-row" style="display:none;">' +
        '    <span class="dot"></span>' +
        '    <span id="min-clock">00:00</span>' +
        '    <button class="min-btn" id="toggle-exp" title="Expand panel" aria-label="Expand panel">+</button>' +
        '  </div>' +
        '</div>';

      var minBtn = shadow.getElementById('toggle-min');
      var expBtn = shadow.getElementById('toggle-exp');
      var minView = shadow.getElementById('min-view');

      minBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        panelMinimized = true;
        updateStudyPanelContents();
      });

      expBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        panelMinimized = false;
        updateStudyPanelContents();
      });

      minView.addEventListener('click', function () {
        if (panelMinimized) {
          panelMinimized = false;
          updateStudyPanelContents();
        }
      });

      document.body.appendChild(host);
    }

    updateStudyPanelContents();
    startPanelTick();
  }

  function updateStudyPanelContents() {
    var host = document.getElementById(HOST_IDS.PANEL);
    if (!host || !host.shadowRoot) {
      return;
    }
    var shadow = host.shadowRoot;
    var data = getSessionDisplayData();

    var card = shadow.getElementById('card');
    var fullView = shadow.getElementById('full-view');
    var minView = shadow.getElementById('min-view');
    var goalText = shadow.getElementById('goal-text');
    var minsText = shadow.getElementById('mins-text');
    var clockText = shadow.getElementById('clock-text');
    var minClock = shadow.getElementById('min-clock');

    if (panelMinimized) {
      card.classList.add('min');
      fullView.style.display = 'none';
      minView.style.display = 'flex';
    } else {
      card.classList.remove('min');
      fullView.style.display = 'block';
      minView.style.display = 'none';
    }

    if (data.goal) {
      goalText.textContent = 'Goal: ' + data.goal;
      goalText.classList.remove('empty');
    } else {
      goalText.textContent = 'No goal set yet (click toolbar icon)';
      goalText.classList.add('empty');
    }

    minsText.textContent = data.minutesLabel;
    clockText.textContent = data.formatted;
    minClock.textContent = data.formatted + ' (' + data.minutes + 'm)';
  }

  function startPanelTick() {
    if (panelTickTimer !== null) {
      return;
    }
    panelTickTimer = window.setInterval(function () {
      if (!currentState.session.isStudying) {
        stopPanelTick();
        return;
      }
      updateStudyPanelContents();
      updateHomeBannerContents();
    }, 1000);
  }

  function stopPanelTick() {
    if (panelTickTimer !== null) {
      window.clearInterval(panelTickTimer);
      panelTickTimer = null;
    }
  }

  function ensureHomeBanner() {
    var shouldShow =
      Boolean(currentState.session.isStudying) &&
      Boolean(currentState.settings.hideHomeFeed) &&
      getPageType() === 'home';

    if (!shouldShow || !document.body) {
      removeElementById(HOST_IDS.HOME_BANNER);
      return;
    }

    var mountTarget =
      document.querySelector('ytd-browse[page-subtype="home"] #primary') ||
      document.querySelector('ytd-browse[page-subtype="home"]') ||
      document.querySelector('ytm-browse');

    if (!mountTarget) {
      return;
    }

    var host = document.getElementById(HOST_IDS.HOME_BANNER);
    if (!host) {
      host = document.createElement('div');
      host.id = HOST_IDS.HOME_BANNER;
      host.style.cssText = 'display:block;width:100%;padding:48px 20px;';
      var shadow = host.attachShadow({ mode: 'open' });
      shadow.innerHTML =
        '<style>' +
        '*,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}' +
        '.wrap{max-width:540px;margin:24px auto;padding:30px 28px;border-radius:18px;background:#FFFFFF;color:#1E242B;border:1.5px dashed rgba(224,122,95,0.48);box-shadow:0 16px 40px rgba(15,23,42,0.08);text-align:center;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;}' +
        '.pill{display:inline-flex;align-items:center;gap:8px;padding:5px 13px;border-radius:999px;background:rgba(224,122,95,0.12);color:#C85A3F;font-size:11.5px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;margin-bottom:14px;}' +
        '.dot{width:7px;height:7px;border-radius:50%;background:#E07A5F;}' +
        'h2{font-size:22px;font-weight:800;letter-spacing:-0.02em;margin-bottom:9px;color:#1E242B;}' +
        'p{font-size:14px;line-height:1.55;color:#64748B;margin-bottom:18px;}' +
        '.meta{background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:12px 16px;font-size:13px;color:#475569;display:flex;flex-direction:column;gap:4px;}' +
        '.strong{font-weight:700;color:#1E242B;}' +
        '</style>' +
        '<div class="wrap">' +
        '  <div class="pill"><span class="dot"></span>Home Feed Hidden</div>' +
        '  <h2>Stay on Task, Not Down the Feed</h2>' +
        '  <p>Algorithmic recommendations and Shorts are hidden while Study Mode is on. Use the search bar above to look up your lecture or topic.</p>' +
        '  <div class="meta">' +
        '    <div id="banner-goal"></div>' +
        '    <div id="banner-time"></div>' +
        '  </div>' +
        '</div>';
      mountTarget.insertBefore(host, mountTarget.firstChild);
    } else if (host.parentNode !== mountTarget) {
      mountTarget.insertBefore(host, mountTarget.firstChild);
    }

    updateHomeBannerContents();
  }

  function updateHomeBannerContents() {
    var host = document.getElementById(HOST_IDS.HOME_BANNER);
    if (!host || !host.shadowRoot) {
      return;
    }
    var data = getSessionDisplayData();
    var goalEl = host.shadowRoot.getElementById('banner-goal');
    var timeEl = host.shadowRoot.getElementById('banner-time');
    goalEl.innerHTML = '';
    var labelSpan = document.createElement('span');
    labelSpan.className = 'strong';
    labelSpan.textContent = 'Session Goal: ';
    goalEl.appendChild(labelSpan);
    goalEl.appendChild(
      document.createTextNode(data.goal || 'Not set yet (open toolbar popup to add)')
    );
    timeEl.textContent = 'Time spent: ' + data.formatted + ' (' + data.minutesLabel + ')';
  }

  function ensureShortsOverlay() {
    var shouldShow =
      Boolean(currentState.session.isStudying) &&
      Boolean(currentState.settings.hideShorts) &&
      getPageType() === 'shorts';

    if (!shouldShow || !document.body) {
      removeElementById(HOST_IDS.SHORTS_OVERLAY);
      return;
    }

    pauseShortsPlayback();

    var host = document.getElementById(HOST_IDS.SHORTS_OVERLAY);
    if (!host) {
      host = document.createElement('div');
      host.id = HOST_IDS.SHORTS_OVERLAY;
      host.style.cssText =
        'position:fixed;inset:56px 0 0 0;z-index:2147483630;display:flex;align-items:center;justify-content:center;background:rgba(245,247,250,0.94);backdrop-filter:blur(8px);padding:24px;';
      var shadow = host.attachShadow({ mode: 'open' });
      shadow.innerHTML =
        '<style>' +
        '*,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}' +
        '.box{max-width:440px;width:100%;background:#FFFFFF;color:#1E242B;border:1.5px dashed rgba(224,122,95,0.5);border-radius:20px;padding:30px 28px;text-align:center;box-shadow:0 20px 50px rgba(15,23,42,0.12);font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;}' +
        '.tag{display:inline-block;padding:4px 12px;border-radius:999px;background:rgba(224,122,95,0.12);color:#C85A3F;font-size:11.5px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;margin-bottom:12px;}' +
        'h2{font-size:21px;font-weight:800;letter-spacing:-0.02em;margin-bottom:10px;color:#1E242B;}' +
        'p{font-size:14px;line-height:1.5;color:#64748B;margin-bottom:20px;}' +
        '.actions{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;}' +
        'button{border:none;border-radius:10px;padding:10px 16px;font-size:13.5px;font-weight:700;cursor:pointer;transition:background 0.15s,border-color 0.15s;}' +
        '.primary{background:#5D6F95;color:#FFFFFF;}' +
        '.primary:hover{background:#4F6084;}' +
        '.secondary{background:#F8FAFC;color:#1E242B;border:1px solid #E2E8F0;}' +
        '.secondary:hover{background:#EDF1F7;}' +
        '</style>' +
        '<div class="box">' +
        '  <span class="tag">Shorts Hidden</span>' +
        '  <h2>Shorts Are Blocked in Study Mode</h2>' +
        '  <p>YouTube Shorts are hidden while Study Mode is on so you can stay focused on your goal.</p>' +
        '  <div class="actions">' +
        '    <button class="primary" id="go-home">Go to Search / Home</button>' +
        '    <button class="secondary" id="go-back">Go Back</button>' +
        '  </div>' +
        '</div>';

      shadow.getElementById('go-home').addEventListener('click', function () {
        window.location.href = 'https://www.youtube.com/';
      });
      shadow.getElementById('go-back').addEventListener('click', function () {
        if (window.history.length > 1) {
          window.history.back();
        } else {
          window.location.href = 'https://www.youtube.com/';
        }
      });

      document.body.appendChild(host);
    }
  }

  function applyAll() {
    applyRootAttributes();
    applyDomFilters();
    ensureStudyPanel();
    ensureHomeBanner();
    ensureShortsOverlay();
  }

  function runScheduledScan() {
    scanScheduled = false;
    lastScanAtMs = Date.now();
    if (window.location.href !== lastHref) {
      lastHref = window.location.href;
    }
    applyAll();
  }

  function scheduleScan(immediate) {
    if (immediate) {
      if (throttleTimer !== null) {
        window.clearTimeout(throttleTimer);
        throttleTimer = null;
      }
      if (!scanScheduled) {
        scanScheduled = true;
        var rafImmediate = window.requestAnimationFrame || function (cb) {
          return window.setTimeout(cb, 16);
        };
        rafImmediate(runScheduledScan);
      }
      return;
    }

    if (scanScheduled || throttleTimer !== null) {
      return;
    }

    var sinceLast = Date.now() - lastScanAtMs;
    if (sinceLast >= 90) {
      scanScheduled = true;
      var raf = window.requestAnimationFrame || function (cb) {
        return window.setTimeout(cb, 16);
      };
      raf(runScheduledScan);
    } else {
      throttleTimer = window.setTimeout(function () {
        throttleTimer = null;
        if (!scanScheduled) {
          scanScheduled = true;
          var rafDelayed = window.requestAnimationFrame || function (cb) {
            return window.setTimeout(cb, 16);
          };
          rafDelayed(runScheduledScan);
        }
      }, 90 - sinceLast);
    }
  }

  function onMediaPlay(event) {
    if (!currentState.session.isStudying || !currentState.settings.hideShorts) {
      return;
    }
    var target = event && event.target;
    if (!target || typeof target.pause !== 'function') {
      return;
    }
    var isShortsPage = getPageType() === 'shorts';
    var inShortsPlayer =
      typeof target.closest === 'function' &&
      Boolean(target.closest('ytd-shorts, #shorts-container, ytm-shorts'));
    if (isShortsPage || inShortsPlayer) {
      try {
        target.pause();
      } catch (_err) {
        // Ignore playback pause errors
      }
    }
  }

  function isOwnHostNode(node) {
    if (!node || node.nodeType !== 1) {
      return false;
    }
    return (
      node.id === HOST_IDS.PANEL ||
      node.id === HOST_IDS.HOME_BANNER ||
      node.id === HOST_IDS.SHORTS_OVERLAY
    );
  }

  function setupObservers() {
    // 0. Block asynchronous Shorts video playback if player calls .play() after mount
    document.addEventListener('play', onMediaPlay, true);

    // 1. YouTube SPA navigation events
    var navEvents = [
      'yt-navigate-start',
      'yt-navigate-finish',
      'yt-page-data-updated',
      'popstate',
      'hashchange'
    ];
    for (var i = 0; i < navEvents.length; i++) {
      window.addEventListener(navEvents[i], function () {
        scheduleScan(true);
      }, true);
    }

    // 2. MutationObserver for dynamically rendered/recycled Polymer/Lit elements
    if (typeof MutationObserver !== 'undefined') {
      var observer = new MutationObserver(function (mutations) {
        var urlChanged = window.location.href !== lastHref;
        if (urlChanged) {
          scheduleScan(true);
          return;
        }
        var sawRelevant = false;
        for (var m = 0; m < mutations.length; m++) {
          var mut = mutations[m];
          if (isOwnHostNode(mut.target)) {
            continue;
          }
          if (mut.addedNodes && mut.addedNodes.length > 0) {
            sawRelevant = true;
            break;
          }
        }
        if (sawRelevant) {
          scheduleScan(false);
        }
      });

      observer.observe(document.documentElement, {
        childList: true,
        subtree: true
      });
    }

    // 3. Initial DOM ready hook for floating panel & banners
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', applyAll);
    }
  }

  // Subscribe to storage updates (toggles, goal edits, settings changes)
  Storage.subscribeToStateChanges(function (state) {
    currentState.settings = state.settings;
    currentState.session = state.session;
    applyAll();
  });

  // Load initial state immediately at document_start
  Storage.loadState().then(function (state) {
    currentState.settings = state.settings;
    currentState.session = state.session;
    applyAll();
  });

  setupObservers();
})();
