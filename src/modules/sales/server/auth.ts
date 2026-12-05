import 'server-only'
import jwt from 'jsonwebtoken'
import { cookies } from 'next/headers'
import type { NextRequest } from 'next/server'
import type { Role, SalesUser } from '../types'
import { getStore, loadStore, type StoredUser } from './store'

// Same cookie + JWT shape as the socials app (`ss_token`, payload { id }).
export const COOKIE_NAME = process.env.JWT_COOKIE_NAME || 'ss_token'

function secret() {
  const s = process.env.JWT_SECRET
  if (s) return s
  if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET is not set')
  return 'dev-only-secret-change-me'
}

export function signToken(userId: string) {
  return jwt.sign({ id: userId }, secret(), {
    expiresIn: (process.env.JWT_EXPIRES_IN || '7d') as jwt.SignOptions['expiresIn'],
  })
}

export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  maxAge: 7 * 24 * 60 * 60,
  path: '/',
  // e.g. ".smartstitch.online" so one sign-in works on every SmartStitch subdomain
  ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
}

function userFromToken(token: string | undefined): StoredUser | null {
  if (!token) return null
  try {
    const { id } = jwt.verify(token, secret()) as { id: string }
    const u = getStore().users.find((x) => x.id === id)
    return u && u.active ? u : null
  } catch {
    return null
  }
}

/** Profile safe to send to the browser (no password hash). */
export function publicUser(u: StoredUser | SalesUser): SalesUser {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash, active, createdAt, ...rest } = u as StoredUser
  return rest
}

export const SALES_ROLES: Role[] = ['sales', 'admin']

/** For server components / layouts. Returns the stored user (server-side only). */
export async function getSalesUser(): Promise<StoredUser | null> {
  await loadStore()
  const u = userFromToken((await cookies()).get(COOKIE_NAME)?.value)
  return u && SALES_ROLES.includes(u.role) ? u : null
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message)
  }
}

/** API guard: requireRole(['sales','admin']). Call after `await loadStore()`. */
export function requireRole(req: NextRequest, roles: Role[]): StoredUser {
  const header = req.headers.get('authorization')
  const token = header?.startsWith('Bearer ') ? header.slice(7) : req.cookies.get(COOKIE_NAME)?.value
  const user = userFromToken(token)
  if (!user) throw new HttpError(401, 'Not signed in')
  if (!roles.includes(user.role)) throw new HttpError(403, 'Your role cannot use the sales dashboard')
  return user
}

export function requireAdmin(user: SalesUser) {
  if (user.role !== 'admin') throw new HttpError(403, 'Admin only')
}
