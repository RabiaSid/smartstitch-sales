import { NextResponse, type NextRequest } from 'next/server'
import { COOKIE_NAME, cookieOptions, HttpError, signToken } from '@sales/server/auth'
import { loadStore, persist } from '@sales/server/store'
import { checkLogin } from '@sales/server/services/users'

export async function POST(req: NextRequest) {
  await loadStore()
  const { email, password } = (await req.json().catch(() => ({}))) as { email?: string; password?: string }
  try {
    if (!email || !password) throw new HttpError(400, 'Email and password are required')
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
    const user = checkLogin(ip, email, password)
    await persist()
    const res = NextResponse.json({ success: true })
    res.cookies.set(COOKIE_NAME, signToken(user.id), cookieOptions)
    return res
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500
    return NextResponse.json({ success: false, message: e instanceof HttpError ? e.message : 'Server error' }, { status })
  }
}
