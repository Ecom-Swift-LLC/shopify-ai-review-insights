'use strict';

const DAY = 24 * 60 * 60 * 1000;
const RECENT_DAYS = 90;

const average = (list) => (list.length ? list.reduce((sum, r) => sum + r.rating, 0) / list.length : null);

// "Recent" is measured back from the newest review in the file, so an old export still works.
function summarize(reviews) {
  const newest = reviews.reduce((max, r) => (r.time !== null && r.time > max ? r.time : max), 0);
  const groups = new Map();
  for (const review of reviews) {
    if (!groups.has(review.product)) groups.set(review.product, []);
    groups.get(review.product).push(review);
  }
  const products = [...groups].map(([product, list]) => {
    const dated = list.filter((r) => r.time !== null);
    const recent = dated.filter((r) => newest - r.time <= RECENT_DAYS * DAY);
    const older = dated.filter((r) => newest - r.time > RECENT_DAYS * DAY);
    const low = list.filter((r) => r.rating <= 2);
    return {
      product,
      count: list.length,
      average: average(list),
      low: low.length,
      unhappy: list.filter((r) => r.rating <= 3),
      unanswered: low.filter((r) => r.replied === false).length,
      // Only reported when both periods have enough reviews to compare.
      change: recent.length >= 3 && older.length >= 3 ? average(recent) - average(older) : null,
    };
  });
  products.sort((a, b) => b.low - a.low || a.average - b.average || b.count - a.count || a.product.localeCompare(b.product));
  return {
    total: reviews.length,
    average: average(reviews),
    low: reviews.filter((r) => r.rating <= 2).length,
    unanswered: reviews.some((r) => r.replied !== null)
      ? reviews.filter((r) => r.rating <= 2 && r.replied === false).length
      : null,
    products,
  };
}

module.exports = { summarize, RECENT_DAYS };
