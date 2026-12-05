import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'

// One login for every SmartStitch app: passwords live in the shared `users`
// collection as bcrypt hashes (same as the socials app). Older scrypt hashes
// written by earlier versions of this app still verify.

export function hashPassword(password: string) {
  return bcrypt.hashSync(password, 10)
}

export function verifyPassword(password: string, stored: string | undefined) {
  if (!stored) return false
  if (stored.startsWith('$2')) return bcrypt.compareSync(password, stored)
  if (!stored.startsWith('scrypt$')) return false
  const [, salt, hash] = stored.split('$')
  const expected = Buffer.from(hash!, 'base64url')
  const got = crypto.scryptSync(password, salt!, expected.length)
  return got.length === expected.length && crypto.timingSafeEqual(got, expected)
}

export function passwordProblem(p: string) {
  if (p.length < 8) return 'Password must be at least 8 characters'
  if (p.length > 200) return 'Password is too long'
  return null
}
