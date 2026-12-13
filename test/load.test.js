'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { loadReviews, redact } = require('../src/load');
const { summarize } = require('../src/stats');
const { renderReport } = require('../src/report');

const sample = fs.readFileSync(path.join(__dirname, '..', 'examples', 'reviews.csv'), 'utf8');

test('reads the sample file and never carries reviewer names', () => {
  const { reviews, skipped } = loadReviews(sample);
  assert.strictEqual(reviews.length, 12);
  assert.strictEqual(skipped, 0);
  assert.ok(!JSON.stringify(reviews).includes('Sample Person'));
});

test('matches other header spellings and --map overrides', () => {
  const csv = 'Stars,Review Content,Product Name\n4,Good,Mug\n';
  assert.strictEqual(loadReviews(csv).reviews[0].product, 'Mug');
  const odd = 'note,words\n2,Bad\n';
  assert.throws(() => loadReviews(odd), /No rating column/);
  assert.strictEqual(loadReviews(odd, { rating: 'note', body: 'words' }).reviews[0].rating, 2);
  assert.throws(() => loadReviews(odd, { rating: 'missing' }), /No column named/);
});

test('skips rows without a usable rating', () => {
  const { reviews, skipped } = loadReviews('rating,body\n,empty\n9,high\n5,ok\n');
  assert.strictEqual(reviews.length, 1);
  assert.strictEqual(skipped, 2);
});

test('redacts contact details and order numbers', () => {
  const text = redact('Mail me at a.b@example.com or +1 (555) 010-2030, order #10452, see https://example.com/x');
  assert.strictEqual(text, 'Mail me at [email] or [number], order [order], see [link]');
  assert.strictEqual(redact('I am 5 foot 11 and bought 2 in size 42'), 'I am 5 foot 11 and bought 2 in size 42');
});

test('ranks products by unhappy reviews and counts unanswered ones', () => {
  const summary = summarize(loadReviews(sample).reviews);
  assert.deepStrictEqual(summary.products.map((p) => p.product), ['ceramic-mug', 'desk-lamp', 'canvas-tote']);
  assert.strictEqual(summary.low, 5);
  assert.strictEqual(summary.unanswered, 4);
});

test('reports no reply figures when the export has no reply column', () => {
  const summary = summarize(loadReviews('rating,body\n1,bad\n').reviews);
  assert.strictEqual(summary.unanswered, null);
  assert.ok(!renderReport(summary).includes('with no reply'));
});

test('review text cannot inject links or HTML into the report', () => {
  const csv = 'rating,body,product\n1,"[click](x) <img src=y> a|b",p\n';
  const report = renderReport(summarize(loadReviews(csv).reviews));
  assert.ok(report.includes('\\[click\\](x)'));
  assert.ok(!report.includes('<img'));
});
