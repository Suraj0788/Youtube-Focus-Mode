'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Storage = require('../src/shared/storage.js');

test('timer stays accurate across service worker sleep and browser restart', () => {
  const t0 = 1_700_000_000_000;
  let session = Storage.cloneSession();
  assert.equal(session.isStudying, false);
  assert.equal(Storage.getElapsedMs(session, t0), 0);

  // Start study mode at t0
  session = Storage.startStudySession(session, t0);
  assert.equal(session.isStudying, true);
  assert.equal(session.startedAtMs, t0);

  // Simulate closing browser and reopening 25 minutes + 12 seconds later
  const tReopen = t0 + (25 * 60 + 12) * 1000;
  const elapsedAfterRestart = Storage.getElapsedMs(session, tReopen);
  assert.equal(elapsedAfterRestart, (25 * 60 + 12) * 1000);
  assert.equal(Storage.getMinutesSpent(elapsedAfterRestart), 25);
  assert.equal(Storage.formatDuration(elapsedAfterRestart), '25:12');
});

test('pausing and resuming accumulates elapsed time without double counting', () => {
  const t0 = 1_700_000_000_000;
  let session = Storage.startStudySession(Storage.DEFAULT_SESSION, t0);

  // Study for 10 minutes then toggle off
  const tStop = t0 + 10 * 60 * 1000;
  session = Storage.stopStudySession(session, tStop);
  assert.equal(session.isStudying, false);
  assert.equal(session.startedAtMs, null);
  assert.equal(session.accumulatedMs, 10 * 60 * 1000);

  // Wait 30 minutes off
  const tResume = tStop + 30 * 60 * 1000;
  assert.equal(Storage.getElapsedMs(session, tResume), 10 * 60 * 1000);

  // Resume and study 5 more minutes
  session = Storage.startStudySession(session, tResume);
  const tCheck = tResume + 5 * 60 * 1000;
  assert.equal(Storage.getElapsedMs(session, tCheck), 15 * 60 * 1000);
  assert.equal(Storage.getMinutesSpent(Storage.getElapsedMs(session, tCheck)), 15);
});

test('resetStudySession clears timer while preserving goal by default', () => {
  const t0 = 1_700_000_000_000;
  let session = Storage.startStudySession({ goal: 'Finish Calculus Ch. 3' }, t0);
  const tReset = t0 + 20 * 60 * 1000;

  session = Storage.resetStudySession(session, tReset);
  assert.equal(session.isStudying, true);
  assert.equal(session.accumulatedMs, 0);
  assert.equal(session.startedAtMs, tReset);
  assert.equal(session.goal, 'Finish Calculus Ch. 3');
  assert.equal(Storage.getElapsedMs(session, tReset + 5000), 5000);
});

test('formatDuration handles hours, minutes, and seconds', () => {
  assert.equal(Storage.formatDuration(0), '00:00');
  assert.equal(Storage.formatDuration(65_000), '01:05');
  assert.equal(Storage.formatDuration((3600 + 125) * 1000), '1:02:05');
});

test('recordCompletedDuration tracks daily and all-time study milliseconds', () => {
  const now = new Date(2026, 11, 12, 16, 0, 0).getTime();
  let stats = Storage.cloneStats();
  stats = Storage.recordCompletedDuration(stats, 12 * 60 * 1000, now);
  stats = Storage.recordCompletedDuration(stats, 8 * 60 * 1000, now);

  const key = Storage.getLocalDateKey(now);
  assert.equal(stats.totalStudyMs, 20 * 60 * 1000);
  assert.equal(stats.dailyStudyMs[key], 20 * 60 * 1000);
});
