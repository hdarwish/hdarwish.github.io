#!/usr/bin/env node
/*
 * The city cards on the home page map: choosing a city opens its card, and the
 * close button, Escape and a click outside close it.
 *
 * No dependencies. Runs the map block that ships in script.js against a small
 * stand-in for the page, then asks the styles in index.html whether the card
 * shows. The cards once broke because the script and the styles used different
 * names for "open".
 *
 * Run: node tests/journey-cards.test.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const script = fs.readFileSync(path.join(root, 'script.js'), 'utf8');
const css = html.match(/<style>([\s\S]*?)<\/style>/)[1].replace(/\/\*[\s\S]*?\*\//g, '');
const start = script.indexOf('(function() {\n    const mapWrap');
const source = script.slice(start, script.indexOf('\n})();', start) + 6);
assert.ok(start > 0, 'could not find the map block in script.js');

const CITIES = [...html.matchAll(/class="journey-card" id="journey-card-(\w+)"/g)].map((m) => m[1]);

class El {
  constructor(cls, attrs = {}, parent = null) {
    Object.assign(this, { classes: new Set(cls.split(' ')), attrs, parent, children: [], handlers: {}, style: {} });
    if (parent) parent.children.push(this);
    this.classList = {
      add: (...c) => c.forEach((x) => this.classes.add(x)),
      remove: (...c) => c.forEach((x) => this.classes.delete(x)),
    };
  }
  getAttribute(n) { return this.attrs[n] ?? null; }
  setAttribute(n, v) { this.attrs[n] = String(v); }
  removeAttribute(n) { delete this.attrs[n]; }
  get dataset() { return new Proxy({}, { set: (_, k, v) => { this.setAttribute('data-' + k, v); return true; }, get: (_, k) => this.attrs['data-' + k], deleteProperty: (_, k) => delete this.attrs['data-' + k] }); }
  addEventListener(type, fn) { (this.handlers[type] ??= []).push(fn); }
  matches(sel) {
    return sel.split(',').some((s) => {
      const parts = s.trim().match(/\.[\w-]+|\[[^\]]+\]/g) || [];
      return parts.length > 0 && parts.join('') === s.trim() && parts.every((p) => {
        if (p[0] === '.') return this.classes.has(p.slice(1));
        const [, name, value] = p.match(/^\[([\w-]+)(?:="(.*)")?\]$/);
        return value === undefined ? name in this.attrs : this.attrs[name] === value;
      });
    });
  }
  closest(sel) { for (let e = this; e; e = e.parent) if (e.matches(sel)) return e; return null; }
  contains(el) { for (let e = el; e; e = e.parent) if (e === this) return true; return false; }
  querySelectorAll(sel) { return this.children.flatMap((c) => [...(c.matches(sel) ? [c] : []), ...c.querySelectorAll(sel)]); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  scrollIntoView() {}
  focus() { page.activeElement = this; }
}

let page;
let selection = '';
function load() {
  const doc = new El('document');
  const wrap = new El('journey-map-wrap', { id: 'journey-map-wrap' }, doc);
  const svg = new El('journey-map', { id: 'journey-map' }, wrap);
  svg.viewBox = { baseVal: { x: 0, y: 0, width: 1000, height: 556 } };
  const overlay = new El('journey-card-overlay', { id: 'journey-card-overlay' }, wrap);
  const ids = { 'journey-map-wrap': wrap, 'journey-map': svg, 'journey-card-overlay': overlay };
  const city = {}, card = {}, close = {};
  for (const id of CITIES) {
    city[id] = new El('journey-city', { 'data-city': id }, svg);
    card[id] = ids['journey-card-' + id] = new El('journey-card', { 'data-city': id }, overlay);
    close[id] = new El('journey-card-close', {}, card[id]);
  }
  const outside = new El('about', {}, doc);
  let now = 0;
  let frames = [];
  page = Object.assign(doc, { activeElement: null, getElementById: (id) => ids[id] || null });
  vm.runInNewContext(source, {
    document: doc,
    window: {},
    performance: { now: () => now },
    requestAnimationFrame: (fn) => frames.push(fn),
    IntersectionObserver: class { observe() {} unobserve() {} },
    setTimeout,
    getSelection: () => selection,
  });
  const fire = (el, type, props = {}) => {
    let stopped = false;
    const e = { type, target: el, preventDefault() {}, stopPropagation() { stopped = true; }, ...props };
    for (let n = el; n && !stopped; n = n.parent) (n.handlers[type] || []).forEach((fn) => fn(e));
  };
  const run = (ms) => { for (const end = now + ms; now < end;) { now += 20; const f = frames; frames = []; f.forEach((fn) => fn(now)); } };
  return { svg, overlay, city, card, close, outside, fire, run };
}

// The last display value index.html gives an element, in any state it is in.
function display(el) {
  let value = 'block';
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const d = body.match(/(?:^|[\s;])display:\s*([\w-]+)/);
    if (d && el.matches(selector.trim())) value = d[1];
  }
  return value;
}
const shown = (p) => CITIES.filter((id) => display(p.overlay) !== 'none' && display(p.card[id]) !== 'none');
const zoomed = (p) => p.svg.viewBox.baseVal.width < 999;

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { failures.push(name); console.log('  ✗ ' + name + '\n      ' + (e && e.message)); }
}

test('the page has the four cities and no card shows at first', () => {
  assert.deepStrictEqual(CITIES, ['cairo', 'london', 'dubai', 'abudhabi']);
  assert.deepStrictEqual(shown(load()), []);
});

const OPEN = {
  'a click': (p, id) => p.fire(p.city[id], 'click'),
  Enter: (p, id) => p.fire(p.city[id], 'keydown', { key: 'Enter' }),
  Space: (p, id) => p.fire(p.city[id], 'keydown', { key: ' ' }),
};
for (const [how, open] of Object.entries(OPEN)) {
  test(how + ' on a city zooms in and opens its card only', () => {
    for (const id of CITIES) {
      const p = load();
      open(p, id);
      p.run(600);
      assert.deepStrictEqual(shown(p), [id]);
      assert.ok(zoomed(p), id + ' did not zoom in');
    }
  });
}

const CLOSE = {
  'the close button': (p, id) => p.fire(p.close[id], 'click'),
  Escape: (p) => p.fire(page, 'keydown', { key: 'Escape' }),
  'a click on the map': (p) => p.fire(p.svg, 'click'),
  'a click elsewhere on the page': (p) => p.fire(p.outside, 'click'),
};
for (const [how, close] of Object.entries(CLOSE)) {
  test(how + ' closes the card and zooms out, also mid-zoom', () => {
    for (const wait of [600, 40]) {
      const p = load();
      OPEN['a click'](p, 'london');
      p.run(wait);
      assert.deepStrictEqual(shown(p), ['london']);
      close(p, 'london');
      p.run(1000);
      assert.deepStrictEqual(shown(p), []);
      assert.ok(!zoomed(p), 'the map stayed zoomed in');
    }
  });
}

test('a click inside the card keeps it open', () => {
  const p = load();
  OPEN['a click'](p, 'dubai');
  p.fire(p.card.dubai, 'click');
  assert.deepStrictEqual(shown(p), ['dubai']);
});

test('a double-click opens the card, wherever its second click lands', () => {
  for (const second of ['city', 'map']) {
    const p = load();
    p.fire(p.city.cairo, 'click', { detail: 1 });
    p.fire(second === 'city' ? p.city.cairo : p.svg, 'click', { detail: 2 });
    assert.deepStrictEqual(shown(p), ['cairo'], 'second click on the ' + second);
  }
});

test('dragging a selection out of the card keeps it open, and the next click outside closes it', () => {
  for (const next of ['svg', 'outside']) {
    const p = load();
    OPEN['a click'](p, 'cairo');
    p.fire(p.card.cairo, 'pointerdown');
    p.fire(p.svg, 'click', { detail: 1 });
    assert.deepStrictEqual(shown(p), ['cairo']);
    p.fire(p[next], 'pointerdown');
    p.fire(p[next], 'click', { detail: 1 });
    assert.deepStrictEqual(shown(p), []);
  }
});

test('a click outside closes the card while text is selected', () => {
  const p = load();
  OPEN['a click'](p, 'london');
  selection = 'London';
  p.fire(p.svg, 'pointerdown');
  p.fire(p.svg, 'click', { detail: 1 });
  selection = '';
  assert.deepStrictEqual(shown(p), []);
});

test("no city's press area reaches the dot of another city", () => {
  const circle = (id, cls) => {
    const group = html.slice(html.indexOf(`class="journey-city`, html.indexOf(`data-city="${id}" tabindex`) - 60)).split('</g>')[0];
    const m = group.match(new RegExp(`class="${cls}" cx="([\\d.]+)" cy="([\\d.]+)" r="([\\d.]+)"`));
    assert.ok(m, id + ' has no ' + cls);
    return m.slice(1).map(Number);
  };
  for (const a of CITIES) for (const b of CITIES) {
    if (CITIES.indexOf(a) <= CITIES.indexOf(b)) continue; // a is drawn over b
    const [x, y, reach] = circle(a, 'journey-hit'), [u, v, r] = circle(b, 'journey-dot');
    assert.ok(Math.hypot(x - u, y - v) >= reach + r + 0.5, `${a} covers part of ${b}`);
  }
});

test('choosing another city swaps the card', () => {
  const p = load();
  OPEN['a click'](p, 'dubai');
  OPEN['a click'](p, 'cairo');
  assert.deepStrictEqual(shown(p), ['cairo']);
});

test('the keyboard moves into the card and back to its city', () => {
  const p = load();
  OPEN.Enter(p, 'cairo');
  assert.ok(page.activeElement === p.close.cairo, 'focus did not move to the close button');
  CLOSE.Escape(p);
  assert.ok(page.activeElement === p.city.cairo, 'focus did not return to the city');
});

console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
