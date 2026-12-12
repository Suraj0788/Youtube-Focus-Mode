importScripts('../shared/storage.js');

(function () {
  'use strict';

  var Storage = self.YTFocusStorage;
  var BADGE_ALARM_NAME = 'ytfm_badge_tick';
  var mutationQueue = Promise.resolve();

  function enqueueMutation(taskFn) {
    var next = mutationQueue.then(taskFn, taskFn);
    mutationQueue = next.catch(function () {});
    return next;
  }

  function clearLastError() {
    if (chrome.runtime && chrome.runtime.lastError) {
      return chrome.runtime.lastError;
    }
    return null;
  }

  function updateBadge(session) {
    if (!chrome.action) {
      return;
    }
    if (session && session.isStudying) {
      var elapsedMs = Storage.getElapsedMs(session, Date.now());
      var mins = Storage.getMinutesSpent(elapsedMs);
      var badgeText = mins > 0 ? (mins >= 1000 ? '999+' : mins + 'm') : 'ON';
      chrome.action.setBadgeText({ text: badgeText });
      chrome.action.setBadgeBackgroundColor({ color: '#10B981' });
      if (chrome.action.setBadgeTextColor) {
        chrome.action.setBadgeTextColor({ color: '#FFFFFF' });
      }
      var goalSuffix = session.goal ? ' - Goal: ' + session.goal : '';
      chrome.action.setTitle({
        title: 'YouTube Focus Mode: ON (' + mins + 'm)' + goalSuffix
      });
    } else {
      chrome.action.setBadgeText({ text: '' });
      chrome.action.setTitle({ title: 'YouTube Focus Mode (Off)' });
    }
  }

  function syncAlarm(session) {
    if (!chrome.alarms) {
      return;
    }
    if (session && session.isStudying) {
      chrome.alarms.get(BADGE_ALARM_NAME, function (existing) {
        clearLastError();
        if (!existing) {
          chrome.alarms.create(BADGE_ALARM_NAME, { periodInMinutes: 1 });
        }
      });
    } else {
      chrome.alarms.clear(BADGE_ALARM_NAME, function () {
        clearLastError();
      });
    }
  }

  function refreshFromStorage() {
    return Storage.loadState().then(function (state) {
      updateBadge(state.session);
      syncAlarm(state.session);
      return state;
    });
  }

  function handleToggleStudy(desiredState) {
    var nowMs = Date.now();
    return Storage.loadState().then(function (state) {
      var target =
        typeof desiredState === 'boolean' ? desiredState : !state.session.isStudying;

      if (target === state.session.isStudying) {
        updateBadge(state.session);
        syncAlarm(state.session);
        return state.session;
      }

      var statsPromise = Promise.resolve(state.stats);
      var nextSession;

      if (target) {
        nextSession = Storage.startStudySession(state.session, nowMs);
      } else {
        if (state.session.isStudying && state.session.startedAtMs !== null) {
          var activeDelta = Math.max(0, nowMs - state.session.startedAtMs);
          var nextStats = Storage.recordCompletedDuration(state.stats, activeDelta, nowMs);
          statsPromise = Storage.saveStats(nextStats);
        }
        nextSession = Storage.stopStudySession(state.session, nowMs);
      }

      return Promise.all([Storage.saveSession(nextSession), statsPromise]).then(function (results) {
        var savedSession = results[0];
        updateBadge(savedSession);
        syncAlarm(savedSession);
        return savedSession;
      });
    });
  }

  function handleResetTimer(clearGoal) {
    var nowMs = Date.now();
    return Storage.loadState().then(function (state) {
      var statsPromise = Promise.resolve(state.stats);
      if (state.session.isStudying && state.session.startedAtMs !== null) {
        var activeDelta = Math.max(0, nowMs - state.session.startedAtMs);
        var nextStats = Storage.recordCompletedDuration(state.stats, activeDelta, nowMs);
        statsPromise = Storage.saveStats(nextStats);
      }
      var nextSession = Storage.resetStudySession(state.session, nowMs, {
        clearGoal: Boolean(clearGoal)
      });
      return Promise.all([Storage.saveSession(nextSession), statsPromise]).then(function (results) {
        var savedSession = results[0];
        updateBadge(savedSession);
        syncAlarm(savedSession);
        return savedSession;
      });
    });
  }

  chrome.runtime.onInstalled.addListener(function () {
    Storage.loadState().then(function (state) {
      // Ensure defaults are persisted cleanly on fresh install
      chrome.storage.local.set({
        ytfm_settings: state.settings,
        ytfm_session: state.session,
        ytfm_stats: state.stats
      }, function () {
        updateBadge(state.session);
        syncAlarm(state.session);
      });
    });
  });

  chrome.runtime.onStartup.addListener(function () {
    refreshFromStorage();
  });

  if (chrome.alarms) {
    chrome.alarms.onAlarm.addListener(function (alarm) {
      if (alarm && alarm.name === BADGE_ALARM_NAME) {
        refreshFromStorage();
      }
    });
  }

  Storage.subscribeToStateChanges(function (state) {
    updateBadge(state.session);
    syncAlarm(state.session);
  });

  chrome.runtime.onMessage.addListener(function (message, _sender, sendResponse) {
    if (!message || !message.type) {
      return false;
    }

    if (message.type === 'YTFM_TOGGLE_STUDY') {
      enqueueMutation(function () {
        return handleToggleStudy(message.enabled);
      }).then(function (session) {
        sendResponse({ ok: true, session: session });
      });
      return true;
    }

    if (message.type === 'YTFM_SET_GOAL') {
      enqueueMutation(function () {
        return Storage.saveSession({
          goal: typeof message.goal === 'string' ? message.goal : '',
          lastUpdatedAtMs: Date.now()
        });
      }).then(function (session) {
        updateBadge(session);
        sendResponse({ ok: true, session: session });
      });
      return true;
    }

    if (message.type === 'YTFM_RESET_TIMER') {
      enqueueMutation(function () {
        return handleResetTimer(message.clearGoal);
      }).then(function (session) {
        sendResponse({ ok: true, session: session });
      });
      return true;
    }

    if (message.type === 'YTFM_OPEN_OPTIONS') {
      if (chrome.runtime.openOptionsPage) {
        chrome.runtime.openOptionsPage();
      }
      sendResponse({ ok: true });
      return false;
    }

    return false;
  });

  // Initial sync when service worker wakes up
  refreshFromStorage();
})();
