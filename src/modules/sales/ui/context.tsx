'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useState, type ComponentProps, type ReactNode } from 'react'
import { toast } from 'sonner'
import type { SalesSettings, SalesUser } from '../types'

export interface TeamMember {
  id: string
  name: string
  role: string
  isSalesManager: boolean
}

interface SalesCtx {
  /** Where the module is mounted: '' for sales.smartstitch.online, '/sales' inside admin. */
  basePath: string
  apiBase: string
  user: SalesUser
  team: TeamMember[]
  settings: SalesSettings
}

const Ctx = createContext<SalesCtx | null>(null)

export function SalesProvider({ children, ...value }: SalesCtx & { children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSales() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useSales must be used inside <SalesProvider>')
  return v
}

export function useHref() {
  const { basePath } = useSales()
  return useCallback((p: string) => (p.startsWith('http') ? p : `${basePath}${p === '/' && basePath ? '' : p}` || '/'), [basePath])
}

/** <Link> that respects the module mount point. */
export function SLink({ href, ...props }: ComponentProps<typeof Link> & { href: string }) {
  const h = useHref()
  return <Link href={h(href)} {...props} />
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message)
  }
}

/** Calls /api/v1, shows a toast on failure, refreshes server data on success. */
export function useApi() {
  const { apiBase } = useSales()
  const router = useRouter()
  const [pending, setPending] = useState(false)

  const call = useCallback(
    async <T = unknown,>(path: string, opts: { method?: string; body?: unknown; form?: FormData; success?: string; refresh?: boolean; quiet?: boolean } = {}): Promise<T | undefined> => {
      setPending(true)
      try {
        const res = await fetch(`${apiBase}${path}`, {
          method: opts.method ?? (opts.body || opts.form ? 'POST' : 'GET'),
          headers: opts.form ? undefined : { 'Content-Type': 'application/json' },
          body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
        })
        const json = (await res.json().catch(() => ({}))) as { success?: boolean; data?: T; message?: string; code?: string }
        if (!res.ok || json.success === false) throw new ApiError(json.message ?? `Request failed (${res.status})`, res.status, json.code)
        if (opts.success) toast.success(opts.success)
        if (opts.refresh !== false) router.refresh()
        return json.data
      } catch (e) {
        if (!opts.quiet) toast.error(e instanceof Error ? e.message : 'Something went wrong')
        if (opts.quiet) throw e
        return undefined
      } finally {
        setPending(false)
      }
    },
    [apiBase, router],
  )
  return { call, pending }
}
