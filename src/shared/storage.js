(function (global) {
  'use strict';

  var STORAGE_KEYS = {
    SETTINGS: 'ytfm_settings',
    SESSION: 'ytfm_session',
    STATS: 'ytfm_stats'
  };

  var DEFAULT_SETTINGS = {
    hideShorts: true,
    hideHomeFeed: true,
    hideSuggested: true,
    hideEndScreen: true,
    hideComments: false,
    showStudyPanel: true
  };

  var DEFAULT_SESSION = {
    isStudying: false,
    goal: '',
    startedAtMs: null,
    accumulatedMs: 0,
    lastUpdatedAtMs: null
  };

  var DEFAULT_STATS = {
    totalStudyMs: 0,
    dailyStudyMs: {}
  };

  function cloneSettings(settings) {
    return Object.assign({}, DEFAULT_SETTINGS, settings || {});
  }

  function cloneSession(session) {
    var merged = Object.assign({}, DEFAULT_SESSION, session || {});
    merged.isStudying = Boolean(merged.isStudying);
    merged.goal = typeof merged.goal === 'string' ? merged.goal : '';
    merged.startedAtMs =
      typeof merged.startedAtMs === 'number' && Number.isFinite(merged.startedAtMs)
        ? merged.startedAtMs
        : null;
    merged.accumulatedMs =
      typeof merged.accumulatedMs === 'number' && Number.isFinite(merged.accumulatedMs)
        ? Math.max(0, merged.accumulatedMs)
        : 0;
    merged.lastUpdatedAtMs =
      typeof merged.lastUpdatedAtMs === 'number' && Number.isFinite(merged.lastUpdatedAtMs)
        ? merged.lastUpdatedAtMs
        : null;
    return merged;
  }

  function cloneStats(stats) {
    var base = Object.assign({}, DEFAULT_STATS, stats || {});
    base.totalStudyMs =
      typeof base.totalStudyMs === 'number' && Number.isFinite(base.totalStudyMs)
        ? Math.max(0, base.totalStudyMs)
        : 0;
    base.dailyStudyMs =
      base.dailyStudyMs && typeof base.dailyStudyMs === 'object'
        ? Object.assign({}, base.dailyStudyMs)
        : {};
    return base;
  }

  function getElapsedMs(session, nowMs) {
    var currentNow = typeof nowMs === 'number' ? nowMs : Date.now();
    var normalized = cloneSession(session);
    var base = normalized.accumulatedMs;
    if (normalized.isStudying && normalized.startedAtMs !== null) {
      return base + Math.max(0, currentNow - normalized.startedAtMs);
    }
    return base;
  }

  function startStudySession(session, nowMs) {
    var currentNow = typeof nowMs === 'number' ? nowMs : Date.now();
    var next = cloneSession(session);
    if (next.isStudying && next.startedAtMs !== null) {
      return next;
    }
    next.isStudying = true;
    next.startedAtMs = currentNow;
    next.lastUpdatedAtMs = currentNow;
    return next;
  }

  function stopStudySession(session, nowMs) {
    var currentNow = typeof nowMs === 'number' ? nowMs : Date.now();
    var next = cloneSession(session);
    var totalElapsed = getElapsedMs(next, currentNow);
    next.isStudying = false;
    next.accumulatedMs = totalElapsed;
    next.startedAtMs = null;
    next.lastUpdatedAtMs = currentNow;
    return next;
  }

  function resetStudySession(session, nowMs, options) {
    var currentNow = typeof nowMs === 'number' ? nowMs : Date.now();
    var opts = options || {};
    var next = cloneSession(session);
    next.accumulatedMs = 0;
    next.startedAtMs = next.isStudying ? currentNow : null;
    next.lastUpdatedAtMs = currentNow;
    if (opts.clearGoal) {
      next.goal = '';
    }
    return next;
  }

  function getMinutesSpent(ms) {
    var safeMs = typeof ms === 'number' && Number.isFinite(ms) ? Math.max(0, ms) : 0;
    return Math.floor(safeMs / 60000);
  }

  function formatDuration(ms) {
    var safeMs = typeof ms === 'number' && Number.isFinite(ms) ? Math.max(0, ms) : 0;
    var totalSeconds = Math.floor(safeMs / 1000);
    var hours = Math.floor(totalSeconds / 3600);
    var minutes = Math.floor((totalSeconds % 3600) / 60);
    var seconds = totalSeconds % 60;

    function pad(n) {
      return n < 10 ? '0' + n : String(n);
    }

    if (hours > 0) {
      return hours + ':' + pad(minutes) + ':' + pad(seconds);
    }
    return pad(minutes) + ':' + pad(seconds);
  }

  function getLocalDateKey(nowMs) {
    var d = new Date(typeof nowMs === 'number' ? nowMs : Date.now());
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return y + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
  }

  function recordCompletedDuration(stats, deltaMs, nowMs) {
    var next = cloneStats(stats);
    var safeDelta = typeof deltaMs === 'number' && Number.isFinite(deltaMs) ? Math.max(0, deltaMs) : 0;
    if (safeDelta <= 0) {
      return next;
    }
    var key = getLocalDateKey(nowMs);
    next.totalStudyMs += safeDelta;
    next.dailyStudyMs[key] = (Number(next.dailyStudyMs[key]) || 0) + safeDelta;
    return next;
  }

  function getStorageArea() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        return chrome.storage.local;
      }
    } catch (_err) {
      return null;
    }
    return null;
  }

  function clearRuntimeLastError() {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError) {
        return chrome.runtime.lastError;
      }
    } catch (_err) {
      return null;
    }
    return null;
  }

  function loadState() {
    var storage = getStorageArea();
    if (!storage) {
      return Promise.resolve({
        settings: cloneSettings(),
        session: cloneSession(),
        stats: cloneStats()
      });
    }
    return new Promise(function (resolve) {
      try {
        storage.get(
          [STORAGE_KEYS.SETTINGS, STORAGE_KEYS.SESSION, STORAGE_KEYS.STATS],
          function (result) {
            clearRuntimeLastError();
            var data = result || {};
            resolve({
              settings: cloneSettings(data[STORAGE_KEYS.SETTINGS]),
              session: cloneSession(data[STORAGE_KEYS.SESSION]),
              stats: cloneStats(data[STORAGE_KEYS.STATS])
            });
          }
        );
      } catch (_err) {
        resolve({
          settings: cloneSettings(),
          session: cloneSession(),
          stats: cloneStats()
        });
      }
    });
  }

  function saveSettings(partialSettings) {
    var storage = getStorageArea();
    return loadState().then(function (state) {
      var nextSettings = cloneSettings(Object.assign({}, state.settings, partialSettings || {}));
      if (!storage) {
        return nextSettings;
      }
      return new Promise(function (resolve) {
        var payload = {};
        payload[STORAGE_KEYS.SETTINGS] = nextSettings;
        try {
          storage.set(payload, function () {
            clearRuntimeLastError();
            resolve(nextSettings);
          });
        } catch (_err) {
          resolve(nextSettings);
        }
      });
    });
  }

  function saveSession(updaterOrPartial) {
    var storage = getStorageArea();
    return loadState().then(function (state) {
      var nextSession =
        typeof updaterOrPartial === 'function'
          ? cloneSession(updaterOrPartial(state.session))
          : cloneSession(Object.assign({}, state.session, updaterOrPartial || {}));
      if (!storage) {
        return nextSession;
      }
      return new Promise(function (resolve) {
        var payload = {};
        payload[STORAGE_KEYS.SESSION] = nextSession;
        try {
          storage.set(payload, function () {
            clearRuntimeLastError();
            resolve(nextSession);
          });
        } catch (_err) {
          resolve(nextSession);
        }
      });
    });
  }

  function saveStats(nextStats) {
    var storage = getStorageArea();
    var normalized = cloneStats(nextStats);
    if (!storage) {
      return Promise.resolve(normalized);
    }
    return new Promise(function (resolve) {
      var payload = {};
      payload[STORAGE_KEYS.STATS] = normalized;
      try {
        storage.set(payload, function () {
          clearRuntimeLastError();
          resolve(normalized);
        });
      } catch (_err) {
        resolve(normalized);
      }
    });
  }

  function subscribeToStateChanges(callback) {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.onChanged) {
      return function () {};
    }
    var listener = function (changes, areaName) {
      if (areaName !== 'local') {
        return;
      }
      if (
        changes[STORAGE_KEYS.SETTINGS] ||
        changes[STORAGE_KEYS.SESSION] ||
        changes[STORAGE_KEYS.STATS]
      ) {
        loadState().then(callback);
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return function () {
      chrome.storage.onChanged.removeListener(listener);
    };
  }

  var api = {
    STORAGE_KEYS: STORAGE_KEYS,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    DEFAULT_SESSION: DEFAULT_SESSION,
    DEFAULT_STATS: DEFAULT_STATS,
    cloneSettings: cloneSettings,
    cloneSession: cloneSession,
    cloneStats: cloneStats,
    getElapsedMs: getElapsedMs,
    startStudySession: startStudySession,
    stopStudySession: stopStudySession,
    resetStudySession: resetStudySession,
    getMinutesSpent: getMinutesSpent,
    formatDuration: formatDuration,
    getLocalDateKey: getLocalDateKey,
    recordCompletedDuration: recordCompletedDuration,
    loadState: loadState,
    saveSettings: saveSettings,
    saveSession: saveSession,
    saveStats: saveStats,
    subscribeToStateChanges: subscribeToStateChanges
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    global.YTFocusStorage = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
