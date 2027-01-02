#!/usr/bin/env node
/*
 * The switch on the home page: what it says about a crowd must be what
 * happened to that crowd. Runs home/switch.js without a browser, on its own
 * clock and with fixed random numbers.
 *
 * Run: node tests/home-switch.test.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const code = fs.readFileSync(path.join(__dirname, '..', 'home/switch.js'), 'utf8');

function open({ calm = false } = {}) {
  let seed = 7, frame;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const nodes = {};
  const node = () => {
    const on = {};
    return {
      dataset: {}, style: { setProperty() {} }, classList: { add() {}, toggle() {} }, clientWidth: 900, clientHeight: 120, textContent: '',
      setAttribute() {}, getContext: () => new Proxy({}, { get: () => () => {} }),
      toggleAttribute(name) { const key = name.slice(5); if (key in this.dataset) delete this.dataset[key]; else this.dataset[key] = ''; },
      replaceChildren(...parts) { this.textContent = parts.map((p) => p.textContent ?? p).join(''); },
      addEventListener(type, fn) { on[type] = fn; }, press() { on.click(); },
    };
  };
  const $ = (name) => (nodes[name] ??= node());
  class Observer { observe() {} }
  vm.runInNewContext(code, {
    home: { $, calm: { matches: calm }, scene: (section, fn) => { frame = fn; return () => {}; } },
    devicePixelRatio: 1, Math: Object.assign(Object.create(Math), { random }), document: { createElement: node }, addEventListener() {},
    ResizeObserver: Observer, IntersectionObserver: Observer, getComputedStyle: () => ({ getPropertyValue: () => '' }),
  });
  return {
    press: (name) => $('#' + name).press(),
    wait: (ms) => { for (let t = 0; t < ms; t += 16) frame(16); },
    said: () => $('#gist').textContent,
    rate: () => Number($('#rate').textContent),
  };
}

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { failures.push(name); console.log('  ✗ ' + name + '\n      ' + (e && e.message)); }
}
const counts = (text) => text.match(/^My part, the production layer: off\. ([\d,]+) customers came at once\. ([\d,]+) got an answer, ([\d,]+) were lost\.$/).slice(1).map((n) => Number(n.replace(',', '')));

test('with the switch on, a whole crowd waits and is answered', () => {
  const page = open();
  page.press('layer'); page.press('crowd');
  assert.match(page.said(), /500 customers came at once\. They are waiting in line\./);
  page.wait(12000);
  assert.match(page.said(), /all of them got an answer/);
  assert.strictEqual(page.rate(), 100);
});

test('two presses in a row are one crowd of 1,000', () => {
  const page = open();
  page.press('crowd'); page.press('crowd'); page.wait(3000);
  const [sent, answered, lost] = counts(page.said());
  assert.strictEqual(sent, 1000);
  assert.strictEqual(answered + lost, 1000);
});

for (const between of [['outage'], ['outage', 'outage'], ['layer', 'layer']]) {
  test(`a crowd sent after ${between.join(' and ')} is counted on its own`, () => {
    const page = open();
    page.press('layer'); page.press('crowd'); page.wait(500);
    between.forEach(page.press);
    page.press('crowd');
    // The line still holds most of the first crowd, so the second cannot be done yet.
    page.wait(between[0] === 'outage' ? 3000 : 1000);
    assert.match(page.said(), /waiting in line/);
    page.wait(20000);
    assert.match(page.said(), /500 customers came at once\. They waited in line, and all of them got an answer/);
  });
}

test('with the AI broken and the switch off, nobody of the next crowd is answered', () => {
  for (let ms = 100; ms <= 1000; ms += 50) {
    const page = open();
    page.press('crowd'); page.wait(ms); page.press('outage'); page.wait(300); page.press('crowd'); page.wait(3000);
    assert.deepStrictEqual(counts(page.said()), [500, 0, 500], ms + ' ms');
  }
});

test('turning the switch off says what happened to the line', () => {
  const page = open();
  page.press('layer'); page.press('crowd'); page.wait(500); page.press('layer');
  assert.match(page.said(), /^My part, the production layer: off\. \d+ customers in line were lost\./);
});

test('without motion, the number shows the crowd the text talks about', () => {
  const page = open({ calm: true });
  page.press('layer');
  for (let i = 0; i < 60; i++) {
    page.press('crowd');
    assert.ok(page.rate() < 50, page.rate() + ' next to: ' + page.said());
  }
});

test('with the switch off, only slow or failed questions are lost', () => {
  const page = open();
  page.press('layer'); page.press('layer');
  let sum = 0;
  for (let i = 0; i < 80; i++) { page.wait(5000); sum += page.rate(); }
  // 12% fail and 12% of the rest are too slow.
  assert.ok(Math.abs(sum / 80 - 77.4) < 1.5, (sum / 80).toFixed(1));
});

console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
