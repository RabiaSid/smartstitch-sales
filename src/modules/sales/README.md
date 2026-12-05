# Sales module (`src/modules/sales`)

Everything for sales.smartstitch.online lives here, so the admin dashboard can mount the same screens and API.

```
types.ts            data model (money = integer minor units + currency)
config.ts           stages, lost reasons, tiers, price list, DEFAULT_SETTINGS (all CONFIRM values)
rules/              pure business rules + node tests (MOQ, discount approval, SLA, scope, templates, commission)
lib/format.ts       money/date helpers
server/
  store.ts, seed.ts mock in-memory store (MVP "mock data seeds")
  auth.ts           JWT cookie (ss_token), getSalesUser(), requireRole(['sales','admin'])
  services/         leads, quotes, orders+samples+proofs, crm, tasks, insights (today/targets/reports/templates)
  pdf.ts            client quote PDF (no tier names, no discount %)
  api.ts            /api/v1 router (spec §5)
screens/            server components, one per route
ui/                 client components (shell, quote builder, kanban, dialogs)
mount.tsx           SalesLayout + SalesPage (router) — the mount points
```

## Marketing: campaigns (`/marketing`)

Bulk announcements with dynamic templates.
- Start from an email template (two "Announcement" templates are seeded) or a blank email.
- Per-recipient variables: `{{contact.firstName}}`, `{{contact.lastName}}`, `{{contact.name}}`, `{{company.name}}`, `{{sender.name}}`, `{{sender.phone}}`.
- Any other `{{variable}}` (e.g. `{{announcement.title}}`) becomes a campaign-wide field to fill before sending.
- Recipients: tick contacts and leads (scoped to what the user may see), and/or paste emails (`Name <email>` supported). Duplicates and unsubscribed addresses are skipped.
- Preview as any recipient, send a test to yourself, then send. Each person gets a separate email with `List-Unsubscribe` + a signed unsubscribe link (`/api/unsubscribe`).
- Max 500 recipients per campaign; sending is paced on real SMTP. Every send is logged on the lead/company timeline.
- Managers/admin see all campaigns and the do-not-email list.
- **HTML emails:** pick Plain text or HTML in the composer. Four branded HTML templates are seeded (`email-templates.ts`, also exported to `/email-templates/*.html`): New collection launch, Production slots open, Special offer, Simple update. Values are HTML-escaped, a plain-text copy is generated, and an unsubscribe link is added if the template lacks `{{unsubscribe_url}}`. Code/Preview toggle shows the email live as the first ticked person.
- **Editorial kit** (`email-kit.ts`): 8 image-led fashion layouts built from reusable blocks (top bar, logo, hero with headline on the photo, product grid, feature, split banner, GSM guide rows, steps, quote, code/slots callout, newsletter stories, footer). Exported to `/email-templates/editorial/*.html`.
- **Defaults:** `{{key|Default text}}` uses the default unless you type something, so only image links are required. Image fields show a thumbnail in the composer.
- Mail goes through `server/mailer.ts`: SMTP when `SMTP_HOST` is set, otherwise the in-app outbox.

## Mount in the admin dashboard

```tsx
// app/(admin)/sales/layout.tsx
import { SalesLayout } from '@sales/mount'
export default function L({ children }) {
  return <SalesLayout basePath="/sales" chrome={false}>{children}</SalesLayout>  // chrome=false: use admin's own shell
}

// app/(admin)/sales/[[...slug]]/page.tsx
import { SalesPage } from '@sales/mount'
export default async function P({ params, searchParams }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams])
  return <SalesPage slug={slug} searchParams={sp} />
}

// app/api/v1/[...path]/route.ts  (same file as here)
import { handleSalesApi } from '@sales/server/api'
```

Add `"@sales/*": ["./src/modules/sales/*"]` to the admin `tsconfig.json` paths. All links go through `SLink`/`useHref`, so they follow `basePath`. Admins see the whole team plus admin-only actions (approve discount, edit templates, set targets).

## Acceptance checklist (verified)

| Check | Where |
|---|---|
| Website lead in inbox < 5 s, with source + original message | `POST /api/leads` (or website writing `sales_leads_inbox`) → `sales_leads`; inbox auto-refreshes every 4 s |
| Sales user can't open another rep's lead by URL | `assertAccess` → 404 page and 404 API; managers/admin see all |
| 30 pcs/design bulk can't be sent, sample lines OK | `rules/quote.ts validateQuote` (UI + API) |
| Discount above threshold blocks sending until admin approves | `needsDiscountApproval` → `pending_approval`, admin notified, `approve-discount` admin only |
| Convert creates company, contact, draft quote, activity | `convertLead` |
| "Mark shipped" disabled until finance confirms balance | `ShipButton` + `createShipment` 409 |
| Report totals match lists; CSV works | every total comes from the same rows as the CSV |
| SLA timer colours at 2 h and 24 h | `slaState`, unit tested |

Run rule tests: `npm test`

## CONFIRM items (defaults in `config.ts` → `DEFAULT_SETTINGS`)

- Sales manager flag `isSalesManager` (sees the whole team)
- SLA: amber 2 h, red 24 h
- Quote validity 14 days
- Discount approval threshold 10% (deepest bulk line vs tier list price)
- Commission 3% of collected payments, payable on balance confirmation
- Morning reminder 09:00 Asia/Karachi (`vercel.json` cron 04:00 UTC)
- Order statuses in `types.ts OrderStatus` — align with the shared lifecycle

## Moving off mock data

`00-shared-contract.md` was not available when this was built. Field names follow the sales spec. To go live:
1. Align `types.ts` with the shared contract.
2. Replace `server/store.ts` with Mongoose models; services keep the same signatures.
3. Replace the demo login (`app/api/auth/login`) with the shared login.
4. Quote emails go to `store.outbox` for now: plug in the real mailer in `sendQuote` and `sendMorningDigests`.
