'use strict';

const { parseCsv } = require('./csv');

// Header names are matched after lower-casing and dropping everything but letters and digits.
// Reviewer name and email columns are deliberately not listed: they are never read.
const ALIASES = {
  rating: ['rating', 'stars', 'score', 'reviewrating', 'reviewscore', 'starrating'],
  body: ['body', 'reviewbody', 'content', 'reviewcontent', 'review', 'reviewtext', 'comment', 'text'],
  title: ['title', 'reviewtitle', 'headline'],
  product: ['producthandle', 'handle', 'producttitle', 'productname', 'product', 'productid'],
  date: ['reviewdate', 'createdat', 'date', 'datecreated', 'submittedat'],
  reply: ['reply', 'replybody', 'response', 'storereply', 'shopreply'],
};

const key = (name) => String(name).toLowerCase().replace(/[^a-z0-9]/g, '');

function findColumns(header, map = {}) {
  const keys = header.map(key);
  const columns = {};
  for (const [field, aliases] of Object.entries(ALIASES)) {
    if (map[field] !== undefined) {
      const at = keys.indexOf(key(map[field]));
      if (at === -1) throw new Error(`No column named "${map[field]}" in the CSV.`);
      columns[field] = at;
      continue;
    }
    const alias = aliases.find((a) => keys.includes(a));
    if (alias) columns[field] = keys.indexOf(alias);
  }
  for (const needed of ['rating', 'body']) {
    if (columns[needed] === undefined) {
      throw new Error(`No ${needed} column found. Columns: ${header.join(', ')}. Name it with --map ${needed}=<column>.`);
    }
  }
  return columns;
}

// Removes contact details and order numbers a customer may have typed into a review.
function redact(text) {
  return String(text)
    .replace(/[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/gi, '[email]')
    .replace(/\bhttps?:\/\/\S+|\bwww\.\S+/gi, '[link]')
    .replace(/(?<![\w])#\s?\d{3,}\b/g, '[order]')
    .replace(/\+?\(?\d(?:[\s().-]{0,2}\d){6,}/g, '[number]');
}

const clean = (text) => redact(String(text || '').replace(/<\/?[a-z][^>]*>/gi, ' ').replace(/\s+/g, ' ').trim());

function loadReviews(text, map) {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error('The CSV has no review rows.');
  const columns = findColumns(rows[0], map);
  const reviews = [];
  let skipped = 0;
  for (const row of rows.slice(1)) {
    const cell = (field) => (columns[field] === undefined ? '' : (row[columns[field]] || '').trim());
    const rating = Number(cell('rating') || NaN);
    if (!(rating >= 1 && rating <= 5)) {
      skipped += 1;
      continue;
    }
    const time = Date.parse(cell('date'));
    reviews.push({
      rating,
      product: cell('product') || '(no product)',
      title: clean(cell('title')),
      body: clean(cell('body')),
      time: Number.isNaN(time) ? null : time,
      replied: columns.reply === undefined ? null : cell('reply') !== '',
    });
  }
  if (reviews.length === 0) throw new Error('No row had a rating from 1 to 5.');
  const used = Object.fromEntries(Object.entries(columns).map(([field, at]) => [field, rows[0][at]]));
  return { reviews, skipped, columns: used };
}

module.exports = { loadReviews, redact, findColumns };
