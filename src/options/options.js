(function () {
  'use strict';

  var Storage = window.YTFocusStorage;

  var saveBadge = document.getElementById('save-badge');
  var statusBanner = document.getElementById('status-banner');
  var studyStateTitle = document.getElementById('study-state-title');
  var studyStatePill = document.getElementById('study-state-pill');
  var optStudyMode = document.getElementById('opt-study-mode');
  var settingInputs = document.querySelectorAll('input[data-setting]');
  var resetDefaultsBtn = document.getElementById('reset-defaults');
  var weeklyChart = document.getElementById('weekly-chart');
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

  function renderWeeklyChart(dailyPoints) {
    if (!weeklyChart) {
      return;
    }
    var w = 620;
    var h = 112;
    var padX = 28;
    var padTop = 26;
    var padBottom = 22;
    var plotH = h - padTop - padBottom;
    var maxMins = 10;
    for (var i = 0; i < dailyPoints.length; i++) {
      if (dailyPoints[i].mins > maxMins) {
        maxMins = dailyPoints[i].mins;
      }
    }

    var coords = [];
    var stepX = dailyPoints.length > 1 ? (w - padX * 2) / (dailyPoints.length - 1) : 0;
    var peakIdx = 0;
    for (var j = 0; j < dailyPoints.length; j++) {
      var x = padX + j * stepX;
      var ratio = maxMins > 0 ? dailyPoints[j].mins / maxMins : 0;
      var y = padTop + plotH * (1 - ratio);
      coords.push({ x: x, y: y, mins: dailyPoints[j].mins, label: dailyPoints[j].label });
      if (dailyPoints[j].mins >= dailyPoints[peakIdx].mins) {
        peakIdx = j;
      }
    }

    function buildSmoothPath(pts) {
      if (pts.length === 0) return '';
      var d = 'M ' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1);
      for (var k = 0; k < pts.length - 1; k++) {
        var p0 = pts[k];
        var p1 = pts[k + 1];
        var cx = (p0.x + p1.x) / 2;
        d +=
          ' C ' +
          cx.toFixed(1) +
          ' ' +
          p0.y.toFixed(1) +
          ', ' +
          cx.toFixed(1) +
          ' ' +
          p1.y.toFixed(1) +
          ', ' +
          p1.x.toFixed(1) +
          ' ' +
          p1.y.toFixed(1);
      }
      return d;
    }

    var linePath = buildSmoothPath(coords);
    var baselineY = padTop + plotH;
    var areaPath =
      linePath +
      ' L ' +
      coords[coords.length - 1].x.toFixed(1) +
      ' ' +
      baselineY.toFixed(1) +
      ' L ' +
      coords[0].x.toFixed(1) +
      ' ' +
      baselineY.toFixed(1) +
      ' Z';

    var gridLines = '';
    for (var g = 0; g < 3; g++) {
      var gy = padTop + (plotH / 2) * g;
      gridLines +=
        '<line x1="' +
        padX +
        '" y1="' +
        gy.toFixed(1) +
        '" x2="' +
        (w - padX) +
        '" y2="' +
        gy.toFixed(1) +
        '" stroke="#E8EDF4" stroke-width="1" />';
    }

    var dotsAndLabels = '';
    for (var m = 0; m < coords.length; m++) {
      var pt = coords[m];
      var isPeak = m === peakIdx && pt.mins > 0;
      dotsAndLabels +=
        '<circle cx="' +
        pt.x.toFixed(1) +
        '" cy="' +
        pt.y.toFixed(1) +
        '" r="' +
        (isPeak ? '5' : '3.5') +
        '" fill="' +
        (isPeak ? '#5D6F95' : '#FFFFFF') +
        '" stroke="#5D6F95" stroke-width="2" />';
      dotsAndLabels +=
        '<text x="' +
        pt.x.toFixed(1) +
        '" y="' +
        (h - 3) +
        '" text-anchor="middle" font-size="10.5" font-weight="600" fill="#94A3B8">' +
        pt.label +
        '</text>';
    }

    var peak = coords[peakIdx];
    var peakLabel = peak.label + ' • ' + (peak.mins >= 60 ? Math.floor(peak.mins / 60) + 'h ' + (peak.mins % 60) + 'm' : peak.mins + 'm');
    var pillW = Math.max(70, peakLabel.length * 6.5 + 16);
    var pillX = Math.max(4, Math.min(w - pillW - 4, peak.x - pillW / 2));
    var pillY = Math.max(0, peak.y - 26);

    var tooltipSvg =
      '<g>' +
      '<rect x="' +
      pillX.toFixed(1) +
      '" y="' +
      pillY.toFixed(1) +
      '" width="' +
      pillW.toFixed(1) +
      '" height="19" rx="6" fill="#1E242B" />' +
      '<text x="' +
      (pillX + pillW / 2).toFixed(1) +
      '" y="' +
      (pillY + 13).toFixed(1) +
      '" text-anchor="middle" font-size="10" font-weight="700" fill="#FFFFFF">' +
      peakLabel +
      '</text>' +
      '</g>';

    weeklyChart.innerHTML =
      '<svg class="chart-svg" viewBox="0 0 ' +
      w +
      ' ' +
      h +
      '">' +
      '<defs>' +
      '<linearGradient id="ytfmChartFill" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#5D6F95" stop-opacity="0.22" />' +
      '<stop offset="100%" stop-color="#5D6F95" stop-opacity="0.01" />' +
      '</linearGradient>' +
      '</defs>' +
      gridLines +
      '<path d="' +
      areaPath +
      '" fill="url(#ytfmChartFill)" />' +
      '<path d="' +
      linePath +
      '" fill="none" stroke="#5D6F95" stroke-width="2.5" stroke-linecap="round" />' +
      dotsAndLabels +
      tooltipSvg +
      '</svg>';
  }

  function renderStats(state) {
    var nowMs = Date.now();
    var activeDelta =
      state.session.isStudying && state.session.startedAtMs !== null
        ? Math.max(0, nowMs - state.session.startedAtMs)
        : 0;

    var todayKey = Storage.getLocalDateKey(nowMs);
    var todayMs = (Number(state.stats.dailyStudyMs[todayKey]) || 0) + activeDelta;

    var dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var dailyPoints = [];
    var weekMs = activeDelta;
    for (var offset = 6; offset >= 0; offset--) {
      var dayMs = nowMs - offset * 24 * 60 * 60 * 1000;
      var k = Storage.getLocalDateKey(dayMs);
      var rawMs = Number(state.stats.dailyStudyMs[k]) || 0;
      var combinedMs = offset === 0 ? rawMs + activeDelta : rawMs;
      weekMs += rawMs;
      var dObj = new Date(dayMs);
      dailyPoints.push({
        label: offset === 0 ? 'Today' : dayNames[dObj.getDay()],
        mins: Storage.getMinutesSpent(combinedMs)
      });
    }

    var totalMs = (Number(state.stats.totalStudyMs) || 0) + activeDelta;

    statToday.textContent = formatMinutesLabel(todayMs);
    statWeek.textContent = formatMinutesLabel(weekMs);
    statTotal.textContent = formatMinutesLabel(totalMs);
    renderWeeklyChart(dailyPoints);
  }

  function render(state) {
    latestState = state;
    var on = Boolean(state.session.isStudying);
    optStudyMode.checked = on;
    if (on) {
      statusBanner.classList.add('active');
      studyStateTitle.textContent = 'Study Mode is currently On';
      if (studyStatePill) {
        studyStatePill.textContent = 'Enabled';
      }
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
      if (studyStatePill) {
        studyStatePill.textContent = 'Off';
      }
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
