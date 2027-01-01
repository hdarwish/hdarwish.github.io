#!/usr/bin/env node
/*
 * The phone menu button. On every page that has one, a tap opens the menu, the
 * next tap closes it, and choosing a link closes it.
 *
 * No dependencies. For each page it runs the menu code that page really loads,
 * from script.js and from its own inline scripts, against a small stand-in. The
 * home page and the blog list once had both, so one tap opened and closed it.
 *
 * Run: node tests/nav-menu.test.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const shared = read('script.js').split('// Scroll animations')[0];
assert.ok(shared.includes("getElementById('nav-toggle')"), 'could not find the menu code in script.js');

const SKIP = new Set(['node_modules', 'previews', 'docs', 'tests', '.git']);
const pages = (function walk(dir) {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((d) => {
    const f = path.join(dir, d.name);
    if (d.isDirectory()) return SKIP.has(d.name) ? [] : walk(f);
    return f.endsWith('.html') && /id="nav-toggle"/.test(read(f)) ? [f] : [];
  });
})('');

function el() {
  const classes = new Set(), handlers = [], attrs = {};
  return {
    attrs,
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
      toggle(c, on = !classes.has(c)) { classes[on ? 'add' : 'delete'](c); return on; },
    },
    setAttribute: (n, v) => { attrs[n] = v; },
    addEventListener: (type, fn) => { if (type === 'click') handlers.push(fn); },
    click: () => handlers.forEach((fn) => fn({ preventDefault() {} })),
  };
}

// The menu part of an inline script: from the line that finds the button to the end of its block.
function inlineMenu(html) {
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((s) => s.includes("getElementById('nav-toggle')")).map((s) => {
    const own = s.match(/(?:const|var|let) (\w+) = document\.getElementById\('nav-toggle'\)[\s\S]*/)[0];
    return '(function () {' + own.slice(0, own.lastIndexOf('})();')) + '})();';
  });
}

function load(page) {
  const html = read(page), toggle = el(), menu = el(), link = el();
  menu.querySelectorAll = () => [link];
  const document = { getElementById: (id) => ({ 'nav-toggle': toggle, 'nav-links': menu })[id] || null, querySelectorAll: () => [], addEventListener() {} };
  const code = [/<script[^>]+src="[^"]*\bscript\.js/.test(html) ? shared : '', ...inlineMenu(html)];
  for (const c of code) vm.runInNewContext(c, { document, window: { addEventListener() {} } });
  return { toggle, link, open: () => menu.classList.contains('open') };
}

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { failures.push(name); console.log('  ✗ ' + name + '\n      ' + (e && e.message)); }
}
const every = (fn) => {
  const bad = pages.filter((f) => { try { fn(load(f), f); return false; } catch { return true; } });
  assert.deepStrictEqual(bad, [], bad.length + ' of ' + pages.length + ' pages: ' + bad.slice(0, 5).join(', '));
};

test('the home page, the blog list, the side pages and the posts have a menu button', () => {
  for (const f of ['index.html', 'blog.html', 'services/index.html', 'hire/index.html']) assert.ok(pages.includes(f), f);
  assert.ok(pages.some((f) => f.startsWith('blog' + path.sep)), 'no post');
});

test('one tap opens the menu and the next one closes it, on every page', () => every((p) => {
  p.toggle.click();
  assert.ok(p.open());
  p.toggle.click();
  assert.ok(!p.open());
}));

test('choosing a link closes the menu, on every page that uses script.js', () => every((p, f) => {
  if (!/script\.js/.test(read(f))) return;
  p.toggle.click();
  p.link.click();
  assert.ok(!p.open());
  p.toggle.click();
  assert.ok(p.open(), 'the next tap did not open it');
}));

test('the home page and the blog list say whether the menu is open', () => {
  for (const f of ['index.html', 'blog.html']) {
    assert.ok(/id="nav-toggle"[^>]*aria-expanded="false"/.test(read(f)), f + ' does not start as closed');
    const p = load(f);
    p.toggle.click();
    assert.strictEqual(p.toggle.attrs['aria-expanded'], 'true');
    p.link.click();
    assert.strictEqual(p.toggle.attrs['aria-expanded'], 'false');
  }
});

console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
