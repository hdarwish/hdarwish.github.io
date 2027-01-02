#!/usr/bin/env node
/*
 * The home page: what the floor draws, the links other pages rely on, and the
 * files the page loads. No dependencies; reads index.html as text.
 *
 * Run: node tests/home-page.test.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const page = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');
const ids = new Set([...page.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
const boxes = [...page.matchAll(/<li data-box="([^"]+)"([^>]*)>([\s\S]*?)(?=<li data-box|<\/section>)/g)].map(([, key, attrs, body]) => ({ key, attrs, body }));

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { failures.push(name); console.log('  ✗ ' + name + '\n      ' + (e && e.message)); }
}

test('every box has a label, a link, one line and a unique name', () => {
  assert.ok(boxes.length > 0);
  assert.strictEqual(new Set(boxes.map((b) => b.key)).size, boxes.length);
  for (const b of boxes) {
    assert.ok(/data-label="[^"]+"/.test(b.attrs), b.key + ' has no label');
    assert.ok(/<h4><a href="[^"#][^"]*"/.test(b.body), b.key + ' has nothing to open');
    assert.ok(/<p><b>[^<]+<\/b>/.test(b.body), b.key + ' has no line to say');
  }
});

test('the page says how many boxes there are', () => {
  const words = { 11: 'Eleven', 12: 'Twelve', 13: 'Thirteen', 14: 'Fourteen', 15: 'Fifteen' };
  assert.ok(page.includes(words[boxes.length] + ' of them, on one floor'), boxes.length + ' boxes');
});

test('an area holds at most four boxes', () => {
  for (const area of page.split('data-plate=').slice(1)) assert.ok(area.split('</section>')[0].split('data-box=').length <= 5, area.slice(0, 12));
});

test('every tie names a box that exists and says why', () => {
  const keys = boxes.map((b) => b.key);
  for (const b of boxes) {
    const tie = b.attrs.match(/data-with="([^"]+)"/);
    if (!tie) continue;
    assert.ok(keys.includes(tie[1]) && tie[1] !== b.key, b.key + ' is tied to ' + tie[1]);
    assert.ok(/data-why="[^"]+"/.test(b.attrs), b.key + ' does not say why');
  }
});

test('the sections that other pages, posts and the menu link to exist', () => {
  const inside = [...page.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
  for (const id of ['about', 'experience', 'projects', 'skills', 'consulting', 'contact', 'journey', ...inside]) assert.ok(ids.has(id), '#' + id);
});

test('the files the page loads and the pages it links to exist', () => {
  const tracked = new Set(execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8', maxBuffer: 1e8 }).split('\n'));
  const local = [...html.matchAll(/(?:src|href|poster)="([^"]+)"/g)].map((m) => m[1].split(/[?#]/)[0])
    .filter((u) => u && !/^(?:[a-z]+:|\/|blog\/\d)/.test(u));
  assert.ok(local.includes('home/floor.js') && local.includes('blog.html'));
  for (const f of local) assert.ok(tracked.has(f), f);
});

test('the home page and the blog list take their blue from accent.css', () => {
  const blues = fs.readFileSync(path.join(root, 'accent.css'), 'utf8').match(/#[0-9a-f]{6}/gi);
  assert.strictEqual(blues.length, 2);
  for (const file of ['index.html', 'blog.html', 'v2.css']) {
    const text = fs.readFileSync(path.join(root, file), 'utf8').toLowerCase();
    for (const blue of blues) assert.ok(!text.includes(blue.toLowerCase()), file + ' repeats ' + blue);
    if (file.endsWith('.html')) assert.ok(text.includes('href="accent.css"'), file + ' does not load accent.css');
  }
});

test('the toy says what its code does', () => {
  const code = fs.readFileSync(path.join(root, 'home/switch.js'), 'utf8');
  const number = (name) => code.match(new RegExp(name + ' = (\\d+)'))[1];
  assert.ok(page.includes(`Send ${number('CROWD')} customers at once`));
  assert.ok(page.includes(`of the last ${number('WINDOW')} customers got an answer`));
  assert.ok(code.includes(page.match(/<b>My part, the production layer: on\.<\/b> ([^<]+)</)[1]), 'the first words differ from the ones home/switch.js writes');
});

test('search engines may list the page', () => assert.ok(!/noindex/.test(html)));

test('home/videos.json has enough to fill the page', () => {
  const tube = JSON.parse(fs.readFileSync(path.join(root, 'home/videos.json'), 'utf8'));
  for (const kind of ['video', 'short']) {
    const slots = page.split('data-' + kind + '="').length - 1;
    assert.ok(slots > 0 && tube.filter((v) => v.kind === kind).length >= slots, kind);
  }
  for (const v of tube) assert.ok(/^[\w-]{11}$/.test(v.id) && /^\d{4}-\d\d-\d\d$/.test(v.date) && v.title, JSON.stringify(v));
});

console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
