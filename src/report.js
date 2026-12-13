'use strict';

const { RECENT_DAYS } = require('./stats');

// Review text is untrusted: stop it from becoming links, HTML or table breaks in the report.
const md = (text) => String(text).replace(/\s+/g, ' ').replace(/[\\`*_[\]<>|#!]/g, '\\$&').replace(/:\/\//g, ':\\/\\/');

const short = (text, max = 220) => (text.length > max ? `${text.slice(0, max - 3).trimEnd()}...` : text);
const stars = (n) => n.toFixed(2);
const signed = (n) => (n === null ? '-' : `${n >= 0 ? '+' : ''}${n.toFixed(2)}`);

const KIND_LABELS = {
  product_page: 'Product page',
  product_quality: 'Product quality',
  shipping: 'Shipping',
  packaging: 'Packaging',
  support: 'Support',
  other: 'Other',
};

function renderReport(summary, { skipped = 0, top = 20, themes = new Map() } = {}) {
  const lines = ['# Review insights', ''];
  lines.push(`- Reviews read: ${summary.total}${skipped ? ` (${skipped} rows skipped: no rating from 1 to 5)` : ''}`);
  lines.push(`- Average rating: ${stars(summary.average)}`);
  lines.push(`- 1 and 2 star reviews: ${summary.low}`);
  if (summary.unanswered !== null) lines.push(`- 1 and 2 star reviews with no reply: ${summary.unanswered}`);
  lines.push('', '## Products to look at first', '');
  lines.push(`| Product | Reviews | Average | 1-2 star | No reply | Change, last ${RECENT_DAYS} days |`);
  lines.push('| --- | ---: | ---: | ---: | ---: | ---: |');
  const shown = summary.products.slice(0, top);
  for (const p of shown) {
    const unanswered = summary.unanswered === null ? '-' : p.unanswered;
    lines.push(`| ${md(p.product)} | ${p.count} | ${stars(p.average)} | ${p.low} | ${unanswered} | ${signed(p.change)} |`);
  }
  if (summary.products.length > shown.length) {
    lines.push('', `${summary.products.length - shown.length} more product(s) not shown. Use --top to change this.`);
  }

  for (const p of shown) {
    if (p.unhappy.length === 0) continue;
    lines.push('', `## ${md(p.product)}`, '');
    const found = themes.get(p.product);
    if (found && found.error) lines.push(`Themes could not be read: ${md(found.error)}`, '');
    if (found && found.themes && found.themes.length) {
      lines.push(`Themes from ${found.read} review(s) of 3 stars or less:`, '');
      for (const t of found.themes) {
        lines.push(`### ${md(t.theme)}`, '');
        lines.push(`${KIND_LABELS[t.kind] || 'Other'}. Quoted from ${t.reviews} review(s).`, '');
        for (const quote of t.quotes.slice(0, 3)) lines.push(`> ${md(short(quote))}`, '');
        lines.push(`**Suggested fix:** ${md(t.fix)}`, '');
      }
      continue;
    }
    if (found && found.themes) lines.push('No clear complaint theme was found.', '');
    const worst = p.unhappy
      .filter((r) => r.body || r.title)
      .sort((a, b) => a.rating - b.rating || (b.time || 0) - (a.time || 0))
      .slice(0, 3);
    for (const r of worst) lines.push(`- ${r.rating} star: ${md(short([r.title, r.body].filter(Boolean).join('. ')))}`);
  }
  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
}

module.exports = { renderReport };
