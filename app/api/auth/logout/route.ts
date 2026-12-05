import { NextResponse, type NextRequest } from 'next/server'
import { COOKIE_NAME, cookieOptions } from '@sales/server/auth'

export function GET(req: NextRequest) {
  const res = NextResponse.redirect(new URL('/login', req.url))
  res.cookies.set(COOKIE_NAME, '', { ...cookieOptions, maxAge: 0 })
  return res
}
