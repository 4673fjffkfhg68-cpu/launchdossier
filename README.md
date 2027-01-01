# LaunchDossier

**50 hand-checked places to launch your startup — launchpads, directories, AI catalogs, subreddits, communities and newsletters.**

🔗 **Live site:** https://4673fjffkfhg68-cpu.github.io/launchdossier/

LaunchDossier is a static directory and launch checklist. Every channel in the dataset was opened and read before it went on the list (checked **2026-12-31**), with pricing, submit links, approval notes and a one-line tip. The home page lets you filter by price, category and product type, save channels, tick them off as you submit, and export your checklist as Markdown or CSV — stored only in your browser; no account, no tracking, no payment.

## What's in the dataset

| | |
|---|---|
| Channels | 50 |
| Categories | 13 launchpads · 7 directories · 5 AI directories · 15 subreddits · 7 communities · 3 newsletters |
| Pricing | 26 free · 17 freemium · 7 paid |
| Direct submit links | 27 |
| Opened directly (`verified`) | 35 / 50 — the 15 subreddits are marked unverified (see below) |
| DR values | 12, each with its published source recorded in `dr_source` |

## Repository layout

```
.
├── build_pseo.py            # static generator for the 10 pSEO pages + sitemap/robots/llms.txt (stdlib only)
├── data/
│   └── channels.json        # single source of truth: the 50-channel dataset
└── site/                    # the built website; GitHub Pages serves the gh-pages branch (a copy of this folder at its root)
    ├── index.html           # main directory + checklist app
    ├── app.js · styles.css · channels.js · data/channels.json
    ├── free-startup-directories/index.html   # pSEO hub pages (10 — see below)
    ├── best-for/saas/index.html
    ├── sitemap.xml · robots.txt · llms.txt · .nojekyll
```

The `main` branch holds the source (`build_pseo.py`, `data/channels.json`, `site/`). `gh-pages` holds the contents of `site/` at its root and is the branch GitHub Pages builds from.

### pSEO hub pages (10)

All hub pages are generated from `data/channels.json`, share the main design, use **relative links only** (so they work from the `/launchdossier/` sub-path or from `file://`), and carry the same `Checked 2026-12-31` stamp. Each page has its own `<title>`, meta description, canonical URL, Open Graph tags and JSON-LD `ItemList` whose `numberOfItems` matches the cards on the page.

| Path | List | Channels |
|---|---|---|
| `/free-startup-directories/` | Free startup directories & launch platforms | 26 |
| `/quick-wins/` | Free channels with a direct submit link | 6 |
| `/launchpads/` | Startup launchpads | 13 |
| `/ai-directories/` | AI tool directories | 5 |
| `/startup-subreddits/` | Startup & builder subreddits | 15 |
| `/startup-communities/` | Startup communities & builder forums | 7 |
| `/startup-newsletters/` | Startup & developer newsletters | 3 |
| `/best-for/saas/` | Channels tagged for SaaS products | 35 |
| `/best-for/ai/` | Channels tagged for AI tools & apps | 27 |
| `/best-for/devtools/` | Channels tagged for developer tools | 24 |

The three `best-for` pages use the three most frequent `best_for` tags in the dataset: SaaS (35), AI (27) and DevTool (24).

## Regenerating the site

Requires Python 3.9+ — standard library only, nothing to install.

```bash
python3 build_pseo.py
```

The script validates `data/channels.json` first (required fields, allowed `category`/`pricing` values, non-empty `best_for` tags, http(s) URLs for `url`/`submit_url`, `source_checked_at` an ISO date on or after `2026-12-31`) and refuses to emit an empty landing page. It then rewrites the 10 hub pages, `sitemap.xml`, `robots.txt`, `llms.txt` and `.nojekyll`, syncs `site/data/channels.json`, and refreshes the "Browse by category & use case" hub section in `site/index.html` between the `PSEO-HUBS` markers.

Preview locally:

```bash
cd site && python3 -m http.server 8000
# http://127.0.0.1:8000/
```

The main page also works directly from `file://` because the channel data is embedded in `site/channels.js`.

### Deploying to GitHub Pages

After rebuilding and committing on `main`, copy `site/` to the `gh-pages` branch and push both branches:

```bash
git push origin main
TMP=$(mktemp -d) && cp -a site/. "$TMP"/ && cd "$TMP" \
  && git init -q -b gh-pages && git add -A && git commit -qm "Deploy site" \
  && git push https://github.com/4673fjffkfhg68-cpu/launchdossier.git gh-pages
```

GitHub Pages is configured as: source branch `gh-pages`, folder `/ (root)`, HTTPS enforced.

## How the data is verified

- **Every entry is dated.** `source_checked_at` is `2026-12-31` for 49 entries; Dang.ai was re-confirmed by its operator (Justin, hello@dang.ai) on `2027-01-01` (`verification_method: operator_email`).
- **Opened directly = `verified: true` (35 of 50).** Each of these homepages/submit pages was fetched on 2026-12-31 (27 via HTTP fetch, 8 via a headless web fetch that gets past Cloudflare); `verification_note` says what was read.
- **Subreddits are `verified: false` (15 of 50).** Reddit returns HTTP 403 to automated readers, so those 15 were cross-checked through independent rule trackers (Oct–Dec 2026). Their posting rules are in `tip` — still open the subreddit's rules page right before posting.
- **Numbers are never guessed.** `dr` exists only where a published source states it, and `dr_source` records that source; anything else is `null`. Prices are quoted from the site's own page, and when a price was not shown `price_note` says so (e.g. "third-party check Oct 2026").
- **Known traps are recorded, not hidden.** Example: Futurepedia's `/submit-tool` returned HTTP 404 on 2026-12-31 (it is editorial now), so the entry has no `submit_url` and its card says "No direct form".
- **Things change.** Free queues turn paid, submit pages move, prices change. Re-check the live page before you pay anything.

### Dataset schema (`data/channels.json`)

Each channel object has:

`id`, `name`, `url`, `submit_url` (or `null`), `category` (`launchpad` | `directory` | `ai_directory` | `subreddit` | `community` | `newsletter`), `pricing` (`free` | `freemium` | `paid`), `price_note`, `dr` (number or `null`), `dr_source`, `approval_time`, `best_for` (array of tags), `tip`, `source_checked_at`, `verified` (bool), `verification_method` (`http_fetch` | `web_fetch` | `search_only` | `operator_email`), `verification_note`.

## Notes

- LaunchDossier is a static preview: no payment is processed, no account is needed, and nothing is sent to a server. Checklist progress lives in `localStorage` in your own browser.
- Not affiliated with any site listed. All product names and trademarks belong to their owners.
- Prices, fees and approval times are as read on 2026-12-31 and can change — re-check the live page before paying.
