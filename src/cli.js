'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { loadReviews } = require('./load');
const { summarize } = require('./stats');
const { renderReport } = require('./report');
const { DEFAULT_MODEL, selectReviews, findThemes } = require('./ai');

const FIELDS = ['rating', 'body', 'title', 'product', 'date', 'reply'];

const HELP = `sari - find what your product reviews are complaining about

Usage:
  sari <reviews.csv> [options]

Options:
  --out <file>          Report to write (default review-insights.md)
  --top <n>             Products to show (default 20)
  --map <field=column>  Name a column: ${FIELDS.join(', ')} (repeatable)
  --ai                  Ask Claude to group the complaints into themes
  --max-products <n>    Most products to send to Claude (default 10)
  --max-reviews <n>     Most reviews per product to send (default 60)
  --min-unhappy <n>     Skip products with fewer reviews of 3 stars or less (default 3)
  --model <id>          Claude model (default ${DEFAULT_MODEL})
  --no-fallback         Do not use the fallback model if a request is declined
  --help                Show this help
`;

function count(value, fallback, name) {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new Error(`--${name} needs a whole number of 1 or more.`);
  return n;
}

function parseMap(entries = []) {
  return Object.fromEntries(entries.map((entry) => {
    const at = entry.indexOf('=');
    const field = entry.slice(0, at);
    if (at < 1 || !FIELDS.includes(field)) throw new Error(`--map needs field=column, got "${entry}".`);
    return [field, entry.slice(at + 1)];
  }));
}

async function run(argv, { log = console.log, createClient } = {}) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: { type: 'string', default: 'review-insights.md' },
      top: { type: 'string' },
      map: { type: 'string', multiple: true },
      ai: { type: 'boolean', default: false },
      'max-products': { type: 'string' },
      'max-reviews': { type: 'string' },
      'min-unhappy': { type: 'string' },
      model: { type: 'string', default: DEFAULT_MODEL },
      'no-fallback': { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
  });
  if (values.help || positionals.length === 0) {
    log(HELP);
    return values.help ? 0 : 2;
  }
  if (positionals.length > 1) throw new Error('Give one CSV file.');
  if (path.resolve(values.out) === path.resolve(positionals[0])) {
    throw new Error('--out would overwrite the review file.');
  }

  const top = count(values.top, 20, 'top');
  const maxProducts = count(values['max-products'], 10, 'max-products');
  const maxReviews = count(values['max-reviews'], 60, 'max-reviews');
  const minUnhappy = count(values['min-unhappy'], 3, 'min-unhappy');

  const { reviews, skipped, columns } = loadReviews(fs.readFileSync(positionals[0], 'utf8'), parseMap(values.map));
  const summary = summarize(reviews);
  log(`Read ${summary.total} review(s) across ${summary.products.length} product(s).`);
  log(`Columns used: ${Object.entries(columns).map(([f, c]) => `${f}=${c}`).join(', ')}`);

  const themes = new Map();
  let failed = 0;
  if (values.ai) {
    const client = createClient ? createClient() : new (require('@anthropic-ai/sdk').default)();
    const targets = summary.products
      .slice(0, top)
      .map((p) => ({ p, chosen: selectReviews(p.unhappy, maxReviews) }))
      .filter(({ chosen }) => chosen.length >= minUnhappy)
      .slice(0, maxProducts);
    if (targets.length === 0) {
      log(`No product has ${minUnhappy} or more unhappy reviews with text, so nothing was sent to Claude.`);
    }
    for (const { p, chosen } of targets) {
      try {
        const options = { model: values.model, fallback: !values['no-fallback'] };
        const found = await findThemes(client, p.product, chosen, options);
        themes.set(p.product, { ...found, read: chosen.length });
        const note = found.dropped ? `, ${found.dropped} unverifiable quote(s) removed` : '';
        log(`  ${p.product}: ${found.themes.length} theme(s)${note}`);
      } catch (error) {
        // A bad key or unknown model would fail every product the same way.
        if ([401, 403, 404].includes(error.status)) throw error;
        failed += 1;
        themes.set(p.product, { error: error.message });
        log(`  ${p.product}: ${error.message}`);
      }
    }
  }

  fs.writeFileSync(values.out, renderReport(summary, { skipped, top, themes }));
  log(`Wrote ${values.out}`);
  return failed ? 1 : 0;
}

module.exports = { run };
