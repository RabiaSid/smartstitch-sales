import 'server-only'
import type { Role } from '../../types'
import { HttpError, publicUser } from '../auth'
import { hashPassword, passwordProblem, verifyPassword } from '../password'
import { accountIdForEmail, getStore, nowIso, type StoredUser } from '../store'
import { str } from './common'

const ROLES: Role[] = ['sales', 'admin']

function requireAdminUser(u: StoredUser) {
  if (u.role !== 'admin') throw new HttpError(403, 'Only admin manages the team')
}

export function listUsers(actor: StoredUser) {
  requireAdminUser(actor)
  return getStore().users.map((u) => ({ ...publicUser(u), active: u.active, createdAt: u.createdAt }))
}

const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?'

export function createUser(actor: StoredUser, body: Record<string, unknown>) {
  requireAdminUser(actor)
  const s = getStore()
  const name = str(body.name, 120)
  const email = str(body.email, 200).toLowerCase()
  const password = typeof body.password === 'string' ? body.password : ''
  const role = (ROLES.includes(body.role as Role) ? body.role : 'sales') as Role
  if (!name) throw new HttpError(400, 'Name is required')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'A valid email is required')
  if (s.users.some((u) => u.email.toLowerCase() === email)) throw new HttpError(409, 'A user with this email already exists')
  const problem = passwordProblem(password)
  if (problem) throw new HttpError(400, problem)
  // Same person may already log in to another SmartStitch app: reuse that
  // account (and its current password) instead of making a second one.
  const account = accountIdForEmail(email)
  const u: StoredUser = {
    id: account.id,
    name,
    email,
    role,
    isSalesManager: role === 'sales' && Boolean(body.isSalesManager),
    initials: initialsOf(name),
    timezone: 'Asia/Karachi',
    phone: str(body.phone, 40),
    signature: `${name}\nSmartStitch\nsmartstitch.online`,
    notificationPrefs: { email: true, inApp: true, morningDigest: true },
    active: true,
    createdAt: nowIso(),
    passwordHash: account.existing ? account.password : hashPassword(password),
  }
  s.users.push(u)
  return { ...publicUser(u), active: true, createdAt: u.createdAt, linkedExisting: account.existing }
}

export function patchUser(actor: StoredUser, id: string, body: Record<string, unknown>) {
  requireAdminUser(actor)
  const s = getStore()
  const u = s.users.find((x) => x.id === id)
  if (!u) throw new HttpError(404, 'User not found')
  const activeAdmins = () => s.users.filter((x) => x.role === 'admin' && x.active).length
  if ('name' in body) {
    u.name = str(body.name, 120) || u.name
    u.initials = initialsOf(u.name)
  }
  if ('role' in body && ROLES.includes(body.role as Role)) {
    if (u.role === 'admin' && body.role !== 'admin' && activeAdmins() <= 1) throw new HttpError(409, 'Keep at least one active admin')
    u.role = body.role as Role
    if (u.role === 'admin') u.isSalesManager = false
  }
  if ('isSalesManager' in body) u.isSalesManager = u.role === 'sales' && Boolean(body.isSalesManager)
  if ('active' in body) {
    const active = Boolean(body.active)
    if (!active && u.id === actor.id) throw new HttpError(409, 'You cannot deactivate yourself')
    if (!active && u.role === 'admin' && activeAdmins() <= 1) throw new HttpError(409, 'Keep at least one active admin')
    u.active = active
  }
  if (typeof body.password === 'string' && body.password) {
    const problem = passwordProblem(body.password)
    if (problem) throw new HttpError(400, problem)
    u.passwordHash = hashPassword(body.password)
  }
  return { ...publicUser(u), active: u.active, createdAt: u.createdAt }
}

export function changeOwnPassword(u: StoredUser, current: string, next: string) {
  if (!verifyPassword(current, u.passwordHash)) throw new HttpError(400, 'Current password is wrong')
  const problem = passwordProblem(next)
  if (problem) throw new HttpError(400, problem)
  u.passwordHash = hashPassword(next)
}

// ---------- login with a simple per-IP limit ----------

declare global {
  // eslint-disable-next-line no-var
  var __loginAttempts: Map<string, { n: number; until: number }> | undefined
}

export function checkLogin(ip: string, email: string, password: string) {
  const attempts = (globalThis.__loginAttempts ??= new Map())
  const now = Date.now()
  const a = attempts.get(ip)
  if (a && a.until > now && a.n >= 10) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.')
  const u = getStore().users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase())
  if (!u || !u.active || !verifyPassword(password, u.passwordHash)) {
    attempts.set(ip, { n: (a && a.until > now ? a.n : 0) + 1, until: now + 15 * 60_000 })
    throw new HttpError(401, 'Email or password is wrong')
  }
  attempts.delete(ip)
  // Old scrypt hash (earlier version of this app): store it as bcrypt now.
  if (!u.passwordHash!.startsWith('$2')) u.passwordHash = hashPassword(password)
  return u
}
