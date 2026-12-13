# shopify-ai-review-insights

Your reviews already say why people are unhappy. This reads the CSV export from your review app and writes a report: which products to look at first and, with Claude, what each one is being complained about and what to change.

We built this because a store can have hundreds of reviews and only the star average ever gets looked at. "Smaller than it looks" repeated five times is a product page fix, and it is easy to miss one review at a time. No store token is needed and nothing is changed in your store.

**Check the product pages behind those reviews:** the free [store audit](https://audit.ecomswiftllc.com/?utm_source=github&utm_medium=repo&utm_campaign=shopify-ai-review-insights) covers SEO, speed, CRO and AI visibility in one pass.

## Example

Twelve made-up reviews, no API key needed:

```
$ sari examples/reviews.csv
Read 12 review(s) across 3 product(s).
Columns used: rating=rating, body=body, title=title, product=product_handle, date=review_date, reply=reply
Wrote review-insights.md
```

The top of the report:

| Product | Reviews | Average | 1-2 star | No reply | Change, last 90 days |
| --- | ---: | ---: | ---: | ---: | ---: |
| ceramic-mug | 6 | 3.00 | 3 | 2 | - |
| desk-lamp | 4 | 2.50 | 2 | 2 | - |
| canvas-tote | 2 | 4.50 | 0 | 0 | - |

The full file is [`examples/report.sample.md`](examples/report.sample.md). With `--ai`, the list of bad reviews under each product becomes themes such as "Smaller than people expect", each with quotes from the reviews and one suggested fix.

## Features

- **Ranks products by unhappy reviews**, not by average alone, so a popular product with a repeating problem is not hidden.
- **Unanswered 1 and 2 star reviews** are counted when the export has a reply column.
- **Trend:** the last 90 days against everything before, when both have at least three reviews.
- **Themes with proof (`--ai`).** Every quote Claude returns is checked against the review it cites. A quote that is not there word for word is removed, and a theme with no quote left is dropped.
- **Separates page problems from product problems.** A complaint that clearer information would have prevented is labelled "Product page".
- **Keeps names out.** Reviewer name and email columns are never read. Email addresses, phone numbers, links and order numbers typed into a review are blanked before anything is sent or written.
- **Reads common column names** (`rating` or `stars`, `body` or `content`, `product_handle` or `product_title`, and others). Anything else can be named with `--map`.

If several products show the same page problem, the cause is usually the product template rather than one listing. The [free store audit](https://audit.ecomswiftllc.com/?utm_source=github&utm_medium=repo&utm_campaign=shopify-ai-review-insights) is a quick way to check it.

## Installation

Node.js 18.3 or newer.

```bash
npm install -g github:Ecom-Swift-LLC/shopify-ai-review-insights
```

For `--ai` only, give it Claude access. Either sign in once with the [Anthropic CLI](https://platform.claude.com/docs/en/cli-sdks-libraries/cli/overview):

```bash
ant auth login
```

or set an API key:

```bash
export ANTHROPIC_API_KEY=your-key
```

## Usage

```bash
# 1. export your reviews to CSV from your review app
# 2. numbers only, nothing leaves your machine
sari reviews.csv

# 3. add complaint themes and suggested fixes
sari reviews.csv --ai --out report.md

# a column with an unusual name
sari reviews.csv --map rating="Star count" --map body="Customer words"
```

| Option | What it does |
| --- | --- |
| `--out <file>` | Report to write (default `review-insights.md`) |
| `--top <n>` | Products to show (default 20) |
| `--map <field=column>` | Name the `rating`, `body`, `title`, `product`, `date` or `reply` column |
| `--ai` | Group complaints into themes with Claude |
| `--max-products <n>` | Most products to send (default 10) |
| `--max-reviews <n>` | Most reviews per product, newest first (default 60) |
| `--min-unhappy <n>` | Skip products with fewer reviews of 3 stars or less (default 3) |
| `--model <id>` | Claude model (default `claude-opus-5-5`) |
| `--no-fallback` | Do not use the fallback model if a request is declined |

With `--ai`, each product is one request, billed to your Anthropic account. The request holds the product name and the title, text and star rating of its reviews of 3 stars or less.

Exit code is `0` on success, `1` when themes could not be read for one or more products, and `2` when the command fails.

## What it does NOT do

- It does not fetch reviews. You export the CSV from your review app.
- It does not reply to, hide or edit reviews.
- It does not spot fake reviews.
- It cannot recognise a person's name, street address or other personal detail written inside a review. Read the export first if that matters.
- Themes come from reviews of 3 stars or less only. A complaint inside a 5 star review is not seen.
- A matched quote proves the words are in the review. It does not prove Claude grouped them correctly, and the suggested fix is a suggestion.
- With only a few reviews, a ranking or a trend means very little.
- Column names are matched from a list of common ones, not tested against every review app's current export. The command prints which columns it used.

The `--ai` path is covered by tests that check the real SDK request, with canned answers rather than the live Claude API.

## FAQ

**Which review apps work?** Any that exports a CSV with a rating and the review text.

**Can I use it without an API key?** Yes. The ranking, counts, trend and excerpts need no key.

**Does my data leave my computer?** Only with `--ai`, and only what is listed under Usage.

**What if one product is reviewed in several languages?** Without `--ai` nothing changes. With it, quotes stay in the customer's language.

## Related Shopify tools

- [`shopify-ai-product-description-writer`](https://github.com/EcomswiftLLC/shopify-ai-product-description-writer): fix the thin descriptions behind "not what I expected".
- [`shopify-ai-metafield-filler`](https://github.com/Ecom-Swift-LLC/shopify-ai-metafield-filler): add the size and material fields customers were missing.
- [`shopify-ai-alt-text-writer`](https://github.com/Ecom-Swift-LLC/shopify-ai-alt-text-writer): describe your product images.
- [`shopify-cro-playbook`](https://github.com/EcomswiftLLC/shopify-cro-playbook): the other conversion checks for a product page.

## Contributing

Issues and pull requests are welcome, especially column names from review apps that are not recognised yet.

```bash
npm install
npm test
```

## Roadmap

- Include complaints found inside higher rated reviews.
- Compare themes between two exports.
- JSON output for dashboards.

## License

MIT © Ecom Swift LLC

## Need help?

This project is maintained by **Ecom Swift LLC**, a Shopify Partner.

- 🛍️ Shopify Partner Directory: https://www.shopify.com/partners/directory/partner/waowy
- ✉️ Email: support@ecomswiftllc.com
- 💬 WhatsApp: https://wa.me/16312511767

---

Reviews pointing at your product pages? [Get a free store audit](https://audit.ecomswiftllc.com/?utm_source=github&utm_medium=repo&utm_campaign=shopify-ai-review-insights) (SEO, speed, CRO, AI visibility) or browse our other [free Shopify tools](https://www.ecomswiftllc.com/free-tools). We're **Ecom Swift LLC**, a Shopify Partner Agency: [www.ecomswiftllc.com](https://www.ecomswiftllc.com).
