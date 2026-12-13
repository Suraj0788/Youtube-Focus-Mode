(function () {
  'use strict';

  var Storage = window.YTFocusStorage;

  var topbar = document.getElementById('topbar');
  var headerSubtitle = document.getElementById('header-subtitle');
  var toggleCard = document.getElementById('toggle-card');
  var statusLabel = document.getElementById('status-label');
  var statusDesc = document.getElementById('status-desc');
  var studyToggle = document.getElementById('study-toggle');
  var ringProgress = document.getElementById('ring-progress');
  var goalInput = document.getElementById('goal-input');
  var goalSaveStatus = document.getElementById('goal-save-status');
  var timerDisplay = document.getElementById('timer-display');
  var minutesSpentEl = document.getElementById('minutes-spent');
  var resetTimerBtn = document.getElementById('reset-timer');
  var openSettingsBtn = document.getElementById('open-settings');
  var customizeBtn = document.getElementById('customize-btn');
  var activeRulesEl = document.getElementById('active-rules');

  var currentState = {
    settings: Storage.cloneSettings(),
    session: Storage.cloneSession()
  };

  var goalDebounce = null;
  var saveHintTimeout = null;
  var tickInterval = null;

  function showGoalSavedHint(text) {
    goalSaveStatus.textContent = text;
    if (saveHintTimeout) {
      window.clearTimeout(saveHintTimeout);
    }
    saveHintTimeout = window.setTimeout(function () {
      goalSaveStatus.textContent = '';
    }, 1500);
  }

  function renderToggle() {
    var on = Boolean(currentState.session.isStudying);
    studyToggle.checked = on;
    var ringWrap = ringProgress && ringProgress.closest('.ring-wrap');
    if (on) {
      topbar.classList.add('active');
      toggleCard.classList.add('active');
      if (ringWrap) {
        ringWrap.classList.add('active');
      }
      headerSubtitle.textContent = 'Study Mode Active';
      statusLabel.textContent = 'Focused';
      statusDesc.textContent = 'Distractions are hidden on YouTube.';
    } else {
      topbar.classList.remove('active');
      toggleCard.classList.remove('active');
      if (ringWrap) {
        ringWrap.classList.remove('active');
      }
      headerSubtitle.textContent = 'Study Mode Off';
      statusLabel.textContent = 'Off';
      statusDesc.textContent = 'Turn on when you are ready to study.';
    }
  }

  function renderTimer() {
    var elapsedMs = Storage.getElapsedMs(currentState.session, Date.now());
    var mins = Storage.getMinutesSpent(elapsedMs);
    timerDisplay.textContent = Storage.formatDuration(elapsedMs);
    minutesSpentEl.textContent = mins === 1 ? '1 min spent' : mins + ' mins spent';

    if (ringProgress) {
      var circumference = 2 * Math.PI * 50;
      var secondsInMinute = (elapsedMs / 1000) % 60;
      var fraction = elapsedMs === 0 ? 0 : (secondsInMinute === 0 ? 1 : secondsInMinute / 60);
      ringProgress.style.strokeDasharray = circumference.toFixed(2);
      ringProgress.style.strokeDashoffset = (circumference * (1 - fraction)).toFixed(2);
    }
  }

  function renderRules() {
    var s = currentState.settings;
    var items = [
      { label: 'YouTube Shorts', on: s.hideShorts, tone: 'coral' },
      { label: 'Home Feed', on: s.hideHomeFeed, tone: 'indigo' },
      { label: 'Suggested Videos', on: s.hideSuggested, tone: 'teal' },
      { label: 'End Screens', on: s.hideEndScreen, tone: 'coral' },
      { label: 'Comments', on: s.hideComments, tone: 'indigo' }
    ];

    activeRulesEl.innerHTML = '';
    for (var i = 0; i < items.length; i++) {
      var row = document.createElement('div');
      row.className = items[i].on ? 'rule-row' : 'rule-row off';

      var left = document.createElement('span');
      left.className = 'rule-left';
      var dot = document.createElement('span');
      dot.className = 'rule-dot ' + items[i].tone;
      left.appendChild(dot);
      left.appendChild(document.createTextNode(items[i].label));

      var stateText = document.createElement('span');
      stateText.className = 'rule-state';
      stateText.textContent = items[i].on ? 'Hidden' : 'Visible';

      row.appendChild(left);
      row.appendChild(stateText);
      activeRulesEl.appendChild(row);
    }
  }

  function renderAll(syncGoalInput) {
    renderToggle();
    renderTimer();
    renderRules();
    if (syncGoalInput && document.activeElement !== goalInput) {
      goalInput.value = currentState.session.goal || '';
    }
  }

  function ensureTicker() {
    if (currentState.session.isStudying && tickInterval === null) {
      tickInterval = window.setInterval(renderTimer, 1000);
    } else if (!currentState.session.isStudying && tickInterval !== null) {
      window.clearInterval(tickInterval);
      tickInterval = null;
    }
  }

  function sendBackgroundMessage(payload) {
    return new Promise(function (resolve) {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        try {
          chrome.runtime.sendMessage(payload, function (response) {
            if (chrome.runtime.lastError) {
              resolve(null);
              return;
            }
            resolve(response || null);
          });
        } catch (_err) {
          resolve(null);
        }
      } else {
        resolve(null);
      }
    });
  }

  function persistGoal(goalValue) {
    return sendBackgroundMessage({
      type: 'YTFM_SET_GOAL',
      goal: goalValue
    }).then(function (res) {
      if (res && res.session) {
        currentState.session = Storage.cloneSession(res.session);
        showGoalSavedHint('Saved');
        return;
      }
      return Storage.saveSession({
        goal: goalValue,
        lastUpdatedAtMs: Date.now()
      }).then(function (saved) {
        currentState.session = saved;
        showGoalSavedHint('Saved');
      });
    });
  }

  function flushPendingGoal() {
    if (goalDebounce) {
      window.clearTimeout(goalDebounce);
      goalDebounce = null;
      persistGoal(goalInput.value);
    }
  }

  studyToggle.addEventListener('change', function () {
    var desired = studyToggle.checked;
    sendBackgroundMessage({
      type: 'YTFM_TOGGLE_STUDY',
      enabled: desired
    }).then(function (res) {
      if (res && res.session) {
        currentState.session = Storage.cloneSession(res.session);
        renderAll(false);
        ensureTicker();
        return;
      }
      return Storage.saveSession(function (prev) {
        return desired
          ? Storage.startStudySession(prev, Date.now())
          : Storage.stopStudySession(prev, Date.now());
      }).then(function (saved) {
        currentState.session = saved;
        renderAll(false);
        ensureTicker();
      });
    });
  });

  goalInput.addEventListener('input', function () {
    var val = goalInput.value;
    goalSaveStatus.textContent = 'Saving...';
    if (goalDebounce) {
      window.clearTimeout(goalDebounce);
    }
    goalDebounce = window.setTimeout(function () {
      goalDebounce = null;
      persistGoal(val);
    }, 150);
  });

  goalInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      flushPendingGoal();
      goalInput.blur();
    }
  });

  goalInput.addEventListener('blur', flushPendingGoal);
  window.addEventListener('pagehide', flushPendingGoal);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') {
      flushPendingGoal();
    }
  });

  resetTimerBtn.addEventListener('click', function () {
    sendBackgroundMessage({
      type: 'YTFM_RESET_TIMER',
      clearGoal: false
    }).then(function (res) {
      if (res && res.session) {
        currentState.session = Storage.cloneSession(res.session);
        renderTimer();
        ensureTicker();
        return;
      }
      return Storage.saveSession(function (prev) {
        return Storage.resetStudySession(prev, Date.now(), { clearGoal: false });
      }).then(function (saved) {
        currentState.session = saved;
        renderTimer();
        ensureTicker();
      });
    });
  });

  function openOptions() {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else {
      sendBackgroundMessage({ type: 'YTFM_OPEN_OPTIONS' });
    }
  }

  openSettingsBtn.addEventListener('click', openOptions);
  customizeBtn.addEventListener('click', openOptions);

  Storage.subscribeToStateChanges(function (state) {
    currentState.settings = state.settings;
    currentState.session = state.session;
    renderAll(true);
    ensureTicker();
  });

  Storage.loadState().then(function (state) {
    currentState.settings = state.settings;
    currentState.session = state.session;
    renderAll(true);
    ensureTicker();
  });
})();
