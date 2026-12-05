/**
 * One-time setup / migration for the shared SmartStitch database.
 *
 *   node --env-file=.env.local scripts/db-setup.mjs            # migrate + create collections
 *   node --env-file=.env.local scripts/db-setup.mjs --dry-run  # only print what it would do
 *   node --env-file=.env.local scripts/db-setup.mjs --drop-old # also drop ss_* / website_leads afterwards
 *
 * Target layout (database MONGODB_DB, default "smartstitch"):
 *   users                                   one login for every app (sales profile under `sales`)
 *   social_accounts|assets|metrics|posts    socials app
 *   sales_leads (+ sales_leads_inbox)       every lead, `source` = website, lead_engine, instagram,
 *                                           facebook, linkedin, threads, ads, ... (+ `utm`)
 *   sales_assets, sales_settings, sales_*   rest of the sales app
 *   website_assets, website_content         website / future CMS
 *
 * Safe to run more than once. Old collections are only dropped with --drop-old.
 */
import { MongoClient, ObjectId } from 'mongodb'

const DRY = process.argv.includes('--dry-run')
const DROP = process.argv.includes('--drop-old')
const uri = process.env.MONGODB_URI
if (!uri) {
  console.error('MONGODB_URI is not set. Pass --env-file=.env.local')
  process.exit(1)
}
const DB = process.env.MONGODB_DB || 'smartstitch'
if (DB !== 'smartstitch') {
  console.error(`MONGODB_DB must be "smartstitch" (got "${DB}"). All SmartStitch apps share one database.`)
  process.exit(1)
}

const LISTS = {
  leads: 'sales_leads',
  websiteLeads: 'sales_leads_inbox',
  companies: 'sales_companies',
  contacts: 'sales_contacts',
  quotes: 'sales_quotes',
  samples: 'sales_samples',
  orders: 'sales_orders',
  proofs: 'sales_proofs',
  shipments: 'sales_shipments',
  invoices: 'sales_invoices',
  tasks: 'sales_tasks',
  activities: 'sales_activities',
  templates: 'sales_templates',
  targets: 'sales_targets',
  notifications: 'sales_notifications',
  outbox: 'sales_outbox',
  campaigns: 'sales_campaigns',
  suppressions: 'sales_suppressions',
  engineRuns: 'sales_engine_runs',
  engineCompanies: 'sales_engine_companies',
  engineContacts: 'sales_engine_contacts',
}
const ALL = [
  'users',
  'social_accounts', 'social_assets', 'social_metrics', 'social_posts',
  ...Object.values(LISTS), 'sales_assets', 'sales_settings',
  'website_assets', 'website_content',
]

const client = await MongoClient.connect(uri)
const db = client.db(DB)
const log = (...a) => console.log(DRY ? '[dry-run]' : '', ...a)
const has = async (d, name) => (await d.listCollections({ name }, { nameOnly: true }).toArray()).length > 0

// Old sales data may sit in this db (ss_*) or in the old default db "smartstitch_sales".
const sources = [db]
if (DB !== 'smartstitch_sales') sources.push(client.db('smartstitch_sales'))

// ---------- 1. users: tag existing socials logins, merge ss_users in ----------
const tagged = DRY
  ? await db.collection('users').countDocuments({ access: { $exists: false }, sales: { $exists: false } })
  : (await db.collection('users').updateMany({ access: { $exists: false }, sales: { $exists: false } }, { $set: { access: ['social'] } })).modifiedCount
log(`users: ${tagged} existing socials login(s) tagged access=[social]`)

const idMap = new Map() // old sales id ("usr_...") -> shared account id
for (const src of sources) {
  if (!(await has(src, 'ss_users'))) continue
  for (const row of await src.collection('ss_users').find({}).toArray()) {
    const u = row.doc
    if (!u?.email) continue
    const email = String(u.email).toLowerCase()
    const existing = await db.collection('users').findOne({ email })
    const id = existing ? existing._id : ObjectId.isValid(u.id) && String(u.id).length === 24 ? new ObjectId(u.id) : new ObjectId()
    idMap.set(u.id, String(id))
    const set = {
      name: u.name,
      email,
      sales: {
        role: u.role,
        phone: u.phone ?? '',
        timezone: u.timezone ?? 'Asia/Karachi',
        isSalesManager: Boolean(u.isSalesManager),
        initials: u.initials,
        signature: u.signature,
        notificationPrefs: u.notificationPrefs,
        active: u.active !== false,
      },
      updatedAt: new Date(),
    }
    if (!existing?.password && u.passwordHash) set.password = u.passwordHash
    log(`users: ${email} ${existing ? 'merged into existing login' : 'created'} (${u.id} -> ${id})`)
    if (!DRY)
      await db.collection('users').updateOne(
        { _id: id },
        {
          $set: set,
          $addToSet: { access: 'sales' },
          $setOnInsert: {
            createdAt: new Date(u.createdAt ?? Date.now()),
            role: u.role === 'admin' ? 'Admin' : 'Sales',
            company: 'SmartStitch',
            avatar: '',
            theme: 'system',
            notificationSettings: { emailOnPublish: true, emailOnFailure: true, weeklyDigest: true },
          },
        },
        { upsert: true },
      )
  }
}

// Rewrites old user ids inside any sales document.
const remap = (doc) => {
  if (!idMap.size) return doc
  let json = JSON.stringify(doc)
  for (const [from, to] of idMap) json = json.split(JSON.stringify(from)).join(JSON.stringify(to))
  return JSON.parse(json)
}

// ---------- 2. ss_* lists -> sales_* ----------
for (const src of sources) {
  for (const [key, target] of Object.entries(LISTS)) {
    const old = `ss_${key}`
    if (!(await has(src, old))) continue
    const rows = await src.collection(old).find({}).toArray()
    log(`${src.databaseName}.${old} -> ${target}: ${rows.length} doc(s)`)
    if (DRY || !rows.length) continue
    await db.collection(target).bulkWrite(
      rows.map((r) => ({ replaceOne: { filter: { _id: r._id }, replacement: { doc: remap(r.doc) }, upsert: true } })),
      { ordered: false },
    )
  }
  for (const [old, target] of [['ss_meta', 'sales_settings'], ['ss_files', 'sales_assets']]) {
    if (!(await has(src, old))) continue
    const rows = await src.collection(old).find({}).toArray()
    log(`${src.databaseName}.${old} -> ${target}: ${rows.length} doc(s)`)
    if (DRY || !rows.length) continue
    await db.collection(target).bulkWrite(
      rows.map(({ _id, ...rest }) => ({ replaceOne: { filter: { _id }, replacement: old === 'ss_meta' ? remap(rest) : rest, upsert: true } })),
      { ordered: false },
    )
  }
}

// ---------- 3. website_leads -> sales_leads_inbox (sales app imports them as leads) ----------
if (await has(db, 'website_leads')) {
  const rows = await db.collection('website_leads').find({ migratedAt: { $exists: false } }).toArray()
  log(`website_leads -> sales_leads_inbox: ${rows.length} new row(s)`)
  for (const r of rows) {
    if (DRY) continue
    const { _id, status, ...rest } = r // eslint-disable-line no-unused-vars
    await db.collection('sales_leads_inbox').insertOne({ ...rest, source: rest.source || 'website' })
    await db.collection('website_leads').updateOne({ _id }, { $set: { migratedAt: new Date() } })
  }
}

// ---------- 4. collections + indexes ----------
for (const name of ALL) {
  if (await has(db, name)) continue
  log(`create ${name}`)
  if (!DRY) await db.createCollection(name)
}
if (!DRY) {
  await db.collection('users').createIndex({ email: 1 }, { unique: true })
  await db.collection('website_content').createIndex({ type: 1, slug: 1 }, { unique: true })
  await db.collection('website_assets').createIndex({ folder: 1 })
}

// ---------- 5. drop old ----------
if (DROP) {
  for (const src of sources) {
    for (const c of await src.listCollections({}, { nameOnly: true }).toArray()) {
      if (c.name.startsWith('ss_') || (src === db && c.name === 'website_leads')) {
        log(`drop ${src.databaseName}.${c.name}`)
        if (!DRY) await src.collection(c.name).drop()
      }
    }
  }
} else {
  log('Old ss_* / website_leads collections kept. Check the app, then rerun with --drop-old.')
}

await client.close()
log('done')
