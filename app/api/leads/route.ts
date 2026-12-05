import { NextResponse, type NextRequest } from 'next/server'
import { HttpError } from '@sales/server/auth'
import { receiveWebsiteLead } from '@sales/server/services/leads'
import { loadStore, persist } from '@sales/server/store'

// Public endpoint for the website quote form and the client dashboard
// (spec 4.1: POST /api/leads). Writes `sales_leads_inbox` and imports it into
// `leads` straight away, so it shows in the inbox on the next poll (< 5s).
const ALLOWED = (process.env.LEADS_ALLOWED_ORIGINS || 'https://smartstitch.online,https://www.smartstitch.online').split(',')

function cors(req: NextRequest) {
  const origin = req.headers.get('origin') ?? ''
  return {
    'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0]!,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Leads-Key',
    Vary: 'Origin',
  }
}

export function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: cors(req) })
}

export async function POST(req: NextRequest) {
  const headers = cors(req)
  try {
    const key = process.env.LEADS_API_KEY
    if (key && req.headers.get('x-leads-key') !== key) throw new HttpError(401, 'Bad key')
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) throw new HttpError(400, 'JSON body required')
    // Honeypot field: bots fill it, people don't.
    if (body.website_url) return NextResponse.json({ success: true }, { headers })
    await loadStore()
    const w = receiveWebsiteLead(body)
    await persist()
    return NextResponse.json({ success: true, data: { id: w.id } }, { status: 201, headers })
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500
    const message = err instanceof HttpError ? err.message : 'Server error'
    return NextResponse.json({ success: false, message }, { status, headers })
  }
}
