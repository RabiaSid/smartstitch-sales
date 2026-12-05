# Lead engine (admin only)

Finds clothing brands from public websites, scores them on evidence, and lets an admin review them before anything reaches **Leads**. No paid APIs. Sidebar: **Prospecting → Lead engine** (only admins see it; sales users get a 404).

## What it does

1. **Search**: you pick a country (required), an optional city, buyer type and products. It builds 4–7 queries for that one place and asks your own **SearXNG** (free, self-hosted metasearch).
2. **Filter**: drops marketplaces, social profiles, directories, PDFs and job/news pages (Amazon, Zalando, Instagram, Etsy…). Results are de-duplicated by domain (`shop.brand.de` and `brand.de` are one company).
3. **Crawl, politely**: reads `robots.txt` first and skips the site if it says no. Visits the homepage plus up to 5 useful pages (contact, about, impressum, wholesale…), one page every 1.5 s, 2 sites at a time, 15 s timeout, 1.5 MB cap. It never logs in and never solves or bypasses CAPTCHAs.
4. **Extract**: name, description, products, wholesale / private-label / own-brand signals, phone, contact page, social links, and **emails that are written on the site** (including `info [at] brand [dot] de`). Emails are never guessed.
5. **Score 0–100**, with the source URL and text for every point:

   | Criterion | Points |
   |---|---|
   | Own clothing brand | 25 |
   | Sells tees / polos / hoodies / sweatshirts | 20 |
   | Wholesale / B2B / bulk | 15 |
   | Private label / custom / merch | 15 |
   | Official site with clear identity | 10 |
   | Public business contact | 10 |
   | Target market (address, phone prefix or domain) | 5 |

   80+ high, 60–79 medium (qualified from 60, adjustable), 40–59 low. Sites that call themselves manufacturers (factory, OEM/ODM) are capped at 35: they are competitors, not buyers.
6. **How many leads**: after a run, 10 / 50 / 100 radios appear, based only on unique qualified companies. 10 means "up to 10" (8 found = you get 8). 50 or 100 stay disabled until that many exist. If a city gives fewer than 10, you can **search all of the country** (the city is excluded from the new queries; results merge without duplicates).
7. **Review**: approve / reject emails, mark do-not-contact (adds to the campaign do-not-email list), reject companies, add a note, re-check a site.
8. **Add to Leads**: selected companies become normal leads (source *Lead engine*) with the website, score and evidence in the message. Already-sent companies are skipped. Nothing is emailed automatically; use Campaigns when you're ready.
9. **CSV export** of a run's qualified or selected leads, or of the whole company list.

"Publicly listed" is the only claim made about an email. The MX check only shows the domain receives mail, not that the mailbox exists.

## Setup

Needs Docker on the server (or your PC for testing).

```bash
# 1. set a secret in infra/searxng/settings.yml (server.secret_key)
openssl rand -hex 32

# 2. start search (listens on 127.0.0.1:8080 only)
docker compose up -d searxng

# 3. in .env.local
SEARXNG_URL=http://localhost:8080
```

Open **Lead engine → Settings** and press *Test again*: it should say "Reachable". If it says SearXNG refused JSON, make sure `json` is under `search.formats` in `infra/searxng/settings.yml`, then `docker compose restart searxng`.

If one search engine inside SearXNG gets rate-limited, the others carry on. Keep runs modest (a city, then the country) rather than many at once; runs queue and execute one at a time.

### Hosting note

The engine runs inside the Next.js server process, so host it on a server that stays on (VPS, Docker, Railway, Render). On Vercel serverless, long runs get cut off. Runs left half-done by a restart start again automatically.

## Settings (env defaults, editable in the UI)

| Variable | Default | |
|---|---|---|
| `SEARXNG_URL` | `http://localhost:8080` | your SearXNG |
| `MAX_PAGES_PER_DOMAIN` | 6 | 1–8 |
| `CRAWL_CONCURRENCY` | 2 | sites at once, 1–4 |
| `CRAWL_DELAY_MS` | 1500 | between pages of one site |
| `REQUEST_TIMEOUT_MS` | 15000 | |
| `CRAWLER_USER_AGENT` | `SmartStitchLeadResearchBot/1.0 (+https://smartstitch.online)` | honest bot name with a contact URL |
| `ENGINE_ALLOW_PRIVATE` | false | only for local tests; otherwise localhost/private IPs are blocked (SSRF protection) |

## API (admin session required)

```
GET    /api/v1/engine/summary | health | settings      PATCH /engine/settings
GET    /api/v1/engine/runs                              POST  /engine/runs {country, city?, buyerCategory, products[], keyword?}
GET    /api/v1/engine/runs/:id                          POST  /engine/runs/:id/cancel
POST   /api/v1/engine/runs/:id/select-quantity {requestedLimit: 10|50|100}
POST   /api/v1/engine/runs/:id/expand-country
GET    /api/v1/engine/runs/:id/export.csv?which=selected
GET    /api/v1/engine/companies?q&country&band&status&hasEmail=1&page
GET    /api/v1/engine/companies/export.csv
POST   /api/v1/engine/companies {url}                   (check one site by hand)
POST   /api/v1/engine/companies/add-to-leads {ids[]}
GET    /api/v1/engine/companies/:id                     PATCH /engine/companies/:id {status, reviewNote}
POST   /api/v1/engine/companies/:id/recheck
PATCH  /api/v1/engine/contacts/:id {reviewStatus, doNotContact}
```

## Code

```
src/modules/sales/engine/
  types.ts, config.ts      data model, words, countries, defaults
  rules.ts (+ .test.ts)    pure logic: domains, URL filter, queries, extraction, scoring, 10/50/100 rules
  server/net.ts            SSRF-safe fetch, robots.txt, MX lookup
  server/crawl.ts          polite per-site crawler (cheerio)
  server/service.ts        SearXNG, run queue, analysis, review, add to leads, CSV
src/modules/sales/screens/engine.tsx, ui/engine-ui.tsx   admin screens
docker-compose.yml, infra/searxng/settings.yml
```

## Later (not built)

Optional local AI summaries with Ollama, scheduled re-checks, and per-country language tuning of the search words.
