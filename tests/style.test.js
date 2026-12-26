'use strict';
// Wrider family standing style (Fred, 2026-12-26).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('popup wordmark uses the Clip Wrider white + Wrider Scanner red style', () => {
  assert.ok(read('popup.html').includes('<strong class="brand">QR <span>Wrider</span></strong>'));
  const css = read('popup.css');
  assert.ok(css.includes('header strong.brand { font-family: system-ui, sans-serif; font-size: 19px; font-weight: 700; letter-spacing: .3px; color: #f5f5f5; }'));
  assert.ok(css.includes('header strong.brand span { color: #ff3131; }'));
});

test('primary button uses the muted crimson with white text', () => {
  const css = read('popup.css');
  const block = css.slice(css.indexOf('button.primary {'), css.indexOf('}', css.indexOf('button.primary {')));
  assert.ok(block.includes('background: #9e1b22') && block.includes('color: #f5f5f5') && block.includes('border-color: #c2353b'), block);
  assert.ok(css.includes('button.primary:hover { background: #b8252d; border-color: #c2353b; }'));
  assert.ok(css.includes('button.primary:active { background: #87161c; border-color: #c2353b; }'));
  assert.ok(!css.includes('#ff4d4d'), 'old bright hover removed');
  assert.ok(css.includes('--accent: #ff3131'), 'Wrider Scanner red accent kept for scanner and focus');
  assert.ok(!/text-shadow\s*:\s*(?!none)/i.test(css), 'no text-shadow');
});
