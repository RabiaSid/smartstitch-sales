'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { NativeSelect } from './bits'

function useSetParam() {
  const sp = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  return {
    sp,
    set: (k: string, v: string) => {
      const p = new URLSearchParams(sp.toString())
      if (v) p.set(k, v)
      else p.delete(k)
      router.replace(`${pathname}${p.size ? `?${p}` : ''}`)
    },
  }
}

export function UrlSearch({ placeholder, param = 'q', className }: { placeholder: string; param?: string; className?: string }) {
  const { sp, set } = useSetParam()
  const [v, setV] = useState(sp.get(param) ?? '')
  useEffect(() => {
    const t = setTimeout(() => v !== (sp.get(param) ?? '') && set(param, v), 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v])
  return <Input className={cn('w-full sm:w-64 max-md:h-10', className)} placeholder={placeholder} value={v} onChange={(e) => setV(e.target.value)} aria-label={placeholder} />
}

export function UrlSelect({ param, options, label, fallback = '' }: { param: string; options: { value: string; label: string }[]; label: string; fallback?: string }) {
  const { sp, set } = useSetParam()
  return (
    <NativeSelect aria-label={label} value={sp.get(param) ?? fallback} onChange={(e) => set(param, e.target.value)}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </NativeSelect>
  )
}

/** Segmented tabs backed by a URL param. */
export function UrlTabs({ param, options, fallback }: { param: string; options: { value: string; label: string; count?: number }[]; fallback: string }) {
  const { sp, set } = useSetParam()
  const cur = sp.get(param) ?? fallback
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-lg bg-muted p-1" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={cur === o.value}
          onClick={() => set(param, o.value === fallback ? '' : o.value)}
          className={cn('rounded-md px-3 py-1 text-sm transition-colors max-md:py-2', cur === o.value ? 'bg-background font-medium shadow-xs' : 'text-muted-foreground hover:text-foreground')}
        >
          {o.label}
          {o.count !== undefined && <span className="ml-1.5 text-xs text-muted-foreground">{o.count}</span>}
        </button>
      ))}
    </div>
  )
}
