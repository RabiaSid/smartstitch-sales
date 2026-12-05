import 'server-only'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { DEFAULT_SETTINGS } from '../config'
import type { EngineCompany, EngineContact, EngineSettings, SearchRun } from '../engine/types'
import type {
  Activity,
  Campaign,
  Company,
  Contact,
  Invoice,
  Lead,
  MessageTemplate,
  Notification,
  Order,
  OutboxEmail,
  Proof,
  Quote,
  SalesSettings,
  SalesUser,
  Sample,
  Shipment,
  Suppression,
  Target,
  Task,
  WebsiteLead,
} from '../types'
import { buildDemoSeed, buildStarterData } from './seed'
import { hashPassword } from './password'

/**
 * The app's data, held in memory and saved to durable storage.
 *
 *   MONGODB_URI set  -> MongoDB, shared `smartstitch` db (see SALES_COLLECTIONS below)
 *   otherwise        -> JSON file at DATA_DIR/store.json (default ./.data)
 *
 * Services stay synchronous: they read and change getStore(); persist() then
 * writes only the lists that changed. API mutations call persist() right away,
 * and a timer saves background changes (sweeps, lead-engine runs) every few seconds.
 *
 * Runs on ONE long-lived Node process (`next start` on a VPS/Docker). Serverless
 * hosts with many short-lived instances would each hold their own copy.
 */
export interface Store {
  users: StoredUser[]
  websiteLeads: WebsiteLead[]
  leads: Lead[]
  companies: Company[]
  contacts: Contact[]
  quotes: Quote[]
  samples: Sample[]
  orders: Order[]
  proofs: Proof[]
  shipments: Shipment[]
  invoices: Invoice[]
  tasks: Task[]
  activities: Activity[]
  templates: MessageTemplate[]
  targets: Target[]
  notifications: Notification[]
  outbox: OutboxEmail[]
  campaigns: Campaign[]
  suppressions: Suppression[]
  // Lead engine (admin)
  engineRuns: SearchRun[]
  engineCompanies: EngineCompany[]
  engineContacts: EngineContact[]
  engineSettings: EngineSettings
  files: Record<string, { name: string; type: string; data: Buffer }>
  settings: SalesSettings
  counters: Record<string, number>
}

/** A user as stored: the public profile plus login fields that never leave the server. */
export type StoredUser = SalesUser & { passwordHash?: string; active: boolean; createdAt: string }

const LIST_KEYS = [
  'users', 'websiteLeads', 'leads', 'companies', 'contacts', 'quotes', 'samples', 'orders', 'proofs', 'shipments',
  'invoices', 'tasks', 'activities', 'templates', 'targets', 'notifications', 'outbox', 'campaigns', 'suppressions',
  'engineRuns', 'engineCompanies', 'engineContacts',
] as const
type ListKey = (typeof LIST_KEYS)[number]
const META_KEYS = ['settings', 'counters', 'engineSettings'] as const

declare global {
  // eslint-disable-next-line no-var
  var __salesStore: Store | undefined
  // eslint-disable-next-line no-var
  var __salesStoreLoading: Promise<Store> | undefined
  // eslint-disable-next-line no-var
  var __salesSaved: Map<string, string> | undefined
  // eslint-disable-next-line no-var
  var __salesTimer: NodeJS.Timeout | undefined
}

const mode = () => (process.env.MONGODB_URI ? 'mongo' : 'file') as 'mongo' | 'file'
const dataDir = () => path.resolve(process.env.DATA_DIR || '.data')
const saved = () => (globalThis.__salesSaved ??= new Map())

function fresh(): Store {
  // Demo users have fake string ids; never let them into the shared `users` collection.
  const demo = process.env.DEMO_SEED === 'true' && mode() === 'file'
  return { ...(demo ? buildDemoSeed() : buildStarterData()), files: {}, settings: structuredClone(DEFAULT_SETTINGS) } as Store
}

/** Fills keys a newer version added, so older saved data keeps working. */
function withDefaults(raw: Partial<Store>): Store {
  const base = fresh()
  const s = { ...base } as Store
  for (const k of LIST_KEYS) if (Array.isArray(raw[k])) (s as unknown as Record<string, unknown>)[k] = raw[k]
  s.settings = { ...base.settings, ...(raw.settings ?? {}) }
  s.counters = { ...base.counters, ...(raw.counters ?? {}) }
  s.engineSettings = { ...base.engineSettings, ...(raw.engineSettings ?? {}) }
  // Built-in templates are content, not data: add any the saved store lacks.
  for (const t of base.templates) if (!s.templates.some((x) => x.id === t.id)) s.templates.push(t)
  s.files = {}
  return s
}

// ---------- file adapter ----------

function fileLoad(): Store {
  const file = path.join(dataDir(), 'store.json')
  if (!fs.existsSync(file)) return fresh()
  const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<Store>
  const s = withDefaults(raw)
  const filesDir = path.join(dataDir(), 'files')
  const index = (raw as { fileIndex?: Record<string, { name: string; type: string }> }).fileIndex ?? {}
  for (const [id, meta] of Object.entries(index)) {
    const p = path.join(filesDir, id)
    if (fs.existsSync(p)) s.files[id] = { ...meta, data: fs.readFileSync(p) }
  }
  return s
}

function fileSave(s: Store) {
  const dir = dataDir()
  fs.mkdirSync(path.join(dir, 'files'), { recursive: true })
  const fileIndex: Record<string, { name: string; type: string }> = {}
  for (const [id, f] of Object.entries(s.files)) {
    fileIndex[id] = { name: f.name, type: f.type }
    const p = path.join(dir, 'files', id)
    if (!fs.existsSync(p)) fs.writeFileSync(p, f.data)
  }
  const out: Record<string, unknown> = { version: 1, savedAt: new Date().toISOString(), fileIndex }
  for (const k of LIST_KEYS) out[k] = s[k]
  for (const k of META_KEYS) out[k] = s[k]
  const tmp = path.join(dir, `store.json.${process.pid}.tmp`)
  fs.writeFileSync(tmp, JSON.stringify(out))
  fs.renameSync(tmp, path.join(dir, 'store.json')) // atomic: never a half-written file
}

// ---------- mongo adapter (optional; needs MONGODB_URI) ----------
//
// All SmartStitch apps share ONE database (MONGODB_DB, default "smartstitch"):
//   users                 shared login for every app (sales profile under `sales`)
//   social_*              socials app
//   sales_*               this app (names below)
//   website_*             website / CMS
// Sales lists are stored as { _id: <item id>, doc: <item> }.

const LIST_COLLECTIONS: Record<Exclude<ListKey, 'users'>, string> = {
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
export const SALES_COLLECTIONS = {
  ...LIST_COLLECTIONS,
  users: 'users',
  files: 'sales_assets',
  meta: 'sales_settings',
} as const
const USERS = SALES_COLLECTIONS.users
// Rule: every SmartStitch app uses the one `smartstitch` database. Refuse anything else.
const DB_NAME = () => {
  const name = process.env.MONGODB_DB || 'smartstitch'
  if (name !== 'smartstitch') throw new Error(`MONGODB_DB must be "smartstitch" (got "${name}"). All SmartStitch apps share one database.`)
  return name
}

type MongoDb = import('mongodb').Db
type UserDoc = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
let mongoDb: Promise<MongoDb> | null = null
async function db() {
  if (!mongoDb) {
    mongoDb = (async () => {
      const { MongoClient } = await import('mongodb')
      const client = await MongoClient.connect(process.env.MONGODB_URI!)
      return client.db(DB_NAME())
    })()
  }
  return mongoDb
}
const itemId = (k: ListKey, item: Record<string, unknown>) => String(item.id ?? (k === 'suppressions' ? item.email : JSON.stringify(item)))

/** 24-hex id, same format as a Mongo ObjectId, so the socials app can look users up by it. */
export function newObjectIdHex() {
  const t = Math.floor(Date.now() / 1000).toString(16).padStart(8, '0')
  return t + crypto.randomBytes(8).toString('hex')
}
const isHex24 = (id: string) => /^[0-9a-f]{24}$/i.test(id)
async function oid(id: string): Promise<unknown> {
  if (!isHex24(id)) return id
  const { ObjectId } = await import('mongodb')
  return new ObjectId(id)
}

// Every account in `users` (any app), by email -> id. Lets sales attach its
// profile to someone who already logs in to socials instead of duplicating them.
declare global {
  // eslint-disable-next-line no-var
  var __salesEmailIndex: Map<string, { id: string; name: string; password?: string }> | undefined
}
const emailIndex = () => (globalThis.__salesEmailIndex ??= new Map())

/** Existing shared-account id for this email, or a fresh one. */
export function accountIdForEmail(email: string): { id: string; existing: boolean; name?: string; password?: string } {
  const hit = emailIndex().get(email.trim().toLowerCase())
  return hit?.password ? { id: hit.id, existing: true, name: hit.name, password: hit.password } : { id: hit?.id ?? newObjectIdHex(), existing: false }
}

function userFromDoc(d: UserDoc): StoredUser {
  const sales = d.sales ?? {}
  const name = String(d.name ?? '')
  return {
    id: String(d._id),
    name,
    email: String(d.email ?? '').toLowerCase(),
    role: sales.role === 'admin' ? 'admin' : 'sales',
    isSalesManager: Boolean(sales.isSalesManager),
    initials: sales.initials || name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase(),
    timezone: sales.timezone || d.timezone || 'Asia/Karachi',
    phone: sales.phone ?? d.phone ?? '',
    signature: sales.signature ?? `${name}\nSmartStitch\nsmartstitch.online`,
    notificationPrefs: sales.notificationPrefs ?? { email: true, inApp: true, morningDigest: true },
    active: sales.active !== false,
    createdAt: new Date(d.createdAt ?? Date.now()).toISOString(),
    passwordHash: d.password,
  }
}

async function userUpsert(d: MongoDb, u: StoredUser) {
  const set: Record<string, unknown> = {
    name: u.name,
    email: u.email.toLowerCase(),
    sales: {
      role: u.role,
      phone: u.phone ?? '',
      timezone: u.timezone,
      isSalesManager: u.isSalesManager,
      initials: u.initials,
      signature: u.signature,
      notificationPrefs: u.notificationPrefs,
      active: u.active,
    },
    updatedAt: new Date(),
  }
  if (u.passwordHash) set.password = u.passwordHash
  const update = {
    $set: set,
    $addToSet: { access: 'sales' },
    $setOnInsert: {
      createdAt: new Date(u.createdAt),
      role: u.role === 'admin' ? 'Admin' : 'Sales',
      company: 'SmartStitch',
      avatar: '',
      theme: 'system',
      notificationSettings: { emailOnPublish: true, emailOnFailure: true, weeklyDigest: true },
    },
  }
  try {
    await d.collection(USERS).updateOne({ _id: (await oid(u.id)) as never }, update, { upsert: true })
  } catch (e) {
    // Same email already has an account under another id (created elsewhere since
    // we last looked): attach the sales profile to that account instead.
    if ((e as { code?: number }).code !== 11000) throw e
    delete (set as Record<string, unknown>).password
    await d.collection(USERS).updateOne({ email: u.email.toLowerCase() }, { $set: set, $addToSet: { access: 'sales' } })
    console.warn(`[store] ${u.email} already had an account; sales profile attached to it (takes effect after the next sync)`)
  }
}

async function loadUsers(d: MongoDb): Promise<StoredUser[]> {
  const docs = await d.collection(USERS).find({}).toArray()
  const idx = emailIndex()
  idx.clear()
  const out: StoredUser[] = []
  for (const doc of docs) {
    if (doc.email) idx.set(String(doc.email).toLowerCase(), { id: String(doc._id), name: String(doc.name ?? ''), password: doc.password ? String(doc.password) : undefined })
    if (!doc.sales || !Array.isArray(doc.access) || !doc.access.includes('sales')) continue
    const u = userFromDoc(doc)
    out.push(u)
  }
  return out
}

/**
 * Pulls account changes made by other apps (password changed in socials, a new
 * sales profile attached). Local edits not yet saved win.
 */
async function syncUsers(s: Store) {
  const d = await db()
  const remote = await loadUsers(d)
  for (const u of remote) {
    // Same email under another id (an account made elsewhere won): drop our copy, keep theirs.
    const dup = s.users.findIndex((x) => x.id !== u.id && x.email === u.email && !remote.some((r) => r.id === x.id))
    if (dup >= 0) {
      saved().delete(`users:${s.users[dup]!.id}`)
      s.users.splice(dup, 1)
    }
    const key = `users:${u.id}`
    const json = JSON.stringify(u)
    const local = s.users.find((x) => x.id === u.id)
    if (!local) {
      s.users.push(u)
      saved().set(key, json)
    } else if (saved().get(key) === JSON.stringify(local) && saved().get(key) !== json) {
      Object.assign(local, u)
      saved().set(key, json)
    }
  }
}

/** Raw rows the website wrote straight into the inbox (no `doc` wrapper yet). */
async function takeRawInbox(): Promise<Record<string, unknown>[]> {
  const col = (await db()).collection(LIST_COLLECTIONS.websiteLeads)
  const out: Record<string, unknown>[] = []
  for (let i = 0; i < 200; i++) {
    const raw = await col.findOneAndDelete({ doc: { $exists: false }, importError: { $exists: false } })
    if (!raw) break
    out.push(raw as Record<string, unknown>)
  }
  return out
}

async function mongoLoad(): Promise<Store> {
  const d = await db()
  const raw: Record<string, unknown> = {}
  raw.users = await loadUsers(d)
  for (const u of raw.users as StoredUser[]) saved().set(`users:${u.id}`, JSON.stringify(u))
  for (const k of LIST_KEYS) {
    if (k === 'users') continue
    const docs = await d.collection(LIST_COLLECTIONS[k]).find({ doc: { $exists: true } }).toArray()
    raw[k] = docs.map((x) => x.doc)
    for (const x of docs) saved().set(`${k}:${x._id}`, JSON.stringify(x.doc))
  }
  const meta = await d.collection(SALES_COLLECTIONS.meta).find({}).toArray()
  for (const m of meta) raw[String(m._id)] = m.value
  const hasData = LIST_KEYS.some((k) => (raw[k] as unknown[]).length) || meta.length
  const s = hasData ? withDefaults(raw as Partial<Store>) : fresh()
  const files = await d.collection(SALES_COLLECTIONS.files).find({}).toArray()
  for (const f of files) s.files[String(f._id)] = { name: f.name, type: f.type, data: Buffer.from(f.data.buffer ?? f.data) }
  return s
}

async function mongoSave(s: Store) {
  const d = await db()
  for (const k of LIST_KEYS) {
    const seen = new Set<string>()
    const changed: Record<string, unknown>[] = []
    for (const item of s[k] as unknown as Record<string, unknown>[]) {
      const id = itemId(k, item)
      seen.add(id)
      const json = JSON.stringify(item)
      if (saved().get(`${k}:${id}`) === json) continue
      changed.push(item)
      saved().set(`${k}:${id}`, json)
    }
    const removed: string[] = []
    for (const key of [...saved().keys()]) {
      if (!key.startsWith(`${k}:`)) continue
      const id = key.slice(k.length + 1)
      if (!seen.has(id)) {
        removed.push(id)
        saved().delete(key)
      }
    }
    if (k === 'users') {
      // Never delete a shared account: only take the sales profile off it.
      for (const u of changed) await userUpsert(d, u as unknown as StoredUser)
      for (const id of removed)
        await d.collection(USERS).updateOne({ _id: (await oid(id)) as never }, { $unset: { sales: '' }, $pull: { access: 'sales' } as never })
      continue
    }
    const ops: import('mongodb').AnyBulkWriteOperation[] = [
      ...changed.map((item) => ({ replaceOne: { filter: { _id: itemId(k, item) as never }, replacement: { doc: item }, upsert: true } })),
      ...removed.map((id) => ({ deleteOne: { filter: { _id: id as never } } })),
    ]
    if (ops.length) await d.collection(LIST_COLLECTIONS[k]).bulkWrite(ops, { ordered: false })
  }
  for (const k of META_KEYS) {
    const json = JSON.stringify(s[k])
    if (saved().get(`meta:${k}`) === json) continue
    await d.collection(SALES_COLLECTIONS.meta).replaceOne({ _id: k as never }, { value: s[k] }, { upsert: true })
    saved().set(`meta:${k}`, json)
  }
  for (const [id, f] of Object.entries(s.files)) {
    if (saved().has(`file:${id}`)) continue
    await d.collection(SALES_COLLECTIONS.files).replaceOne({ _id: id as never }, { name: f.name, type: f.type, data: f.data }, { upsert: true })
    saved().set(`file:${id}`, '1')
  }
}

// ---------- public API ----------

/**
 * First admin comes from ADMIN_EMAIL + ADMIN_PASSWORD. It is created only when
 * no user with that email exists, so changing the env later never resets a password.
 */
function bootstrapAdmin(s: Store): boolean {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD
  if (!email || !password || s.users.some((u) => u.email.toLowerCase() === email)) return false
  const name = process.env.ADMIN_NAME || 'Admin'
  // Already has a SmartStitch login (e.g. from socials)? Keep that password.
  const account = accountIdForEmail(email)
  s.users.push({
    id: account.id,
    name: account.name || name,
    email,
    role: 'admin',
    isSalesManager: false,
    initials: name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase(),
    timezone: 'Asia/Karachi',
    signature: `${name}\nSmartStitch\nsmartstitch.online`,
    notificationPrefs: { email: true, inApp: true, morningDigest: true },
    active: true,
    createdAt: new Date().toISOString(),
    passwordHash: account.existing ? account.password : hashPassword(password),
  })
  return true
}

/** Loads saved data once per process. Call before the first getStore() in a request. */
export async function loadStore(): Promise<Store> {
  if (globalThis.__salesStore) return globalThis.__salesStore
  globalThis.__salesStoreLoading ??= (async () => {
    const s = mode() === 'mongo' ? await mongoLoad() : fileLoad()
    const added = bootstrapAdmin(s)
    globalThis.__salesStore = s
    if (mode() === 'file' && !added) saved().set('file:snapshot', snapshot(s))
    if (added) void persist()
    startAutosave()
    return s
  })()
  return globalThis.__salesStoreLoading
}

export function getStore(): Store {
  if (!globalThis.__salesStore) {
    // File mode can load synchronously; Mongo must go through loadStore() first.
    if (mode() === 'mongo') throw new Error('Store not loaded: call await loadStore() first')
    globalThis.__salesStore = fileLoad()
    if (!bootstrapAdmin(globalThis.__salesStore)) saved().set('file:snapshot', snapshot(globalThis.__salesStore))
    startAutosave()
  }
  return globalThis.__salesStore
}

function snapshot(s: Store) {
  const o: Record<string, unknown> = {}
  for (const k of LIST_KEYS) o[k] = s[k]
  for (const k of META_KEYS) o[k] = s[k]
  o.files = Object.keys(s.files)
  return JSON.stringify(o)
}

let saving: Promise<void> | null = null
/** Writes what changed since the last save. Safe to call often. */
export async function persist() {
  const s = globalThis.__salesStore
  if (!s) return
  if (saving) await saving
  saving = (async () => {
    try {
      if (mode() === 'mongo') await mongoSave(s)
      else {
        const snap = snapshot(s)
        if (saved().get('file:snapshot') === snap) return
        fileSave(s)
        saved().set('file:snapshot', snap)
      }
    } catch (e) {
      console.error('[store] save failed', e)
    } finally {
      saving = null
    }
  })()
  return saving
}

let ticking = false
/** Every few seconds: pick up website form rows and account changes, then save. */
async function tick() {
  if (ticking) return
  ticking = true
  try {
    const s = globalThis.__salesStore
    if (s && mode() === 'mongo') {
      const rows = await takeRawInbox()
      if (rows.length) {
        const { receiveWebsiteLead } = await import('./services/leads')
        for (const r of rows) {
          try {
            receiveWebsiteLead(r)
          } catch (e) {
            // Keep the website's row for a person to fix; it is skipped from now on.
            console.error('[store] inbox row rejected', (e as Error).message, JSON.stringify(r))
            await (await db()).collection(LIST_COLLECTIONS.websiteLeads).insertOne({ ...r, importError: (e as Error).message, importErrorAt: new Date() } as never)
          }
        }
      }
      await syncUsers(s)
    }
    await persist()
  } catch (e) {
    console.error('[store] tick failed', e)
  } finally {
    ticking = false
  }
}

function startAutosave() {
  if (globalThis.__salesTimer) return
  globalThis.__salesTimer = setInterval(() => void tick(), 5000)
  globalThis.__salesTimer.unref?.()
}

export function storageInfo() {
  return mode() === 'mongo' ? { mode: 'mongo' as const, db: DB_NAME(), collections: SALES_COLLECTIONS } : { mode: 'file' as const, path: path.join(dataDir(), 'store.json') }
}

export function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`
}

export function nextNumber(kind: 'lead' | 'quote' | 'sample' | 'order' | 'invoice') {
  const s = getStore()
  s.counters[kind] = (s.counters[kind] ?? 0) + 1
  const n = s.counters[kind]
  const y = new Date().getFullYear()
  switch (kind) {
    case 'lead':
      return `L-${1000 + n}`
    case 'quote':
      return `Q-${y}-${String(n).padStart(4, '0')}`
    case 'sample':
      return `S-${String(n).padStart(4, '0')}`
    case 'order':
      return `SS-${y}-${String(n).padStart(4, '0')}`
    case 'invoice':
      return `INV-${y}-${String(n).padStart(4, '0')}`
  }
}

export const nowIso = () => new Date().toISOString()
