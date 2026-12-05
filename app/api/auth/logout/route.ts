import { NextResponse, type NextRequest } from 'next/server'
import { COOKIE_NAME } from '@sales/server/auth'

export function GET(req: NextRequest) {
  const res = NextResponse.redirect(new URL('/login', req.url))
  res.cookies.delete(COOKIE_NAME)
  return res
}
