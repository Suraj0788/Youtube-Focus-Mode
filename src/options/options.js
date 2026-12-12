(function () {
  'use strict';

  var Storage = window.YTFocusStorage;

  var saveBadge = document.getElementById('save-badge');
  var statusBanner = document.getElementById('status-banner');
  var studyStateTitle = document.getElementById('study-state-title');
  var optStudyMode = document.getElementById('opt-study-mode');
  var settingInputs = document.querySelectorAll('input[data-setting]');
  var resetDefaultsBtn = document.getElementById('reset-defaults');
  var statToday = document.getElementById('stat-today');
  var statWeek = document.getElementById('stat-week');
  var statTotal = document.getElementById('stat-total');

  var saveTimer = null;
  var latestState = null;
  var statsTick = null;

  function flashSaved() {
    saveBadge.classList.add('visible');
    if (saveTimer) {
      window.clearTimeout(saveTimer);
    }
    saveTimer = window.setTimeout(function () {
      saveBadge.classList.remove('visible');
    }, 1400);
  }

  function formatMinutesLabel(ms) {
    var mins = Storage.getMinutesSpent(ms);
    if (mins < 60) {
      return mins === 1 ? '1 min' : mins + ' mins';
    }
    var hrs = Math.floor(mins / 60);
    var rem = mins % 60;
    return hrs + 'h ' + rem + 'm';
  }

  function renderStats(state) {
    var nowMs = Date.now();
    var activeDelta =
      state.session.isStudying && state.session.startedAtMs !== null
        ? Math.max(0, nowMs - state.session.startedAtMs)
        : 0;

    var todayKey = Storage.getLocalDateKey(nowMs);
    var todayMs = (Number(state.stats.dailyStudyMs[todayKey]) || 0) + activeDelta;

    var weekMs = activeDelta;
    for (var offset = 0; offset < 7; offset++) {
      var dayMs = nowMs - offset * 24 * 60 * 60 * 1000;
      var k = Storage.getLocalDateKey(dayMs);
      weekMs += Number(state.stats.dailyStudyMs[k]) || 0;
    }

    var totalMs = (Number(state.stats.totalStudyMs) || 0) + activeDelta;

    statToday.textContent = formatMinutesLabel(todayMs);
    statWeek.textContent = formatMinutesLabel(weekMs);
    statTotal.textContent = formatMinutesLabel(totalMs);
  }

  function render(state) {
    latestState = state;
    var on = Boolean(state.session.isStudying);
    optStudyMode.checked = on;
    if (on) {
      statusBanner.classList.add('active');
      studyStateTitle.textContent = 'Study Mode is currently On';
      if (statsTick === null) {
        statsTick = window.setInterval(function () {
          if (latestState && latestState.session.isStudying) {
            renderStats(latestState);
          }
        }, 15000);
      }
    } else {
      statusBanner.classList.remove('active');
      studyStateTitle.textContent = 'Study Mode is currently Off';
      if (statsTick !== null) {
        window.clearInterval(statsTick);
        statsTick = null;
      }
    }

    for (var i = 0; i < settingInputs.length; i++) {
      var input = settingInputs[i];
      var key = input.getAttribute('data-setting');
      input.checked = Boolean(state.settings[key]);
    }

    renderStats(state);
  }

  optStudyMode.addEventListener('change', function () {
    var enabled = optStudyMode.checked;
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage(
        { type: 'YTFM_TOGGLE_STUDY', enabled: enabled },
        function (res) {
          if (chrome.runtime.lastError || !res || !res.ok) {
            Storage.saveSession(function (prev) {
              return enabled
                ? Storage.startStudySession(prev, Date.now())
                : Storage.stopStudySession(prev, Date.now());
            }).then(flashSaved);
            return;
          }
          flashSaved();
        }
      );
    } else {
      Storage.saveSession(function (prev) {
        return enabled
          ? Storage.startStudySession(prev, Date.now())
          : Storage.stopStudySession(prev, Date.now());
      }).then(flashSaved);
    }
  });

  for (var i = 0; i < settingInputs.length; i++) {
    (function (input) {
      input.addEventListener('change', function () {
        var key = input.getAttribute('data-setting');
        var patch = {};
        patch[key] = input.checked;
        Storage.saveSettings(patch).then(function () {
          flashSaved();
        });
      });
    })(settingInputs[i]);
  }

  resetDefaultsBtn.addEventListener('click', function () {
    Storage.saveSettings(Storage.DEFAULT_SETTINGS).then(function () {
      flashSaved();
    });
  });

  Storage.subscribeToStateChanges(render);
  Storage.loadState().then(render);
})();
