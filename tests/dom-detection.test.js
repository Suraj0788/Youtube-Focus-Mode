'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Selectors = require('../src/shared/selectors.js');

function createMockElement(tagName, attrs = {}, children = [], textContent = '') {
  const el = {
    tagName: tagName.toUpperCase(),
    attrs: Object.assign({}, attrs),
    children: [],
    parentNode: null,
    textContent,
    hasAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attrs, name);
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attrs, name)
        ? this.attrs[name]
        : null;
    },
    matches(selector) {
      return selector.split(',').some((part) => matchesSingleSelector(this, part.trim()));
    },
    closest(selector) {
      let cur = this;
      while (cur) {
        if (cur.matches(selector)) {
          return cur;
        }
        cur = cur.parentNode;
      }
      return null;
    },
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    },
    querySelectorAll(selector) {
      const results = [];
      const parts = selector.split(',').map((s) => s.trim());
      function walk(node) {
        for (const child of node.children) {
          if (parts.some((part) => matchesSingleSelector(child, part))) {
            results.push(child);
          }
          walk(child);
        }
      }
      walk(this);
      return results;
    }
  };

  for (const child of children) {
    child.parentNode = el;
    el.children.push(child);
  }
  return el;
}

function matchesSingleSelector(el, sel) {
  if (!sel) return false;
  if (sel === '#title') return el.getAttribute('id') === 'title';
  if (sel === '#description') return el.getAttribute('id') === 'description';
  if (sel === '#description-inner') return el.getAttribute('id') === 'description-inner';
  if (sel === 'h2') return el.tagName === 'H2';
  if (sel === '[role="heading"]') return el.getAttribute('role') === 'heading';
  if (sel === '[role="tab"]') return el.getAttribute('role') === 'tab';
  if (sel === 'yt-tab-shape[tab-title="Shorts"]') {
    return el.tagName === 'YT-TAB-SHAPE' && el.getAttribute('tab-title') === 'Shorts';
  }
  if (sel === 'ytd-rich-shelf-renderer[is-shorts]') {
    return el.tagName === 'YTD-RICH-SHELF-RENDERER' && el.hasAttribute('is-shorts');
  }
  if (sel === 'a[href="/shorts"]') {
    return el.tagName === 'A' && el.getAttribute('href') === '/shorts';
  }
  if (sel === 'a[title="Shorts"]') {
    return el.tagName === 'A' && el.getAttribute('title') === 'Shorts';
  }
  if (sel === 'a[href^="/shorts/"]') {
    const href = el.getAttribute('href') || '';
    return el.tagName === 'A' && href.startsWith('/shorts/');
  }
  if (sel === 'a[href*="/shorts/"]') {
    const href = el.getAttribute('href') || '';
    return el.tagName === 'A' && href.includes('/shorts/');
  }
  if (sel === 'a[href^="/watch"]') {
    const href = el.getAttribute('href') || '';
    return el.tagName === 'A' && href.startsWith('/watch');
  }
  if (sel === 'a[href*="/watch?"]') {
    const href = el.getAttribute('href') || '';
    return el.tagName === 'A' && href.includes('/watch?');
  }
  return el.tagName === sel.toUpperCase();
}

test('classifyYouTubePage classifies YouTube SPA routes correctly', () => {
  assert.equal(Selectors.classifyYouTubePage('https://www.youtube.com/'), 'home');
  assert.equal(Selectors.classifyYouTubePage('https://www.youtube.com/watch?v=abc123'), 'watch');
  assert.equal(Selectors.classifyYouTubePage('https://www.youtube.com/live/xyz987'), 'watch');
  assert.equal(Selectors.classifyYouTubePage('https://www.youtube.com/shorts/abc123'), 'shorts');
  assert.equal(Selectors.classifyYouTubePage('https://m.youtube.com/shorts'), 'shorts');
  assert.equal(Selectors.classifyYouTubePage('https://www.youtube.com/results?search_query=physics'), 'search');
  assert.equal(Selectors.classifyYouTubePage('https://www.youtube.com/@MITOpenCourseWare'), 'other');
});

test('isShortsHref matches relative and absolute Shorts links only', () => {
  assert.equal(Selectors.isShortsHref('/shorts'), true);
  assert.equal(Selectors.isShortsHref('/shorts/abc123'), true);
  assert.equal(Selectors.isShortsHref('https://www.youtube.com/shorts/abc123?feature=share'), true);
  assert.equal(Selectors.isShortsHref('/watch?v=abc123'), false);
  assert.equal(Selectors.isShortsHref('https://www.youtube.com/watch?v=abc123'), false);
});

test('isShortsDedicatedShelf detects Shorts shelves without hiding mixed video sections', () => {
  const shortsShelfByHeader = createMockElement('grid-shelf-view-model', {}, [
    createMockElement('h2', {}, [], 'Shorts'),
    createMockElement('a', { href: '/shorts/111' }, [], 'Short 1')
  ]);
  assert.equal(Selectors.isShortsDedicatedShelf(shortsShelfByHeader), true);

  const mixedSearchShelf = createMockElement('ytd-shelf-renderer', {}, [
    createMockElement('h2', {}, [], 'Latest Physics Lectures'),
    createMockElement('a', { href: '/watch?v=lec1' }, [], 'Lecture 1'),
    createMockElement('a', { href: '/shorts/222' }, [], 'Short Clip')
  ]);
  assert.equal(Selectors.isShortsDedicatedShelf(mixedSearchShelf), false);
});

test('collectShortsTargets finds shelves, individual cards, nav entries, and tabs', () => {
  const shortsCard = createMockElement('ytd-video-renderer', {}, [
    createMockElement('a', { href: '/shorts/s1' }, [], 'Quick Tip')
  ]);
  const regularCard = createMockElement('ytd-video-renderer', {}, [
    createMockElement('a', { href: '/watch?v=lec1' }, [], 'Full Lecture')
  ]);
  const shortsSection = createMockElement('ytd-rich-section-renderer', {}, [
    createMockElement('ytd-rich-shelf-renderer', { 'is-shorts': '' }, [
      createMockElement('a', { href: '/shorts/s2' }, [], 'Short 2')
    ])
  ]);
  const navEntry = createMockElement('ytd-guide-entry-renderer', {}, [
    createMockElement('a', { href: '/shorts', title: 'Shorts' }, [], 'Shorts')
  ]);
  const channelTab = createMockElement('yt-tab-shape', { 'tab-title': 'Shorts' }, [], 'Shorts');

  const root = createMockElement('div', {}, [
    shortsCard,
    regularCard,
    shortsSection,
    navEntry,
    channelTab
  ]);

  const targets = Selectors.collectShortsTargets(root);
  assert.equal(targets.includes(shortsCard), true);
  assert.equal(targets.includes(shortsSection), true);
  assert.equal(targets.includes(navEntry), true);
  assert.equal(targets.includes(channelTab), true);
  assert.equal(targets.includes(regularCard), false);
});

test('collectShortsTargets ignores inline shorts links inside descriptions or comments', () => {
  const descLink = createMockElement('a', { href: '/shorts/ref1' }, [], 'Reference clip');
  const description = createMockElement('div', { id: 'description' }, [descLink]);
  const commentLink = createMockElement('a', { href: '/shorts/ref2' }, [], 'Comment link');
  const comment = createMockElement('ytd-comment-view-model', {}, [commentLink]);

  const root = createMockElement('div', {}, [description, comment]);
  const targets = Selectors.collectShortsTargets(root);
  assert.equal(targets.length, 0);
});
