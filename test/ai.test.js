'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Anthropic = require('@anthropic-ai/sdk').default;
const { buildRequest, parseJsonResponse, verifyThemes, findThemes } = require('../src/ai');
const { run } = require('../src/cli');

const reviews = [
  { rating: 2, title: 'Too small', body: 'It is much smaller than it looks.', time: 2 },
  { rating: 1, title: '', body: 'The handle was broken when it arrived.', time: 1 },
];

const answer = {
  themes: [
    {
      theme: 'Size is not what people expect',
      kind: 'product_page',
      quotes: [
        { review: 1, quote: 'much smaller than it looks' },
        { review: 2, quote: 'way too tiny' },
        { review: 9, quote: 'much smaller' },
      ],
      fix: 'Show the capacity and a photo in a hand.',
    },
    { theme: 'Invented', kind: 'other', quotes: [{ review: 1, quote: 'caught fire' }], fix: 'None.' },
  ],
};

const message = (body) => ({
  id: 'msg_test',
  type: 'message',
  role: 'assistant',
  model: 'claude-opus-5-5',
  stop_reason: 'end_turn',
  stop_sequence: null,
  content: [{ type: 'text', text: JSON.stringify(body) }],
  usage: { input_tokens: 1, output_tokens: 1 },
});

// A real SDK client with a canned HTTP layer, so the request on the wire is what gets checked.
function fakeClient(body, sent = []) {
  return new Anthropic({
    apiKey: 'test-key',
    maxRetries: 0,
    fetch: async (url, init) => {
      sent.push({ url: String(url), headers: new Headers(init.headers), body: JSON.parse(init.body) });
      return new Response(JSON.stringify(message(body)), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
}

test('the real SDK sends structured output and the refusal fallback', async () => {
  const sent = [];
  const found = await findThemes(fakeClient(answer, sent), 'mug', reviews);
  assert.strictEqual(sent.length, 1);
  assert.ok(sent[0].url.includes('/v1/messages'));
  assert.ok(sent[0].headers.get('anthropic-beta').includes('server-side-fallback-2026-07-01'));
  assert.strictEqual(sent[0].body.fallbacks, 'default');
  assert.strictEqual(sent[0].body.model, 'claude-opus-5-5');
  assert.strictEqual(sent[0].body.output_config.format.type, 'json_schema');
  assert.strictEqual(found.themes.length, 1);
});

test('other models get no fallback', () => {
  const request = buildRequest('mug', reviews, { model: 'claude-haiku-5-5' });
  assert.strictEqual(request.fallbacks, undefined);
  assert.strictEqual(request.betas, undefined);
});

test('quotes that are not in the review are removed, with themes left unsupported', () => {
  const { themes, dropped } = verifyThemes(answer.themes, reviews);
  assert.strictEqual(themes.length, 1);
  assert.strictEqual(themes[0].reviews, 1);
  assert.deepStrictEqual(themes[0].quotes, ['much smaller than it looks']);
  assert.strictEqual(dropped, 3);
});

test('refusals and cut-off answers raise readable errors', () => {
  assert.throws(() => parseJsonResponse({ stop_reason: 'refusal', stop_details: { category: 'cyber' } }), /declined.*cyber/);
  assert.throws(() => parseJsonResponse({ stop_reason: 'max_tokens' }), /cut off/);
  assert.throws(() => parseJsonResponse({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'no' }] }), /not valid JSON/);
});

test('end to end: offline run and --ai run write a report', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sari-'));
  const csv = path.join(__dirname, '..', 'examples', 'reviews.csv');
  const out = path.join(dir, 'r.md');
  assert.strictEqual(await run([csv, '--out', out], { log() {} }), 0);
  assert.ok(fs.readFileSync(out, 'utf8').includes('| ceramic-mug | 6 |'));

  const sent = [];
  const body = {
    themes: [{
      theme: 'Size',
      kind: 'product_page',
      quotes: [{ review: 2, quote: 'much smaller than it looks' }],
      fix: 'State the capacity.',
    }],
  };
  const code = await run([csv, '--ai', '--out', out], { log() {}, createClient: () => fakeClient(body, sent) });
  assert.strictEqual(code, 0);
  assert.strictEqual(sent.length, 2);
  assert.ok(!JSON.stringify(sent.map((s) => s.body)).includes('Sample Person'));
  assert.ok(fs.readFileSync(out, 'utf8').includes('**Suggested fix:** State the capacity.'));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('refuses to overwrite the review file', async () => {
  await assert.rejects(run(['reviews.csv', '--out', 'reviews.csv'], { log() {} }), /overwrite/);
});
