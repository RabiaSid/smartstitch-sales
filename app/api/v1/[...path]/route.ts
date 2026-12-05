import type { NextRequest } from 'next/server'
import { handleSalesApi } from '@sales/server/api'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ path: string[] }> }
const handle = async (req: NextRequest, { params }: Ctx) => handleSalesApi(req, (await params).path)

export { handle as GET, handle as POST, handle as PATCH }
