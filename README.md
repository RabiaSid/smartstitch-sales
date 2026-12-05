# SmartStitch Sales (sales.smartstitch.online)

Next.js 16 + Tailwind 4 + shadcn (base-ui), same stack and brand tokens as SmartStitch Socials.
All sales code is a reusable module in `src/modules/sales` (see its README for mounting it in admin).

## Run

```bash
# Node 20.9+ works
npm install
cp .env.example .env.local   # set JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
npm run dev                  # http://localhost:3000 → /login
npm test                     # business rule + lead engine tests
```

The dashboard starts **empty** (no fake data). On first start the admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` is created; sign in, change the password in Settings, and add your sales people under **Settings → Team**.

Data is saved to `.data/store.json` (back it up), or to MongoDB when `MONGODB_URI` is set. Run it on a server that stays on (VPS/Docker); serverless hosting loses the file. `DEMO_SEED=true` loads the old sample data for trying things out.

**Lead engine** (admin only, free, self-hosted search): see [LEAD_ENGINE.md](LEAD_ENGINE.md). `docker compose up -d searxng`, then Prospecting → Lead engine.

## Routes

`/` Today · `/leads` · `/leads/[id]` · `/pipeline` · `/companies` · `/companies/[id]` · `/quotes` · `/quotes/[id]` · `/samples` · `/orders` · `/orders/[id]` · `/proofs` · `/tasks` · `/templates` · `/targets` · `/reports` · `/settings` · `/lead-engine` (admin)

API: `/api/v1/*` (sales/admin only), public `POST /api/leads` for the website form.

Keyboard: `n` new lead, `/` search.

## Website form

```js
fetch('https://sales.smartstitch.online/api/leads', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name, email, phone, company, country: 'US', product: 'Hoodie', quantity: 120, message }),
})
```

**Going live:** see [DEPLOY.md](DEPLOY.md) (VPS + Docker + automatic HTTPS for sales.smartstitch.online).
